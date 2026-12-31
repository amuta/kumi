# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Graph do
  let(:department_rows) { Kumi::RowSet.input(:departments) }
  let(:employee_rows) { Kumi::RowSet.input("departments.dept.employees", parent: department_rows) }

  describe ".from_snast" do
    it "wraps a SNAST module produced by the factory" do
      snast = build_snast_module(:manager_count, rows: department_rows, dtype: :integer) do
        salaries = ir_types.array(ir_types.scalar(:integer))
        snast_factory.input_ref(
          path: %i[departments employees salary],
          rows: employee_rows,
          dtype: salaries
        )
      end

      graph, fn = df_graph_with_function(snast, name: :manager_count)
      expect(graph).to be_a(described_class)
      expect(graph.name).to eq(:anonymous)

      builder = df_builder(graph:, function: fn)
      rows = snast.decls[:manager_count].meta[:stamp][:rows]
      builder.map(result: :t1, fn: :identity, args: [], rows:, dtype: ir_types.scalar(:integer))

      instr = fn.entry_block.instructions.last
      expect(instr.opcode).to eq(:map)
      expect(instr.rows).to eq(department_rows)
      expect(instr.attributes[:fn]).to eq(:identity)
    end
  end
end
