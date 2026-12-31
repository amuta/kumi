# frozen_string_literal: true

module Kumi
  class Compiler
    # Share a read-only copy across consumers. Never freeze the caller's AST,
    # registry or the mutable IR exposed by the legacy analysis result.
    class Binder
      Context = Struct.new(:input_contract, :schema_digest, :access, :streaming, keyword_init: true)
      Template = Core::Analyzer::Passes::Codegen::Loop::KernelTemplate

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
        decimal = backend.decimal_implementation(use) if @decimal
        return bind_decimal(backend.id, use, decimal) if decimal

        kernels = backend.kernel_targets.map { |target| kernel(use.fn, target) }
        kinds = kernels.map { |record| implementation(record, use) }.uniq
        binding_for(use, kinds.one? ? kinds.first : :mixed, kernels:)
      end

      def bind_decimal(target, use, decimal)
        dependencies = decimal.dependencies.map { |name| helper(name, target) }
        kernels = decimal.kind == :helper ? [helper(use.fn, target)] : []
        binding_for(use, decimal.kind, decimal: true, kernels:, dependencies:)
      end

      def binding_for(use, kind, decimal: false, kernels: [], dependencies: [])
        Binding.new(use:, kind:, decimal:, kernels: kernels.freeze, dependencies: dependencies.freeze).freeze
      end

      def implementation(record, use)
        unless record.inline.to_s.strip.empty?
          Template.render(record.inline, Array.new(use.argument_types.length, "arg"))
          return :inline
        end

        Template.check_helper!(record)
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
