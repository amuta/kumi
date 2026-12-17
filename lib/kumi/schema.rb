# frozen_string_literal: true

require "mutex_m"
require "digest"
require "fileutils"

module Kumi
  # Thin wrapper providing backward-compatible interface for pure module functions.
  # The compiled module now contains only module-level functions (def self._name(input)),
  # but users expect an instance-like interface with .from(), .update(), [].
  # This wrapper bridges that gap.
  class CompiledSchemaWrapper
    def initialize(compiled_module, input_data, input_metadata: {}, value_names: [], validate: false, access: :hash)
      @compiled_module = compiled_module
      @access = access
      @input_metadata = input_metadata
      @value_names = value_names.map(&:to_sym).freeze
      assign_input(input_data, validate:)
    end

    def [](declaration_name)
      method_name = "_#{declaration_name}"
      raise KeyError, "Unknown declaration: #{declaration_name}" unless @compiled_module.respond_to?(method_name)

      Kumi::Runtime.serialize(@compiled_module.public_send(method_name, @input))
    end

    def update(new_input = {}, validate: false, **keywords)
      raise ArgumentError, "update requires hash input" unless @input.is_a?(Hash)

      # A symbol update must replace a previous JSON string key and vice versa.
      changes = new_input.merge(keywords)
      merged = @input.dup
      changes.each_key do |key|
        merged.delete(key.to_s) if key.is_a?(Symbol)
        merged.delete(key.to_sym) if key.is_a?(String)
      end
      assign_input(merged.merge(changes), validate:)
      self
    end

    def from(new_input = nil, validate: false, **keywords)
      new_input = keywords if new_input.nil?
      new_input = new_input.merge(keywords) unless keywords.empty? || new_input.equal?(keywords)
      CompiledSchemaWrapper.new(
        @compiled_module, new_input, input_metadata: @input_metadata, value_names: @value_names, validate:, access: @access
      )
    end

    def to_h
      raw = if @compiled_module.respond_to?(:evaluate)
              @compiled_module.evaluate(@input)
            else
              @value_names.to_h { |name| [name.to_s, @compiled_module.public_send("_#{name}", @input)] }
            end
      Kumi::Runtime.serialize(raw)
    end

    private

    def assign_input(input_data, validate:)
      violations = Kumi::Core::Input::Validator.validate(input_data, @input_metadata, access: @access) if validate
      raise Kumi::InputValidationError, violations unless violations.nil? || violations.empty?

      @input = Kumi::Core::Input::Validator.coerce_decimals(input_data, @input_metadata)
    end

    attr_reader :compiled_module, :input
  end

  # This module is the main entry point for users of the Kumi DSL.
  # When a user module `extend`s this, it gains the `schema` block method
  # and the `from` class method to execute the compiled logic.
  # rubocop:disable Metrics/ModuleLength
  module Schema
    # Distinct application schemas can have the same content digest. Their
    # generated Ruby modules share one constant namespace.
    MODULE_LOAD_LOCK = Mutex.new
    private_constant :MODULE_LOAD_LOCK

    # The `__syntax_tree__` is available on the class for introspection.
    attr_reader :__kumi_syntax_tree__
    alias __syntax_tree__ __kumi_syntax_tree__

    def __kumi_compiled_module__
      ensure_compiled! if @kumi_schema_declared
      @__kumi_compiled_module__
    end

    def build_syntax_tree(&)
      @__kumi_syntax_tree__ = Kumi::Core::RubyParser::Dsl.build_syntax_tree(&)
      @kumi_schema_declared = false
    end

    def schema(&block)
      @__kumi_syntax_tree__ = Kumi::Core::RubyParser::Dsl.build_syntax_tree(&block)
      # Store the location where the schema was defined. This is essential for caching
      # and providing good error messages.
      @kumi_source_location = block.source_location.first
      @kumi_schema_declared = true

      @kumi_compile_lock ||= Mutex.new
      @kumi_compiled_for = nil
      @__kumi_analyzer_result__ = nil
      @__kumi_compiled_module__ = nil
      install_leaf_methods
      # Named schema constants (the form discovered from application files) are
      # lazy. Anonymous schemas remain eager for backwards compatibility with
      # definition-time diagnostics and existing test/build helpers.
      ensure_compiled! unless name
      @__kumi_syntax_tree__
    end

    def schema_metadata
      ensure_analyzed!
      SchemaMetadata.new(@__kumi_analyzer_result__.state, @__kumi_syntax_tree__)
    end

    def runner
      ensure_compiled!

      build_wrapper({})
    end

    def from(input_data = nil, validate: false, **input_keywords)
      input_data = input_keywords if input_data.nil?
      input_data = input_data.merge(input_keywords) unless input_keywords.empty? || input_data.equal?(input_keywords)
      ensure_compiled!
      build_wrapper(input_data, validate:)
    end

    def validate(input_data)
      ensure_analyzed!
      Kumi::Core::Input::Validator.validate(input_data, input_metadata, access: input_access)
    end

    # The bang denotes raising on violations; the successful return is the
    # documented literal `true`, not a predicate naming accident.
    # rubocop:disable Naming/PredicateMethod
    def validate!(input_data)
      violations = validate(input_data)
      raise Kumi::InputValidationError, violations unless violations.empty?

      true
    end
    # rubocop:enable Naming/PredicateMethod

    def evaluate(input_data, validate: false)
      from(input_data, validate:).to_h
    end

    def compile_artifact(output_dir:, targets: %i[ruby javascript])
      raise Kumi::Core::Errors::ConfigurationError, "no schema defined" unless @__kumi_syntax_tree__

      Kumi::Artifact.build(
        @__kumi_syntax_tree__, output_dir:, targets:,
                               force: Kumi.configuration.force_recompile
      )
    end

    def write_source(file_path, platform: :ruby)
      raise Kumi::Core::Errors::ConfigurationError, "no schema defined" unless @__kumi_syntax_tree__
      raise ArgumentError, "platform must be :ruby or :javascript" unless %i[ruby javascript].include?(platform)

      result = Kumi::Analyzer.analyze!(@__kumi_syntax_tree__, targets: [platform])

      code = case platform
             when :ruby
               result.state[:ruby_codegen_files]&.fetch("codegen.rb", nil)
             when :javascript
               result.state[:javascript_codegen_files]&.fetch("codegen.mjs", nil)
             end

      raise Kumi::Core::Errors::CompilerBug, "compiler did not produce #{platform}_codegen_files" unless code

      FileUtils.mkdir_p(File.dirname(file_path))
      File.write(file_path, code)
      file_path
    end

    private

    def build_wrapper(input_data, validate: false)
      CompiledSchemaWrapper.new(
        @__kumi_compiled_module__, input_data,
        input_metadata:, value_names: public_value_names, validate:, access: input_access
      )
    end

    def input_access
      @__kumi_syntax_tree__.hints.dig(:codegen, :access) || :hash
    end

    def input_metadata
      @__kumi_analyzer_result__.state[:input_metadata] || {}
    end

    def public_value_names
      output_schema = @__kumi_analyzer_result__.state[:output_schema] || {}
      output_schema.select { |_name, spec| spec[:kind] == :value }.keys
    end

    # Install only declarations, never generated helper methods. Delegating
    # through the current module supports a first call to _name on a lazy
    # schema and avoids retaining a module per force-recompile.
    def install_leaf_methods
      unless @kumi_leaves
        @kumi_leaves = Module.new
        extend(@kumi_leaves)
      end
      @kumi_leaves.instance_methods(false).each { |name| @kumi_leaves.remove_method(name) }
      (@__kumi_syntax_tree__.values + @__kumi_syntax_tree__.traits).each do |decl|
        name = :"_#{decl.name}"
        @kumi_leaves.define_method(name) do |input|
          Kumi::Runtime.serialize(__kumi_compiled_module__.public_send(name, input))
        end
      end
    end

    def ensure_analyzed!
      raise Kumi::Core::Errors::ConfigurationError, "no schema defined" unless @__kumi_syntax_tree__
      return ensure_compiled! unless Kumi.configuration.compilation_mode == :jit

      @kumi_compile_lock ||= Mutex.new
      @kumi_compile_lock.synchronize do
        @__kumi_analyzer_result__ ||= Kumi::Analyzer.analyze!(@__kumi_syntax_tree__, targets: [])
      end
    end

    def ensure_compiled!
      raise Kumi::Core::Errors::ConfigurationError, "no schema defined" unless @__kumi_syntax_tree__

      @kumi_compile_lock ||= Mutex.new
      @kumi_compile_lock.synchronize do
        config = Kumi.configuration
        key = [config.compilation_mode, config.cache_path, config.code_version]
        return if @kumi_compiled_for == key && !config.force_recompile

        registry = Kumi::FunctionRegistry.load
        analysis = nil
        case config.compilation_mode
        when :jit
          Kumi::Artifact.build(@__kumi_syntax_tree__, output_dir: config.cache_path, targets: [:ruby],
                                                      registry:, force: config.force_recompile) { |result| analysis = result }
        when :aot
          raise Kumi::Core::Errors::ConfigurationError, "force_recompile is incompatible with AOT mode" if config.force_recompile
        else
          raise Kumi::Core::Errors::ConfigurationError, "invalid Kumi compilation mode: #{config.compilation_mode}"
        end

        Kumi::Artifact.load_verified(@__kumi_syntax_tree__, output_dir: config.cache_path, registry:) do |directory, manifest|
          analysis ||= Kumi::Analyzer::Result.new(state: Kumi::Artifact.state_from_manifest(manifest, inputs: @__kumi_syntax_tree__.inputs))
          @__kumi_compiled_module__ = load_module(directory)
          @__kumi_analyzer_result__ = analysis
          @kumi_compiled_for = key
        end
      end
    end

    def load_module(directory)
      schema_digest = @__kumi_syntax_tree__.digest
      MODULE_LOAD_LOCK.synchronize do
        Kumi::Compiled.send(:remove_const, schema_digest) if Kumi::Compiled.const_defined?(schema_digest, false)
        load File.expand_path("schema.rb", directory)
        Kumi::Compiled.const_get(schema_digest, false)
      end
    end
  end
  # rubocop:enable Metrics/ModuleLength
end
