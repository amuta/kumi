# frozen_string_literal: true

require "spec_helper"

RSpec.describe "interval analysis of min and max" do
  it "allows a trait to branch on either reduction" do
    schema = Class.new do
      extend Kumi::Schema

      schema do
        input { array(:items) { integer :x } }
        value :low, fn(:min, input.items.x)
        value :high, fn(:max, input.items.x)
        trait :negative, low < 0
        trait :positive, high > 0
        value :sign, select(negative, -1, 1)
        value :spans_zero, select(negative & positive, 1, 0)
      end
    end

    expect(schema.evaluate({ items: [3, -1] })).to include("sign" => -1, "spans_zero" => 1)
    expect(schema.evaluate({ items: [2, 4] })).to include("sign" => 1, "spans_zero" => 0)
  end

  it "still proves impossibility for two-argument scalar min" do
    expect do
      Class.new do
        extend Kumi::Schema

        schema do
          input { integer :x }
          trait :impossible, fn(:"core.min", input.x, 2) > 2
          value :result, select(impossible, 1, 0)
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError, /impossible/)
  end
end
