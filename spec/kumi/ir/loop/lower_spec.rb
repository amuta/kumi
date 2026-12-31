# frozen_string_literal: true

require "spec_helper"
require "json"

RSpec.describe Kumi::IR::Loop::Lower do
  let(:users) { Kumi::RowSet.input(:users) }
  let(:pair) { Kumi::RowSet.pair(users, users) }
  let(:input_plans) do
    { "users" => { steps: [{ kind: :property_access, key: :users }, { kind: :array_loop }] } }
  end

  def lower
    function = Kumi::IR::Vec::Function.new(name: :compute, blocks: [Kumi::IR::Base::Block.new(name: :entry)])
    vec = Kumi::IR::Vec::Module.new(name: :demo, functions: [function])
    yield Kumi::IR::Vec::Builder.new(ir_module: vec, function:)
    Kumi::IR::Vec::Validator.validate!(vec)
    graph = described_class.new(vec_module: vec, context: { input_plans: }).call
    Kumi::IR::Loop::Validator.validate!(graph)
    optimized = Kumi::IR::Loop::Pipeline.run(graph:)
    Kumi::IR::Loop::Validator.validate!(optimized)
    optimized.fetch_function(:compute).entry_block.instructions
  end

  def pull(builder, result, value, rows, *steps)
    builder.pull(result:, value:, rows:, link: Kumi::LinkPath.new(rows, steps), dtype: :integer)
  end

  it "projects the left and right indices of a self-pair without a scratch array" do
    code = lower do |v|
      i = v.index(result: :i, rows: users, dtype: :integer)
      left = pull(v, :left, i, pair, :left)
      right = pull(v, :right, i, pair, :right)
      v.map(result: :out, args: [left, right], fn: :"core.sub", rows: pair, dtype: :integer)
    end
    loops = code.select { |op| op.opcode == :loop_start }
    expect(loops.map(&:rows)).to eq([users, pair])
    expect(code.find { |op| op.opcode == :kernel_call }.inputs).to eq(loops.map(&:index))
    expect(code.map(&:opcode)).not_to include(:index_read)
  end

  it "keeps both projections when pulling through a pair of pairs" do
    triple = Kumi::RowSet.pair(pair, pair)
    code = lower do |v|
      i = v.index(result: :i, rows: users, dtype: :integer)
      j = pull(v, :j, i, triple, :left, :right)
      k = pull(v, :k, i, triple, :right, :right)
      v.map(result: :out, args: [j, k], fn: :"core.sub", rows: triple, dtype: :integer)
    end
    loops = code.select { |op| op.opcode == :loop_start }
    expect(loops.map(&:rows)).to eq([users, pair, triple])
    expect(code.find { |op| op.opcode == :kernel_call }.inputs).to eq(loops.drop(1).map(&:index))
  end

  it "finishes a computed right source before reading it at an independent index" do
    code = lower do |v|
      i = v.index(result: :i, rows: users, dtype: :integer)
      double = v.map(result: :double, args: [i, i], fn: :"core.add", rows: users, dtype: :integer)
      pull(v, :out, double, pair, :right)
    end
    loops = code.select { |op| op.opcode == :loop_start }
    expect(loops.map(&:rows)).to eq([users, users, pair])
    expect(code.index { |op| op.opcode == :loop_end }).to be < code.index(loops[1])
    expect(code.find { |op| op.opcode == :index_read }.inputs.last).to eq(loops.last.index)
  end

  def filtered_index(builder)
    i = builder.index(result: :i, rows: users, dtype: :integer)
    cond = builder.map(result: :keep, args: [i], fn: :"core.is_positive", rows: users, dtype: :boolean)
    kept = Kumi::RowSet.where(users, :positive)
    reg = builder.pull(result: :kept, value: i, given: [cond], rows: kept, link: kept.path_to(users), dtype: :integer)
    [kept, reg]
  end

  it "keeps unfiltered accumulator updates outside a fused filter guard" do
    code = lower do |v|
      rows, reg = filtered_index(v)
      v.reduce(result: :filtered, arg: reg, rows: Kumi::RowSet.one, fn: :"agg.sum", link: rows.reduction_path, dtype: :integer)
      v.reduce(result: :all, arg: :i, rows: Kumi::RowSet.one, fn: :"agg.sum", link: users.reduction_path, dtype: :integer)
      v.map(result: :out, args: %i[filtered all], rows: Kumi::RowSet.one, fn: :"core.add", dtype: :integer)
    end

    expect(code.map(&:opcode)).not_to include(:array_init, :index_read)
    expect(code.map(&:opcode).grep(/loop_start|guard_start|acc_step|guard_end|loop_end/))
      .to eq(%i[loop_start guard_start acc_step guard_end acc_step loop_end])
  end

  it "reuses a nested input traversal for two filters and their unfiltered total" do
    nested = Kumi::RowSet.input("users.members", parent: users)
    input_plans["users.members"] = {
      steps: input_plans.fetch("users").fetch(:steps) + [{ kind: :property_access, key: :members }, { kind: :array_loop }]
    }
    code = lower do |v|
      i = v.index(result: :i, rows: nested, dtype: :integer)
      v.reduce(result: :all, arg: i, rows: users, fn: :"agg.sum", link: nested.reduction_path, dtype: :integer)
      %i[positive negative].each do |name|
        cond = v.map(result: :"keep_#{name}", args: [i], fn: :"core.is_#{name}", rows: nested, dtype: :boolean)
        kept = Kumi::RowSet.where(nested, name)
        reg = v.pull(result: :"kept_#{name}", value: i, given: [cond], rows: kept, link: kept.path_to(nested), dtype: :integer)
        v.reduce(result: name, arg: reg, rows: users, fn: :"agg.sum", link: kept.reduction_path, dtype: :integer)
      end
      v.map(result: :part, args: %i[positive negative], rows: users, fn: :"core.add", dtype: :integer)
      v.map(result: :out, args: %i[part all], rows: users, fn: :"core.add", dtype: :integer)
    end

    expect(code.select { |op| op.opcode == :loop_start }.map(&:rows)).to eq([users, nested])
    expect(code.map(&:opcode).count(:array_init)).to eq(1)
    expect(code.map(&:opcode).count(:guard_start)).to eq(2)
    expect(code.map(&:opcode)).not_to include(:index_read)
  end

  it "uses a compact ordinal for shift and collects source indices inside the guard" do
    code = lower do |v|
      rows, reg = filtered_index(v)
      v.shift(result: :out, source: reg, target: rows, offset: 1, policy: :clamp, rows:, dtype: :integer)
    end
    loops = code.select { |op| op.opcode == :loop_start }
    shift = code.find { |op| op.opcode == :shift_read }
    push = code.find { |op| op.opcode == :array_push && op.inputs.first == shift.inputs.first }
    expect(push.inputs.last).to eq(loops.first.index)
    expect(shift.inputs[1]).not_to eq(loops.last.index)
    expect(code.find { |op| op.opcode == :acc_step }.inputs.first).to eq(shift.inputs[1])
  end

  it "finishes the source condition before pairing a row with a filtered right side" do
    code = lower do |v|
      rows, reg = filtered_index(v)
      paired = Kumi::RowSet.pair(users, rows)
      v.pull(result: :out, value: reg, given: [:keep], rows: paired, link: paired.right_path_to(rows), dtype: :integer)
    end
    loops = code.select { |op| op.opcode == :loop_start }
    expect(loops.size).to eq(3)
    expect(code.find { |op| op.opcode == :index_read }.inputs.last).to eq(loops.last.index)
  end

  it "updates a right-side total at the projected index and finishes writes before the result traversal" do
    code = lower do |v|
      i = v.index(result: :i, rows: users, dtype: :integer)
      left = pull(v, :left, i, pair, :left)
      v.reduce(result: :out, arg: left, rows: users, fn: :"agg.sum", link: pair.reduction_path(:right), dtype: :integer)
    end

    loops = code.select { |op| op.opcode == :loop_start }
    write = code.find { |op| op.opcode == :table_write }
    reads = code.select { |op| op.opcode == :table_read }
    expect(loops.map(&:rows)).to eq([users, pair, users])
    expect(write.inputs[1]).to eq(loops[1].index)
    expect(reads.map { |op| op.inputs[1] }).to eq(loops.drop(1).map(&:index))
    expect(reads.first.inputs.last).to eq(reads.last.inputs.last)
  end

  it "advances flattened positions before a guard and preserves the whole nested right target" do
    # The flattened position is used to read the materialized sum. The
    # projected group/member positions identify the table entry to update.
    Dir.mktmpdir do |dir|
      path = File.join(dir, "schema.kumi")
      File.write(path, <<~SCHEMA)
        schema do
          input do
            array :users do
              integer :uid
            end
            array :groups do
              array :members do
                integer :v
              end
            end
          end
          let :uid, input.users.uid
          let :v, input.groups.members.v
          let :kept, where(uid + outer(v), uid > 10)
          value :totals, fn(:sum, kept, to: "source.right")
        end
      SCHEMA
      input = { users: [10, 20], groups: [[1, 2], [], [3]] }
      File.write(File.join(dir, "input.json"), JSON.generate(input))

      output = JSON.parse(Kumi::Dev::GoldenRuntime.snapshot(path))
      expect(output.fetch("totals")).to eq([[21, 22], [], [23]])
    end
  end
end
