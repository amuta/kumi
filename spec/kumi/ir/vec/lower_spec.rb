# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::Vec::Module do
  let(:input_rows) { Kumi::RowSet.input(:row) }
  let(:column_rows) { Kumi::RowSet.input("row.col", parent: input_rows) }

  let(:int_type) { ir_types.scalar(:integer) }

  it "converts DFIR functions into VecIR" do
    graph = Kumi::IR::DF::Graph.new(name: :demo)
    function = Kumi::IR::DF::Function.new(name: :neighbors, blocks: [Kumi::IR::Base::Block.new(name: :entry)])
    graph.add_function(function)
    builder = Kumi::IR::DF::Builder.new(ir_module: graph, function: function)

    alive = builder.load_input(result: :alive, key: :alive, rows: column_rows, dtype: int_type)
    north = builder.shift(result: :north, source: alive, target: input_rows, offset: -1, policy: :zero, rows: column_rows, dtype: int_type,
                          metadata: {})
    sum = builder.map(result: :sum, fn: :"core.add", args: [alive, north], rows: column_rows, dtype: int_type, metadata: {})
    builder.make_object(result: :cell, inputs: [sum], keys: [:value], rows: column_rows, dtype: ir_types.scalar(:hash), metadata: {})

    vec_module = described_class.from_df(graph)
    vec_fn = vec_module.fetch_function(:neighbors)
    opcodes = vec_fn.entry_block.instructions.map(&:opcode)
    expect(opcodes).to eq(%i[load_input shift map make_object])
  end
end
