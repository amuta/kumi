# frozen_string_literal: true

module CompilerFixture
  # Deliberately small test target. It emits a JSON instruction stream for
  # the joint evaluator and has no support for general portable-v1 schemas.
  class TapeEmitter
    OPS = %i[load_input load_field loop_start loop_end kernel_call acc_init acc_step array_init array_push make_object].freeze

    def emit(program)
      raise "unexpected entrypoints" unless program.functions.one? && program.functions.first.joint_evaluator?
      raise "lost unused input" unless program.input_contract.key?("extra")
      raise "mutable instructions" unless program.functions.first.entry_block.instructions.frozen?

      tape = program.bindings.map do |binding|
        i = binding.use.instruction
        [i.opcode, i.result, i.inputs, i.attributes, binding.kernels.first&.inline]
      end
      Kumi::Compiler::GeneratedFiles.new("program.json" => JSON.generate(tape))
    end

    def self.execute(tape, input)
      new.run(tape.each, {}, input)
    end

    def run(stream, regs, input)
      loop do
        op, dest, args, attrs, step = stream.next
        left, right = regs.values_at(*args)
        case op
        when "loop_start"
          body = loop_body(stream)
          left.each do |element|
            regs[dest] = element
            run(body.each, regs, input)
          end
        when "acc_step" then regs[args.first] = reduce(step, left, right)
        when "array_push" then left << right
        when "make_object" then return attrs["keys"].zip(regs.values_at(*args)).to_h
        else regs[dest] = evaluate(op, input, left, attrs, step)
        end
      end
    end

    private

    def loop_body(stream)
      body = []
      depth = 1
      loop do
        row = stream.next
        depth += 1 if row.first == "loop_start"
        depth -= 1 if row.first == "loop_end"
        return body if depth.zero?

        body << row
      end
    end

    def evaluate(opcode, input, value, attrs, step)
      case opcode
      when "load_input" then input.fetch(attrs["key"])
      when "load_field" then value.fetch(attrs["field"])
      when "acc_init" then attrs.fetch("init")
      when "array_init" then []
      when "kernel_call"
        raise step unless step == "positive"

        value > 0
      else raise opcode
      end
    end

    def reduce(step, left, right)
      case step
      when "xor" then left ^ right
      when "or" then left || right
      else raise step
      end
    end
  end
end
