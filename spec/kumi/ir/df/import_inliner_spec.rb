# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::DF::ImportInliner do
  let(:dtype) { ir_types.scalar(:integer) }
  let(:ops) { df_ops }

  it "substitutes nested caller inputs in shifts, both pair sides, the shared parent and link paths" do
    source = Kumi::RowSet.input(:items)
    pair = Kumi::RowSet.pair(source, source)
    orders = Kumi::RowSet.input(:orders)
    target = Kumi::RowSet.input("orders.order.lines", parent: orders)
    expected_pair = Kumi::RowSet.pair(target, target, over: orders)
    instructions = [
      ops::DeclRef.new(result: :v1, name: :a, rows: source, dtype:),
      ops::Shift.new(result: :v2, source: :v1, target: source, offset: 1, policy: :zero, rows: source, dtype:),
      ops::Pull.new(result: :v3, value: :v2, link: pair.right_path_to(source), rows: pair, dtype:),
      ops::Reduce.new(result: :v4, fn: :"agg.sum", arg: :v3, link: pair.reduction_path, rows: source, dtype:)
    ]
    fn = df_function(name: :demo, blocks: [df_block(instructions:)])
    inliner = described_class.new(bindings: { Kumi::RowSet.one => orders, source => target })
    instrs = inliner.remap_function(fn).entry_block.instructions

    expect(instrs.map(&:rows)).to eq([target, target, expected_pair, target])
    expect(instrs[1].target).to eq(target)
    expect(instrs[2].link).to eq(expected_pair.right_path_to(target))
    expect(instrs[3].link).to eq(expected_pair.reduction_path)
    expect(instructions[2].rows).to eq(pair)
  end

  it "remaps expression identities in filter and grouping links along with the caller's inputs" do
    users = Kumi::RowSet.input(:users)
    active = Kumi::ExpressionKey.new(:input, %i[users active])
    gid = Kumi::ExpressionKey.new(:input, %i[users gid])
    people = Kumi::RowSet.where(users, active)
    by_gid = Kumi::RowSet.distinct(people, gid)
    instructions = [
      ops::Pull.new(result: :ids, value: :gid, given: [:condition], link: people.path_to(users), rows: people, dtype:),
      ops::Reduce.new(result: :keys, fn: :distinct, arg: :ids, given: [:ids], link: by_gid.group_path, rows: by_gid, dtype:)
    ]
    fn = df_function(name: :keys, blocks: [df_block(instructions:)])
    records = Kumi::RowSet.input(:records)
    arguments = { users: Kumi::ExpressionKey.new(:input, [:records]) }
    bindings = { Kumi::RowSet.one => Kumi::RowSet.one, users => records, input_arguments: arguments }
    pull, reduction = described_class.new(bindings:).remap_function(fn).entry_block.instructions

    filtered = Kumi::RowSet.where(records, Kumi::ExpressionKey.new(:input, %i[records active]))
    groups = Kumi::RowSet.distinct(filtered, Kumi::ExpressionKey.new(:input, %i[records gid]))
    expect(pull.rows).to eq(filtered)
    expect(pull.given).to eq([:condition])
    expect(reduction.link).to eq(groups.group_path)
    expect(reduction.given).to eq([:ids])
    expect(reduction.rows).to eq(groups)
  end

  describe "importing computed rows" do
    include CompilerFixture

    let(:data) { { records: [{ uid: 4, gid: 2 }, { uid: 5, gid: 0 }, { uid: 7, gid: 2 }] } }
    let(:registry) { Kumi::FunctionRegistry.load }
    let(:callee) do
      tree([records(:users)],
           active: call(:where, ref(:users, :item, :uid), call(:gt, ref(:users, :item, :uid), lit(4))),
           by_gid: call(:distinct, ref(:users, :item, :gid)),
           totals: call(:sum, ref(:users, :item, :uid), to: :by_gid))
    end

    def records(name)
      field(name, :array, field(:item, :hash, field(:uid, :integer), field(:gid, :integer)))
    end

    def caller_with(name)
      source = callee
      mod = Module.new
      mod.define_singleton_method(:__kumi_syntax_tree__) { source }
      decl = Kumi::Syntax::ImportDeclaration.new([name], mod, loc: at(3))
      expr = Kumi::Syntax::ImportCall.new(name, { users: ref(:records) }, loc: at(5))
      tree([records(:records)], imports: [decl], **yield(expr))
    end

    it "keeps a key used only by an imported sum after inlining and dead code removal" do
      root = importing(callee, :totals, records(:records), from: :users, as: :amounts)
      state = Kumi::Analyzer.analyze!(root).state
      block = state[:vec_module].fetch_function(:amounts).entry_block
      key = block.instructions.find { |instr| instr.attributes[:plan_ref] == "records.item.gid" }
      expect(block.terminal_instruction.given).to eq([key.result])
      expect(run_sources(root, state, data)).to all(eq("amounts" => [11, 5]))
    end

    it "uses an imported grouping as a reduction target in the caller" do
      root = caller_with(:by_gid) do |expr|
        { groups: expr, amounts: call(:sum, ref(:records, :item, :uid), to: :groups) }
      end
      expect(evaluate_both(root, registry, data)).to all(eq("groups" => [2, 0], "amounts" => [11, 5]))
    end

    it "retains the grouping needed to pull a scalar onto an imported domain" do
      root = caller_with(:by_gid) do |expr|
        groups = Kumi::Syntax::DeclarationReference.new(:groups, loc: at)
        { groups: expr, ones: call(:pull, groups, lit(1)) }
      end
      state = Kumi::Analyzer.analyze!(root).state
      block = state[:vec_module].fetch_function(:ones).entry_block
      keys = block.instructions.find { |i| i.attributes[:fn] == :distinct }
      expect(block.terminal_instruction.given).to eq([keys.result])
      expect(run_sources(root, state, data)).to all(eq("groups" => [2, 0], "ones" => [1, 1]))
    end

    it "pulls a caller field onto imported filtered rows" do
      root = caller_with(:active) do |expr|
        ids = Kumi::Syntax::DeclarationReference.new(:ids, loc: at)
        { ids: expr, gids: call(:pull, ids, ref(:records, :item, :gid)) }
      end
      expect(evaluate_both(root, registry, data)).to all(eq("ids" => [5, 7], "gids" => [0, 2]))
    end

    it "preserves computed caller rows when an imported scalar function ignores its input" do
      source = tree([field(:uid, :integer)], fixed: lit(3))
      mod = Module.new
      mod.define_singleton_method(:__kumi_syntax_tree__) { source }
      decl = Kumi::Syntax::ImportDeclaration.new([:fixed], mod, loc: at(3))
      uid = ref(:records, :item, :uid)
      project = ->(arg) { Kumi::Syntax::ImportCall.new(:fixed, { uid: arg }, loc: at(5)) }
      root = tree([records(:records)], imports: [decl],
                                       filtered: project.call(call(:where, uid, call(:gt, uid, lit(4)))),
                                       grouped: project.call(call(:distinct, ref(:records, :item, :gid))))

      expect(evaluate_both(root, registry, data)).to all(eq("filtered" => [3, 3], "grouped" => [3, 3]))
    end
  end
end
