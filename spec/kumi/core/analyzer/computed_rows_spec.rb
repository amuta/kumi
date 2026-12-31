# frozen_string_literal: true

RSpec.describe "computed row declarations" do
  include CompilerFixture

  let(:registry) { Kumi::FunctionRegistry.load }
  let(:data) { { users: [{ id: 0, gid: 7 }, { id: 3, gid: 2 }, { id: 4, gid: 7 }] } }

  def parse(*declarations)
    source = <<~KUMI
      schema do
        input do
          array :users do
            hash :user do
              integer :id
              integer :gid
            end
          end
        end
        let :uid, input.users.user.id
        let :gid, input.users.user.gid
        #{declarations.join("\n")}
      end
    KUMI
    Kumi::Frontends::Text.load(src: source).first
  end

  it "projects other fields of the filtered records through the Ruby DSL" do
    root = Kumi::Core::RubyParser::Dsl.build_syntax_tree do
      input do
        array :users do
          hash :user do
            integer :id
            integer :gid
          end
        end
      end
      let :people, where(input.users, input.users.user.id > 0)
      value :ids, pull(people, input.users.user.id)
      value :gids, fn(:pull, people, input.users.user.gid)
    end
    expect(evaluate_both(root, registry, data)).to all(eq("ids" => [3, 4], "gids" => [2, 7]))
  end

  it "resolves predicate aliases and shares their structural identity" do
    root = parse("let :positive, uid > 0", "value :values, where(uid, positive) + where(gid, uid > 0)")
    expect(evaluate_both(root, registry, data)).to all(eq("values" => [5, 11]))
  end

  it "compares predicates before folding constants" do
    root = parse("value :values, where(uid, uid > (1 + 1)) + where(gid, uid > 2)")
    expect { Kumi::Analyzer.analyze!(root) }.to raise_error(Kumi::Errors::SemanticError, /single filter/)
  end

  it "validates boolean predicates even on scalar masks" do
    root = parse("value :invalid, where(uid, 7)")
    expect { Kumi::Analyzer.analyze!(root) }.to raise_error(Kumi::Errors::TypeError, /boolean condition/)
  end

  it "schedules a named grouping before its users and projects constants through the key domain" do
    root = parse("value :totals, fn(:sum, uid, to: :by_gid)", "value :by_gid, distinct(gid)",
                 "value :ones, pull(by_gid, 1)", "value :counts, fn(:count, 1, to: :by_gid)")
    expected = { "totals" => [4, 3], "by_gid" => [7, 2], "ones" => [1, 1], "counts" => [2, 1] }
    expect(evaluate_both(root, registry, data)).to all(eq(expected))
  end

  it "propagates explicit targets to both reductions in a mean" do
    root = parse("let :by_gid, distinct(gid)", "value :means, fn(:mean, uid, to: :by_gid)")
    expect(evaluate_both(root, registry, data)).to all(eq("means" => [2, 3]))
  end

  it "rejects group targets from different rows with a user-facing diagnostic" do
    root = parse("let :by_gid, distinct(gid)", "value :invalid, fn(:sum, where(uid, uid > 0), to: :by_gid)")
    expect { Kumi::Analyzer.analyze!(root) }.to raise_error(Kumi::Errors::SemanticError, /distinct on the same rows/)
  end

  it "rejects ambiguous targets and unknown options before lowering" do
    root = parse("value :invalid, fn(:sum, cross(uid), to: :users)")
    expect { Kumi::Analyzer.analyze!(root) }.to raise_error(Kumi::Errors::SemanticError, /ambiguous.*left or right/)
    root = parse("value :invalid, fn(:sum, uid, over: :nonsense)")
    expect { Kumi::Analyzer.analyze!(root) }.to raise_error(Kumi::Errors::SemanticError, /unknown reduction option :over/)
  end
end
