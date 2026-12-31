# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Passes::StencilCSE do
  let(:input_rows) { Kumi::RowSet.input(:rows) }
  let(:column_rows) { Kumi::RowSet.input("rows.col", parent: input_rows) }

  let(:ops) { df_ops }
  let(:dtype) { ir_types.scalar(:integer) }

  it "deduplicates repeated shift instructions" do
    instructions = [
      ops::DeclRef.new(result: :v1, name: :a, rows: column_rows, dtype: dtype),
      ops::Shift.new(result: :v2, source: :v1, target: input_rows, offset: 1, policy: :zero, rows: column_rows, dtype: dtype),
      ops::Shift.new(result: :v3, source: :v1, target: input_rows, offset: 1, policy: :zero, rows: column_rows, dtype: dtype),
      ops::Map.new(result: :v4, fn: :"core.add", args: %i[v2 v3], rows: column_rows, dtype: dtype)
    ]

    block = df_block(instructions:)
    fn = df_function(name: :demo, blocks: [block])
    graph = Kumi::IR::DF::Graph.new(name: :demo_program, functions: [fn])

    optimized = described_class.new.run(graph:, context: {})
    instrs = optimized.fetch_function(:demo).entry_block.instructions

    expect(instrs.map(&:opcode)).to eq(%i[decl_ref shift map])
    expect(instrs.last.inputs).to eq(%i[v2 v2])
  end
end
