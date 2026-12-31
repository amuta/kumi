# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Passes
        module Support
          module InstructionCloner
            module_function

            def clone(instr, inputs, attributes: nil, metadata: nil, result: nil)
              metadata ||= instr.metadata || { dtype: instr.dtype, rows: instr.rows }
              attrs = attributes || instr.attributes || {}
              result ||= instr.result
              rows = metadata[:rows] || instr.rows
              dtype = metadata[:dtype] || instr.dtype

              case instr.opcode
              when :load_input
                Ops::LoadInput.new(
                  result: result,
                  key: attrs[:key],
                  chain: attrs[:chain] || [],
                  plan_ref: attrs[:plan_ref],
                  rows:,
                  dtype:,
                  metadata: metadata
                )
              when :load_field
                Ops::LoadField.new(
                  result: result,
                  object: inputs.first,
                  field: attrs[:field],
                  plan_ref: attrs[:plan_ref],
                  rows:,
                  dtype:,
                  metadata: metadata
                )
              when :constant
                Ops::Constant.new(result: result, value: attrs[:value], rows:,
                                  dtype:, metadata: metadata)
              when :decl_ref
                Ops::DeclRef.new(result: result, name: attrs[:name], rows:,
                                 dtype:, metadata: metadata)
              when :map
                Ops::Map.new(result: result, fn: attrs[:fn], args: inputs, rows:,
                             dtype:, metadata: metadata)
              when :select
                Ops::Select.new(
                  result: result,
                  cond: inputs[0],
                  on_true: inputs[1],
                  on_false: inputs[2],
                  rows:,
                  dtype:,
                  metadata: metadata
                )
              when :reduce
                Ops::Reduce.new(result: result, fn: attrs[:fn], arg: inputs.first, given: inputs.drop(1), link: attrs.fetch(:link),
                                rows:, dtype:, metadata: metadata)
              when :fold
                Ops::Fold.new(result: result, fn: attrs[:fn], arg: inputs.first, rows:,
                              dtype:, metadata: metadata)
              when :make_object
                Ops::MakeObject.new(result: result, inputs: inputs, keys: attrs[:keys], rows:,
                                    dtype:, metadata: metadata)
              when :array_build
                Ops::ArrayBuild.new(result: result, elements: inputs, rows:,
                                    dtype:, metadata: metadata)
              when :array_get
                Ops::ArrayGet.new(result: result, array: inputs[0], index: inputs[1], oob: attrs[:oob],
                                  rows:, dtype:, metadata: metadata)
              when :array_len
                Ops::ArrayLen.new(result: result, array: inputs.first, rows:,
                                  dtype:, metadata: metadata)
              when :pull
                Ops::Pull.new(result:, value: inputs.first, given: inputs.drop(1), link: attrs.fetch(:link), rows:, dtype:, metadata:)
              when :index
                Ops::Index.new(result:, rows:, dtype:, metadata:)
              when :shift
                Ops::Shift.new(result:, source: inputs.first, target: attrs.fetch(:target), offset: attrs[:offset],
                               policy: attrs[:policy], rows:, dtype:, metadata:)
              when :import_call
                Ops::ImportCall.new(result: result, fn_name: attrs[:fn_name], source_module: attrs[:source_module], args: inputs,
                                    mapping_keys: attrs[:mapping_keys], bindings: attrs.fetch(:bindings), rows:, dtype:, metadata: metadata)
              else
                # No clone branch for this opcode. Returning `instr` unchanged
                # would silently keep its ORIGINAL inputs/result, so any DF pass
                # that remaps registers (dedup, inlining, CSE) would leave a
                # dangling reference and produce a wrong result with no error.
                # Fail loudly instead — every DF opcode must have a clone branch.
                raise ArgumentError,
                      "InstructionCloner has no clone branch for DF opcode #{instr.opcode.inspect}. " \
                      "Add one here (it must thread `inputs`/`result`/`attrs`), otherwise register " \
                      "remapping in DF passes will silently corrupt references to this instruction."
              end
            end
          end
        end
      end
    end
  end
end
