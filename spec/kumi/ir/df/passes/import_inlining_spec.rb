# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Passes::ImportInlining do
  let(:item_rows) { Kumi::RowSet.input(:items) }
  let(:order_item_rows) { Kumi::RowSet.input(:order_items) }

  let(:ops) { df_ops }
  let(:decimal) { ir_types.scalar(:decimal) }
  let(:float) { ir_types.scalar(:float) }

  class FakeLoader
    def initialize(functions)
      @functions = functions.transform_keys(&:to_sym)
    end

    def function(name)
      @functions[name.to_sym]
    end
  end

  def build_callee_function
    block = df_block(
      instructions: [
        ops::LoadInput.new(result: :a, key: :amount, chain: ["amount"], plan_ref: "amount", rows: Kumi::RowSet.one, dtype: decimal,
                           metadata: { rows: Kumi::RowSet.one, dtype: decimal }),
        ops::Constant.new(result: :c, value: 0.15, rows: Kumi::RowSet.one, dtype: float, metadata: { rows: Kumi::RowSet.one, dtype: float }),
        ops::Map.new(result: :out, fn: :"core.mul:numeric", args: %i[a c], rows: Kumi::RowSet.one, dtype: float,
                     metadata: { rows: Kumi::RowSet.one, dtype: float })
      ]
    )
    df_function(name: :tax, blocks: [block])
  end

  it "replaces import_call instructions with the callee body when metadata is available" do
    callee_fn = build_callee_function
    loader = FakeLoader.new(tax: callee_fn)
    pass = described_class.new(loader:)

    fn_block = df_block(
      instructions: [
        ops::LoadInput.new(result: :v1, key: :items, chain: ["amount"], plan_ref: "items", rows: item_rows, dtype: decimal,
                           metadata: { rows: item_rows, dtype: decimal }),
        ops::ImportCall.new(
          result: :v2,
          fn_name: :tax,
          source_module: "Tax",
          args: [:v1],
          mapping_keys: [:amount],
          bindings: { Kumi::RowSet.one => item_rows },
          rows: item_rows,
          dtype: float,
          metadata: { rows: item_rows, dtype: float }
        )
      ]
    )
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :item_taxes, blocks: [fn_block])])

    optimized = pass.run(graph:, context: {})
    instrs = optimized.fetch_function(:item_taxes).entry_block.instructions

    expect(instrs.map(&:opcode)).to eq(%i[load_input constant pull map])
    expect(instrs[1].rows).to eq(Kumi::RowSet.one)
    expect(instrs[2].link).to eq(item_rows.reduction_path)
    expect(instrs.last.inputs).to eq(%i[v1 v4])
    expect(instrs.last.rows).to eq(item_rows)
  end

  it "canonicalizes callee rows to the caller's input rows" do
    callee_block = df_block(
      instructions: [
        ops::LoadInput.new(result: :a, key: :items, chain: [], plan_ref: "items", rows: Kumi::RowSet.one, dtype: decimal,
                           metadata: { rows: Kumi::RowSet.one, dtype: decimal }),
        ops::LoadField.new(result: :b, object: :a, field: :price, plan_ref: "items.price", rows: item_rows,
                           dtype: decimal, metadata: { rows: item_rows, dtype: decimal }),
        ops::Reduce.new(result: :out, fn: :"agg.sum", arg: :b, link: item_rows.reduction_path, rows: Kumi::RowSet.one, dtype: decimal,
                        metadata: { rows: Kumi::RowSet.one, dtype: decimal })
      ]
    )
    loader = FakeLoader.new(subtotal: df_function(name: :subtotal, blocks: [callee_block]))
    pass = described_class.new(loader:)

    fn_block = df_block(
      instructions: [
        ops::LoadInput.new(result: :v1, key: :order_items, chain: [], plan_ref: "order_items", rows: Kumi::RowSet.one,
                           dtype: decimal, metadata: { rows: Kumi::RowSet.one, dtype: decimal }),
        ops::ImportCall.new(
          result: :v2,
          fn_name: :subtotal,
          source_module: "Subtotal",
          args: [:v1],
          mapping_keys: [:items],
          bindings: { Kumi::RowSet.one => Kumi::RowSet.one, item_rows => order_item_rows },
          rows: Kumi::RowSet.one,
          dtype: decimal,
          metadata: { rows: Kumi::RowSet.one, dtype: decimal }
        )
      ]
    )
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :order_subtotal, blocks: [fn_block])])

    optimized = pass.run(graph:, context: {})
    instrs = optimized.fetch_function(:order_subtotal).entry_block.instructions

    expect(instrs.map(&:opcode)).to eq(%i[load_input load_field reduce])
    field = instrs[1]
    expect(field.rows).to eq(order_item_rows)
    expect(field.attributes[:plan_ref]).to eq("order_items.price")
    expect(instrs.last.attributes[:link]).to eq(order_item_rows.reduction_path)
  end

  it "keeps import_call when loader cannot resolve callee" do
    pass = described_class.new(loader: FakeLoader.new({}))
    fn_block = df_block(
      instructions: [
        ops::ImportCall.new(
          result: :r,
          fn_name: :missing,
          source_module: "Tax",
          args: [],
          mapping_keys: [],
          bindings: { Kumi::RowSet.one => Kumi::RowSet.one },
          rows: Kumi::RowSet.one,
          dtype: float,
          metadata: { rows: Kumi::RowSet.one, dtype: float }
        )
      ]
    )
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :foo, blocks: [fn_block])])

    optimized = pass.run(graph:, context: {})
    instrs = optimized.fetch_function(:foo).entry_block.instructions
    expect(instrs.map(&:opcode)).to eq([:import_call])
  end

  describe "observability boundary" do
    let(:pass) { described_class.new }

    it "logs a benign skip with its reason when KUMI_DEBUG_IMPORT_INLINING=1" do
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("KUMI_DEBUG_IMPORT_INLINING").and_return("1")

      expect { pass.send(:skip, :tax, "callee references declarations") }
        .to output(/\[ImportInlining\] skip :tax: callee references declarations/).to_stderr
    end

    it "is silent when the debug env var is unset" do
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("KUMI_DEBUG_IMPORT_INLINING").and_return(nil)

      expect { pass.send(:skip, :tax, "x") }.not_to output.to_stderr
    end

    it "returns nil from skip so the import_call is left in place" do
      expect(pass.send(:skip, :tax, "x")).to be_nil
    end

    it "raises a clear error from abort_inline on a committed-then-broken inline" do
      expect { pass.send(:abort_inline, :tax, "use :v9 unmapped") }
        .to raise_error(Kumi::Core::Errors::SemanticError, /ImportInlining failed for :tax: use :v9 unmapped/)
    end
  end
end
