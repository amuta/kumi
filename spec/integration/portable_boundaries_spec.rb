# frozen_string_literal: true

require "spec_helper"
require "bigdecimal"

RSpec.describe "portable execution at schema boundaries" do
  include GeneratedJavascript

  def compile(&block)
    Class.new do
      extend Kumi::Schema

      schema(&block)
    end
  end

  def expect_outputs(model, input, expected)
    result = model.from(input, validate: true)
    expect(result.to_h).to eq(expected)
    expect(expected.keys.to_h { |key| [key, result[key]] }).to eq(expected)
    expect(js(model, input)).to eq(expected)
  end

  it "agrees on equality between a safe integer and its float quotient" do
    model = compile do
      input { integer :i }
      value :same, input.i == input.i / 1
      value :different, input.i != input.i / 1
    end
    expect_outputs(model, { i: 1 }, "same" => true, "different" => false)
  end

  it "keeps a reachable decimal boundary in a trait" do
    model = compile do
      input { decimal :x, domain: 0.1..0.5 }
      value :inc, input.x + 0.2
      trait :first, inc <= 0.3
      value :result, select(first, 1, 0)
    end
    expect_outputs(model, { x: "0.1" }, "inc" => "0.3", "result" => 1)
    expect_outputs(model, { x: "0.100000000000000001" }, "inc" => "0.300000000000000001", "result" => 0)
  end

  it "still rejects a strictly impossible decimal inequality" do
    expect do
      compile do
        input { decimal :x, domain: 0.1..0.5 }
        value :inc, input.x + 0.2
        trait :impossible, inc < 0.3
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError, /conjunction `impossible` is impossible/)
  end

  it "discovers a named schema after its application has loaded it" do
    stub_const("ReviewPrice", Module.new)
    Dir.mktmpdir do |dir|
      file = File.join(dir, "review_price.rb")
      File.write(file, <<~CODE)
        module ReviewPrice
          extend Kumi::Schema
          schema do
            input { integer :qty }
            value :total, input.qty * 2
          end
        end
      CODE
      load file
      expect(Kumi::Artifact.syntax_trees_from_path(file).map(&:first)).to include(ReviewPrice)
    end
  end

  it "preserves BigDecimal literals through code generation" do
    model = compile do
      input { decimal :x }
      value :total, input.x + BigDecimal("1.000000000000000001")
      value :amount, BigDecimal("9007199254740993.01")
    end
    expect_outputs(model, { x: "1.5" }, "total" => "2.500000000000000001", "amount" => "9007199254740993.01")
  end

  it "keeps decimal zeros canonical across empty rows, selects and shifts" do
    model = compile do
      input do
        decimal :x
        array(:rows) { array(:items) { decimal :amount } }
      end
      value :totals, fn(:sum, input.rows.items.amount)
      value :positive, select(input.x > 0, input.x, 0)
      value :previous, shift(input.rows.items.amount, 1)
    end
    expect_outputs(model, { x: "-1", rows: [["1", "-1"], []] },
                   "totals" => %w[0 0], "positive" => "0", "previous" => [%w[0 1], []])
  end

  it "returns JSON-safe decimals in the streaming result and target" do
    model = compile do
      codegen streaming: true
      input { array(:xs) { decimal :x } }
      value :doubled, input.xs.x * 2
      value :rows, { amount: doubled }
      value :total, fn(:sum, doubled)
    end
    expression = <<~JS
      (() => {
        const buffer = [];
        const target = { doubled: buffer };
        const doubled = m._doubled_stream(input, target);
        const first = m._rows_stream(input, target)[0];
        const rows = m._rows_stream({ xs: ["2.5"] }, target);
        const total = m._total_stream(input, target);
        return [doubled === buffer, doubled, rows[0] === first, rows, total, target.total];
      })()
    JS
    expect(js(model, { xs: ["1.5"] }, expression)).to eq([true, ["3"], true, [{ "amount" => "5" }], "3", "3"])
  end

  it "allows values inside one-sided integer domains" do
    model = compile do
      input do
        integer :x, domain: (1..)
        integer :y, domain: (..3)
      end
      value :total, input.x + input.y
    end
    input = { x: 5, y: -1 }
    expect(model.validate(input)).to be_empty
    expect(js(model, input, "m.validate(input)")).to be_empty
    invalid = { x: 0, y: 4 }
    violations = model.validate(invalid)
    expect(violations.map(&:code)).to eq(%w[domain domain])
    expect(js(model, invalid, "m.validate(input)")).to eq(JSON.parse(violations.to_json))
  end

  it "supports the joint evaluator with no public values" do
    model = compile do
      input { integer :x }
      trait :active, input.x > 0
    end
    expect_outputs(model, { x: 1 }, {})
  end

  it "keeps tuple-like public names as keys of the joint result" do
    model = compile do
      input { integer :x }
      value :_0, input.x
      value :_1, input.x * 2
    end
    expect_outputs(model, { x: 5 }, "_0" => 5, "_1" => 10)
  end

  it "does not overwrite an existing declaration with the synthetic evaluator" do
    model = compile do
      input { integer :x }
      value :__kumi_evaluate, input.x
      value :plus_two, input.x + 2
    end
    expect_outputs(model, { x: 5 }, "__kumi_evaluate" => 5, "plus_two" => 7)
  end
end
