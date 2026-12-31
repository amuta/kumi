# frozen_string_literal: true

module Kumi
  module IR
    module Vec
      class Validator
        ALLOWED_OPS = %i[
          constant
          load_input
          load_field
          map
          select
          pull
          shift
          index
          reduce
          make_object
        ].freeze

        def self.validate!(vec_module)
          new(vec_module).validate!
          vec_module
        end

        def initialize(vec_module)
          @vec_module = vec_module
        end

        def validate!
          vec_module.each_function { |fn| validate_function(fn) }
        end

        private

        attr_reader :vec_module

        def validate_function(function)
          function.blocks.each do |block|
            block.instructions.each { |instr| validate_instruction(instr) }
          end
          validate_no_dangling_uses(function)
        end

        # Every register a function uses must be defined in that same function.
        # A register-rewriting pass (gvn, peephole) can drop a defining
        # instruction while a consumer still points at it; left unchecked the
        # dangling use surfaces far downstream as an opaque LoopIR "cannot read
        # :vNN (nil)". Catch it here, at the producing boundary, naming the
        # offender.
        def validate_no_dangling_uses(function)
          instructions = function.blocks.flat_map(&:instructions)
          defs = {}

          instructions.each do |instr|
            instr.uses.each do |reg|
              next if defs[reg]

              raise ArgumentError,
                    "VecIR #{function.name}: #{instr.result.inspect}=#{instr.opcode} uses #{reg.inspect}, " \
                    "which no instruction defines (dangling register)"
            end
            Base::RowValidation.validate!(instr, defs, "VecIR")
            defs[instr.result] = instr if instr.result
          end
        end

        def validate_instruction(instr)
          raise ArgumentError, "VecIR does not support opcode #{instr.opcode}" unless ALLOWED_OPS.include?(instr.opcode)

          dtype = instr.metadata[:dtype] || instr.dtype
          raise ArgumentError, "VecIR disallows tuple dtype (#{dtype})" if dtype.respond_to?(:element_types) && instr.opcode != :make_object

          return unless instr.opcode == :make_object

          keys = Array(instr.attributes[:keys])
          raise ArgumentError, "VecIR make_object inputs/keys mismatch" unless keys.size == instr.inputs.size
        end
      end
    end
  end
end
