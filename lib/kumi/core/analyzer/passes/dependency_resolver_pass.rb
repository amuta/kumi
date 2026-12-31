# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class DependencyResolverPass < PassBase
          reads :declarations, :input_metadata, :imported_schemas
          writes :dependencies, :dependents, :leaves

          # Enhanced edge with conditional flag and cascade metadata
          DependencyEdge = Struct.new(:to, :type, :via, :conditional, :cascade_owner, keyword_init: true) do
            def initialize(to:, type:, via:, conditional: false, cascade_owner: nil)
              super
              freeze
            end
          end

          include Syntax

          def run(errors)
            definitions = get_state(:declarations)

            dependency_graph = Hash.new { |h, k| h[k] = [] }
            reverse_dependencies = Hash.new { |h, k| h[k] = [] }
            leaf_map = Hash.new { |h, k| h[k] = Set.new }

            each_decl do |decl|
              # Traverse the expression for each declaration, passing context down
              visit_with_context(decl.expression, { decl_name: decl.name }) do |node, context|
                process_node(node, decl, dependency_graph, reverse_dependencies, leaf_map, definitions, errors, context)
              end
            end

            # Compute transitive closure of reverse dependencies
            transitive_dependents = compute_transitive_closure(reverse_dependencies)

            state.with(:dependencies, dependency_graph.transform_values(&:freeze).freeze)
                 .with(:dependents, transitive_dependents.freeze)
                 .with(:leaves, leaf_map.transform_values(&:freeze).freeze)
          end

          private

          def process_node(node, decl, graph, reverse_deps, leaves, definitions, errors, context)
            case node
            when DeclarationReference
              report_error(errors, "undefined reference to `#{node.name}`", location: node.loc) unless definitions.key?(node.name)

              # Determine if this is a conditional dependency
              conditional = context[:in_cascade_branch] || context[:in_cascade_base] || false
              cascade_owner = conditional ? (context[:cascade_owner] || context[:decl_name]) : nil

              add_dependency_edge(graph, reverse_deps, decl.name, node.name, :ref, context[:via],
                                  conditional: conditional,
                                  cascade_owner: cascade_owner)
            when CallExpression
              # A named grouping can appear later in the source. Schedule it
              # exactly like a referenced declaration, before its reductions.
              target = node.opts&.[](:to)
              target = target.value if target.is_a?(Literal)
              if (target.is_a?(String) || target.is_a?(Symbol)) && definitions.key?(target.to_sym) &&
                 !%i[one parent left right source].include?(target.to_sym)
                add_dependency_edge(graph, reverse_deps, decl.name, target.to_sym, :ref, node.fn_name)
              end
            when InputReference
              add_dependency_edge(graph, reverse_deps, decl.name, node.name, :key, context[:via])
              leaves[decl.name] << node
            when InputElementReference
              # adds the root input declaration as a dependency
              add_dependency_edge(graph, reverse_deps, decl.name, node.path.first, :key, context[:via])
            when ImportCall
              # Check that imported name exists
              imported_schemas = get_state(:imported_schemas) || {}
              unless imported_schemas.key?(node.fn_name)
                report_error(errors, "undefined import reference `#{node.fn_name}`",
                             location: node.loc)
              end

              add_dependency_edge(graph, reverse_deps, decl.name, node.fn_name, :import_call, node.fn_name)
            when Literal
              leaves[decl.name] << node
            end
          end

          def add_dependency_edge(graph, reverse_deps, from, to, type, via, conditional: false, cascade_owner: nil)
            edge = DependencyEdge.new(to:, type:, via:, conditional:, cascade_owner:)
            graph[from] << edge
            reverse_deps[to] << from
          end

          # Custom visitor that understands cascade structure
          def visit_with_context(node, context = {}, &block)
            return unless node

            yield(node, context)

            case node
            when CascadeExpression
              node.cases.each do |when_case|
                visit_with_context(when_case.condition, context, &block)
                # Visit result expressions as conditional dependencies
                conditional_context = context.merge(in_cascade_branch: true, cascade_owner: context[:decl_name])
                visit_with_context(when_case.result, conditional_context, &block)
              end

            when CallExpression
              new_context = context.merge(via: node.fn_name)
              node.children.each { |child| visit_with_context(child, new_context, &block) }
            else
              node.children.each { |child| visit_with_context(child, context, &block) } if node.respond_to?(:children)
            end
          end

          def compute_transitive_closure(reverse_dependencies)
            reverse_dependencies.keys.to_h do |key|
              visited = Set.new
              to_visit = [key]
              dependents = Set.new

              while to_visit.any?
                current = to_visit.shift
                next if visited.include?(current)

                visited.add(current)

                direct_dependents = reverse_dependencies[current] || []
                direct_dependents.each do |dependent|
                  next if visited.include?(dependent)

                  dependents << dependent
                  to_visit << dependent
                end
              end

              [key, dependents.to_a]
            end
          end
        end
      end
    end
  end
end
