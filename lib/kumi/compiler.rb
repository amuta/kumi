# frozen_string_literal: true

module Kumi
  # Reuse a catalog and registry across analyses. Each compile returns an
  # Analyzer::Result and creates fresh checked programs and emitters.
  #
  #   registry = Kumi::FunctionRegistry.compose(library)
  #   backend = Kumi::Compiler::Backend.new(id: :example) { MyEmitter.new }
  #   compiler = Kumi::Compiler.new(registry:, backends: [backend])
  #   result = compiler.compile(tree, targets: [:example])
  #   result.state.fetch(:generated_files).fetch(:example)
  #
  # Built-in targets always validate both portable kernel sets. An empty
  # target list keeps these checks and suppresses emission.
  class Compiler
    def initialize(registry: FunctionRegistry.load, backends: [], semantic_profile: SemanticProfile::DEFAULT)
      @registry = registry
      @catalog = Catalog.new(backends)
      @semantic_profile = semantic_profile
    end

    def compile(schema, targets: %i[ruby javascript], passes: Analyzer::DEFAULT_PASSES, **opts)
      selection = @catalog.resolve(targets)
      context = Analyzer::Context.new(registry: @registry, profile: SemanticProfile.fetch(@semantic_profile),
                                      requirements: selection.requirements).freeze
      Analyzer.run_with_context(schema, context, selection:, passes:, **opts)
    end
  end
end
