# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Passes::LoadDedup do
  let(:department_rows) { Kumi::RowSet.input(:departments) }
  let(:employee_rows) { Kumi::RowSet.input("departments.dept.employees", parent: department_rows) }
  let(:item_rows) { Kumi::RowSet.input(:items) }

  let(:ops) { df_ops }
  let(:float) { ir_types.scalar(:float) }

  it "reuses identical load_input and load_field instructions" do
    block = df_block(
      instructions: [
        ops::LoadInput.new(result: :v1, key: :items, chain: ["price"], plan_ref: "items", rows: item_rows, dtype: float,
                           metadata: { rows: item_rows, dtype: float }),
        ops::LoadInput.new(result: :v2, key: :items, chain: ["price"], plan_ref: "items", rows: item_rows, dtype: float,
                           metadata: { rows: item_rows, dtype: float }),
        ops::LoadField.new(result: :v3, object: :v1, field: :item, plan_ref: "items.item", rows: item_rows, dtype: float,
                           metadata: { rows: item_rows, dtype: float }),
        ops::LoadField.new(result: :v4, object: :v1, field: :item, plan_ref: "items.item", rows: item_rows, dtype: float,
                           metadata: { rows: item_rows, dtype: float }),
        ops::Map.new(result: :v5, fn: :"core.add", args: %i[v3 v4], rows: item_rows, dtype: float,
                     metadata: { rows: item_rows, dtype: float })
      ]
    )
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :foo, blocks: [block])])

    optimized = described_class.new.run(graph:, context: {})
    instrs = optimized.fetch_function(:foo).entry_block.instructions

    expect(instrs.map(&:opcode)).to eq(%i[load_input load_field map])
    expect(instrs.last.inputs).to eq(%i[v3 v3])
  end

  it "does not reuse loads with the same plan_ref but different rows" do
    block = df_block(
      instructions: [
        ops::LoadInput.new(result: :v1, key: :departments, chain: [], plan_ref: "departments", rows: department_rows, dtype: float,
                           metadata: { rows: department_rows, dtype: float }),
        ops::LoadInput.new(result: :v2, key: :departments, chain: [], plan_ref: "departments", rows: employee_rows,
                           dtype: float, metadata: { rows: employee_rows, dtype: float }),
        ops::LoadField.new(result: :v3, object: :v1, field: :dept, plan_ref: "departments.dept", rows: department_rows, dtype: float,
                           metadata: { rows: department_rows, dtype: float }),
        ops::LoadField.new(result: :v4, object: :v2, field: :dept, plan_ref: "departments.dept", rows: employee_rows,
                           dtype: float, metadata: { rows: employee_rows, dtype: float }),
        ops::Map.new(result: :v5, fn: :"core.add", args: %i[v3 v4], rows: employee_rows, dtype: float,
                     metadata: { rows: employee_rows, dtype: float })
      ]
    )
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :foo, blocks: [block])])

    optimized = described_class.new.run(graph:, context: {})
    instrs = optimized.fetch_function(:foo).entry_block.instructions

    expect(instrs.map(&:opcode)).to eq(%i[load_input load_input load_field load_field map])
    expect(instrs.last.inputs).to eq(%i[v3 v4])
  end
end
