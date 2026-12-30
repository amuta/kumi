# frozen_string_literal: true

RSpec.describe "generated kernel calls" do
  include CompilerFixture

  it "allocates distinct names to helpers whose normalized names collide" do
    rows = %w[demo.a_b demo_a.b].map.with_index(1) do |id, n|
      [operation(id, result: "integer"),
       { ruby: { impl: "(x)\n x + #{n}" }, javascript: { impl: "(x) { return x + #{n}; }" } }]
    end
    root = tree([field(:x, :integer)], one: call(:a_b, ref(:x)), two: call(:b, ref(:x)))
    expect(evaluate_both(root, registry_for(*rows), { x: 10 })).to eq([{ "one" => 11, "two" => 12 }] * 2)
  end

  it "parses complete zero-based placeholders and bounds checks them" do
    params = Array.new(11) { |n| { "name" => "arg#{n}" } }
    fn = operation(params:, result: "integer")
    root = tree([], result: call(:positive, *Array.new(11) { |n| lit(n) }))
    expect(evaluate_both(root, registry_for([fn, both("= $10")]), {})).to eq([{ "result" => 10 }] * 2)
    expect { Kumi::Analyzer.analyze!(root, registry: registry_for([fn, both("= $11")])) }.to raise_error(/placeholder/)
  end

  it "rejects an empty Ruby implementation" do
    root = tree([], result: call(:positive, lit(1)))
    registry = registry_for([operation, both("= $0 > 0").merge(ruby: {})])
    expect { Kumi::Analyzer.analyze!(root, registry:) }.to raise_error(/implementation/)
  end
end
