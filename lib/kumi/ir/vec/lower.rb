# frozen_string_literal: true

require_relative "passes/support/instruction_cloner"

module Kumi
  module IR
    module Vec
      class Lower
        attr_reader :df_module

        def initialize(df_module:)
          @df_module = df_module
        end

        def call
          vec_module = Vec::Module.new(name: df_module.name)
          df_module.each_function do |df_function|
            vec_function = lower_function(df_function)
            vec_module.add_function(vec_function)
          end
          vec_module
        end

        private

        def lower_function(df_function)
          blocks = df_function.blocks.map { |block| lower_block(block) }
          Vec::Function.new(
            name: df_function.name,
            parameters: df_function.parameters,
            blocks: blocks
          )
        end

        # SNAST has already made every projection explicit. Rebuild the
        # corresponding Vec ops with their resolved rows and link paths.
        def lower_block(block)
          instructions = block.instructions.map do |instr|
            Passes::Support::InstructionCloner.clone(instr, instr.inputs)
          end
          Kumi::IR::Base::Block.new(name: block.name, instructions:)
        end
      end
    end
  end
end
