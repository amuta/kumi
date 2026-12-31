# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Passes
        class TupleFoldCanonicalization < Kumi::IR::Passes::Base
          def run(graph:, context: {})
            registry = context[:registry]
            functions = graph.functions.values.map { rewrite_function(_1, registry) }
            Kumi::IR::DF::Graph.new(name: graph.name, functions:)
          end

          private

          def rewrite_function(function, registry)
            reg_gen = RegGenerator.new(function)
            new_blocks = function.blocks.map { rewrite_block(_1, reg_gen, registry) }
            Kumi::IR::DF::Function.new(
              name: function.name,
              parameters: function.parameters,
              blocks: new_blocks
            )
          end

          def rewrite_block(block, reg_gen, registry)
            usage = usage_counts(block)
            replacements = {}
            array_defs = {}
            value_info = {}
            new_instructions = []

            block.each do |instr|
              new_inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }

              case instr.opcode
              when :array_build
                cloned = Support::InstructionCloner.clone(instr, new_inputs)
                new_instructions << cloned
                if (result = cloned.defs.first)
                  stamp = cloned.stamp
                  value_info[result] = { dtype: stamp[:dtype], rows: stamp[:rows] }
                end
                array_defs[cloned.defs.first] = {
                  elements: new_inputs.dup,
                  rows: cloned.rows,
                  element_dtype: element_dtype_for(new_inputs, value_info, cloned.dtype),
                  emitted_index: new_instructions.length - 1,
                  exclusive: usage.fetch(cloned.defs.first, 0) == 1
                }
              when :fold
                combiner = tuple_fold_combiner_for(instr.attributes[:fn]&.to_sym, registry)
                rewritten = rewrite_fold(instr, combiner, new_inputs, array_defs, value_info, new_instructions) do
                  reg_gen.next(prefix: :acc)
                end
                if rewritten
                  replacements[instr.defs.first] = rewritten
                  next
                end

                cloned = Support::InstructionCloner.clone(instr, new_inputs)
                new_instructions << cloned
                if (result = cloned.defs.first)
                  stamp = cloned.stamp
                  value_info[result] = { dtype: stamp[:dtype], rows: stamp[:rows] }
                end
              else
                cloned = Support::InstructionCloner.clone(instr, new_inputs)
                new_instructions << cloned
                if (result = cloned.defs.first)
                  stamp = cloned.stamp
                  value_info[result] = { dtype: stamp[:dtype], rows: stamp[:rows] }
                end
              end
            end

            filtered = new_instructions.compact
            Kumi::IR::Base::Block.new(name: block.name, instructions: filtered)
          end

          def rewrite_fold(instr, combiner, inputs, array_defs, value_info, new_instructions)
            return nil unless combiner

            source = inputs.first
            array_info = array_defs[source]
            return nil unless array_info

            elements = array_info[:elements]
            return nil if elements.empty?

            rows = array_info[:rows] || instr.rows
            element_dtype = array_info[:element_dtype] || scalar_from_tuple(instr.dtype)
            return nil unless element_dtype

            new_instructions[array_info[:emitted_index]] = nil if array_info[:exclusive]
            acc = elements.first

            elements.drop(1).each do |elem|
              temp = yield
              new_instr = Kumi::IR::DF::Ops::Map.new(
                result: temp,
                fn: combiner,
                args: [acc, elem],
                rows: rows,
                dtype: element_dtype,
                metadata: instr.metadata.slice(:origins).merge(dtype: element_dtype, rows: rows)
              )
              new_instructions << new_instr
              value_info[temp] = { dtype: element_dtype, rows: rows }
              acc = temp
            end

            if array_info[:exclusive]
              array_defs.delete(source)
              value_info.delete(source)
            end
            acc
          end

          def element_dtype_for(elements, value_info, fallback)
            elements.each do |reg|
              info = value_info[reg]
              return info[:dtype] if info && info[:dtype]
            end
            scalar_from_tuple(fallback)
          end

          def scalar_from_tuple(dtype)
            return nil unless dtype.respond_to?(:element_types)

            dtype.element_types.first
          end

          def usage_counts(block)
            counts = Hash.new(0)
            block.each do |instr|
              instr.uses.each do |input|
                counts[input] += 1
              end
            end
            counts
          end

          def tuple_fold_combiner_for(fn, registry)
            return nil unless fn && registry

            function = begin
              registry.function(fn.to_s)
            rescue StandardError
              nil
            end
            return nil unless function

            options = function.respond_to?(:options) ? function.options : nil
            return nil unless options

            combiner = options[:tuple_fold_combiner] || options["tuple_fold_combiner"]
            return nil unless combiner

            (combiner.is_a?(String) ? combiner.to_sym : combiner)
          end

          class RegGenerator
            def initialize(function)
              @counters = Hash.new(-1)
              @counters[:v] = extract_highest(function)
            end

            def next(prefix: :v)
              key = prefix.to_sym
              @counters[key] += 1
              :"#{key}#{@counters[key]}"
            end

            private

            def extract_highest(function)
              regs = function.blocks.flat_map(&:instructions).map(&:result).compact
              nums = regs.filter_map do |reg|
                match = reg.to_s.match(/^v(\d+)$/)
                match && match[1].to_i
              end
              nums.max || 0
            end
          end
        end
      end
    end
  end
end
