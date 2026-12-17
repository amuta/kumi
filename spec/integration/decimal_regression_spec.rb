# frozen_string_literal: true

require "spec_helper"

RSpec.describe "portable decimal operations" do
  include GeneratedJavascript

  def compile(&block)
    Class.new do
      extend Kumi::Schema

      schema(&block)
    end
  end

  def expect_results(schema, input, expected)
    result = schema.from(input, validate: true)
    expect(result.to_h).to eq(expected)
    expect(expected.keys.to_h { |name| [name, result[name]] }).to eq(expected)
    expect(js(schema, input)).to eq(expected)
  end

  it "rounds half to even without a separate decimal_div declaration" do
    schema = compile do
      input { decimal :x }
      value :rounded, fn(:round_decimal, input.x, 1, :half_even)
    end
    expect_results(schema, { x: "1.25" }, "rounded" => "1.2")
    expect_results(schema, { x: "-0.35" }, "rounded" => "-0.4")
  end

  it "seeds decimal min and max from the first price and preserves empty results" do
    schema = compile do
      input { array(:items) { hash(:item) { decimal :price } } }
      value :low, fn(:min, input.items.item.price)
      value :high, fn(:max, input.items.item.price)
    end
    items = [{ price: "1.2" }, { price: "2.3" }, { price: "1.19999999999999999" }]
    expect_results(schema, { items: items }, "low" => "1.19999999999999999", "high" => "2.3")
    expect_results(schema, { items: [] }, "low" => nil, "high" => nil)
  end

  it "skips empty rows in nested decimal reductions" do
    schema = compile do
      input { array(:rows) { array(:items) { decimal :price } } }
      value :low, fn(:min, fn(:min, input.rows.items.price))
      value :high, fn(:max, fn(:max, input.rows.items.price))
    end
    expect_results(schema, { rows: [[], ["2.5"], [], ["1.25"]] }, "low" => "1.25", "high" => "2.5")
  end

  it "returns floats for ordinary division and mean" do
    schema = compile do
      input do
        decimal :x
        array(:items) { decimal :price }
      end
      value :quotient, input.x / 2
      value :average, fn(:mean, input.items.price)
    end
    expect_results(schema, { x: "1.25", items: ["1.2", "2.3"] }, "quotient" => 0.625, "average" => 1.75)
  end

  it "validates its own negative fractional output and stringifies without an exponent" do
    schema = compile do
      input { decimal :x }
      value :difference, input.x - 1
      value :text, fn(:to_string, input.x)
    end
    expect_results(schema, { x: "0.75" }, "difference" => "-0.25", "text" => "0.75")
    expect_results(schema, { x: "-0.25" }, "difference" => "-1.25", "text" => "-0.25")
    expect_results(schema, { x: "1" }, "difference" => "0", "text" => "1")
  end

  it "rejects negative zero, noncanonical strings and unsafe numeric inputs" do
    schema = compile do
      input { array(:items) { decimal :price } }
      value :prices, input.items.price
    end
    input = { items: ["-0", "-0.0", "01", "-0.10", "1.0", 9_007_199_254_740_992, "9007199254740992", "0"] }
    violations = schema.validate(input)
    expect(violations.map(&:path)).to eq((0..5).map { |i| ["items", i] })
    expect(violations.map(&:code).uniq).to eq(["invalid_decimal"])
    expect(js(schema, input, "m.validate(input)")).to eq(JSON.parse(violations.to_json))
    expect { schema.evaluate({ items: [9_007_199_254_740_992] }) }.to raise_error(Kumi::DecimalError, /unsafe integer/)
    nonfinite = [Float::NAN, Float::INFINITY, BigDecimal("NaN"), BigDecimal("-Infinity")]
    expect(schema.validate({ items: nonfinite }).map(&:code)).to eq(["invalid_decimal"] * nonfinite.size)
  end

  it "compares decimal ranges and enums exactly even for unused inputs" do
    schema = compile do
      input do
        decimal :amount, domain: -1..1
        decimal :rate, domain: [0, 1]
        integer :count
      end
      value :n, input.count
    end
    input = { amount: "1.00000000000000001", rate: "0.99999999999999999", count: 1 }
    violations = schema.validate(input)
    expect(violations.map(&:code)).to eq(%w[domain domain])
    expect(js(schema, input, "m.validate(input)")).to eq(JSON.parse(violations.to_json))
    expect_results(schema, { amount: "1", rate: "1", count: 2 }, "n" => 2)
  end

  it "keeps precision in comparisons even when the only result is boolean" do
    schema = compile do
      input { array(:items) { decimal :x } }
      value :above, input.items.x > 4
      value :equal, input.items.x == 4
    end
    expect_results(schema, { items: ["4", "4.00000000000000001"] }, "above" => [false, true], "equal" => [true, false])
  end

  it "keeps domain bounds beyond JS numeric precision" do
    schema = compile do
      input do
        decimal :amount, domain: 0...9_007_199_254_740_993
        decimal :rate, domain: [BigDecimal("0.10000000000000001")]
      end
      value :result, input.amount
    end
    expect_results(schema, { amount: "9007199254740992", rate: "0.10000000000000001" }, "result" => "9007199254740992")
    input = { amount: "9007199254740993", rate: "0.1" }
    violations = schema.validate(input)
    expect(violations.map(&:code)).to eq(%w[domain domain])
    expect(js(schema, input, "m.validate(input)")).to eq(JSON.parse(violations.to_json))
  end

  it "serializes scalar array elements as canonical decimal strings" do
    schema = compile do
      input { array(:items) { decimal :x } }
      value :prices, input.items.x
    end
    expect_results(schema, { items: [4, -0.25, "4.00000000000000001"] }, "prices" => %w[4 -0.25 4.00000000000000001])
  end
end
