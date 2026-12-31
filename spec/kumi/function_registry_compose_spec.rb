# frozen_string_literal: true

RSpec.describe Kumi::FunctionRegistry, ".compose" do
  include CompilerFixture

  def kernel(name = "demo.positive", id: "positive:v1")
    Kumi::FunctionRegistry::Kernel.new(id:, fn_id: name, target: :test, inline: "= $0 > 0")
  end

  it "owns provider records and preserves lazy type queries and Marshal" do
    fn = operation
    provider = Struct.new(:functions, :kernels).new([fn], [kernel])
    r = described_class.compose(provider)
    fn.params[0]["name"] = "other"
    expect(r.function(:positive).param_names).to eq([:x])
    expect(r.function(:positive).dtype_rule.call({}).kind).to eq(:boolean)
    expect { r.function(:positive).aliases << "alias" }.to raise_error(FrozenError)
    expect { r.kernel_for(:positive, target: :test).inline = "" }.to raise_error(FrozenError)
    expect(Marshal.load(Marshal.dump(r)).registry_ref).to eq(r.registry_ref)
  end

  it "preserves the default fingerprint and makes composition order independent" do
    baseline = described_class.compose
    expect(baseline.registry_ref).to eq("sha256:d8df037dee8621d84297bbbd34b5585ca3fce64eb6d2ebac05cd5d07fe5192d1")
    expect(baseline.kernel_for(:select, target: :ruby).id).to eq("select:ruby:v1")
    a = operation
    b = operation("demo.other")
    refs = [a, b].permutation.map { |pair| described_class.compose(functions: pair).registry_ref }
    expect(refs.uniq.size).to eq(1)
    expect(refs).not_to include(baseline.registry_ref)
    expect(described_class.compose(functions: [a, b], kernels: [kernel]).registry_ref).not_to eq(refs.first)
  end

  it "checks IDs, pairs, references, protected operations and synthetic names" do
    [[operation, operation], [operation("core.add")], [operation("core.select")],
     [operation(expand: { "fn" => "missing", "args" => ["$1"] })]].each do |functions|
      expect { described_class.compose(functions:) }.to raise_error(ArgumentError)
    end
    [[kernel("missing")], [kernel, kernel("agg.sum")], [kernel, kernel(id: "other")]].each do |kernels|
      expect { described_class.compose(functions: [operation], kernels:) }.to raise_error(ArgumentError)
    end
  end
end
