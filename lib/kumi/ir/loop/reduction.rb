# frozen_string_literal: true

module Kumi
  module IR
    module Loop
      # An identity starts an empty group and every input reaches the step.
      # Without an identity the first non-null item seeds the accumulator.
      class Reduction
        def initialize(registry, requirements)
          @registry = registry
          @requirements = requirements
        end

        def initialization(name, dtype)
          return [nil, true] unless @registry

          strategy = @registry.function(name).effective_reduction_strategy
          if strategy == :first_element
            @requirements.each do |target|
              next unless @registry.kernel_for(name, target:).identity

              raise Core::Errors::CompilerBug, "unexpected identity for first-element reduction #{name} on #{target}"
            end
            return [nil, true]
          end
          raise Core::Errors::UnsupportedFeature, "unsupported reduction strategy #{strategy} for #{name}" unless strategy == :identity

          seeds = @requirements.map do |target|
            seed = @registry.kernel_identity_for(name, dtype:, target:)
            raise Core::Errors::CompilerBug, "invalid identity for #{name} on #{target} for dtype #{dtype}" unless valid_seed?(dtype.to_s, seed)

            seed
          end
          if seeds.empty? || !seeds.all?(seeds.first)
            raise Core::Errors::CompilerBug, "inconsistent identity for #{name} across #{@requirements.join(', ')}"
          end

          [seeds.first, false]
        end

        private

        def valid_seed?(kind, value)
          case kind
          when "integer" then value.is_a?(Integer)
          when "float", "decimal" then value.is_a?(Numeric) && value.finite?
          when "boolean" then [true, false].include?(value)
          when "string" then value.is_a?(String)
          else !value.nil?
          end
        end
      end
    end
  end
end
