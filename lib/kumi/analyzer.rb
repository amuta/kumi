# frozen_string_literal: true

module Kumi
  # Analyzer orchestration intentionally keeps the ordered phase contract and
  # checkpoint/error handling together.
  # rubocop:disable Metrics/ModuleLength
  module Analyzer
    Context = Struct.new(:registry, :profile, :requirements, keyword_init: true) do
      def analyze_import(schema)
        Analyzer.run_with_context(schema, self, selection: nil, passes: DEFAULT_PASSES)
      end
    end

    Result = Struct.new(:definitions, :dependency_graph, :leaf_map, :topo_order, :decl_types, :state, keyword_init: true)
    Passes = Core::Analyzer::Passes
    ERROR_THRESHOLD_PASS = Passes::NormalizeToNASTPass

    DEFAULT_PASSES = [
      Passes::NameIndexerPass,
      Passes::ImportAnalysisPass,
      Passes::InputCollectorPass,
      Passes::InputFormSchemaPass,
      Passes::DeclarationValidatorPass,
      Passes::SemanticConstraintValidatorPass,
      Passes::DependencyResolverPass,
      Passes::ToposorterPass,
      Passes::InputAccessPlannerPass
    ].freeze

    # Lowering pipeline: NAST -> SNAST -> DFIR -> VecIR -> LoopIR
    LOWERING_PASSES = [
      Passes::NormalizeToNASTPass,
      Passes::ConstantFoldingPass,
      Passes::NASTDimensionalAnalyzerPass,
      Passes::SNASTPass,
      Passes::UnsatDetectorPass,
      Passes::OutputSchemaPass,
      Passes::AttachTerminalInfoPass,
      Passes::AttachAnchorsPass,
      Passes::PrecomputeAccessPathsPass,
      Passes::LowerToDFIRPass,
      Passes::DFValidatePass,
      Passes::Vec::LowerPass,
      Passes::VecValidatePass,
      Passes::Loop::LowerPass,
      Passes::LoopValidatePass
    ].freeze

    TARGET_PASSES = [
      Passes::Codegen::LoopRubyPass,
      Passes::Codegen::LoopJsPass
    ].freeze

    # rubocop:disable Metrics/CyclomaticComplexity, Metrics/MethodLength, Metrics/PerceivedComplexity
    def self.analyze!(schema, passes: DEFAULT_PASSES, registry: nil, targets: %i[ruby javascript],
                      semantic_profile: Kumi::SemanticProfile::DEFAULT, **opts)
      Compiler.new(registry: registry || Kumi::FunctionRegistry.load, semantic_profile:).compile(schema, targets:, passes:, **opts)
    end

    def self.run_with_context(schema, context, selection:, passes:, **opts)
      errors = []
      schema_digest = schema.digest
      profile = context.profile
      state = Core::Analyzer::AnalysisState.new(opts)
                                           .with(:registry, context.registry)
                                           .with(:analysis_context, context)
                                           .with(:schema_digest, schema_digest)
                                           .with(:semantic_profile, profile.fetch("id"))
                                           .with(:semantic_profile_contract, profile)
      state, stopped = run_analysis_passes(schema, passes, state, errors)
      return create_analysis_result(state) if stopped

      handle_analysis_errors(errors) unless errors.empty?

      state, stopped = run_analysis_passes(schema, LOWERING_PASSES, state, errors)
      return create_analysis_result(state) if stopped

      handle_analysis_errors(errors) unless errors.empty?

      return create_analysis_result(state) unless selection

      selection.check!
      wanted_targets = selection.backends.map(&:id)
      unless selection.backends.empty?
        binder = Compiler::Binder.new(state[:loop_module], context.registry)
        selection.backends.each { |backend| binder.bind(backend) }
      end
      unless (wanted_targets - Compiler::Catalog::PORTABLE).empty?
        raise Core::Errors::UnsupportedFeature, "external emission requires backend binding"
      end
      target_passes = TARGET_PASSES.select do |pass|
        (pass == Passes::Codegen::LoopRubyPass && wanted_targets.include?(:ruby)) ||
          (pass == Passes::Codegen::LoopJsPass && wanted_targets.include?(:javascript))
      end
      state, = run_analysis_passes(schema, target_passes, state, errors)

      handle_analysis_errors(errors) unless errors.empty?
      create_analysis_result(state)
    end
    # rubocop:enable Metrics/CyclomaticComplexity, Metrics/MethodLength, Metrics/PerceivedComplexity

    def self.run_analysis_passes(schema, passes, state, errors)
      # Resume from a saved state if configured
      state = Core::Analyzer::Checkpoint.load_initial_state(state)

      # Prepare options for PassManager
      debug_on = Core::Analyzer::Debug.enabled?
      resume_at  = Core::Analyzer::Checkpoint.resume_at
      stop_after = Core::Analyzer::Checkpoint.stop_after

      # Filter passes based on checkpoint resume point
      filtered_passes = if resume_at
                          passes.each_with_index do |pass_class, idx|
                            pass_name = pass_class.name.split("::").last
                            break passes[idx..] if pass_name == resume_at
                          end.flatten.compact
                        else
                          passes
                        end

      # Check for error threshold pass
      raise handle_analysis_errors(errors) if !errors.empty? && filtered_passes.include?(ERROR_THRESHOLD_PASS)

      # Use PassManager for orchestration
      manager = Core::Analyzer::PassManager.new(filtered_passes)
      options = {
        checkpoint_enabled: true,
        debug_enabled: debug_on,
        profiling_enabled: true,
        stop_after: stop_after
      }

      result = manager.run(schema, state, errors, options)

      # `errors` is the canonical accumulator: passes append to it, and
      # PassManager appends any captured exception to it before deriving
      # result.errors (PassFailure objects) from the same array. Re-appending
      # result.errors here would surface every failure a second time, so we
      # don't — the originals are already in `errors`.

      [result.final_state, result.stopped || false]
    end

    def self.handle_analysis_errors(errors)
      raise Kumi::Errors::AnalysisError, "\n" + errors.join("\n") if errors.first.is_a? String

      type_errors = errors.select { |e| e.type == :type }
      first_error_location = errors.first.location

      raise Errors::TypeError.new(format_errors(errors), first_error_location) if type_errors.any?

      error = Errors::SemanticError.new(format_errors(errors), first_error_location)
      cause = errors.first.context[:cause] if errors.first.respond_to?(:context)
      raise error, cause: cause
    end

    def self.create_analysis_result(state)
      Result.new(
        definitions: state[:declarations],
        dependency_graph: state[:dependencies],
        leaf_map: state[:leaves],
        topo_order: state[:evaluation_order],
        decl_types: state[:inferred_types],
        state: state.to_h
      )
    end

    # Handle both old and new error formats for backward compatibility
    def self.format_errors(errors)
      return "" if errors.empty?

      errors.map(&:to_s).join("\n")
    end
  end
  # rubocop:enable Metrics/ModuleLength
end
