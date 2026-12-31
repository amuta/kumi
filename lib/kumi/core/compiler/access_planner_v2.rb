# frozen_string_literal: true

module Kumi
  module Core
    module Compiler
      class AccessPlannerV2
        attr_reader :plans, :index_table

        DEFAULTS = { on_missing: :error, key_policy: :indifferent }.freeze
        def self.plan(meta, options = {}, debug_on: false) = new(meta, options, debug_on:).plan

        def initialize(meta, options = {}, debug_on: false)
          @meta         = meta
          @debug_on     = debug_on
          @defaults     = DEFAULTS.merge(options.transform_keys(&:to_sym))
          @plans        = []
          @index_table  = {}
        end

        def plan
          @meta.each do |root_name, node|
            steps = [{ kind: :property_access, key: root_name.to_s }]
            walk([root_name.to_sym], node, steps, RowSet.one)
          end

          @plans.sort_by!(&:path_fqn)
          self
        end

        private

        def walk(path, node, steps, rows)
          fqn = path.join(".")
          if node.container == :array
            elements = RowSet.input(path, parent: rows)
            steps += [{ kind: :array_loop, path: fqn }]
            emit_index(node.define_index, fqn, steps, elements) if node.define_index
          end
          add_plan(fqn, path, steps, rows, infer_node_dtype(node), elements)

          node.children&.each do |name, child|
            edge = node.child_steps.fetch(name.to_sym)
            walk(path + [name.to_sym], child, steps + edge, elements || rows)
          end
        end

        def emit_index(name, fqn, steps, rows)
          index_fqn = "#{fqn}.__index(#{name})"
          add_plan(index_fqn, [], steps + [{ kind: :element_access }], rows, Types.scalar(:integer))
          @index_table[name] = { fqn: index_fqn }.freeze
        end

        def add_plan(fqn, path, steps, rows, dtype, elements = nil)
          puts "#{fqn} | rows: #{rows} | dtype: #{dtype}" if @debug_on
          @plans << Analyzer::InputPlan.new(
            source_path: path.freeze,
            rows: rows,
            element_rows: elements,
            dtype: dtype,
            key_policy: @defaults[:key_policy],
            missing_policy: @defaults[:on_missing],
            navigation_steps: steps.freeze,
            path_fqn: fqn
          ).freeze
        end

        def infer_node_dtype(node)
          case node.container
          when :array
            Kumi::Core::Types.array(array_element_type(node))
          else
            coerce_scalar_type(node.type)
          end
        end

        def array_element_type(node)
          return Kumi::Core::Types.scalar(:any) unless node.children && !node.children.empty?

          if node.children.size == 1
            infer_node_dtype(node.children.values.first)
          else
            # TODO: encode structured element types instead of collapsing to hash.
            Kumi::Core::Types.scalar(:hash)
          end
        end

        def coerce_scalar_type(kind)
          return kind if kind.is_a?(Kumi::Core::Types::Type)
          return Kumi::Core::Types.scalar(:any) if kind.nil?

          if kind.is_a?(Symbol) && Kumi::Core::Types::Registry.kind?(kind)
            Kumi::Core::Types.scalar(kind)
          else
            Kumi::Core::Types.scalar(:any)
          end
        end
      end
    end
  end
end
