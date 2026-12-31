# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Lower do
  let(:department_rows) { Kumi::RowSet.input(:departments) }
  let(:employee_rows) { Kumi::RowSet.input("departments.dept.employees", parent: department_rows) }
  let(:input_rows) { Kumi::RowSet.input(:rows) }
  let(:column_rows) { Kumi::RowSet.input("rows.col", parent: input_rows) }

  let(:types) { ir_types }

  def build_simple_math_snast
    snast_factory.build do |b|
      x = snast_factory.input_ref(path: %i[x], rows: Kumi::RowSet.one, dtype: types.scalar(:integer))
      y = snast_factory.input_ref(path: %i[y], rows: Kumi::RowSet.one, dtype: types.scalar(:integer))
      body = snast_factory.call(
        fn: :"core.add",
        args: [x, y],
        rows: Kumi::RowSet.one,
        dtype: types.scalar(:integer)
      )
      b.declaration(:sum, rows: Kumi::RowSet.one, dtype: types.scalar(:integer)) { body }
    end
  end

  describe "lowering a scalar map" do
    it "produces DF graph instructions" do
      snast = build_simple_math_snast
      lower = described_class.new(
        snast_module: snast,
        registry: Kumi::FunctionRegistry.load,
        input_table: {}
      )

      graph = lower.call

      fn = graph.fetch_function(:sum)
      instrs = fn.entry_block.instructions

      expect(instrs.map(&:opcode)).to eq(%i[load_input load_input map])

      map = instrs.last
      expect(map.rows).to eq(Kumi::RowSet.one)
      expect(map.inputs.size).to eq(2)
      expect(map.attributes[:fn]).to eq(:"core.add")
      expect(map.metadata[:dtype]).to eq(types.scalar(:integer))
    end
  end

  describe "lowering a reduction with select predicate" do
    it "creates select and reduce instructions" do
      snast = snast_factory.build do |b|
        roles = snast_factory.input_ref(
          path: %i[departments dept employees emp role],
          rows: employee_rows,
          dtype: types.scalar(:string)
        )
        manager = snast_factory.const("manager", dtype: types.scalar(:string))
        cond = snast_factory.call(
          fn: :"core.eq",
          args: [roles, snast_factory.pull(arg: manager, rows: employee_rows)],
          rows: employee_rows,
          dtype: types.scalar(:boolean)
        )
        one = snast_factory.const(1, dtype: types.scalar(:integer))
        zero = snast_factory.const(0, dtype: types.scalar(:integer))
        select = snast_factory.select(
          cond: cond,
          on_true: snast_factory.pull(arg: one, rows: employee_rows),
          on_false: snast_factory.pull(arg: zero, rows: employee_rows),
          rows: employee_rows,
          dtype: types.scalar(:integer)
        )
        reduce = snast_factory.reduce(
          fn: :"agg.sum",
          arg: select,
          link: employee_rows.reduction_path,
          rows: department_rows,
          dtype: types.scalar(:integer)
        )
        b.declaration(:manager_count, rows: department_rows, dtype: types.scalar(:integer)) { reduce }
      end

      lower = described_class.new(snast_module: snast, registry: Kumi::FunctionRegistry.load, input_table: {})
      graph = lower.call

      instrs = graph.fetch_function(:manager_count).entry_block.instructions
      expect(instrs.map(&:opcode)).to include(:select, :reduce)

      select_instr = instrs.find { _1.opcode == :select }
      expect(select_instr.inputs.length).to eq(3)
      expect(select_instr.rows).to eq(employee_rows)

      reduce_instr = instrs.find { _1.opcode == :reduce }
      expect(reduce_instr.attributes[:link]).to eq(employee_rows.reduction_path)
      expect(reduce_instr.rows).to eq(department_rows)
    end
  end

  describe "lowering object assembly with declaration refs" do
    it "emits decl_ref and make_object instructions" do
      snast = snast_factory.build do |b|
        total = snast_factory.const(0, dtype: types.scalar(:integer))
        mgr = snast_factory.const(1, dtype: types.scalar(:integer))
        b.declaration(:total_payroll, rows: department_rows, dtype: types.scalar(:integer)) { total }
        b.declaration(:manager_count, rows: department_rows, dtype: types.scalar(:integer)) { mgr }

        name = snast_factory.input_ref(path: %i[departments dept name], rows: department_rows, dtype: types.scalar(:string))
        hash = snast_factory.hash(
          pairs: [
            snast_factory.pair(key: :name, value: name, rows: department_rows, dtype: types.scalar(:string)),
            snast_factory.pair(key: :total_payroll,
                               value: snast_factory.ref(name: :total_payroll, rows: department_rows, dtype: types.scalar(:integer)), rows: department_rows, dtype: types.scalar(:integer)),
            snast_factory.pair(key: :manager_count,
                               value: snast_factory.ref(name: :manager_count, rows: department_rows, dtype: types.scalar(:integer)), rows: department_rows, dtype: types.scalar(:integer))
          ],
          rows: department_rows,
          dtype: types.scalar(:hash)
        )
        b.declaration(:department_summary, rows: department_rows, dtype: types.scalar(:hash)) { hash }
      end

      lower = described_class.new(snast_module: snast, registry: Kumi::FunctionRegistry.load, input_table: {})
      graph = lower.call

      instrs = graph.fetch_function(:department_summary).entry_block.instructions
      expect(instrs.map(&:opcode)).to include(:decl_ref, :make_object)

      decl_instrs = instrs.select { _1.opcode == :decl_ref }
      expect(decl_instrs.map { _1.attributes[:name] }).to contain_exactly(:total_payroll, :manager_count)

      object_instr = instrs.find { _1.opcode == :make_object }
      expect(object_instr.attributes[:keys]).to eq(%i[name total_payroll manager_count])
      expect(object_instr.inputs.size).to eq(3)
    end
  end

  describe "lowering tuple literals" do
    it "creates array_build instructions" do
      snast = snast_factory.build do |b|
        tuple = snast_factory.tuple(
          args: [
            snast_factory.const(1, dtype: types.scalar(:integer)),
            snast_factory.const(2, dtype: types.scalar(:integer))
          ],
          rows: Kumi::RowSet.one,
          dtype: types.array(types.scalar(:integer))
        )
        b.declaration(:pair, rows: Kumi::RowSet.one, dtype: types.array(types.scalar(:integer))) { tuple }
      end

      lower = described_class.new(snast_module: snast, registry: Kumi::FunctionRegistry.load, input_table: {})
      graph = lower.call

      instrs = graph.fetch_function(:pair).entry_block.instructions
      expect(instrs.map(&:opcode)).to include(:array_build)
    end
  end

  describe "input access plan references" do
    def input_plan(path)
      Kumi::Core::Analyzer::InputPlan.new(
        source_path: path,
        rows: [Kumi::RowSet.one, input_rows, column_rows].fetch(path.size - 1),
        dtype: types.scalar(:integer),
        key_policy: :indifferent,
        missing_policy: :error,
        navigation_steps: path.map { |segment| { kind: :property_access, key: segment.to_s } },
        path_fqn: path.join(".")
      )
    end

    it "attaches plan_ref attributes to load instructions" do
      snast = snast_factory.build do |b|
        value = snast_factory.input_ref(
          path: %i[rows col alive],
          rows: column_rows,
          dtype: types.scalar(:integer)
        )
        b.declaration(:alive_value, rows: column_rows, dtype: types.scalar(:integer)) { value }
      end

      plans = [
        input_plan(%i[rows]),
        input_plan(%i[rows col]),
        input_plan(%i[rows col alive])
      ]

      lower = described_class.new(snast_module: snast, registry: Kumi::FunctionRegistry.load, input_table: plans)
      graph = lower.call

      instrs = graph.fetch_function(:alive_value).entry_block.instructions
      load_input, load_field_col, load_field_alive = instrs.first(3)

      expect(instrs.map(&:rows)).to eq([Kumi::RowSet.one, input_rows, column_rows])
      expect(load_input.attributes[:plan_ref]).to eq("rows")
      expect(load_field_col.attributes[:plan_ref]).to eq("rows.col")
      expect(load_field_alive.attributes[:plan_ref]).to eq("rows.col.alive")
    end

    it "keeps load_input root-only instead of duplicating SNAST key_chain traversal" do
      snast = snast_factory.build do |b|
        value = snast_factory.input_ref(
          path: %i[rows col alive],
          key_chain: %i[rows col alive],
          rows: column_rows,
          dtype: types.scalar(:integer)
        )
        b.declaration(:alive_value, rows: column_rows, dtype: types.scalar(:integer)) { value }
      end

      plans = [
        input_plan(%i[rows]),
        input_plan(%i[rows col]),
        input_plan(%i[rows col alive])
      ]

      graph = described_class.new(snast_module: snast, registry: Kumi::FunctionRegistry.load, input_table: plans).call

      load_input = graph.fetch_function(:alive_value).entry_block.instructions.first
      expect(load_input.opcode).to eq(:load_input)
      expect(load_input.attributes[:key]).to eq(:rows)
      expect(load_input.attributes[:chain]).to eq([])
    end

    it "fails when a non-empty input plan table lacks a referenced path prefix" do
      snast = snast_factory.build do |b|
        value = snast_factory.input_ref(
          path: %i[rows col alive],
          rows: column_rows,
          dtype: types.scalar(:integer)
        )
        b.declaration(:alive_value, rows: column_rows, dtype: types.scalar(:integer)) { value }
      end

      lower = described_class.new(
        snast_module: snast,
        registry: Kumi::FunctionRegistry.load,
        input_table: [input_plan(%i[rows]), input_plan(%i[rows col])]
      )

      expect { lower.call }
        .to raise_error(ArgumentError, /missing input plan for "rows\.col\.alive"/)
    end

    it "fails when the input plan table contains ambiguous plan references" do
      snast = snast_factory.build do |b|
        value = snast_factory.input_ref(
          path: %i[rows],
          rows: input_rows,
          dtype: types.scalar(:integer)
        )
        b.declaration(:rows_value, rows: input_rows, dtype: types.scalar(:integer)) { value }
      end

      expect do
        described_class.new(
          snast_module: snast,
          registry: Kumi::FunctionRegistry.load,
          input_table: [input_plan(%i[rows]), input_plan(%i[rows])]
        )
      end.to raise_error(ArgumentError, /ambiguous input plan for "rows"/)
    end
  end
end
