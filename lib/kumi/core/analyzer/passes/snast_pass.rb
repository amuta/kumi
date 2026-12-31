# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        # Materialize the projections selected by dimensional analysis. Later
        # passes can consume the paths directly, including self-pair sides.
        class SNASTPass < PassBase
          reads :nast_module, :metadata_table, :declaration_table, :registry
          writes :snast_module

          def run(_errors)
            @metadata = metadata_table
            @declarations = declaration_table
            @registry = registry
            @conditions = {}
            @groups = {}
            state.with(:snast_module, nast_module.accept(self).freeze)
          end

          def visit_module(mod)
            mod.class.new(decls: mod.decls.transform_values { |d| d.accept(self) })
          end

          def visit_declaration(d)
            node = d.class.new(id: d.id, name: d.name, body: d.body.accept(self), loc: d.loc, meta: { kind: d.kind })
            stamp!(node, @declarations.fetch(d.name))
          end

          def visit_const(n) = stamp!(n.class.new(id: n.id, value: n.value, loc: n.loc), meta_for(n))
          def visit_input_ref(n) = stamp!(n.class.new(id: n.id, path: n.path.dup, loc: n.loc), meta_for(n))
          def visit_ref(n) = stamp!(n.class.new(id: n.id, name: n.name, loc: n.loc), meta_for(n))

          def visit_index_ref(n)
            stamp!(n.class.new(id: n.id, name: n.name, input_fqn: n.input_fqn, loc: n.loc), meta_for(n))
          end

          def visit_tuple(n)
            m = meta_for(n)
            stamp!(n.class.new(id: n.id, args: aligned_args(n, m), loc: n.loc), m)
          end

          def visit_hash(n)
            m = meta_for(n)
            values = n.pairs.map { |pair| pair.value.accept(self) }
            pairs = n.pairs.zip(m.fetch(:links), values).map do |pair, link, raw|
              value = pull(raw, link)
              out = NAST::Pair.new(id: pair.id, key: pair.key, value: value, loc: pair.loc)
              stamp!(out, meta_for(pair).merge(rows: m.fetch(:rows)))
            end
            stamp!(n.class.new(id: n.id, pairs: pairs, loc: n.loc), m)
          end

          def visit_call(n)
            m = meta_for(n)
            case m.fetch(:kind)
            when :where
              value = m.fetch(:value).accept(self)
              condition = n.args.last.accept(self)
              rows = m.fetch(:rows)
              value_link, predicate_link = m.fetch(:links)
              @conditions[rows] = pull(condition, predicate_link)
              pull(pull(value, value_link), m.fetch(:link))
            when :project
              # Register the target's predicates without materializing its
              # representative value in the projected result.
              n.args.first.accept(self)
              pull(n.args.last.accept(self), m.fetch(:link))
            when :identity then n.args.first.accept(self)
            when :pull then pull(n.args.first.accept(self), m.fetch(:link))
            when :reduce
              arg = n.args.fetch(0).accept(self)
              fn = m.fetch(:function).to_sym
              node = if m[:link]
                       rows = m.fetch(:rows)
                       arg = pull(arg, m.fetch(:lift)) if m[:lift]
                       return group_domain(rows, arg, n.loc) if fn == :distinct

                       given = m.fetch(:link).steps.last == rows ? [@groups.fetch(rows).arg] : []
                       NAST::Reduce.new(id: n.id, fn:, link: m.fetch(:link), arg:, given:, loc: n.loc)
                     else
                       NAST::Fold.new(id: n.id, fn:, arg:, loc: n.loc)
                     end
              stamp!(node, m)
            else
              fn = m.fetch(:function).to_sym
              args = aligned_args(n, m)
              node = if @registry.select?(fn)
                       NAST::Select.new(id: n.id, cond: args[0], on_true: args[1], on_false: args[2], loc: n.loc)
                     else
                       n.class.new(id: n.id, fn:, args:, opts: n.opts, loc: n.loc)
                     end
              stamp!(node, m)
            end
          end

          def visit_import_call(n)
            m = meta_for(n)
            args = aligned_args(n, m)
            bindings = m.fetch(:bindings)
            context = bindings.fetch(RowSet.one)
            given = operands_for(context.path_to(RowSet.one))
            node = n.class.new(
              id: n.id, fn_name: n.fn_name, args:,
              input_mapping_keys: n.input_mapping_keys, source_module: n.source_module,
              loc: n.loc, meta: { bindings:, given: }
            )
            m.fetch(:conditions).each do |rows, (predicate, link)|
              @conditions[rows] ||= pull(predicate.accept(self), link)
            end
            m.fetch(:groups).each { |rows, key| group_domain(rows, key.accept(self), n.loc) }
            stamp!(node, m)
          end

          private

          def group_domain(rows, key, loc)
            @groups[rows] ||= begin
              node = NAST::Reduce.new(fn: :distinct, link: rows.group_path, arg: key, given: [key], loc:)
              stamp!(node, rows:, type: key.meta.fetch(:stamp).fetch(:dtype))
            end
          end

          def aligned_args(n, meta)
            # Resolve every child before inserting pulls. An earlier argument
            # may need a predicate introduced by a later sibling.
            n.args.map { |arg| arg.accept(self) }.map.with_index do |child, index|
              meta[:links] ? pull(child, meta[:links].fetch(index)) : child
            end
          end

          def operands_for(link)
            link.pull_domains.map { |rows| rows.where? ? @conditions.fetch(rows) : @groups.fetch(rows) }.freeze
          end

          def pull(arg, link)
            return arg if link.identity?

            node = NAST::Pull.new(link:, arg:, given: operands_for(link), loc: arg.loc)
            stamp!(node, rows: link.from, type: arg.meta.fetch(:stamp).fetch(:dtype))
          end

          def stamp!(node, meta)
            node.meta[:stamp] = { rows: meta.fetch(:rows), dtype: meta.fetch(:type) }.freeze
            node
          end

          def meta_for(node) = @metadata.fetch("#{node.class}_#{node.id}")
        end
      end
    end
  end
end
