# frozen_string_literal: true

require "spec_helper"
require "stringio"

RSpec.describe Kumi::Dev::Conformance do
  it "verifies every portable-v1 semantic suite and the public operation inventory" do
    io = StringIO.new

    expect(described_class.verify!(io:)).to be(true), io.string
    expect(io.string).to include("operation inventory (58 public, 2 internal)")
    expect(io.string).to include("✓ operations/scalars")
    expect(io.string).to include("✓ operations/row_sets")
    expect(io.string).to include("✓ validation/structured")
    expect(io.string).to include("✓ diagnostics/derived_unsat")
  end
end
