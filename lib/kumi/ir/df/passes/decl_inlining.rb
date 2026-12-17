# frozen_string_literal: true

require "set"

module Kumi
  module IR
    module DF
      module Passes
        class DeclInlining < Kumi::IR::Passes::Base
          require_relative "../../passes/register_generator"

          InlineResult = Struct.new(:instructions, :result)

          def run(graph:, context: {})
            functions = graph.functions.values.map { |fn| rewrite_function(fn, graph) }
            Kumi::IR::DF::Graph.new(name: graph.name, functions: functions)
          end

          private

          def rewrite_function(fn, graph)
            reg_gen = Kumi::IR::Passes::RegisterGenerator.new(fn)
            new_blocks = fn.blocks.map { |block| rewrite_block(block, graph, reg_gen) }
            Kumi::IR::DF::Function.new(
              name: fn.name,
              parameters: fn.parameters,
              blocks: new_blocks
            )
          end

          def rewrite_block(block, graph, reg_gen)
            replacements = {}
            new_instructions = []
            # A declaration is pure and every function root reads the same
            # input object. Reuse its first inlined result within this root so
            # a dependency DAG stays a DAG instead of becoming an exponential
            # expression tree that CSE only repairs later.
            memo = {}

            block.each do |instr|
              new_inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }

              if instr.opcode == :decl_ref
                ref_name = instr.attributes[:name]&.to_sym
                inlined = inline_declaration(graph, ref_name, reg_gen, Set.new, memo)
                if inlined
                  new_instructions.concat(inlined.instructions)
                  if (result = instr.defs.first)
                    replacements[result] = inlined.result
                  end
                  next
                end
              end

              cloned = Support::InstructionCloner.clone(instr, new_inputs)
              new_instructions << cloned
              if (result = instr.defs.first)
                replacements[result] = cloned.defs.first
              end
            end

            Kumi::IR::Base::Block.new(name: block.name, instructions: new_instructions)
          end

          def inline_declaration(graph, name, reg_gen, stack, memo)
            function = graph.functions[name]
            return nil unless function
            return nil if stack.include?(name)
            return InlineResult.new([], memo.fetch(name)) if memo.key?(name)

            stack = stack.dup
            stack << name

            replacements = {}
            emitted = []

            function.blocks.each do |block|
              block.instructions.each do |instr|
                if instr.opcode == :decl_ref
                  nested_name = instr.attributes[:name]&.to_sym
                  nested = inline_declaration(graph, nested_name, reg_gen, stack, memo)
                  return nil unless nested

                  emitted.concat(nested.instructions)
                  if (result = instr.defs.first)
                    replacements[result] = nested.result
                  end
                  next
                end

                new_inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }
                result = instr.defs.first
                new_result = result ? reg_gen.next : nil
                cloned = Support::InstructionCloner.clone(
                  instr,
                  new_inputs,
                  metadata: instr.metadata,
                  attributes: instr.attributes,
                  result: new_result
                )
                emitted << cloned
                replacements[result] = new_result if result
              end
            end

            last_instr = function.entry_block.terminal_instruction
            final_reg = last_instr && replacements[last_instr.defs.first]
            return nil unless final_reg

            memo[name] = final_reg
            InlineResult.new(emitted, final_reg)
          end
        end
      end
    end
  end
end
