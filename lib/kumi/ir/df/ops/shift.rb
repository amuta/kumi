# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Ops
        class Shift < Node
          opcode :shift

          POLICIES = %i[wrap clamp zero].freeze

          def initialize(source:, target:, offset:, policy:, **kwargs)
            policy = policy.to_sym
            raise ArgumentError, "invalid policy #{policy}" unless POLICIES.include?(policy)

            super(
              inputs: [source],
              attributes: {
                target:,
                offset: Integer(offset),
                policy: policy
              },
              **kwargs
            )
          end

          def source = inputs.first
          def target = attributes[:target]
          def offset = attributes[:offset]
          def policy = attributes[:policy]
        end
      end
    end
  end
end
