# frozen_string_literal: true

module Kumi
  class Compiler
    # Both portable targets are required during validation. Each emitter
    # consumes only its own kernels and has its own decimal runtime.
    class PortableBackend < Backend
      DecimalImplementation = Struct.new(:kind, :dependencies, keyword_init: true)
      NATIVE = DecimalImplementation.new(kind: :native, dependencies: [].freeze).freeze
      HELPER = DecimalImplementation.new(kind: :helper, dependencies: [].freeze).freeze
      ROUND = DecimalImplementation.new(kind: :helper, dependencies: %w[core.decimal_div].freeze).freeze

      DECIMAL_MATH = %w[core.abs core.add core.sub core.mul:numeric core.mod core.max core.min core.pow core.clamp].freeze
      DECIMAL_INPUTS = %w[core.div core.eq core.neq core.gt core.gte core.lt core.lte].freeze
      RUBY_HELPERS = %w[core.pow core.round_decimal core.decimal_div].freeze
      CONVERSIONS = %w[core.to_decimal core.round_decimal core.decimal_div].freeze

      def kernel_targets = [id]

      def decimal_implementation(use)
        return unless decimal_operation?(use)

        fn = use.fn.to_s
        if use.opcode == :acc_step && !%w[agg.sum agg.min agg.max].include?(fn)
          raise Core::Errors::UnsupportedFeature, "unsupported decimal reduction #{fn}"
        end
        return NATIVE unless id == :ruby && RUBY_HELPERS.include?(fn)

        fn == "core.round_decimal" ? ROUND : HELPER
      end

      private

      def decimal_operation?(use)
        fn = use.fn.to_s
        return use.result_type.to_s == "decimal" if use.opcode == :acc_step
        return true if CONVERSIONS.include?(fn)
        return id == :javascript || decimal_input?(use) if DECIMAL_INPUTS.include?(fn)
        return decimal_input?(use) if id == :ruby && fn == "core.to_string"

        use.result_type.to_s == "decimal" && DECIMAL_MATH.include?(fn)
      end

      def decimal_input?(use)
        use.argument_types.any? { |type| type.to_s == "decimal" }
      end
    end
  end
end
