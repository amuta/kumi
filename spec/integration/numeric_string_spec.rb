# frozen_string_literal: true

require "spec_helper"

RSpec.describe "portable numeric string parsing" do
  include GeneratedJavascript

  let(:schema) do
    Class.new do
      extend Kumi::Schema

      schema do
        input { string :text }
        value :i, fn(:to_integer, input.text)
        value :f, fn(:to_float, input.text)
        value :formatted, fn(:to_string, f)
        value :integer_pass, i >= 10
        value :float_pass, f >= 10.0
      end
    end
  end

  def expect_parsing(strings, floats: {})
    rows = strings.map { |text| { text: } }
    expected = strings.map do |text|
      i = text.to_i
      f = floats.fetch(text) { text.to_f }
      { "i" => i, "f" => f, "formatted" => f.to_s, "integer_pass" => i >= 10, "float_pass" => f >= 10.0 }
    end
    expect(rows.map { |row| schema.evaluate(row, validate: true) }).to eq(expected)
    expect(js(schema, rows, "input.map(row => m.evaluate(row, {validate: true}))")).to eq(expected)
  end

  it "allows single separators between digits in integer, fractional and exponent parts" do
    expect_parsing(%w[1_0 1_2_3 0_1_0 +1_0x -1_2.5 1_0e-1 1e0_1x0 1E+0_2 .1_2e2 9.9_9e1])
  end

  it "uses the same float prefixes even where String#to_f changed in Ruby 3.4" do
    floats = {
      "1.e2" => 100.0, "\t-1_2.E-1x" => -1.2, "1.2.e3" => 1.2, "1.e+" => 1.0,
      "+0xf_f" => 255.0, "-0x.8p+1" => -1.0, " +0X1.8" => 1.5, "+0x1.p3" => 8.0,
      "+0xa.b_cp-1" => 5.3671875, "-0x0_1" => 0.0, "-0x0p2x" => 0.0, "-0x0." => -0.0
    }
    expect_parsing(floats.keys, floats:)
  end

  it "stops at malformed separators and incomplete exponents" do
    expect_parsing(%w[_10 1__0 1___0 +_10 1_.2 1._2 1_e2 1e_2 1e+_2 1e0__2 10_ 1e+ 1_0.0_xyz])
  end

  it "uses ASCII leading whitespace and ignores nonnumeric prefixes" do
    expect_parsing(["", "\t\r\n\f\v 1_0", "1_ 0", "\u00a010", " \u202f10", "\ufeff10", "\u300010", "Infinity", "-Infinity", "NaN"])
  end

  it "keeps integer parsing decimal and recognizes signed hexadecimal float prefixes" do
    expect_parsing(%w[0x1f +0x10 -0Xff +0x1.8p3 +0x10p +0x1p0_2])
  end

  it "preserves signed zero and scales the hexadecimal significand before overflow or underflow" do
    expect_parsing(["-0", "-0x0", "+0x1.8p-1074", "+0x1#{'0' * 300}p-1200"])
  end
end
