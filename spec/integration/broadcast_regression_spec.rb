# frozen_string_literal: true

require "spec_helper"

RSpec.describe "broadcasts after vector simplification" do
  include GeneratedJavascript

  def expect_outputs(schema, input, expected)
    result = schema.from(input, validate: true)
    expect(result.to_h).to eq(expected)
    expect(expected.keys.to_h { |name| [name, result[name]] }).to eq(expected)

    leaves = "Object.fromEntries(#{expected.keys.to_json}.map(name => [name, m['_' + name](input)]))"
    expect(js(schema, input, "[m.evaluate(input, {validate: true}), #{leaves}]")).to eq([expected, expected])
  end

  it "keeps a zero product at the input shape, including empty arrays" do
    schema = Class.new do
      extend Kumi::Schema

      schema do
        input { array(:items) { integer :x } }
        value :zeroed, input.items.x * 0
      end
    end

    expect_outputs(schema, { items: [1, 3, 4] }, "zeroed" => [0, 0, 0])
    expect_outputs(schema, { items: [] }, "zeroed" => [])
  end

  it "reduces the broadcast over each ragged row" do
    schema = Class.new do
      extend Kumi::Schema

      schema do
        input { array(:rows) { array(:items) { integer :x } } }
        value :zeroed, input.rows.items.x * 0
        value :totals, fn(:sum, zeroed)
        value :counts, fn(:count, zeroed)
      end
    end

    expect_outputs(schema, { rows: [[1, 3], [], [2]] },
                   "zeroed" => [[0, 0], [], [0]], "totals" => [0, 0, 0], "counts" => [2, 0, 1])
  end

  it "can index a broadcast left by folding identical select branches" do
    schema = Class.new do
      extend Kumi::Schema

      schema do
        input { array(:items) { integer :x } }
        value :same, select(input.items.x > 0, 7, 7)
        value :shifted, shift(same, 1)
        value :crossed, cross(same)
      end
    end

    expect_outputs(schema, { items: [-2, 3] }, "same" => [7, 7], "shifted" => [0, 7], "crossed" => [[7, 7], [7, 7]])
  end
end
