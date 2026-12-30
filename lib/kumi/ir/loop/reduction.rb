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

        def initialization(fn, dtype)
          return [nil, true] unless @registry

          function = @registry.function(fn)
          strategy = function.id == "agg.join" ? :identity : function.reduction_strategy
          if strategy == :first_element
            unless %w[agg.min agg.max].include?(function.id)
              raise Core::Errors::UnsupportedFeature, "unsupported first-element reduction #{fn}"
            end
            return [nil, true]
          end
          if strategy && strategy != :identity
            raise Core::Errors::UnsupportedFeature, "unsupported reduction strategy #{strategy} for #{fn}"
          end

          seeds = @requirements.map do |target|
            seed = @registry.kernel_identity_for(fn, dtype:, target:)
            unless valid_seed?(dtype.to_s, seed)
              raise Core::Errors::CompilerBug, "invalid identity for #{fn} on #{target} for dtype #{dtype}"
            end
            seed
          end
          unless seeds.any? { |v| !v.nil? } && seeds.all? { |value| value == seeds.first }
            raise Core::Errors::CompilerBug, "inconsistent identity for #{fn} across #{@requirements.join(', ')}"
          end

          [seeds.first, false]
        end

        private

        def valid_seed?(kind, value)
          case kind
          when "integer" then value.is_a?(Integer)
          when "float", "decimal" then value.is_a?(Numeric) && value.finite?
          when "boolean" then value == true || value == false
          when "string" then value.is_a?(String)
          else !value.nil?
          end
        end
      end
    end
  end
end
