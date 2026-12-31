# frozen_string_literal: true

require_relative "passes/support/instruction_cloner"

module Kumi
  module IR
    module DF
      # Substitute the caller's resolved inputs, including the callee's
      # scalar context. Replaying a path keeps left and right distinct even
      # when two parameters are bound to the same input.
      class ImportInliner
        def initialize(bindings:)
          @bindings = bindings
          @context = bindings.fetch(RowSet.one)
          @arguments = bindings.fetch(:input_arguments, {})
        end

        def remap_function(function)
          blocks = function.blocks.map do |block|
            instructions = block.instructions.map { remap_instruction(_1) }
            Base::Block.new(name: block.name, instructions:)
          end
          Function.new(name: function.name, parameters: function.parameters, blocks:)
        end

        private

        def substitute(rows_or_link)
          rows_or_link.remap(one: @context, arguments: @arguments) { |input| @bindings.fetch(input) }
        end

        def remap_instruction(instr)
          metadata = instr.metadata.merge(rows: substitute(instr.rows))
          attributes = instr.attributes.dup
          attributes[:link] = substitute(attributes[:link]) if attributes.key?(:link)
          attributes[:target] = substitute(attributes[:target]) if attributes.key?(:target)
          if attributes.key?(:bindings)
            attributes[:bindings] = attributes[:bindings].transform_values do |value|
              value.is_a?(RowSet) ? substitute(value) : value.transform_values { |expr| expr.substitute(@arguments) }
            end
          end
          inputs = instr.inputs
          if instr.opcode == :pull && !instr.given.empty?
            # Filters and groupings can coincide after binding two formal
            # inputs to one caller input. Re-index their operands by identity.
            domains = instr.link.pull_domains.map { substitute(_1) }.zip(instr.given).to_h
            inputs = [instr.value, *domains.fetch_values(*attributes.fetch(:link).pull_domains)]
          end
          Passes::Support::InstructionCloner.clone(instr, inputs, attributes:, metadata:)
        end
      end
    end
  end
end
