# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class NASTDimensionalAnalyzerPass < PassBase
          reads :nast_module, :input_table, :registry
          optional_reads :imported_schemas, :macro_calls
          writes :metadata_table, :declaration_table

          def run(errors)
            declarations = analyze(errors)
            state.with(:metadata_table, @metadata_table.freeze)
                 .with(:declaration_table, declarations.transform_values { |m| m.except(:request).freeze }.freeze)
          end

          protected

          # Pending right sides belong to expression analysis only. Importers
          # analyze source expressions here too, before emitting their SNAST.
          def analyze(errors)
            @inputs = input_table.to_h { |plan| [plan.path_fqn, plan] }
            @registry = registry
            @metadata_table = {}
            @declarations = {}
            @import_signatures = {}

            nast_module.decls.each do |name, decl|
              @current_decl_loc = decl.loc
              Array(macro_calls && macro_calls[name]).each do |call|
                types = call.args.map { |arg| analyze_expression(arg, errors).fetch(:type) }
                @registry.resolve(call.fn, types)
              rescue Core::Functions::OverloadResolver::ResolutionError => e
                halt_pass!(errors, e.message, location: loc_of(call), type: :type)
              end
              body = analyze_expression(decl.body, errors)
              @declarations[name] = body.slice(:rows, :type, :request, :input_path).merge(kind: decl.kind).freeze
            end
            @declarations
          end

          private

          def analyze_expression(expr, errors)
            analysis =
              case expr
              when NAST::Call then analyze_call_expression(expr, errors)
              when NAST::ImportCall then analyze_import_call(expr, errors)
              when NAST::InputRef
                entry = @inputs.fetch(expr.path_fqn)
                { type: entry.dtype, rows: entry.rows, input_path: entry.source_path }
              when NAST::IndexRef
                { type: Types.scalar(:integer), rows: @inputs.fetch(expr.input_fqn).rows }
              when NAST::Const then { type: Types.normalize(expr.value.class), rows: RowSet.one }
              when NAST::Ref then @declarations.fetch(expr.name)
              when NAST::Hash, NAST::Tuple
                values = expr.children.map { |e| analyze_expression(e, errors) }
                dtype = expr.is_a?(NAST::Tuple) ? Types.tuple(values.map { |v| v[:type] }) : Types.scalar(:hash)
                combine(values).merge(type: dtype)
              when NAST::Pair then analyze_expression(expr.value, errors).slice(:rows, :request).merge(type: Types.scalar(:pair))
              else raise Errors::CompilerBug, "unknown NAST node type: #{expr.class}"
              end

            @metadata_table[node_id(expr)] = analysis.except(:request).freeze
            analysis
          rescue ArgumentError => e
            halt_pass!(errors, e.message, location: loc_of(expr))
          end

          def analyze_call_expression(call, errors)
            return analyze_distinct(call, errors) if call.fn == :distinct
            return analyze_projection(call, errors) if %i[where pull].include?(call.fn)
            return analyze_pairing(call, errors) if %i[cross outer].include?(call.fn)

            arg_metadata = call.args.map { |arg| analyze_expression(arg, errors) }
            arg_types = arg_metadata.map { |m| m[:type] }

            # Ensure all arg_types are Type objects (defensive programming)
            arg_types = arg_types.map do |t|
              case t
              when Types::Type
                t
              when :array
                # :array is actually an ArrayType marker, not a scalar kind
                Types.array(Types.scalar(:any))
              when :hash
                Types.scalar(:hash)
              when Symbol
                # Try to normalize as scalar kind
                Types.normalize(t)
              else
                # Already a Type object or unknown format
                t
              end
            end

            # Step 2: Resolve function using type-aware overload resolution
            begin
              resolved_fn_id = @registry.resolve(call.fn.to_s, arg_types)
              function_spec = @registry.function(resolved_fn_id)
              debug "    Resolved '#{call.fn}' with types #{arg_types.inspect} to #{resolved_fn_id}"
            rescue Core::Functions::OverloadResolver::ResolutionError => e
              # Type-aware overload resolution failed: record the located error
              # and stop — there is no resolved function to continue with.
              report_type_error(
                errors,
                e.message,
                location: loc_of(call),
                context: {
                  function: call.fn.to_s,
                  arg_types: arg_types
                }
              )
              throw Passes::PassBase::HALT
            rescue StandardError => e
              # Other function resolution errors
              report_semantic_error(
                errors,
                "Function resolution error for '#{call.fn}': #{e.message}",
                location: loc_of(call),
                context: { function: call.fn.to_s }
              )
              throw Passes::PassBase::HALT
            end

            # Step 3: Compute result type
            named_types =
              if function_spec.params.size == arg_types.size
                Hash[function_spec.param_names.zip(arg_types)]
              else
                { function_spec.param_names.first => arg_types } # variadic TODO: this is a hack
              end

            begin
              result_type = function_spec.dtype_rule.call(named_types)
            rescue StandardError => e
              report_type_error(
                errors,
                "Type rule evaluation failed for #{function_spec.id}: #{e.message}",
                location: call.loc,
                context: {
                  function: function_spec.id,
                  arg_types: arg_types
                }
              )
              throw Passes::PassBase::HALT
            end

            result =
              if function_spec.kind == :reduce && !Types.collection?(arg_types.fetch(0))
                reduction(call, arg_metadata.first, errors)
              elsif function_spec.kind == :reduce && call.opts&.key?(:to)
                halt_pass!(errors, "a collection fold cannot name a row target", location: loc_of(call))
              elsif %i[shift roll].include?(function_spec.id.to_sym)
                # The offset is a literal parameter, not a lifted value.
                arg_metadata.first.slice(:rows, :request)
              else
                combine(arg_metadata)
              end
            result.merge(function: function_spec.id, kind: function_spec.kind, type: result_type)
          end

          def analyze_distinct(call, errors)
            halt_pass!(errors, "distinct expects one key", location: loc_of(call)) unless call.args.size == 1
            key = analyze_expression(call.args.first, errors)
            dtype = key.fetch(:type)
            unless dtype.is_a?(Types::ScalarType) && %i[integer float boolean string].include?(dtype.kind)
              halt_pass!(errors, "distinct expects a scalar integer, float, boolean or string key", location: loc_of(call), type: :type)
            end
            rows = RowSet.distinct(key.fetch(:rows), call.meta.fetch(:key))
            { kind: :reduce, function: :distinct, type: dtype, rows:, link: rows.group_path }
          end

          def reduction(call, value, errors)
            source = value.fetch(:rows)
            target = call.opts&.[](:to)
            grouping = @declarations.dig(target&.to_sym, :rows)
            if grouping&.distinct?
              unless source.one? || grouping.source == source
                halt_pass!(errors, "cannot group #{source} by #{target} on #{grouping.source}. Define distinct on the same rows.",
                           location: loc_of(call))
              end
              return { rows: grouping, link: grouping.group_path, lift: grouping.source.path_to(source) }
            end
            halt_pass!(errors, "reduce function called on a non-collection scalar: #{value[:type]}", location: loc_of(call)) if source.one?
            link = source.reduction_path(target)
            { rows: link.to, link: link }
          end

          # A declared array names its container. A filter on the array
          # selects its declared elements, which can be scalars or objects.
          def projection_value(node, errors)
            value = analyze_expression(node, errors)
            return [node, value] unless Types.array?(value[:type]) && value[:input_path]

            path = value.fetch(:input_path)
            child = @inputs.each_value.find do |entry|
              entry.source_path.length == path.length + 1 && entry.source_path.take(path.length) == path
            end
            return [node, value] unless child

            element = NAST::InputRef.new(path: child.source_path.dup, loc: node.loc)
            [element, analyze_expression(element, errors)]
          end

          def analyze_projection(call, errors)
            halt_pass!(errors, "#{call.fn} expects two arguments", location: loc_of(call)) unless call.args.size == 2
            node, source = projection_value(call.args.first, errors)
            arg = analyze_expression(call.args.last, errors)
            if call.fn == :pull
              rows = source.fetch(:rows)
              requested = arg.fetch(:rows)
              if arg[:request]
                rows = RowSet.pair(rows, requested) unless rows.right_path_to(requested)
                path = rows.right_path_to(requested)
              else
                path = rows.path_to(requested)
              end
              halt_pass!(errors, "cannot pull #{requested} onto #{rows}", location: loc_of(call)) unless path
              return { kind: :project, rows:, type: arg[:type], link: path }
            end

            unless arg[:type] == Types.scalar(:boolean)
              halt_pass!(errors, "where requires a boolean condition, got #{arg[:type]}", location: loc_of(call), type: :type)
            end
            context = combine([source, arg])
            rows = RowSet.where(context.fetch(:rows), call.meta.fetch(:key))
            { kind: :where, type: source.fetch(:type), rows:, value: node,
              links: context.fetch(:links), link: rows.path_to(rows.source) }
          end

          def analyze_pairing(call, errors)
            halt_pass!(errors, "#{call.fn} expects exactly one argument", location: loc_of(call)) unless call.args.size == 1
            value = analyze_expression(call.args.first, errors)
            source = value.fetch(:rows)
            halt_pass!(errors, "#{call.fn} requires an array argument (got a scalar)", location: loc_of(call)) if source.one?

            return { type: value[:type], rows: source, request: true, kind: :identity } if call.fn == :outer

            rows = RowSet.pair(source, source, over: source.reduction_path.to)
            { type: value[:type], rows: rows, link: rows.right_path_to(source), kind: :pull }
          end

          # Resolve all arguments together. An expression of scalars and
          # requests on one source is computed there until an ordinary
          # non-scalar argument supplies its left side.
          def combine(values)
            requests, ordinary = values.partition { |m| m[:request] }
            rows = RowSet.combine(ordinary.map { |m| m.fetch(:rows) })
            pending = rows.one? && !requests.empty?
            sources = requests.map { |m| m.fetch(:rows) }.uniq
            if pending
              raise ArgumentError, "cannot combine outer requests for #{sources.join(' and ')} without a left side" if sources.size > 1

              rows = sources.first
            else
              sources.each { |source| rows = RowSet.pair(rows, source) unless rows.right_path_to(source) }
            end

            links = values.map do |m|
              source = m.fetch(:rows)
              m[:request] && !pending ? rows.right_path_to(source) : rows.path_to(source)
            end
            { rows: rows, request: pending, links: links.freeze }
          end

          def analyze_import_call(call, errors)
            args = call.args.map { |arg| analyze_expression(arg, errors) }
            context = combine(args)
            import = imported_schemas&.fetch(call.fn_name, nil)
            halt_pass!(errors, "imported function `#{call.fn_name}` not found", node: call) unless import
            child = import.fetch(:analyzed_state)
            signature = @import_signatures[call.fn_name] ||=
              self.class.new(import[:source_root], child).analyze(errors).fetch(call.fn_name)

            bindings = { RowSet.one => context.fetch(:rows) }
            actuals = call.input_mapping_keys.zip(args).to_h.transform_keys(&:to_sym)
            child[:input_table].each do |plan|
              next unless plan.element_rows

              root, *tail = plan.source_path
              actual = actuals[root]
              next unless actual

              caller_path = actual[:input_path]
              mapped = caller_path && @inputs[(caller_path + tail).join(".")]&.element_rows
              halt_pass!(errors, "import `#{call.fn_name}` requires an array input for #{plan.path_fqn}", node: call) unless mapped
              bindings[plan.element_rows] = mapped
            end

            arguments = call.meta.fetch(:arguments)
            bindings[:input_arguments] = arguments
            rows = signature.fetch(:rows).remap(one: context[:rows], arguments:) { |input| bindings.fetch(input) }
            # A caller-side pull may need a predicate which was computed only
            # inside the callee. Resolve it on the bound inputs in this scope.
            conditions = (rows.conditions - context[:rows].conditions).to_h do |where|
              predicate = where.condition.to_nast(call.loc)
              result = analyze_expression(predicate, errors)
              link = result[:request] && where.source.right_path_to(result[:rows])
              link ||= where.source.path_to(result[:rows])
              halt_pass!(errors, "cannot project imported condition on #{result[:rows]} onto #{where.source}", node: call) unless link
              [where, [predicate, link]]
            end
            groups = (rows.groupings - context[:rows].groupings).to_h do |group|
              key = group.key.to_nast(call.loc)
              analyze_expression(key, errors)
              [group, key]
            end
            { rows: rows, request: signature[:request] || context[:request], type: signature[:type],
              conditions:, groups:, links: context.fetch(:links), bindings: bindings.freeze }
          end

          # Best available location for an error about `call`. Prefer the call's
          # own loc; many operator-built calls (input.a + input.b) have none, so
          # fall back to the first argument that carries a loc, then to the
          # enclosing declaration. This keeps row/type errors pointing at real
          # source even when the operator node itself was never stamped.
          def loc_of(call)
            call.loc || first_arg_loc(call) || @current_decl_loc
          end

          def first_arg_loc(node)
            return nil unless node.respond_to?(:args) && node.args

            node.args.each do |arg|
              loc = arg.loc || (arg.respond_to?(:args) ? first_arg_loc(arg) : nil)
              return loc if loc
            end
            nil
          end

          def node_id(node) = "#{node.class}_#{node.id}"
        end
      end
    end
  end
end
