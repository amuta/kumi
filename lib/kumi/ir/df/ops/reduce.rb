# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Ops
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
      end
    end
  end
end
