# frozen_string_literal: true

RSpec.describe Kumi::Compiler do
  include CompilerFixture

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
      regs = {}
      stack = []
      pc = 0
      while pc < tape.size
        op, dest, args, attrs, step = tape[pc]
        a, b = regs.values_at(*args)
        case op
        when "load_input" then regs[dest] = input.fetch(attrs["key"])
        when "load_field" then regs[dest] = a.fetch(attrs["field"])
        when "loop_start"
          if a.empty?
            depth = 1
            until depth.zero?
              pc += 1
              depth += 1 if tape[pc].first == "loop_start"
              depth -= 1 if tape[pc].first == "loop_end"
            end
          else
            stack << [pc, dest, a.drop(1)]
            regs[dest] = a.first
          end
        when "loop_end"
          start, element, rest = stack.last
          if rest.empty?
            stack.pop
          else
            regs[element] = rest.shift
            pc = start
          end
        when "kernel_call"
          raise step unless step == "positive"

          regs[dest] = a > 0
        when "acc_init" then regs[dest] = attrs.fetch("init")
        when "acc_step"
          regs[args.first] = case step
                             when "xor" then a ^ b
                             when "or" then a || b
                             else raise step
                             end
        when "array_init" then regs[dest] = []
        when "array_push" then a << b
        when "make_object" then return attrs["keys"].zip(regs.values_at(*args)).to_h
        else raise op
        end
        pc += 1
      end
    end
  end

  def library(mixed)
    odd = operation("demo.odd", constraint: "boolean", kind: :reduce, reduction_strategy: :identity)
    macro = operation("demo.found", constraint: "boolean",
                      expand: { "fn" => "any", "args" => [{ "fn" => "odd", "args" => ["$1"] }] })
    kernels = []
    { "demo.positive" => ["positive", "= $0 > 0"], "demo.odd" => ["xor", "= $0 != $1"],
      "agg.any" => ["or"] }.each do |fn, (step, template)|
      targets = { tape: step }
      targets.merge!(ruby: template, javascript: template) if mixed && template
      targets.each do |target, inline|
        identity = { "boolean" => false } unless fn == "demo.positive"
        kernels << Kumi::FunctionRegistry::Kernel.new(id: "#{fn}:#{target}", fn_id: fn, target:, inline:, identity:)
      end
    end
    Kumi::FunctionRegistry.compose(functions: [operation, odd, macro], kernels:, builtin_kernels: mixed)
  end

  let(:root) do
    rows = field(:rows, :array, field(:row, :hash, field(:xs, :array, field(:x, :integer))))
    flags = call(:positive, ref(:rows, :row, :xs, :x))
    tree([rows, field(:extra, :integer)], parity: call(:odd, flags), found: call(:found, flags))
  end

  [false, true].each do |mixed|
    it "executes nested and repeated inputs with #{mixed ? 'mixed targets' : 'only external kernels'}" do
      backend = described_class::Backend.new(id: :tape, entrypoints: :joint,
                                             supports: ->(use) { TapeEmitter::OPS.include?(use.opcode) }) { TapeEmitter.new }
      registry = library(mixed)
      compiler = described_class.new(registry:, backends: [backend])
      targets = mixed ? %i[tape javascript ruby] : [:tape]
      state = compiler.compile(root, targets:).state
      files = state.fetch(:generated_files)
      expect(files.keys).to match_array(targets)
      tape = JSON.parse(files.fetch(:tape).fetch("program.json"))
      expect(compiler.compile(root, targets:).state[:generated_files]).to eq(files)
      [[], [[]], [[1], [2, 2], [], [-1, 3]], [[0, 1], [0, 1]]].each do |rows|
        input = { "rows" => rows.map { |xs| { "xs" => xs } }, "extra" => 0 }
        parity = rows.map { |xs| xs.count(&:positive?).odd? }
        expected = { "parity" => parity, "found" => parity.any? }
        expect(TapeEmitter.execute(tape, input)).to eq(expected)
        expect(run_sources(root, state, input)).to eq([expected, expected]) if mixed
      end
    end
  end

  it "rejects malformed backend results and paths" do
    emitter = double(emit: { "bad" => 123 })
    backend = described_class::Backend.new(id: :demo) { emitter }
    compiler = described_class.new(backends: [backend])
    expect { compiler.compile(tree([], x: lit(1)), targets: [:demo]) }.to raise_error(/GeneratedFiles/)
    [{}, { "../x" => "bad" }, { "x" => nil }].each do |files|
      expect { described_class::GeneratedFiles.new(files) }.to raise_error(ArgumentError)
    end
  end
end
