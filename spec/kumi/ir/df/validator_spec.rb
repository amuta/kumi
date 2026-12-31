# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Validator do
  let(:item_rows) { Kumi::RowSet.input(:items) }
  let(:input_rows) { Kumi::RowSet.input(:rows) }

  let(:int_type) { ir_types.scalar(:integer) }

  def graph_with(*instructions)
    block = df_block(instructions:)
    fn = df_function(name: :demo, blocks: [block])
    Kumi::IR::DF::Graph.new(name: :demo, functions: [fn])
  end

  it "rejects load_input instructions that mix plan_ref and traversal chain" do
    graph = graph_with(
      df_ops::LoadInput.new(
        result: :v1,
        key: :rows,
        chain: ["rows"],
        plan_ref: "rows",
        rows: Kumi::RowSet.one,
        dtype: int_type,
        metadata: { rows: Kumi::RowSet.one, dtype: int_type }
      )
    )

    expect { described_class.validate!(graph) }
      .to raise_error(ArgumentError, /load_input with plan_ref must be root-only/)
  end

  it "accepts root-only load_input instructions with plan_ref" do
    graph = graph_with(
      df_ops::LoadInput.new(
        result: :v1,
        key: :rows,
        chain: [],
        plan_ref: "rows",
        rows: Kumi::RowSet.one,
        dtype: int_type,
        metadata: { rows: Kumi::RowSet.one, dtype: int_type }
      )
    )

    expect(described_class.validate!(graph)).to eq(graph)
  end

  it "accepts fold instructions only when pre-canonical fold is allowed" do
    tuple_type = ir_types.tuple([int_type, int_type])
    graph = graph_with(
      df_ops::Constant.new(result: :v1, value: 1, rows: Kumi::RowSet.one, dtype: int_type, metadata: { rows: Kumi::RowSet.one, dtype: int_type }),
      df_ops::Constant.new(result: :v2, value: 2, rows: Kumi::RowSet.one, dtype: int_type, metadata: { rows: Kumi::RowSet.one, dtype: int_type }),
      df_ops::ArrayBuild.new(result: :tuple, elements: %i[v1 v2], rows: Kumi::RowSet.one, dtype: tuple_type,
                             metadata: { rows: Kumi::RowSet.one, dtype: tuple_type }),
      df_ops::Fold.new(result: :sum, fn: :"agg.sum", arg: :tuple, rows: Kumi::RowSet.one, dtype: int_type,
                       metadata: { rows: Kumi::RowSet.one, dtype: int_type })
    )

    expect(described_class.validate!(graph, allow_fold: true)).to eq(graph)
    expect { described_class.validate!(graph) }
      .to raise_error(ArgumentError, /does not support opcode fold/)
  end

  it "rejects reductions with empty link over non-tuple values" do
    graph = graph_with(
      df_ops::LoadInput.new(
        result: :v1,
        key: :rows,
        chain: [],
        plan_ref: "rows",
        rows: input_rows,
        dtype: int_type,
        metadata: { rows: input_rows, dtype: int_type }
      ),
      df_ops::Reduce.new(result: :sum, fn: :"agg.sum", arg: :v1, rows: input_rows, link: input_rows.path_to(input_rows), dtype: int_type,
                         metadata: { rows: input_rows, dtype: int_type })
    )

    expect { described_class.validate!(graph) }
      .to raise_error(ArgumentError, /reduce missing link/)
  end

  it "accepts load_field instructions that append rows from a container value" do
    graph = graph_with(
      df_ops::LoadInput.new(
        result: :items,
        key: :items,
        chain: [],
        plan_ref: "items",
        rows: Kumi::RowSet.one,
        dtype: ir_types.array(int_type),
        metadata: { rows: Kumi::RowSet.one, dtype: ir_types.array(int_type) }
      ),
      df_ops::LoadField.new(
        result: :value,
        object: :items,
        field: :value,
        plan_ref: "items.value",
        rows: item_rows,
        dtype: int_type,
        metadata: { rows: item_rows, dtype: int_type }
      )
    )

    expect(described_class.validate!(graph)).to eq(graph)
  end

  it "rejects load_field instructions that drop source rows" do
    graph = graph_with(
      df_ops::LoadInput.new(
        result: :items,
        key: :items,
        chain: [],
        plan_ref: "items",
        rows: item_rows,
        dtype: int_type,
        metadata: { rows: item_rows, dtype: int_type }
      ),
      df_ops::LoadField.new(
        result: :value,
        object: :items,
        field: :value,
        plan_ref: "items.value",
        rows: Kumi::RowSet.one,
        dtype: int_type,
        metadata: { rows: Kumi::RowSet.one, dtype: int_type }
      )
    )

    expect { described_class.validate!(graph) }
      .to raise_error(ArgumentError, /load_field must preserve or expand rows/)
  end

  describe "registry coherence" do
    let(:registry) { Kumi::FunctionRegistry.load }

    def map_graph(fn)
      graph_with(
        df_ops::Constant.new(result: :v1, value: 1, rows: Kumi::RowSet.one, dtype: int_type, metadata: { rows: Kumi::RowSet.one, dtype: int_type }),
        df_ops::Constant.new(result: :v2, value: 2, rows: Kumi::RowSet.one, dtype: int_type, metadata: { rows: Kumi::RowSet.one, dtype: int_type }),
        df_ops::Map.new(result: :out, fn: fn, args: %i[v1 v2], rows: Kumi::RowSet.one, dtype: int_type,
                        metadata: { rows: Kumi::RowSet.one, dtype: int_type })
      )
    end

    it "accepts function references that resolve to kernels for every target" do
      expect(described_class.validate!(map_graph(:"core.add"), registry: registry)).to be_a(Kumi::IR::DF::Graph)
    end

    it "rejects function references the registry does not know" do
      expect { described_class.validate!(map_graph(:"core.definitely_missing"), registry: registry) }
        .to raise_error(ArgumentError, /map :out in function :demo references :"core\.definitely_missing".*unknown function/)
    end

    it "rejects functions without a kernel for an enabled target" do
      partial = Class.new do
        def kernel_for(id, target:)
          raise "no kernel for #{id} on #{target}" if target == :javascript

          :kernel
        end
      end.new

      expect { described_class.validate!(map_graph(:"core.add"), registry: partial) }
        .to raise_error(ArgumentError, /no kernel for core\.add on javascript/)
    end

    it "skips the check when no registry is given" do
      expect { described_class.validate!(map_graph(:"core.definitely_missing")) }.not_to raise_error
    end
  end

  it "rejects pulls whose operand belongs to a different input" do
    graph = graph_with(
      df_ops::LoadInput.new(result: :v1, key: :items, rows: item_rows, dtype: int_type),
      df_ops::Pull.new(result: :v2, value: :v1, link: input_rows.reduction_path, rows: input_rows, dtype: int_type)
    )
    expect { described_class.validate!(graph) }.to raise_error(ArgumentError, /DFIR pull link/)
  end

  it "requires a grouping key on the reduction source" do
    grouped = Kumi::RowSet.distinct(item_rows, :gid)
    values = df_ops::LoadInput.new(result: :uid, key: :uid, rows: item_rows, dtype: int_type)
    key = df_ops::LoadInput.new(result: :gid, key: :gid, rows: input_rows, dtype: int_type)
    [[], [:gid]].each do |given|
      sum = df_ops::Reduce.new(result: :total, fn: :"agg.sum", arg: :uid, given:, link: grouped.group_path, rows: grouped, dtype: int_type)
      expect { described_class.validate!(graph_with(values, key, sum)) }.to raise_error(ArgumentError, /requires one key on items/)
    end
  end
end
