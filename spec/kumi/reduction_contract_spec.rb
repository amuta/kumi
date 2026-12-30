# frozen_string_literal: true

RSpec.describe "reduction contracts" do
  include CompilerFixture

  def compile_reduction(strategy, kernels)
    fn = operation("demo.diff", kind: :reduce, result: "integer", reduction_strategy: strategy)
    root = tree([field(:xs, :array, field(:x, :integer))], result: call(:diff, ref(:xs, :x)))
    Kumi::Analyzer.analyze!(root, registry: registry_for([fn, kernels]))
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

  it "rejects a first-element subtraction without a supported first-step policy before emission" do
    Kumi::Analyzer::TARGET_PASSES.each { |pass| allow(pass).to receive(:new).and_call_original }
    expect { compile_reduction(:first_element, both("-= $1")) }.to raise_error(/first.element/)
    expect(Kumi::Analyzer::TARGET_PASSES).to all(have_received(:new).exactly(0).times)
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
