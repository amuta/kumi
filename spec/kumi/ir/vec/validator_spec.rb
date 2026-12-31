# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::IR::Vec::Validator do
  let(:input_rows) { Kumi::RowSet.input(:row) }
  let(:column_rows) { Kumi::RowSet.input("row.col", parent: input_rows) }

  let(:vec_module) { Kumi::IR::Vec::Module.new(name: :demo) }
  let(:function) do
    Kumi::IR::Base::Function.new(
      name: :compute,
      blocks: [Kumi::IR::Base::Block.new(name: :entry)]
    )
  end
  let(:builder) { Kumi::IR::Vec::Builder.new(ir_module: vec_module, function:) }
  let(:int_type) { ir_types.scalar(:integer) }

  before do
    vec_module.add_function(function)
  end

  it "accepts valid Vec modules" do
    a = builder.load_input(result: :a, key: :a, rows: column_rows, dtype: int_type)
    b = builder.load_input(result: :b, key: :b, rows: column_rows, dtype: int_type)
    builder.map(result: :sum, fn: :"core.add", args: [a, b], rows: column_rows, dtype: int_type)

    expect { described_class.validate!(vec_module) }.not_to raise_error
  end

  it "rejects tuple dtypes" do
    tuple_type = ir_types.tuple([int_type, int_type])
    builder.constant(result: :neighbors, value: [], rows: Kumi::RowSet.one, dtype: tuple_type)

    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /tuple dtype/)
  end

  it "rejects unsupported opcodes" do
    block = function.entry_block
    block.append(Kumi::IR::DF::Ops::ArrayBuild.new(result: :tuple, elements: [], rows: Kumi::RowSet.one, dtype: ir_types.tuple([])))

    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /does not support opcode/)
  end

  it "rejects a reduction stamped with the wrong target" do
    arg = builder.load_input(result: :a, key: :a, rows: column_rows, dtype: int_type)
    builder.reduce(result: :sum, fn: :"agg.sum", arg:, rows: Kumi::RowSet.one, link: column_rows.reduction_path, dtype: int_type)
    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /VecIR reduce link/)
  end

  it "rejects a missing condition or a condition on another row set" do
    users = Kumi::RowSet.input(:users)
    people = Kumi::RowSet.where(users, :active)
    value = builder.load_input(result: :uid, key: :uid, rows: users, dtype: int_type)
    flag = builder.load_input(result: :flag, key: :flag, rows: input_rows, dtype: :boolean)
    builder.pull(result: :filtered, value:, rows: people, link: people.path_to(users), dtype: int_type)
    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /operand count mismatch/)

    function.entry_block.instructions.pop
    builder.pull(result: :filtered, value:, rows: people, link: people.path_to(users), dtype: int_type, given: [flag])
    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /must be boolean on users/)
  end

  it "checks the grouping supplied to a scalar pull" do
    groups = Kumi::RowSet.distinct(input_rows, :gid)
    value = builder.constant(result: :one, value: 1, rows: Kumi::RowSet.one, dtype: int_type)
    key = builder.load_input(result: :gid, key: :gid, rows: input_rows, dtype: int_type)
    builder.pull(result: :ones, value:, rows: groups, link: groups.reduction_path, given: [key], dtype: int_type)

    expect { described_class.validate!(vec_module) }.to raise_error(ArgumentError, /must supply groups/)
  end
end
