# frozen_string_literal: true

require "spec_helper"
require "json"
require "tmpdir"

RSpec.describe "portable-v1 public execution" do
  let(:schema) do
    Class.new do
      extend Kumi::Schema

      schema do
        input do
          decimal :left
          decimal :right
          integer :count
          array :items do
            hash :item do
              decimal :price
            end
          end
        end

        value :sum, input.left + input.right
        value :rounded, fn(:decimal_div, sum, input.count, 2, :half_even)
        value :prices, input.items.item.price
      end
    end
  end

  let(:input) do
    {
      "left" => "0.1", "right" => "0.2", "count" => 10,
      "items" => [{ "price" => "1.20" }]
    }
  end

  it "jointly evaluates values and recursively serializes exact decimals" do
    expect(schema.evaluate(input)).to eq(
      "sum" => "0.3", "rounded" => "0.03", "prices" => ["1.2"]
    )
    expect(schema.from(input).to_h).to eq(schema.evaluate(input))
    expect(schema.from(input)[:sum]).to eq("0.3")
  end

  it "reports recursive portable violations and distinguishes missing values" do
    violations = schema.validate(
      "left" => "not-decimal", "right" => "0.2",
      "count" => 9_007_199_254_740_992, "items" => [{}]
    )

    expect(violations.map(&:to_h)).to include(
      hash_including(path: ["left"], code: "invalid_decimal"),
      hash_including(path: ["count"], code: "unsafe_integer"),
      hash_including(path: ["items", 0, "price"], code: "missing", actual: "missing")
    )
    expect { schema.evaluate({}, validate: true) }
      .to raise_error(Kumi::InputValidationError)
  end

  it "emits the same evaluate and validation API for JavaScript" do
    Dir.mktmpdir("portable-v1") do |dir|
      module_path = File.join(dir, "schema.mjs")
      runner_path = File.join(dir, "runner.mjs")
      invalid = { "left" => "x", "right" => "0.2", "count" => 1, "items" => [] }
      schema.write_source(module_path, platform: :javascript)
      File.write(runner_path, <<~JS)
        import * as schema from #{module_path.inspect};
        const input = #{JSON.generate(input)};
        process.stdout.write(JSON.stringify({
          profile: schema.evaluate(input),
          violations: schema.validate(#{JSON.generate(invalid)})
        }));
      JS

      output, status = Open3.capture2("node", runner_path)
      expect(status).to be_success
      result = JSON.parse(output)
      expect(result.fetch("profile")).to eq(schema.evaluate(input))
      expect(result.fetch("violations")).to eq(
        schema.validate(invalid).map { |violation| JSON.parse(violation.to_json) }
      )
    end
  end

  it "implements every exact decimal rounding mode, including negative ties" do
    rounding_schema = Class.new do
      extend Kumi::Schema

      schema do
        input { decimal :value }
        value :half_even, fn(:decimal_div, input.value, 8, 2, :half_even)
        value :half_up, fn(:decimal_div, input.value, 8, 2, :half_up)
        value :down, fn(:decimal_div, input.value, 8, 2, :down)
        value :up, fn(:decimal_div, input.value, 8, 2, :up)
        value :floor, fn(:decimal_div, input.value, 8, 2, :floor)
        value :ceiling, fn(:decimal_div, input.value, 8, 2, :ceiling)
      end
    end

    expect(rounding_schema.evaluate({ value: "1" })).to eq(
      "half_even" => "0.12", "half_up" => "0.13", "down" => "0.12",
      "up" => "0.13", "floor" => "0.12", "ceiling" => "0.13"
    )
    expect(rounding_schema.evaluate({ value: "-1" })).to eq(
      "half_even" => "-0.12", "half_up" => "-0.13", "down" => "-0.12",
      "up" => "-0.13", "floor" => "-0.13", "ceiling" => "-0.12"
    )
  end
end
