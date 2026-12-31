# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::Vec::Builder do
  let(:input_rows) { Kumi::RowSet.input(:rows) }
  let(:employee_rows) { Kumi::RowSet.input("rows.employees", parent: input_rows) }

  let(:vec_module) { Kumi::IR::Vec::Module.new(name: :demo) }
  let(:function) do
    Kumi::IR::Base::Function.new(
      name: :compute,
      blocks: [Kumi::IR::Base::Block.new(name: :entry)]
    )
  end
  let(:builder) { described_class.new(ir_module: vec_module, function:) }
  let(:scalar) { ir_types.scalar(:integer) }

  before do
    vec_module.add_function(function)
  end

  it "builds elementwise instructions" do
    a = builder.load_input(result: :a, key: :a, rows: input_rows, dtype: scalar)
    b = builder.load_input(result: :b, key: :b, rows: input_rows, dtype: scalar)
    sum = builder.map(result: :sum, fn: :"core.add", args: [a, b], rows: input_rows, dtype: scalar)

    expect(sum).to eq(:sum)
    opcodes = function.entry_block.instructions.map(&:opcode)
    expect(opcodes).to eq(%i[load_input load_input map])
  end

  it "records reduction metadata" do
    vec = builder.load_input(result: :vals, key: :vals, rows: employee_rows, dtype: scalar)
    builder.reduce(result: :row_sum, fn: :"agg.sum", arg: vec, rows: input_rows, link: employee_rows.reduction_path, dtype: scalar)

    reduce = function.entry_block.instructions.last
    expect(reduce.opcode).to eq(:reduce)
    expect(reduce.attributes[:link]).to eq(employee_rows.reduction_path)
  end
end
