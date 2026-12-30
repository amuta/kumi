# frozen_string_literal: true

RSpec.describe "LoopIR binding" do
  include CompilerFixture

  def bind(root, backend, registry = Kumi::FunctionRegistry.load)
    state = Kumi::Analyzer.analyze!(root, registry:, targets: []).state
    Kumi::Compiler::Binder.new(state[:loop_module], registry).bind(backend)
  end

  let(:ruby) { Kumi::Compiler::Catalog::BUILTINS.first }

  it "binds a conversion introduced in LoopIR and protects nested instructions" do
    root = tree([field(:xs, :array, field(:x, :decimal))], result: ref(:xs, :x))
    program = bind(root, ruby)
    conversion = program.bindings.find { |b| b.use.fn == :"core.to_decimal" }
    expect(conversion.kind).to eq(:native)
    expect(conversion.use.location).to eq(at)
    expect { program.functions.first.entry_block.instructions.clear }.to raise_error(FrozenError)
    expect(program.functions.size).to eq(2)
  end

  it "includes the transitive Ruby decimal division helper" do
    root = tree([field(:x, :decimal)], value: call(:round_decimal, ref(:x), lit(2), lit("half_even")))
    binding = bind(root, ruby).bindings.find { |b| b.use.fn == :"core.round_decimal" }
    expect(binding.dependencies.map(&:fn_id)).to eq(["core.decimal_div"])
  end

  it "validates a required helper body before emission even when an inline exists" do
    root = tree([field(:x, :decimal)], value: call(:round_decimal, ref(:x), lit(2), lit("half_even")))
    division = Kumi::FunctionRegistry.load.function(:decimal_div)
    registry = registry_for([division, { ruby: { inline: "= $0" } }])
    Kumi::Analyzer::TARGET_PASSES.each { |pass| allow(pass).to receive(:new).and_call_original }
    expect { Kumi::Analyzer.analyze!(root, registry:) }.to raise_error(/fixture.kumi:7:4.*missing ruby implementation for core.decimal_div/)
    expect(Kumi::Analyzer::TARGET_PASSES).to all(have_received(:new).exactly(0).times)
  end

  it "selects the backend's own implementation for a decimal conversion" do
    root = tree([field(:xs, :array, field(:x, :decimal))], result: ref(:xs, :x))
    conversion = Kumi::FunctionRegistry.load.function(:to_decimal)
    registry = registry_for([conversion, { demo: { impl: "convert" } }])
    backend = Kumi::Compiler::Backend.new(id: :demo) { raise "unexpected emission" }
    binding = bind(root, backend, registry).bindings.find { |b| b.use.fn == :"core.to_decimal" }
    expect(binding.kind).to eq(:helper)
    expect(binding.kernels.map(&:impl)).to eq(["convert"])
  end

  it "preserves the origin of an optimized tuple fold" do
    root = tree([field(:a, :integer), field(:b, :integer)], total: call(:sum, tuple(ref(:a), ref(:b))))
    program = bind(root, ruby)
    expect(program.bindings.find { |b| b.use.fn == :"core.add" }.use.location).to eq(at(7))
    expect(program.functions.first.to_h.inspect).not_to include("fixture.kumi")
  end

  it "collects both locations when equivalent calls share one joint computation" do
    first = call(:positive, ref(:x))
    second = Kumi::Syntax::CallExpression.new(:positive, [ref(:x)], {}, loc: at(12))
    root = tree([field(:x, :integer)], a: first, b: second)
    registry = registry_for([operation, both("= $0 > 0")])
    program = bind(root, ruby, registry)
    calls = program.bindings.select { |b| b.use.entrypoint == :__kumi_evaluate && b.use.fn == :"demo.positive" }
    expect(calls.map { |b| b.use.origins.map(&:line) }).to eq([[7, 12]])
  end

  it "reports an imported expanded operation at its source before starting either emitter" do
    macro = operation("demo.test", expand: { "fn" => "positive", "args" => ["$1"] })
    registry = registry_for([operation, both("= $0 > 0").merge(demo: { inline: "= $0 > 0" })], [macro, {}])
    child = tree([field(:x, :integer)], answer: call(:test, ref(:x)))
    root = importing(child, :answer, field(:n, :integer), from: :x, as: :result)
    backend = Kumi::Compiler::Backend.new(id: :demo, supports: ->(use) { use.fn != :"demo.positive" }) { raise "emitted" }
    allow(Kumi::Analyzer::TARGET_PASSES.first).to receive(:new).and_call_original
    expect { Kumi::Compiler.new(registry:, backends: [backend]).compile(root, targets: %i[ruby demo]) }
      .to raise_error(Kumi::Errors::UnsupportedFeature, /fixture.kumi:7:4.*demo.positive/)
    expect(Kumi::Analyzer::TARGET_PASSES.first).not_to have_received(:new)
  end
end
