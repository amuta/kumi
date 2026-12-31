# frozen_string_literal: true

require "spec_helper"

RSpec.describe "row identity with optional IR optimizations disabled" do
  include CompilerFixture

  # Declaration and import expansion, tuple folding and object construction
  # are required lowering steps. Disable only the optional rewrites.
  def disable_optimizations
    required = [Kumi::IR::DF::Passes::DeclInlining, Kumi::IR::DF::Passes::ImportInlining,
                Kumi::IR::DF::Passes::TupleFoldCanonicalization, Kumi::IR::DF::Passes::TupleToObject]
    [Kumi::IR::DF, Kumi::IR::Vec, Kumi::IR::Loop].each do |stage|
      passes = stage::Pipeline.default.passes.select { |pass| required.include?(pass.class) }
      allow(stage::Pipeline).to receive(:default).and_return(Kumi::IR::Passes::Pipeline.new(passes))
    end
  end

  %w[pair_shared_side pair_independent pair_targets filter_fused filter_nested group_multiple_keys group_nested].each do |name|
    it "keeps the public rows and values of #{name} on both backends" do
      dir = File.expand_path("../../golden/#{name}", __dir__)
      root, = Kumi::Frontends.load(path: File.join(dir, "schema.kumi"))
      input = JSON.parse(File.read(File.join(dir, "input.json")))
      registry = Kumi::FunctionRegistry.load
      optimized = Kumi::Analyzer.analyze!(root, registry:).state
      public_names = optimized.fetch(:output_schema).filter_map { |id, field| id.to_s if field[:kind] == :value }
      expected = JSON.parse(File.read(File.join(dir, "expected/runtime.json"))).slice(*public_names)
      expect(run_sources(root, optimized, input)).to all(eq(expected))

      disable_optimizations
      plain = Kumi::Analyzer.analyze!(root, registry:).state
      expect(plain.fetch(:output_schema)).to eq(optimized.fetch(:output_schema))
      expect(run_sources(root, plain, input)).to all(eq(expected))
    end
  end
end
