# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Ops
        class Pull < Node
          opcode :pull

          def initialize(value:, link:, given: [], **kwargs)
            super(inputs: [value, *given], attributes: { link: }, **kwargs)
          end

          def value = inputs.first
          def link = attributes[:link]
          def given = inputs.drop(1)
        end
      end
    end
  end
end
