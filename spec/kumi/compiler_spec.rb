# frozen_string_literal: true

RSpec.describe Kumi::Compiler do
  include CompilerFixture

  def library(mixed)
    odd = operation("demo.odd", constraint: "boolean", kind: :reduce, reduction_strategy: :identity)
    macro = operation("demo.found", constraint: "boolean",
                                    expand: { "fn" => "any", "args" => [{ "fn" => "odd", "args" => ["$1"] }] })
    identity = { "boolean" => false }
    kernels = [
      target_kernel("demo.positive", :tape, inline: "positive"),
      target_kernel("demo.odd", :tape, impl: "xor", identity:),
      target_kernel("agg.any", :tape, inline: "or", identity:)
    ]
    if mixed
      kernels << target_kernel("demo.odd", :ruby, impl: "(a, b)\n  a != b", identity:)
      kernels << target_kernel("demo.odd", :javascript, impl: "(a, b) { return a !== b; }", identity:)
      %i[ruby javascript].each { |target| kernels << target_kernel("demo.positive", target, inline: "= $0 > 0") }
    end
    Kumi::FunctionRegistry.compose(functions: [operation, odd, macro], kernels:, builtin_kernels: mixed)
  end

  let(:root) do
    rows = field(:rows, :array, field(:row, :hash, field(:xs, :array, field(:x, :integer))))
    flags = call(:positive, ref(:rows, :row, :xs, :x))
    tree([rows, field(:extra, :integer)], parity: call(:odd, flags), found: call(:found, flags))
  end

  let(:examples) { [[], [[]], [[1], [2, 2], [], [-1, 3]], [[0, 1], [0, 1]]] }

  [false, true].each do |mixed|
    it "executes nested and repeated inputs with #{mixed ? 'mixed targets' : 'only external kernels'}" do
      backend = described_class::Backend.new(id: :tape, entrypoints: :joint,
                                             supports: ->(use) { CompilerFixture::TapeEmitter::OPS.include?(use.opcode) }) { CompilerFixture::TapeEmitter.new }
      registry = library(mixed)
      compiler = described_class.new(registry:, backends: [backend])
      targets = mixed ? %i[tape javascript ruby] : [:tape]
      state = compiler.compile(root, targets:).state
      files = state.fetch(:generated_files)
      expect(files.keys).to match_array(targets)
      tape = JSON.parse(files.fetch(:tape).fetch("program.json"))
      expect(compiler.compile(root, targets:).state[:generated_files]).to eq(files)
      examples.each do |rows|
        input = { "rows" => rows.map { |xs| { "xs" => xs } }, "extra" => 0 }
        parity = rows.map { |xs| xs.count(&:positive?).odd? }
        expected = { "parity" => parity, "found" => parity.any? }
        expect(CompilerFixture::TapeEmitter.execute(tape, input)).to eq(expected)
        expect(run_sources(root, state, input)).to eq([expected, expected]) if mixed
      end
    end
  end

  it "restores checked programs in a fresh process without serializing the backend factory" do
    backend = described_class::Backend.new(id: :tape, entrypoints: :joint) { CompilerFixture::TapeEmitter.new }
    compiler = described_class.new(registry: library(false), backends: [backend])
    state = compiler.compile(root, targets: [:tape]).state
    bytes = Kumi::Core::Analyzer::StateSerde.dump_marshal(state)
    script = <<~RUBY
      state = Kumi::Core::Analyzer::StateSerde.load_marshal(STDIN.binmode.read)
      program = state[:bound_programs].fetch(:tape)
      block = program.functions.first.entry_block
      abort "mutable instructions" unless block.instructions.frozen?
      abort "missing binding" unless program.binding_for(block.instructions.first).frozen?
    RUBY
    _, err, status = Open3.capture3(RbConfig.ruby, "-Ilib", "-rkumi", "-e", script, stdin_data: bytes)
    expect(status).to be_success, err
  end

  it "rejects malformed backend results and paths" do
    emitter = instance_double(CompilerFixture::TapeEmitter, emit: { "bad" => 123 })
    backend = described_class::Backend.new(id: :demo) { emitter }
    compiler = described_class.new(backends: [backend])
    expect { compiler.compile(tree([], x: lit(1)), targets: [:demo]) }.to raise_error(/GeneratedFiles/)
    [{}, { "../x" => "bad" }, { "x" => nil }].each do |files|
      expect { described_class::GeneratedFiles.new(files) }.to raise_error(ArgumentError)
    end
  end
end
