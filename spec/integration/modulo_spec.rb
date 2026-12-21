# frozen_string_literal: true

require "spec_helper"

RSpec.describe "portable modulo" do
  include GeneratedJavascript

  let(:schema) do
    Class.new do
      extend Kumi::Schema

      schema do
        input do
          integer :x
          integer :y
        end
        value :remainder, input.x % input.y
        value :rendered, fn(:to_string, fn(:div, remainder, 1))
        value :unchanged, remainder == input.x
        value :branch, select(remainder == 0, 1, 0)
      end
    end
  end

  it "preserves the exact residue and downstream decisions across signed safe-integer boundaries" do
    half = 2**52
    limit = (2**53) - 1
    pairs = [[0, 1], [6, 3], [7, 3], [2, limit], [limit, 3], [limit, limit]]
    [half - 1, half, half + 1, half + 2, limit].each do |y|
      (1..4).each { |gap| pairs << [y - gap, y] }
    end
    inputs = pairs.flat_map { |x, y| [x, -x].product([y, -y]) }.uniq.map { |x, y| { x:, y: } }
    results = js(schema, inputs, "input.map(row => m.evaluate(row, {validate: true}))")

    inputs.zip(results).each do |row, result|
      x, y = row.values_at(:x, :y)
      remainder = x - (x.div(y) * y)
      expected = {
        "remainder" => remainder, "rendered" => remainder.to_f.to_s,
        "unchanged" => remainder == x, "branch" => remainder.zero? ? 1 : 0
      }
      expect(schema.evaluate(row, validate: true)).to eq(expected)
      expect(result).to eq(expected), "JS modulo for #{row.inspect} gave #{result.inspect}, expected #{expected.inspect}"
    end
  end

  it "canonicalizes integer zero but retains the sign of a floating-point zero" do
    numbers = Class.new do
      extend Kumi::Schema

      schema do
        input do
          integer :x
          integer :y
          float :a
          float :b
        end
        value :integer_text, fn(:to_string, (input.x % input.y) / 1)
        value :float_text, fn(:to_string, input.a % input.b)
      end
    end
    rows = [-2, 2].product([-1, 1]).map { |x, y| { x:, y:, a: x.to_f, b: y.to_f } }
    answers = js(numbers, rows, "input.map(row => m.evaluate(row, {validate: true}))")
    rows.zip(answers).each do |row, answer|
      x = row.fetch(:x)
      expected = { "integer_text" => "0.0", "float_text" => x.negative? ? "-0.0" : "0.0" }
      expect(numbers.evaluate(row, validate: true)).to eq(expected)
      expect(answer).to eq(expected)
    end
  end
end
