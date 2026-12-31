# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Passes
        class CSE < Kumi::IR::Passes::Base
          def run(graph:, context: {})
            functions = graph.functions.values.map { |fn| rewrite_function(fn) }
            Kumi::IR::DF::Graph.new(name: graph.name, functions: functions)
          end

          private

          def rewrite_function(fn)
            new_blocks = fn.blocks.map { |block| rewrite_block(block) }
            Kumi::IR::DF::Function.new(
              name: fn.name,
              parameters: fn.parameters,
              blocks: new_blocks
            )
          end

          def rewrite_block(block)
            replacements = {}
            memo = {}
            new_instructions = []

            # The function's result is the LAST result-bearing instruction, so
            # deduplicating it away would change which value the function
            # returns. Per-output functions make the terminal a structurally
            # unique root today, but the guard keeps the invariant explicit.
            terminal = block.terminal_instruction

            block.each do |instr|
              new_inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }

              if instr.opcode == :pull && instr.link.identity? && instr.given.empty? && !instr.equal?(terminal)
                replacements[instr.result] = new_inputs.first
                next
              end

              signature = instr.value_signature(inputs: new_inputs, include_rows: true, include_dtype: true)

              if signature && memo.key?(signature) && !instr.equal?(terminal)
                index = memo[signature]
                original = new_instructions[index]
                replacements[instr.result] = original.result
                origins = Array(original.metadata[:origins]) | Array(instr.metadata[:origins])
                unless origins.empty?
                  metadata = original.metadata.merge(origins: origins.freeze)
                  new_instructions[index] = Support::InstructionCloner.clone(original, original.inputs, metadata:)
                end
                next
              end

              cloned = Support::InstructionCloner.clone(instr, new_inputs)
              memo[signature] = new_instructions.size if signature && cloned.result
              new_instructions << cloned
            end

            Kumi::IR::Base::Block.new(name: block.name, instructions: new_instructions)
          end
        end
      end
    end
  end
end
