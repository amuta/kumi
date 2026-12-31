# frozen_string_literal: true

module Kumi
  module IR
    module Vec
      module Ops
        class Constant < Node
          opcode :constant

          def initialize(value:, **kwargs)
            super(inputs: [], attributes: { value: value }, **kwargs)
          end
        end

        class LoadInput < Node
          opcode :load_input

          def initialize(key:, chain: [], plan_ref: nil, **kwargs)
            attrs = {
              key: key.to_sym,
              chain: Array(chain).map(&:to_s)
            }
            attrs[:plan_ref] = plan_ref if plan_ref
            super(inputs: [], attributes: attrs, **kwargs)
          end
        end

        class LoadField < Node
          opcode :load_field

          def initialize(object:, field:, plan_ref: nil, **kwargs)
            super(inputs: [object], attributes: { field: field.to_sym, plan_ref: }.compact, **kwargs)
          end
        end

        class Map < Node
          opcode :map

          def initialize(fn:, args:, **kwargs)
            super(inputs: Array(args), attributes: { fn: fn.to_sym }, **kwargs)
          end
        end

        class Select < Node
          opcode :select

          def initialize(cond:, on_true:, on_false:, **kwargs)
            super(inputs: [cond, on_true, on_false], **kwargs)
          end
        end

        class Pull < Node
          opcode :pull

          def initialize(value:, link:, given: [], **kwargs)
            super(inputs: [value, *given], attributes: { link: }, **kwargs)
          end

          def value = inputs.first
          def link = attributes[:link]
          def given = inputs.drop(1)
        end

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

        class Index < Node
          opcode :index
        end

        class Reduce < Node
          opcode :reduce

          def initialize(fn:, arg:, link:, given: [], **kwargs)
            super(
              inputs: [arg, *given],
              attributes: {
                fn: fn.to_sym,
                link:
              },
              **kwargs
            )
          end

          def reducer = attributes[:fn]
          def link = attributes[:link]
          def given = inputs.drop(1)
        end

        class MakeObject < Node
          opcode :make_object

          def initialize(inputs:, keys:, **kwargs)
            attributes = { keys: Array(keys).map(&:to_sym) }
            super(inputs: Array(inputs), attributes:, **kwargs)
          end
        end
      end
    end
  end
end
