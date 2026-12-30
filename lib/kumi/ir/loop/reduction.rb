# frozen_string_literal: true

module Kumi
  module IR
    module Loop
      # An identity starts an empty group and every input reaches the step.
      # Only min/max have null-skipping, idempotent first-element kernels.
      # They return null for an empty group. Join historically declares
      # first_element but both runtimes start it at the empty string.
      class Reduction
        def initialize(registry, requirements)
          @registry = registry
          @requirements = requirements
        end

        def initialization(name, dtype)
          return [nil, true] unless @registry

          function = @registry.function(name)
          strategy = function.id == "agg.join" ? :identity : function.reduction_strategy
          if strategy == :first_element
            raise Core::Errors::UnsupportedFeature, "unsupported first-element reduction #{name}" unless %w[agg.min agg.max].include?(function.id)

            return [nil, true]
          end
          raise Core::Errors::UnsupportedFeature, "unsupported reduction strategy #{strategy} for #{name}" if strategy && strategy != :identity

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
