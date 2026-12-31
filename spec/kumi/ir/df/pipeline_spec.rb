# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::Pipeline do
  it "handles graphs with no functions" do
    graph = Kumi::IR::DF::Graph.new(name: :demo)
    optimized = described_class.run(graph:, context: {})
    expect(optimized.functions).to be_empty
  end

  it "removes redundant pulls" do
    dtype = ir_types.scalar(:integer)
    const = Kumi::IR::DF::Ops::Constant.new(result: :v1, value: 1, rows: Kumi::RowSet.one, dtype: dtype)
    broadcast = Kumi::IR::DF::Ops::Pull.new(result: :v2, value: :v1, link: Kumi::RowSet.one.path_to(Kumi::RowSet.one), rows: Kumi::RowSet.one,
                                            dtype: dtype)
    map = Kumi::IR::DF::Ops::Map.new(result: :v3, fn: :"core.identity", args: [:v2], rows: Kumi::RowSet.one, dtype: dtype)

    block = Kumi::IR::Base::Block.new(name: :entry, instructions: [const, broadcast, map])
    function = Kumi::IR::DF::Function.new(name: :foo, blocks: [block])
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [function])

    optimized = described_class.run(graph:, context: {})
    instrs = optimized.fetch_function(:foo).entry_block.instructions
    expect(instrs.map(&:opcode)).not_to include(:pull)
    expect(instrs.last.inputs.first).to eq(:v1)
  end

  it "runs TupleToObject after import inlining" do
    pass_classes = described_class.default_passes.map(&:class)
    tuple_idx = pass_classes.index(Kumi::IR::DF::Passes::TupleToObject)
    import_idx = pass_classes.index(Kumi::IR::DF::Passes::ImportInlining)

    expect(tuple_idx).to be > import_idx
  end

  it "preserves both projections of a self-pair through DF and Vec deduplication" do
    users = Kumi::RowSet.input(:users)
    pair = Kumi::RowSet.pair(users, users)
    dtype = ir_types.scalar(:integer)
    block = df_block(instructions: [
                       df_ops::LoadInput.new(result: :uid, key: :users, rows: users, dtype:),
                       df_ops::Pull.new(result: :a, value: :uid, link: pair.path_to(users), rows: pair, dtype:),
                       df_ops::Pull.new(result: :b, value: :uid, link: pair.right_path_to(users), rows: pair, dtype:),
                       df_ops::Map.new(result: :delta, fn: :"core.sub", args: %i[a b], rows: pair, dtype:)
                     ])
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :diff, blocks: [block])])
    optimized = described_class.run(graph:)
    vec = Kumi::IR::Vec::Pipeline.run(graph: Kumi::IR::Vec::Module.from_df(optimized))

    [optimized, vec].each do |mod|
      instrs = mod.fetch_function(:diff).entry_block.instructions
      expect(instrs.select { |i| i.opcode == :pull }.map { |i| i.link.steps }).to eq([[:left], [:right]])
      expect(instrs.last.inputs).to eq(%i[a b])
    end
  end

  it "keeps a condition used only by a pull through deduplication and dead code removal" do
    users = Kumi::RowSet.input(:users)
    people = Kumi::RowSet.where(users, %i[input users active])
    dtype = ir_types.scalar(:integer)
    block = df_block(instructions: [
                       df_ops::LoadInput.new(result: :uid, key: :uid, rows: users, dtype:),
                       df_ops::LoadInput.new(result: :a, key: :active, rows: users, dtype: :boolean),
                       df_ops::LoadInput.new(result: :b, key: :active, rows: users, dtype: :boolean),
                       df_ops::Pull.new(result: :filtered, value: :uid, given: [:b], link: people.path_to(users), rows: people, dtype:)
                     ])
    graph = Kumi::IR::DF::Graph.new(name: :demo, functions: [df_function(name: :names, blocks: [block])])
    optimized = described_class.run(graph:)
    vec = Kumi::IR::Vec::Pipeline.run(graph: Kumi::IR::Vec::Module.from_df(optimized))

    [optimized, vec].each do |mod|
      instrs = mod.fetch_function(:names).entry_block.instructions
      expect(instrs.map(&:result)).to eq(%i[uid a filtered])
      expect(instrs.last.given).to eq([:a])
      expect(instrs.last.inputs).to eq(%i[uid a])
    end
    expect(Kumi::IR::Vec::Validator.validate!(vec)).to eq(vec)
  end
end
