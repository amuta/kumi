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

    # Share a read-only copy across consumers. Never freeze the caller's AST,
    # registry or the mutable IR exposed by the legacy analysis result.
    class Binder
      Context = Struct.new(:input_contract, :schema_digest, :access, :streaming, keyword_init: true)
      Template = Core::Analyzer::Passes::Codegen::Loop::KernelTemplate
      DECIMAL_MATH = %w[core.abs core.add core.sub core.mul:numeric core.mod core.max core.min core.pow core.clamp].freeze
      DECIMAL_INPUTS = %w[core.div core.eq core.neq core.gt core.gte core.lt core.lte].freeze
      RUBY_HELPERS = %w[core.pow core.round_decimal core.decimal_div].freeze
      CONVERSIONS = %w[core.to_decimal core.round_decimal core.decimal_div].freeze

      def initialize(loop_module, registry, input_contract: {}, schema_digest: nil, access: :hash, streaming: false)
        @registry = registry
        @functions = immutable_copy(loop_module.functions.values)
        @decimal = @functions.any? do |fn|
          fn.blocks.any? { |block| block.instructions.any? { |i| i.dtype.to_s == "decimal" } }
        end
        @context = immutable_copy(Context.new(input_contract:, schema_digest:, access:, streaming:))
        @kernels = {}
      end

      def bind(backend)
        functions = backend.entrypoints == :joint ? @functions.select(&:joint_evaluator?) : @functions
        bindings = functions.flat_map { |function| bind_function(backend, function) }
        Program.new(target: backend.id, functions:, bindings:, context: @context)
      end

      private

      def bind_function(backend, function)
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

      def bind_use(backend, use)
        raise Core::Errors::UnsupportedFeature, "unsupported operation #{use.fn || use.opcode}" if backend.supports && !backend.supports.call(use)
        return binding_for(use, :native) unless %i[kernel_call acc_step].include?(use.opcode)

        bind_call(backend, use)
      rescue Core::Errors::UnsupportedFeature => e
        prefix = use.location ? "#{use.location}: " : ""
        raise Core::Errors::UnsupportedFeature, "#{prefix}#{backend.id} in #{use.entrypoint}: #{e.message}"
      end

      def bind_call(backend, use)
        portable = Catalog::PORTABLE.include?(backend.id)
        return decimal_binding(backend.id, use) if portable && decimal_native?(backend.id, use)

        targets = portable ? [backend.id] : backend.requirements
        kernels = targets.map { |target| kernel(use.fn, target) }
        kinds = kernels.map { |record| implementation(record, use) }.uniq
        binding_for(use, kinds.one? ? kinds.first : :mixed, kernels:)
      end

      def binding_for(use, kind, decimal: false, kernels: [], dependencies: [])
        Binding.new(use:, kind:, decimal:, kernels: kernels.freeze, dependencies: dependencies.freeze).freeze
      end

      def decimal_binding(target, use)
        if use.opcode == :acc_step && !%w[agg.sum agg.min agg.max].include?(use.fn.to_s)
          raise Core::Errors::UnsupportedFeature, "unsupported decimal reduction #{use.fn}"
        end
        return binding_for(use, :native, decimal: true) unless target == :ruby && RUBY_HELPERS.include?(use.fn.to_s)

        dependencies = use.fn.to_s == "core.round_decimal" ? [helper("core.decimal_div", :ruby)] : []
        binding_for(use, :helper, decimal: true, kernels: [helper(use.fn, :ruby)], dependencies:)
      end

      def decimal_native?(target, use)
        return false unless @decimal

        id = use.fn.to_s
        return use.result_type.to_s == "decimal" if use.opcode == :acc_step
        return true if CONVERSIONS.include?(id)
        return target == :javascript || decimal_input?(use) if DECIMAL_INPUTS.include?(id)
        return decimal_input?(use) if target == :ruby && id == "core.to_string"

        use.result_type.to_s == "decimal" && DECIMAL_MATH.include?(id)
      end

      def decimal_input?(use)
        use.argument_types.any? { |type| type.to_s == "decimal" }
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

      def helper(name, target)
        record = kernel(name, target)
        Template.check_helper!(record)
        record
      end

      def kernel(name, target)
        @kernels[[name, target]] ||= immutable_copy(@registry.kernel_for(name, target:))
      end

      def immutable_copy(value)
        Marshal.load(Marshal.dump(value), freeze: true)
      end
    end
  end
end
