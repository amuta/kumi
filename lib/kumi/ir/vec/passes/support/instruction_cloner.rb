# frozen_string_literal: true

module Kumi
  module IR
    module Vec
      module Passes
        module Support
          module InstructionCloner
            module_function

            def clone(instr, inputs, attributes: nil, metadata: nil, result: nil, rows: nil, dtype: nil)
              metadata ||= instr.metadata || { dtype: instr.dtype, rows: instr.rows }
              attrs = attributes || instr.attributes || {}
              result ||= instr.result
              rows ||= metadata[:rows] || instr.rows
              dtype ||= metadata[:dtype] || instr.dtype

              case instr.opcode
              when :constant
                Ops::Constant.new(result:, value: attrs[:value], rows:, dtype:, metadata:)
              when :load_input
                Ops::LoadInput.new(result:, key: attrs[:key], chain: attrs[:chain] || [], plan_ref: attrs[:plan_ref], rows:, dtype:, metadata:)
              when :load_field
                Ops::LoadField.new(result:, object: inputs.first, field: attrs[:field], plan_ref: attrs[:plan_ref], rows:, dtype:, metadata:)
              when :map
                Ops::Map.new(result:, fn: attrs[:fn], args: inputs, rows:, dtype:, metadata:)
              when :select
                Ops::Select.new(result:, cond: inputs[0], on_true: inputs[1], on_false: inputs[2], rows:, dtype:, metadata:)
              when :pull
                Ops::Pull.new(result:, value: inputs.first, given: inputs.drop(1), link: attrs.fetch(:link), rows:, dtype:, metadata:)
              when :index
                Ops::Index.new(result:, rows:, dtype:, metadata:)
              when :shift
                Ops::Shift.new(result:, source: inputs.first, target: attrs.fetch(:target), offset: attrs[:offset],
                               policy: attrs[:policy], rows:, dtype:, metadata:)
              when :reduce
                Ops::Reduce.new(result:, fn: attrs[:fn], arg: inputs.first, given: inputs.drop(1), link: attrs.fetch(:link), rows:, dtype:, metadata:)
              when :make_object
                Ops::MakeObject.new(result:, inputs: inputs, keys: attrs[:keys], rows:, dtype:, metadata:)
              else
                # No clone branch would silently keep the original inputs/result,
                # corrupting references when a Vec pass remaps registers. Every
                # Vec opcode must have a clone branch — fail loudly if one is missing.
                raise ArgumentError,
                      "InstructionCloner has no clone branch for Vec opcode #{instr.opcode.inspect}. " \
                      "Add one here (it must thread `inputs`/`result`/`attrs`), otherwise register " \
                      "remapping in Vec passes will silently corrupt references to this instruction."
              end
            end
          end
        end
      end
    end
  end
end
