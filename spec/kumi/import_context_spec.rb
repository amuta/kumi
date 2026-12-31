# frozen_string_literal: true

RSpec.describe "import dependencies" do
  include CompilerFixture

  def array(name, kind = :integer) = field(name, :array, field(:item, kind))

  def source(kind = :integer)
    tree([array(:xs, kind)], flags: call(:positive, ref(:xs, :item)))
  end

  def parent(child)
    middle = importing(child, :flags, array(:ys), from: :xs, as: :mapped)
    importing(middle, :mapped, array(:zs), from: :ys, as: :result)
  end

  let(:registry) { registry_for([operation, both("= $0 > 0")]) }

  it "inlines a validated transitive predicate with remapped rows and emits only the parent" do
    Kumi::Analyzer.analyze!(source, registry:, targets: [])
    Kumi::Analyzer::TARGET_PASSES.each { |pass| allow(pass).to receive(:new).and_call_original }
    state = Kumi::Analyzer.analyze!(parent(source), registry:).state
    expect(Kumi::Analyzer::TARGET_PASSES).to all(have_received(:new).once)
    instructions = state[:df_module].fetch_function(:result).entry_block.instructions
    expect(instructions.map(&:opcode)).not_to include(:import_call)
    expect(instructions.last.attributes[:fn].to_s).to eq("demo.positive")
    expect(instructions.last.rows).to eq(Kumi::RowSet.input(:zs))
    child = state[:imported_schemas][:mapped][:analyzed_state]
    expect(child[:registry]).to equal(registry)
    expect(child[:semantic_profile]).to eq(state[:semantic_profile])
    expect(child).not_to have_key(:ruby_codegen_files)
  end

  it "retains the import trail and original located error once" do
    expect { Kumi::Analyzer.analyze!(parent(source(:string)), registry:) }.to raise_error(Kumi::Errors::SemanticError) do |e|
      expect(e.message.scan("fixture.kumi:3:4").size).to eq(2)
      expect(e.message.scan("type mismatch").size).to eq(1)
      expect(e.cause.cause).to be_a(Kumi::Errors::TypeError)
    end
  end

  it "inherits the registry from checkpoints predating the explicit context" do
    root = parent(source)
    first = Kumi::Analyzer::Passes::NameIndexerPass
    initial = Kumi::Core::Analyzer::AnalysisState.new(registry:)
    indexed = first.new(root, initial).run([])
    errors = []
    imported = Kumi::Analyzer::Passes::ImportAnalysisPass.new(root, indexed).run(errors)
    expect(errors).to be_empty
    expect(imported[:imported_schemas][:mapped][:analyzed_state][:registry]).to equal(registry)
  end

  it "round-trips the context after type resolution" do
    state = Kumi::Analyzer.analyze!(source, registry:, targets: []).state
    serde = Kumi::Core::Analyzer::StateSerde
    restored = serde.load_marshal(serde.dump_marshal(state))
    expect(restored[:analysis_context].registry).to equal(restored[:registry])
    expect(restored[:registry].registry_ref).to eq(registry.registry_ref)
  end

  it "validates the child even with no emissions" do
    incomplete = registry_for([operation, both("= $0 > 0").slice(:ruby)])
    expect { Kumi::Analyzer.analyze!(parent(source), registry: incomplete, targets: []) }
      .to raise_error(/no kernel for demo.positive on javascript/)
  end
end
