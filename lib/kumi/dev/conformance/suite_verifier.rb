# frozen_string_literal: true

require "json"
require "tmpdir"
require "yaml"

module Kumi
  module Dev
    module Conformance
      # Verifies one convention-based suite directory.
      # rubocop:disable Metrics/ClassLength
      class SuiteVerifier
        def initialize(base_dir:, matcher: ExpectationMatcher.new)
          @base_dir = base_dir
          @matcher = matcher
        end

        def verify(name)
          directory = File.join(@base_dir, name)
          return ["missing suite #{directory}"] unless File.directory?(directory)

          config = read_yaml(File.join(directory, "suite.yml"))
          schema_path = File.join(directory, "schema.kumi")
          return ["missing schema.kumi"] unless File.file?(schema_path)

          if config.fetch("kind", "executable") == "diagnostic"
            verify_diagnostic(directory, schema_path)
          else
            verify_executable(directory, schema_path)
          end
        rescue KeyError, JSON::ParserError, Psych::SyntaxError => e
          ["invalid corpus data: #{e.message}"]
        rescue StandardError => e
          ["runner error: #{e.class}: #{e.message}"]
        end

        private

        def verify_executable(directory, schema_path)
          tree, = Kumi::Frontends.load(path: schema_path)
          failures = compare_diagnostics(directory, NONE)
          Dir.mktmpdir("kumi-conformance-artifact") do |artifact_root|
            manifest, result = build_artifact(tree, artifact_root)
            artifact_dir = File.join(artifact_root, manifest.fetch("artifact_id"))
            failures.concat(compare_artifact(directory, manifest))
            runtime = build_runtime(result, artifact_dir)
            case_directories(directory).each { failures.concat(verify_case(_1, result, runtime)) }
          end
          failures
        rescue Kumi::Core::Errors::Error => e
          ["unexpected compile diagnostic: #{normalize_diagnostic(e.message, schema_path)}"]
        end

        def build_artifact(tree, artifact_root)
          result = nil
          manifest = Kumi::Artifact.build(tree, output_dir: artifact_root, force: true) { |analysis| result = analysis }
          [manifest, result]
        end

        def build_runtime(result, artifact_dir)
          ruby_module = TargetRuntime.load_ruby_module(File.join(artifact_dir, "schema.rb"))
          TargetRuntime.new(result:, ruby_module:, javascript_path: File.join(artifact_dir, "schema.mjs"))
        end

        def compare_artifact(directory, manifest)
          expected = read_json(File.join(directory, "expected", "artifact.json"))
          expected["compiler_version"] = Kumi::VERSION
          @matcher.compare(expected, manifest, "artifact", subset: true)
        end

        def verify_diagnostic(directory, schema_path)
          actual = compile_diagnostic(schema_path)
          failures = compare_diagnostics(directory, actual)
          expected_artifact = read_json(File.join(directory, "expected", "artifact.json"))
          unless expected_artifact == { "$not_produced" => "compile-time diagnostic" }
            failures << "artifact: diagnostic suites must explicitly expect $not_produced"
          end
          failures
        end

        def compile_diagnostic(schema_path)
          tree, = Kumi::Frontends.load(path: schema_path)
          Kumi::Analyzer.analyze!(tree)
          NONE
        rescue Kumi::Core::Errors::Error => e
          normalize_diagnostic(e.message, schema_path)
        end

        def verify_case(case_dir, result, runtime)
          name, input, validate = load_case(case_dir)
          violations = Kumi::Core::Input::Validator.validate(input, result.state.fetch(:input_metadata)).map(&:to_h)
          javascript = runtime.javascript(input, validate:)
          compare_case_files(case_dir, name, runtime.ruby(input, validate:), javascript, violations)
        end

        def compare_case_files(case_dir, name, ruby_output, javascript, violations)
          failures = compare_file(File.join(case_dir, "ruby.json"), ruby_output, "#{name}/ruby")
          failures.concat(compare_file(File.join(case_dir, "javascript.json"), javascript.fetch("output"), "#{name}/javascript"))
          failures.concat(compare_file(File.join(case_dir, "violations.json"), violations, "#{name}/violations"))
          failures.concat(@matcher.compare(ValueCodec.normalize(violations), ValueCodec.normalize(javascript.fetch("violations")),
                                           "#{name}/Ruby-JavaScript violations"))
          failures
        end

        def load_case(case_dir)
          input = read_json(File.join(case_dir, "input.json"))
          options_path = File.join(case_dir, "case.yml")
          options = File.file?(options_path) ? read_yaml(options_path) : {}
          [File.basename(case_dir), input, options.fetch("validate", false)]
        end

        def compare_file(path, actual, label)
          @matcher.compare(read_json(path), actual, label)
        rescue Errno::ENOENT
          ["#{label}: missing #{relative(path)}"]
        end

        def compare_diagnostics(directory, actual)
          path = File.join(directory, "expected", "diagnostics.txt")
          return ["diagnostics: missing #{relative(path)}"] unless File.file?(path)

          expected = File.read(path).strip
          actual = actual.to_s.strip
          expected == actual ? [] : ["diagnostics mismatch\n    expected: #{expected.inspect}\n    actual:   #{actual.inspect}"]
        end

        def case_directories(directory)
          Dir.glob(File.join(directory, "cases", "*"), File::FNM_DOTMATCH)
             .select { File.directory?(_1) && !%w[. ..].include?(File.basename(_1)) }
             .sort
        end

        def read_json(path) = JSON.parse(File.read(path))
        def read_yaml(path) = YAML.safe_load_file(path, permitted_classes: [], aliases: false) || {}
        def relative(path) = path.delete_prefix("#{@base_dir}/")
        def normalize_diagnostic(message, schema_path) = message.to_s.gsub(File.expand_path(schema_path), "schema.kumi").strip
      end
      # rubocop:enable Metrics/ClassLength
    end
  end
end
