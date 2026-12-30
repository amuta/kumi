# frozen_string_literal: true

module Kumi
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
