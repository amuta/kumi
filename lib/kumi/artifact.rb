# frozen_string_literal: true

require "digest"
require "fileutils"
require "json"
require "securerandom"
require "set"

module Kumi
  # Verified, content-addressed build artifacts for JIT and AOT execution.
  # The builder deliberately keeps identity, verification, and atomic-write
  # logic together so the artifact invariants remain visible in one place.
  # rubocop:disable Metrics/ModuleLength, Metrics/AbcSize, Metrics/CyclomaticComplexity, Metrics/PerceivedComplexity
  module Artifact
    FORMAT_VERSION = 1
    TARGET_FILES = { ruby: "schema.rb", javascript: "schema.mjs" }.freeze

    module_function

    def identity(syntax_tree, registry: Kumi::FunctionRegistry.load, semantic_profile: Kumi::SemanticProfile::DEFAULT)
      imports = transitive_imports(syntax_tree)
      canonical_ast = Kumi::Syntax::Root.stable_encode([syntax_tree, syntax_tree.hints])
      payload = {
        ast: canonical_ast,
        imports:,
        registry_digest: registry.registry_ref,
        compiler_version: Kumi::VERSION,
        semantic_profile:,
        codegen_hints: syntax_tree.hints
      }
      "sha256:#{Digest::SHA256.hexdigest(JSON.generate(canonicalize(payload)))}"
    end

    def build(syntax_tree, output_dir:, targets: %i[ruby javascript], registry: Kumi::FunctionRegistry.load,
              force: false, semantic_profile: Kumi::SemanticProfile::DEFAULT)
      targets = normalize_targets(targets)
      artifact_id = identity(syntax_tree, registry:, semantic_profile:)
      destination = File.join(output_dir, artifact_id)
      FileUtils.mkdir_p(output_dir)

      File.open(File.join(output_dir, ".#{artifact_id.tr(':', '_')}.lock"), File::RDWR | File::CREAT, 0o644) do |lock|
        lock.flock(File::LOCK_EX)
        return load_manifest(destination, required_targets: targets) if !force && valid?(destination, required_targets: targets)

        result = Kumi::Analyzer.analyze!(syntax_tree, registry:, targets:, semantic_profile:)
        yield result if block_given?
        manifest = create_manifest(syntax_tree, result.state, artifact_id, registry, targets, semantic_profile)
        write_atomic(destination, result.state, manifest, targets)
        load_manifest(destination, required_targets: targets)
      end
    end

    def load_verified(syntax_tree, output_dir:, target: :ruby, registry: Kumi::FunctionRegistry.load,
                      semantic_profile: Kumi::SemanticProfile::DEFAULT)
      artifact_id = identity(syntax_tree, registry:, semantic_profile:)
      directory = File.join(output_dir, artifact_id)
      manifest = load_manifest(directory, required_targets: [target])
      raise Kumi::Core::Errors::ConfigurationError, "artifact identity mismatch for #{directory}" unless manifest.fetch("artifact_id") == artifact_id

      [directory, manifest]
    end

    def syntax_trees_from_path(path)
      absolute = File.expand_path(path)
      raise Kumi::Core::Errors::ConfigurationError, "schema source does not exist: #{absolute}" unless File.file?(absolute)

      if File.extname(absolute) == ".rb"
        before = {}.compare_by_identity
        ObjectSpace.each_object(Module) do |mod|
          before[mod] = mod.__kumi_syntax_tree__ if mod.respond_to?(:__kumi_syntax_tree__) && mod.__kumi_syntax_tree__
        rescue StandardError
          next
        end
        load absolute
        found = ObjectSpace.each_object(Module).filter_map do |mod|
          next unless mod.respond_to?(:__kumi_syntax_tree__)

          tree = mod.__kumi_syntax_tree__
          next unless tree && before[mod] != tree

          [mod, tree]
        rescue StandardError
          nil
        end
        raise Kumi::Core::Errors::ConfigurationError, "no Kumi schema was defined by #{absolute}" if found.empty?

        found
      else
        tree, = Kumi::Frontends.load(path: absolute)
        [[nil, tree]]
      end
    end

    def valid?(directory, required_targets: [])
      load_manifest(directory, required_targets:)
      true
    rescue Kumi::Core::Errors::ConfigurationError
      false
    end

    def load_manifest(directory, required_targets: [])
      path = File.join(directory, "manifest.json")
      raise Kumi::Core::Errors::ConfigurationError, "missing Kumi artifact manifest #{path}" unless File.file?(path)

      manifest = JSON.parse(File.read(path))
      raise Kumi::Core::Errors::ConfigurationError, "unsupported Kumi artifact format in #{path}" unless manifest["format_version"] == FORMAT_VERSION

      normalize_targets(required_targets).each do |target|
        spec = manifest.dig("targets", target.to_s)
        raise Kumi::Core::Errors::ConfigurationError, "artifact #{manifest['artifact_id']} has no #{target} target" unless spec

        file = File.join(directory, spec.fetch("file"))
        raise Kumi::Core::Errors::ConfigurationError, "artifact target is missing: #{file}" unless File.file?(file)

        actual = "sha256:#{Digest::SHA256.file(file).hexdigest}"
        raise Kumi::Core::Errors::ConfigurationError, "artifact checksum mismatch for #{file}" unless secure_equal?(actual, spec.fetch("sha256"))
      end
      manifest
    rescue JSON::ParserError => e
      raise Kumi::Core::Errors::ConfigurationError, "invalid Kumi artifact manifest #{path}: #{e.message}"
    end

    def state_from_manifest(manifest)
      {
        semantic_profile: manifest.fetch("semantic_profile"),
        input_metadata: metadata_from_contract(manifest.fetch("inputs")),
        input_form_schema: manifest.fetch("inputs"),
        output_schema: manifest.fetch("outputs").fetch("fields").transform_keys(&:to_sym).transform_values do |spec|
          { kind: spec.fetch("kind").to_sym, type: spec.fetch("type"), axes: spec.fetch("axes").map(&:to_sym) }
        end,
        evaluation_order: manifest.fetch("outputs").fetch("leaf_functions").map(&:to_sym),
        manifest_metadata: manifest["metadata"]
      }
    end

    def transitive_imports(syntax_tree, seen = Set.new)
      syntax_tree.imports.each_with_object({}) do |import, out|
        mod = resolve_import_module(import.module_ref)
        next unless mod.respond_to?(:__kumi_syntax_tree__)

        tree = mod.__kumi_syntax_tree__
        digest = "sha256:#{Digest::SHA256.hexdigest(Kumi::Syntax::Root.stable_encode([tree, tree.hints]))}"
        key = mod.name || import.module_ref.to_s
        out[key] = digest
        next if seen.include?(digest)

        seen << digest
        out.merge!(transitive_imports(tree, seen))
      end.sort.to_h
    end

    def create_manifest(syntax_tree, state, artifact_id, registry, targets, semantic_profile)
      output_fields = (state[:output_schema] || {}).transform_keys(&:to_s).transform_values do |spec|
        { "kind" => spec[:kind].to_s, "type" => spec[:type].to_s, "axes" => Array(spec[:axes]).map(&:to_s) }
      end
      {
        "format_version" => FORMAT_VERSION,
        "artifact_id" => artifact_id,
        "semantic_profile" => semantic_profile,
        "compiler_version" => Kumi::VERSION,
        "source_digest" => "sha256:#{Digest::SHA256.hexdigest(Kumi::Syntax::Root.stable_encode([syntax_tree, syntax_tree.hints]))}",
        "transitive_imports" => transitive_imports(syntax_tree),
        "registry_digest" => registry.registry_ref,
        "inputs" => Kumi::Core::Input::Validator.contract(state[:input_metadata] || {}),
        "outputs" => {
          "joint" => output_fields.select { |_name, spec| spec["kind"] == "value" }.keys,
          "leaf_functions" => output_fields.keys,
          "fields" => output_fields
        },
        "metadata" => Kumi::SchemaMetadata.new(state, syntax_tree).to_h,
        "targets" => targets.to_h { |target| [target.to_s, { "file" => TARGET_FILES.fetch(target) }] }
      }
    end

    def write_atomic(destination, state, manifest, targets)
      parent = File.dirname(destination)
      temporary = File.join(parent, ".#{File.basename(destination)}.tmp-#{Process.pid}-#{SecureRandom.hex(6)}")
      FileUtils.mkdir_p(temporary)
      targets.each do |target|
        filename = TARGET_FILES.fetch(target)
        source = target == :ruby ? state.dig(:ruby_codegen_files, "codegen.rb") : state.dig(:javascript_codegen_files, "codegen.mjs")
        raise Kumi::Core::Errors::CompilerBug, "missing generated #{target} source" unless source

        path = File.join(temporary, filename)
        File.write(path, source)
        manifest.fetch("targets").fetch(target.to_s)["sha256"] = "sha256:#{Digest::SHA256.file(path).hexdigest}"
      end
      File.write(File.join(temporary, "manifest.json"), "#{JSON.pretty_generate(manifest)}\n")

      backup = nil
      if File.exist?(destination)
        backup = "#{destination}.old-#{Process.pid}-#{SecureRandom.hex(4)}"
        File.rename(destination, backup)
      end
      File.rename(temporary, destination)
      FileUtils.rm_rf(backup) if backup
    ensure
      FileUtils.rm_rf(temporary) if temporary && File.exist?(temporary)
      File.rename(backup, destination) if backup && File.exist?(backup) && !File.exist?(destination)
    end

    def metadata_from_contract(contract)
      contract.transform_keys(&:to_sym).transform_values { |spec| metadata_node(spec) }
    end

    def metadata_node(spec)
      kind = spec.fetch("kind")
      domain = domain_from_contract(spec["domain"])
      case kind
      when "array"
        child = metadata_node(spec.fetch("element"))
        Kumi::Core::Analyzer::Passes::InputCollectorPass::Node.new(
          type: :array, domain:, container: :array, children: { element: child }, child_steps: {}
        )
      when "object", "hash"
        Kumi::Core::Analyzer::Passes::InputCollectorPass::Node.new(
          type: :hash, domain:, container: :hash,
          children: spec.fetch("fields", {}).transform_keys(&:to_sym).transform_values { |child| metadata_node(child) }, child_steps: {}
        )
      else
        Kumi::Core::Analyzer::Passes::InputCollectorPass::Node.new(
          type: kind.to_sym, domain:, container: :scalar, children: nil, child_steps: {}
        )
      end
    end

    def domain_from_contract(domain)
      return unless domain
      return domain.fetch("values") if domain.fetch("type") == "enum"

      domain.fetch("exclusive_end") ? (domain.fetch("min")...domain.fetch("max")) : (domain.fetch("min")..domain.fetch("max"))
    end

    def normalize_targets(targets)
      normalized = Array(targets).map(&:to_sym).uniq
      unknown = normalized - TARGET_FILES.keys
      raise Kumi::Core::Errors::ConfigurationError, "unknown artifact target(s): #{unknown.join(', ')}" unless unknown.empty?

      normalized
    end

    def resolve_import_module(reference)
      reference.is_a?(String) ? Object.const_get(reference) : reference
    rescue NameError
      nil
    end

    def canonicalize(value)
      case value
      when Hash then value.keys.sort_by(&:to_s).to_h { |key| [key, canonicalize(value[key])] }
      when Array then value.map { canonicalize(_1) }
      else value
      end
    end

    def secure_equal?(left, right)
      left.bytesize == right.bytesize && left.bytes.zip(right.bytes).reduce(0) { |memo, (a, b)| memo | (a ^ b) }.zero?
    end
  end
  # rubocop:enable Metrics/ModuleLength, Metrics/AbcSize, Metrics/CyclomaticComplexity, Metrics/PerceivedComplexity
end
