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
    def initialize(compiled_module, input_data, input_metadata: {}, value_names: [], validate: false)
      @compiled_module = compiled_module
      @input_metadata = input_metadata
      @value_names = value_names.map(&:to_sym).freeze
      assign_input(input_data, validate:)
    end

    def [](declaration_name)
      method_name = "_#{declaration_name}"
      raise KeyError, "Unknown declaration: #{declaration_name}" unless @compiled_module.respond_to?(method_name)

      Kumi::Runtime.serialize(@compiled_module.public_send(method_name, @input))
    end

    def update(new_input, validate: false)
      assign_input(@input.merge(new_input), validate:)
      self
    end

    def from(new_input, validate: false)
      CompiledSchemaWrapper.new(
        @compiled_module, new_input, input_metadata: @input_metadata,
                                     value_names: @value_names, validate:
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
      violations = Kumi::Core::Input::Validator.validate(input_data, @input_metadata) if validate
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

      @kumi_compiled = false
      @__kumi_analyzer_result__ = nil
      @__kumi_compiled_module__ = nil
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
      Kumi::Core::Input::Validator.validate(input_data, input_metadata)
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
        input_metadata:, value_names: public_value_names, validate:
      )
    end

    def input_metadata
      @__kumi_analyzer_result__.state[:input_metadata] || {}
    end

    def public_value_names
      output_schema = @__kumi_analyzer_result__.state[:output_schema] || {}
      output_schema.select { |_name, spec| spec[:kind] == :value }.keys
    end

    def ensure_analyzed!(targets: [])
      raise Kumi::Core::Errors::ConfigurationError, "no schema defined" unless @__kumi_syntax_tree__
      return @__kumi_analyzer_result__ if @__kumi_analyzer_result__

      @__kumi_analyzer_result__ = Kumi::Analyzer.analyze!(@__kumi_syntax_tree__, targets:)
    end

    # Artifact selection, verification, loading, and compatibility method
    # installation form one atomic critical section.
    # rubocop:disable Metrics/CyclomaticComplexity, Metrics/BlockLength
    def ensure_compiled!
      @kumi_compile_lock ||= Mutex.new
      @kumi_compile_lock.synchronize do
        # We check `force_recompile` here to allow for debugging the compiler.
        return if @kumi_compiled && !Kumi.configuration.force_recompile

        registry = Kumi::FunctionRegistry.load
        directory, manifest = case Kumi.configuration.compilation_mode
                              when :jit
                                built = Kumi::Artifact.build(
                                  @__kumi_syntax_tree__, output_dir: Kumi.configuration.cache_path,
                                                         targets: [:ruby], registry:, force: Kumi.configuration.force_recompile
                                ) { |result| @__kumi_analyzer_result__ = result }
                                [File.join(Kumi.configuration.cache_path, built.fetch("artifact_id")), built]
                              when :aot
                                if Kumi.configuration.force_recompile
                                  raise Kumi::Core::Errors::ConfigurationError, "force_recompile is incompatible with AOT mode"
                                end

                                Kumi::Artifact.load_verified(
                                  @__kumi_syntax_tree__, output_dir: Kumi.configuration.cache_path,
                                                         target: :ruby, registry:
                                )
                              else
                                raise Kumi::Core::Errors::ConfigurationError, "invalid Kumi compilation mode: #{Kumi.configuration.compilation_mode}"
                              end

        @__kumi_analyzer_result__ ||= Kumi::Analyzer::Result.new(state: Kumi::Artifact.state_from_manifest(manifest))
        schema_digest = @__kumi_syntax_tree__.digest
        Kumi::Compiled.send(:remove_const, schema_digest) if Kumi::Compiled.const_defined?(schema_digest, false)
        load File.join(directory, "schema.rb")

        # The loaded file defined a module inside Kumi::Compiled. We now include it
        # to mix in the compiled methods (_total_payroll, etc.) and the instance
        # method `__kumi_compiled_module__`.
        @__kumi_compiled_module__ = Kumi::Compiled.const_get(schema_digest)

        # Create a wrapper module with the compiled functions available as instance methods.
        # This allows them to be extended as singleton methods on the schema module.
        # This enables schema imports to work: GoldenSchemas::Tax._tax({amount: 100})
        wrapper = Module.new
        @__kumi_compiled_module__.singleton_methods(false).each do |method_name|
          next if method_name == :evaluate

          wrapper.define_method(method_name, @__kumi_compiled_module__.method(method_name).to_proc)
        end
        extend(wrapper)

        @kumi_compiled = true
      end
    end
    # rubocop:enable Metrics/CyclomaticComplexity, Metrics/BlockLength
  end
  # rubocop:enable Metrics/ModuleLength
end
