# frozen_string_literal: true

module Kumi
  module IR
    module Vec
      module Passes
        class Gvn < Kumi::IR::Passes::Base
          require_relative "support/instruction_cloner"

          def run(graph:, context: {})
            new_functions = graph.functions.values.map { reuse_values(_1) }
            Kumi::IR::Vec::Module.new(name: graph.name, functions: new_functions)
          end

          private

          def reuse_values(function)
            replacements = {}
            new_blocks = function.blocks.map do |block|
              # The function's result is the LAST result-bearing instruction.
              # Deduplicating it away (pointing at the earlier equal value) would
              # leave an earlier instruction as the terminal and change the
              # result, so the terminal is never dropped — it keeps its register.
              terminal = block.terminal_instruction
              table = {}
              new_instrs = []
              block.instructions.each do |instr|
                inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }
                signature = build_signature(instr, inputs)

                if signature && table.key?(signature) && !instr.equal?(terminal)
                  index = table[signature]
                  original = new_instrs[index]
                  replacements[instr.result] = original.result
                  origins = Array(original.metadata[:origins]) | Array(instr.metadata[:origins])
                  unless origins.empty?
                    metadata = original.metadata.merge(origins: origins.freeze)
                    new_instrs[index] = Support::InstructionCloner.clone(original, original.inputs, metadata:)
                  end
                  next
                end

                cloned = Support::InstructionCloner.clone(
                  instr,
                  inputs,
                  attributes: instr.attributes,
                  metadata: instr.metadata,
                  result: instr.result,
                  axes: instr.axes,
                  dtype: instr.dtype
                )
                table[signature] = new_instrs.size if signature
                new_instrs << cloned
              end

              Kumi::IR::Base::Block.new(name: block.name, instructions: new_instrs)
            end

            Kumi::IR::Base::Function.new(
              name: function.name,
              parameters: function.parameters,
              blocks: new_blocks
            )
          end

          def build_signature(instr, inputs)
            return nil unless instr.result
            return nil if instr.opcode == :load_input

            instr.value_signature(inputs: inputs, include_axes: true, include_dtype: true)
          end
        end
      end
    end
  end
end
