# frozen_string_literal: true

module Kumi
  class Compiler
    OperationUse = Struct.new(:entrypoint, :instruction, :argument_types, keyword_init: true) do
      def fn = instruction.attributes[:fn]
      def opcode = instruction.opcode
      def attributes = instruction.attributes
      def result_type = instruction.dtype
      def origins = instruction.metadata.fetch(:origins, [])
      def location = origins.first
    end

    Binding = Struct.new(:use, :kind, :decimal, :kernels, :dependencies, keyword_init: true)

    class Program
      attr_reader :target, :functions, :bindings, :input_contract, :schema_digest, :access, :streaming

      def initialize(target:, functions:, bindings:, input_contract:, schema_digest:, access:, streaming:)
        @target = target
        @functions = functions.freeze
        @bindings = bindings.freeze
        @input_contract = input_contract
        @schema_digest = schema_digest
        @access = access
        @streaming = streaming
        @by_instruction = bindings.to_h { |b| [b.use.instruction, b] }.freeze
        @kernels = {}
        bindings.each do |binding|
          (binding.kernels + binding.dependencies).each { |k| @kernels[[k.fn_id, k.target]] = k }
        end
        @kernels.freeze
        freeze
      end

      def binding_for(instruction) = @by_instruction.fetch(instruction)

      def kernel_for(fn, target:)
        @kernels.fetch([fn.to_s, target])
      end
    end

    # Share a read-only copy across consumers. Never freeze the caller's AST,
    # registry or the mutable IR exposed by the legacy analysis result.
    class Binder
      Template = Core::Analyzer::Passes::Codegen::Loop::KernelTemplate
      DECIMAL_MATH = %w[core.abs core.add core.sub core.mul:numeric core.mod core.max core.min core.pow core.clamp].freeze
      DECIMAL_INPUTS = %w[core.div core.eq core.neq core.gt core.gte core.lt core.lte].freeze
      CONVERSIONS = %w[core.to_decimal core.round_decimal core.decimal_div].freeze

      def initialize(loop_module, registry, input_contract: {}, schema_digest: nil, access: :hash, streaming: false)
        @registry = registry
        @functions = immutable_copy(loop_module.functions.values)
        @decimal = @functions.any? do |fn|
          fn.blocks.any? { |block| block.instructions.any? { |i| i.dtype.to_s == "decimal" } }
        end
        @context = { input_contract: immutable_copy(input_contract), schema_digest: schema_digest&.dup&.freeze,
                     access:, streaming: }
        @kernels = {}
      end

      def bind(backend)
        functions = backend.entrypoints == :joint ? @functions.select(&:joint_evaluator?) : @functions
        bindings = functions.flat_map do |function|
          types = {}
          function.blocks.flat_map do |block|
            block.instructions.map do |instr|
              arguments = instr.inputs.map { |reg| types[reg] }.freeze
              types[instr.result] = instr.dtype if instr.result
              use = OperationUse.new(entrypoint: function.name, instruction: instr, argument_types: arguments).freeze
              bind_use(backend, use)
            end
          end
        end
        Program.new(target: backend.id, functions:, bindings:, **@context)
      end

      private

      def bind_use(backend, use)
        if backend.supports && !backend.supports.call(use)
          raise Core::Errors::UnsupportedFeature, "unsupported operation #{use.fn || use.opcode}"
        end

        kernels = []
        dependencies = []
        kind = :native
        decimal = false
        if %i[kernel_call acc_step].include?(use.opcode)
          if Catalog::PORTABLE.include?(backend.id) && decimal_native?(backend.id, use)
            decimal = true
            if backend.id == :ruby && %w[core.pow core.round_decimal core.decimal_div].include?(use.fn.to_s)
              kind = :helper
              kernels << helper(use.fn, :ruby)
              dependencies << helper("core.decimal_div", :ruby) if use.fn.to_s == "core.round_decimal"
            end
          else
            targets = Catalog::PORTABLE.include?(backend.id) ? [backend.id] : backend.requirements
            kernels = targets.map { |target| kernel(use.fn, target) }
            kinds = kernels.map { |record| implementation(record, use) }
            kind = kinds.uniq.one? ? kinds.first : :mixed
          end
        end
        Binding.new(use:, kind:, decimal:, kernels: kernels.freeze, dependencies: dependencies.freeze).freeze
      rescue Core::Errors::UnsupportedFeature => e
        prefix = use.location ? "#{use.location}: " : ""
        raise Core::Errors::UnsupportedFeature, "#{prefix}#{backend.id} in #{use.entrypoint}: #{e.message}"
      end

      def decimal_native?(target, use)
        return false unless @decimal

        id = use.fn.to_s
        if use.opcode == :acc_step
          return false unless use.result_type.to_s == "decimal"
          raise Core::Errors::UnsupportedFeature, "unsupported decimal reduction #{id}" unless %w[agg.sum agg.min agg.max].include?(id)

          return true
        end
        return true if CONVERSIONS.include?(id)
        return true if target == :javascript && DECIMAL_INPUTS.include?(id)
        if target == :ruby && (DECIMAL_INPUTS.include?(id) || id == "core.to_string")
          return use.argument_types.any? { |type| type.to_s == "decimal" }
        end

        use.result_type.to_s == "decimal" && DECIMAL_MATH.include?(id)
      end

      def implementation(record, use)
        unless record.inline.to_s.strip.empty?
          Template.render(record.inline, Array.new(use.argument_types.length, "arg"))
          return :inline
        end

        Template.check_helper!(record)
        if use.opcode == :acc_step && Catalog::PORTABLE.include?(record.target)
          raise Core::Errors::UnsupportedFeature, "missing reduction step template for #{record.fn_id}"
        end
        :helper
      end

      def helper(fn, target)
        record = kernel(fn, target)
        Template.check_helper!(record)
        record
      end

      def kernel(fn, target)
        @kernels[[fn, target]] ||= immutable_copy(@registry.kernel_for(fn, target:))
      end

      def immutable_copy(value)
        deep_freeze(Marshal.load(Marshal.dump(value)), {}.compare_by_identity)
      end

      def deep_freeze(value, seen)
        return value if seen.key?(value)

        seen[value] = true
        case value
        when Hash then value.each { |key, item| deep_freeze(key, seen); deep_freeze(item, seen) }
        when Array, Struct, Set then value.each { |item| deep_freeze(item, seen) }
        else value.instance_variables.each { |ivar| deep_freeze(value.instance_variable_get(ivar), seen) }
        end
        value.freeze
      end
    end
  end
end
