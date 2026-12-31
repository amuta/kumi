# frozen_string_literal: true

RSpec.describe Kumi::Core::Analyzer::Passes::ContractCheckerPass do
  def analyze(&block)
    tree = Kumi::Core::RubyParser::Dsl.build_syntax_tree(&block)
    Kumi::Analyzer.analyze!(tree, targets: []).state
  end

  it "distinguishes array containers from elements and retains sibling paths" do
    state = analyze do
      input do
        hash(:a) { array(:lines, index: :i) { integer :x } }
        hash(:b) { array(:lines) { integer :x } }
      end
      value :total, fn(:add, fn(:sum, input.a.lines.x), fn(:sum, input.b.lines.x))
    end
    plans = state[:input_table].to_h { |plan| [plan.path_fqn, plan] }
    expect(plans.fetch("a.lines").rows).to eq(Kumi::RowSet.one)
    expect(plans.fetch("a.lines").element_rows).to eq(Kumi::RowSet.input("a.lines"))
    expect(plans.fetch("a.lines.x").rows).to eq(plans.fetch("a.lines.__index(i)").rows)
    expect(plans.fetch("a.lines.x").rows).not_to eq(plans.fetch("b.lines.x").rows)
  end

  it "retains opposite self-pair projections through arithmetic and a reference" do
    state = analyze do
      input { array(:users) { integer :id } }
      let :offset, fn(:add, outer(input.users.id), 1)
      value :total, fn(:sum, fn(:add, input.users.id, offset))
    end
    reduction = state[:snast_module].decls.fetch(:total).body
    expect(reduction.link.steps).to eq([:left])
    expect(reduction.arg.args.map { |node| node.link.steps }).to eq([[:left], [:right]])
    expect(state[:metadata_table].values).to all(satisfy { |m| !m.key?(:request) })
  end

  it "rejects a pull whose path starts on different rows" do
    state = analyze do
      input { array(:users) { integer :id } }
      value :offset, input.users.id + 1
    end
    pull = state[:snast_module].decls.fetch(:offset).body.args.last
    pull.meta[:stamp] = pull.meta[:stamp].merge(rows: Kumi::RowSet.input(:other))
    pass = described_class.new(nil, Kumi::Core::Analyzer::AnalysisState.new(state))
    expect { pass.run([]) }.to raise_error(Kumi::Core::Errors::CompilerBug, /path from other to One/)
  end
end
