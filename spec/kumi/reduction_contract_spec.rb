# frozen_string_literal: true

RSpec.describe "reduction contracts" do
  include CompilerFixture

  def compile_reduction(strategy, kernels)
    fn = operation("demo.diff", kind: :reduce, result: "integer", reduction_strategy: strategy)
    root = tree([field(:xs, :array, field(:x, :integer))], result: call(:diff, ref(:xs, :x)))
    Kumi::Analyzer.analyze!(root, registry: registry_for([fn, kernels]))
  end

  let(:helpers) do
    { ruby: { impl: "(a, b)\n  a - b" }, javascript: { impl: "(a, b) { return a - b; }" } }
  end

  it "preserves false, true, typed zero, empty string and any fallback" do
    r = Kumi::FunctionRegistry.load
    seeds = { any: [:boolean, false], all: [:boolean, true], sum: [:integer, 0], join: [:string, ""], count: [:integer, 0] }
    %i[ruby javascript].each do |target|
      seeds.each do |id, (dtype, expected)|
        expect(r.kernel_identity_for(id, dtype:, target:)).to eql(expected)
      end
    end
  end

  def difference(strategy, kernels)
    fn = operation("demo.diff", kind: :reduce, result: "integer", reduction_strategy: strategy)
    rows = field(:rows, :array, field(:row, :hash, field(:xs, :array, field(:x, :integer))))
    values = call(:diff, ref(:rows, :row, :xs, :x))
    root = tree([rows], values:, total: call(:diff, values))
    input = [[], [8], [], [8, 3], [8, 3, 1], []].map { |xs| { xs: } }
    evaluate_both(root, registry_for([fn, kernels]), rows: input)
  end

  it "seeds subtraction once and skips empty inner groups with either step form" do
    expected = { "values" => [nil, 8, nil, 5, 4, nil], "total" => -1 }
    inline = both("-= $1")
    [inline, helpers, helpers.merge(javascript: { inline: "= $0 === null ? $1 : $0 - $1" })].each do |kernels|
      expect(difference(:first_element, kernels)).to eq([expected, expected])
    end
  end

  it "can omit Ruby min/max inline while keeping the shipped JavaScript templates" do
    builtins = Kumi::FunctionRegistry.load
    records = %i[min max].map do |name|
      [builtins.function(name), { ruby: { impl: builtins.kernel_for(name, target: :ruby).impl } }]
    end
    rows = field(:rows, :array, field(:row, :hash, field(:xs, :array, field(:x, :integer))))
    xs = ref(:rows, :row, :xs, :x)
    root = tree([rows], low: call(:min, call(:min, xs)), high: call(:max, call(:max, xs)))
    input = [[], [-8, -3], [], [-4], []].map { |values| { xs: values } }
    expect(evaluate_both(root, registry_for(*records), rows: input)).to eq([{ "low" => -8, "high" => -3 }] * 2)
  end

  it "passes every item to an identity helper, including the first" do
    kernels = helpers.transform_values { |body| body.merge(identity: { "integer" => 0 }) }
    expected = { "values" => [0, -8, 0, -11, -12, 0], "total" => 31 }
    expect(difference(:identity, kernels)).to eq([expected, expected])
  end

  it "retains false as a first value" do
    fn = operation("demo.left", kind: :reduce, constraint: "boolean", reduction_strategy: :first_element)
    root = tree([field(:xs, :array, field(:x, :boolean))], result: call(:left, ref(:xs, :x)))
    expect(evaluate_both(root, registry_for([fn, both("= $0")]), xs: [false, true])).to eq([{ "result" => false }] * 2)
  end

  it "rejects a missing step even with fold_inline before constructing either emitter" do
    Kumi::Analyzer::TARGET_PASSES.each { |pass| allow(pass).to receive(:new).and_call_original }
    kernels = helpers.merge(javascript: { fold_inline: "= $0.length" })
    expect { compile_reduction(:first_element, kernels) }.to raise_error(/missing javascript implementation/)
    expect(Kumi::Analyzer::TARGET_PASSES).to all(have_received(:new).exactly(0).times)
  end

  it "rejects identities that contradict first-element semantics" do
    kernels = both("-= $1").transform_values { |body| body.merge(identity: { "integer" => 0 }) }
    expect { compile_reduction(:first_element, kernels) }.to raise_error(/identity/)
  end

  it "requires the existing empty string seed even for an external join kernel" do
    registry = registry_for([Kumi::FunctionRegistry.load.function(:join), { demo: { inline: "append" } }])
    reduction = Kumi::IR::Loop::Reduction.new(registry, [:demo])
    expect { reduction.initialization(:join, :string) }.to raise_error(/identity/)
  end

  it "requires an effective, type-correct identity on every required backend" do
    kernels = both("-= $1")
    kernels[:ruby][:identity] = { "integer" => 0 }
    [{ "integer" => 1 }, { "any" => false }, { "string" => "" }, nil].each do |identity|
      kernels[:javascript][:identity] = identity
      expect { compile_reduction(:identity, kernels) }.to raise_error(/identity/)
    end
    kernels[:javascript][:identity] = { "any" => 0 }
    expect { compile_reduction(:identity, kernels) }.not_to raise_error
  end
end
