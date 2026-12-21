# frozen_string_literal: true

require "spec_helper"

RSpec.describe "portable domain validation" do
  include GeneratedJavascript

  def model(domain)
    Class.new do
      extend Kumi::Schema

      schema do
        input do
          array :items do
            hash :item do
              any :status, domain: domain
            end
          end
        end
        value :values, input.items.item.status
      end
    end
  end

  def expect_domain(domain, accepted:, rejected:)
    schema = model(domain)
    items = (accepted + rejected).map { |value| { "status" => value } } + [{}]
    rows = items.map { |item| { "items" => [item] } }
    results = js(schema, rows, <<~JS)
      input.map(row => {
        const errors = m.validate(row);
        try { return [errors, m.evaluate(row, {validate: true}).values]; }
        catch (error) {
          if (!(error instanceof m.KumiInputError)) throw error;
          return [errors, "reject"];
        }
      })
    JS
    rows.each_with_index do |row, index|
      errors = schema.validate(row)
      if index < accepted.length
        expect(errors).to be_empty
        expect(schema.evaluate(row, validate: true).fetch("values")).to eq([accepted[index]])
        expect(results[index]).to eq([[], [accepted[index]]])
      else
        code = index == rows.length - 1 ? "missing" : "domain"
        expect(errors.map(&:to_h)).to match([hash_including(path: ["items", 0, "status"], code:)])
        expect { schema.evaluate(row, validate: true) }.to raise_error(Kumi::InputValidationError)
        expect(results[index]).to eq([JSON.parse(errors.to_json), "reject"])
      end
    end
  end

  it "checks explicit null against an enum even when the declared type is any" do
    expect_domain(%w[paid held], accepted: %w[paid held], rejected: [nil, "other"])
    expect_domain([false, true, nil], accepted: [nil, false, true], rejected: [0, "true"])
    expect_domain(nil, accepted: [nil, false, "paid"], rejected: [])
  end

  it "requires numbers for numeric ranges without coercing strings or booleans" do
    other = [nil, false, true, "0", "2", "off", "", [], [1], {}]
    expect_domain(0..1, accepted: [0, 0.5, 1], rejected: other + [-1, 2])
    expect_domain(0...1, accepted: [0, 0.5], rejected: other + [1])
    expect_domain(2.., accepted: [2, 2.5], rejected: other + [1])
    expect_domain(..1, accepted: [-2, 1], rejected: other + [2])
  end
end
