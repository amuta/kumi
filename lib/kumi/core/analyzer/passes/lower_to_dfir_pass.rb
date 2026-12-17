# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class LowerToDFIRPass < PassBase
          reads :snast_module, :input_table, :registry
          optional_reads :imported_schemas, :precomputed_plan_by_fqn, :hints
          writes :df_module, :df_module_unoptimized

          def run(_errors)
            snast_module = get_state(:snast_module, required: true)
            registry = get_state(:registry, required: true)
            input_table = get_state(:input_table, required: true)
            imported_schemas = get_state(:imported_schemas, required: false) || {}

            lowered = Kumi::IR::DF::Lower.new(
              snast_module:,
              registry:,
              input_table:
            ).call
            joint_name = add_joint_evaluator(lowered, snast_module, get_state(:hints, required: false) || {})

            context = {
              registry:,
              input_table:,
              imported_schemas:,
              input_plans: get_state(:precomputed_plan_by_fqn, required: false) || {}
            }
            optimized = Kumi::IR::DF::Pipeline.run(graph: lowered, context:)
            guard_joint_size!(optimized.fetch_function(joint_name))

            state.with(:df_module_unoptimized, lowered.freeze)
                 .with(:df_module, optimized.freeze)
          end

          private

          def guard_joint_size!(function)
            count = function.blocks.sum { |block| block.instructions.size }
            limit = Kumi.configuration.max_inlined_instructions
            return if count <= limit

            raise Kumi::Core::Errors::ConfigurationError,
                  "joint evaluator dependency inlining produced #{count} instructions (limit #{limit}); " \
                  "raise Kumi.configuration.max_inlined_instructions or split the schema"
          end

          def add_joint_evaluator(graph, snast_module, hints)
            outputs = snast_module.decls.select do |name, decl|
              decl.kind == :value && !hints.fetch(name, {})[:inline]
            end

            # The internal name must never replace a user declaration.
            joint_name = :__kumi_evaluate
            joint_name = :"_#{joint_name}" while graph.functions.key?(joint_name)
            block = Kumi::IR::Base::Block.new(name: :entry)
            function = Kumi::IR::DF::Function.new(name: joint_name, blocks: [block])
            builder = Kumi::IR::DF::Builder.new(ir_module: graph, function: function)
            refs = outputs.map.with_index do |(name, decl), index|
              stamp = decl.body.meta.fetch(:stamp)
              builder.decl_ref(
                result: :"joint_value_#{index}", name:, axes: stamp[:axes], dtype: stamp[:dtype], metadata: { joint_output: true }
              )
            end
            builder.make_object(
              result: :joint_result, inputs: refs, keys: outputs.keys, axes: [],
              dtype: Kumi::Core::Types.scalar(:hash), metadata: { joint_root: true }
            )
            graph.add_function(function)
            joint_name
          end
        end
      end
    end
  end
end
