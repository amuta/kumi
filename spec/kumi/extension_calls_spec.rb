# frozen_string_literal: true

RSpec.describe "extension calls" do
  include CompilerFixture

  def analyze(fn, *args, **opts)
    root = tree([field(:x, :integer)], result: call(:positive, *args, **opts))
    Kumi::Analyzer.analyze!(root, registry: registry_for([fn, both("= $0 > 0")]), targets: [])
  end

  def located(pattern, &block)
    expect(&block).to raise_error(Kumi::Errors::TypeError) do |e|
      expect(e.message.scan("fixture.kumi:7:4").length).to eq(1)
      expect(e.message).to match(pattern)
    end
  end

  it "rejects typos and tied overloads in either order" do
    expect { registry_for([operation(constraint: "integeer"), {}]) }.to raise_error(/integeer/)
    a = operation("demo.a", name: "test_op", constraint: "numeric")
    b = operation("demo.b", name: "test_op")
    [a, b].permutation.each do |x, y|
      expect { registry_for([x, {}], [y, {}]) }.to raise_error(/ambiguous.*demo.a.*demo.b/)
    end
  end

  it "uses the resolved kind regardless of alias order" do
    a = operation("demo.a", name: "test_op")
    b = operation("demo.b", name: "test_op", constraint: "string", kind: :reduce)
    root = tree([field(:x, :integer)], result: call(:test_op, ref(:x)))
    [a, b].permutation.each do |x, y|
      registry = registry_for([x, both("= $0 > 0")], [y, both("= $0 > 0")])
      state = Kumi::Analyzer.analyze!(root, registry:, targets: []).state
      expect(state[:snast_module].decls[:result].body.fn).to eq(:"demo.a")
    end
  end

  it "checks macro arity, constraints and one-based placeholders" do
    fn = operation(expand: { "fn" => "to_string", "args" => ["$1"] })
    located(/expects 1/) { analyze(fn) }
    located(/expects 1/) { analyze(fn, lit(1), lit(2)) }
    located(/expected integer/) { analyze(fn, lit("abc")) }
    %w[$0 $2 $1x].each do |bad|
      fn.expand = { "fn" => "to_string", "args" => [bad] }
      expect { analyze(fn, lit(1)) }.to raise_error(/placeholder/)
    end
  end

  it "does not fold an invalid tuple argument" do
    fn = operation(constraint: "string", folding_class_method: "length")
    located(/expected string/) { analyze(fn, tuple(lit(1), lit(2))) }
  end

  it "requires explicit arguments for semantic parameters" do
    located(/options/) { analyze(operation, ref(:x), flag: true) }
  end
end
