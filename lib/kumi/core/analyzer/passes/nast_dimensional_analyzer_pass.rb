# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class NASTDimensionalAnalyzerPass < PassBase
          reads :nast_module, :input_table, :registry
          optional_reads :imported_schemas, :macro_calls
          writes :metadata_table, :declaration_table, :cross_axes, :outer_axes
          def run(errors)
            nast_module  = get_state(:nast_module, required: true)
            @input_table = get_state(:input_table, required: true)
            @registry = get_state(:registry, required: true)

            @metadata_table    = {}
            @declaration_table = {}
            @cross_axes        = {}
            @outer_axes        = {}

            debug "Analyzing NAST module with #{nast_module.decls.size} declarations"

            nast_module.decls.each { |name, decl| analyze_declaration(name, decl, errors) }

            debug "Generated metadata_table with #{@metadata_table.size} entries"
            debug "Generated declaration_table with #{@declaration_table.size} entries"

            state.with(:metadata_table, @metadata_table.freeze)
                 .with(:declaration_table, @declaration_table.freeze)
                 .with(:cross_axes, @cross_axes.freeze)
                 .with(:outer_axes, @outer_axes.freeze)
          end

          private

          def analyze_declaration(name, decl, errors)
            debug "Analyzing #{name}"
            # Operator-built calls (input.a + input.b) often carry no loc of
            # their own; keep the enclosing declaration's loc as a fallback so
            # axis/scope errors still point somewhere real instead of nowhere.
            @current_decl_loc = decl.loc
            Array(macro_calls && macro_calls[name]).each do |call|
              types = call.args.map { |arg| analyze_expression(arg, errors).fetch(:type) }
              @registry.resolve(call.fn, types)
            rescue Core::Functions::OverloadResolver::ResolutionError => e
              halt_pass!(errors, e.message, location: loc_of(call), type: :type)
            end
            result_metadata = analyze_expression(decl.body, errors)

            decl_metadata = {
              kind: decl.kind,
              result_type: result_metadata[:type],
              result_scope: result_metadata[:scope],
              target_name: name
            }.freeze

            @metadata_table[node_id(decl)] = decl_metadata
            @declaration_table[name] = decl_metadata

            debug "  #{name}: #{result_metadata[:type]} in scope #{result_metadata[:scope].inspect}"
          end

          def analyze_expression(expr, errors)
            case expr
            when Kumi::Core::NAST::Call         then analyze_call_expression(expr, errors)
            when Kumi::Core::NAST::ImportCall   then analyze_import_call(expr, errors)
            when Kumi::Core::NAST::Tuple        then analyze_tuple(expr, errors)
            when Kumi::Core::NAST::InputRef     then analyze_input_ref(expr)
            when Kumi::Core::NAST::IndexRef     then analyze_index_ref(expr, errors)
            when Kumi::Core::NAST::Const        then analyze_const(expr)
            when Kumi::Core::NAST::Pair         then analyze_pair(expr, errors)
            when Kumi::Core::NAST::Ref          then analyze_declaration_ref(expr)
            when Kumi::Core::NAST::Hash         then analyze_hash(expr, errors)

            else
              raise Kumi::Core::Errors::CompilerBug, "unknown NAST node type: #{expr.class}"
            end
          end

          def analyze_call_expression(call, errors)
            return analyze_cross(call, errors) if call.fn == :cross
            return analyze_outer(call, errors) if call.fn == :outer

            # Step 1: Analyze arguments to get their types and scopes
            arg_metadata = call.args.map { |arg| analyze_expression(arg, errors) }
            arg_types    = arg_metadata.map { |m| m[:type] }
            arg_scopes   = arg_metadata.map { |m| m[:scope] }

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

            debug "    Call #{call.fn}: arg_scopes=#{arg_scopes.inspect}, arg_types=#{arg_types.inspect}"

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

            over_collection = arg_types.size == 1 && Types.collection?(arg_types[0])
            # Axis-merge failures originate deep in the scope math without a node
            # in scope; attach the call's location here and route through the one
            # reporting channel instead of letting the bare error escape.
            result_scope =
              begin
                compute_result_scope(function_spec, arg_scopes, over_collection)
              rescue Kumi::Core::Errors::SemanticError => e
                halt_pass!(errors, e.message, location: loc_of(call))
              end

            @metadata_table[node_id(call)] = {
              function: function_spec.id,
              kind: function_spec.kind,
              params: function_spec.params,
              result_type: result_type,
              result_scope: result_scope,
              arg_types: arg_types,
              arg_scopes: arg_scopes,
              last_axis_token: (function_spec.kind == :reduce ? (arg_scopes.first || []).last : nil) # TODO: REMOVE
            }.freeze

            debug "    Call #{function_spec.id}: (#{arg_types.join(', ')}) -> #{result_type} in #{result_scope.inspect}"
            { type: result_type, scope: result_scope }
          end

          # `cross(v)` re-exposes v's carrier under a fresh, independent axis so
          # the same array can be combined with itself into a rank-2 (A x A')
          # intermediate. It is the broadcast-dual of a reduction: reduction drops
          # the innermost axis token, cross appends a new one over the same
          # carrier. A later `fn(:sum, ...)` over the rank-2 value reduces the new
          # (innermost) axis back to A.
          def analyze_cross(call, errors)
            halt_pass!(errors, "cross expects exactly one argument", location: call.loc) unless call.args.size == 1

            inner = analyze_expression(call.args.first, errors)
            src_scope = Array(inner[:scope])
            halt_pass!(errors, "cross requires an array argument (got a scalar)", location: call.loc) if src_scope.empty?

            parent_axis = src_scope.last
            child_axis  = :"#{parent_axis}__x"
            result_scope = src_scope + [child_axis]

            @cross_axes[child_axis] = parent_axis

            @metadata_table[node_id(call)] = {
              function: call.fn,
              kind: :cross,
              cross_axis: child_axis,
              source_axis: parent_axis,
              result_type: inner[:type],
              result_scope: result_scope,
              arg_scopes: [src_scope]
            }.freeze

            debug "    Cross: #{src_scope.inspect} -> #{result_scope.inspect} (new axis #{child_axis})"
            { type: inner[:type], scope: result_scope }
          end

          # `outer(v)` re-exposes a value from a DIFFERENT array as a fresh inner
          # axis. Unlike cross (which mints a `__x` alias over the SAME carrier),
          # outer keeps the source's real axis but tags it as "free": when later
          # combined with an unrelated outer scope, the free axis attaches as the
          # innermost axis instead of erroring. That turns `pixel_x - outer(lx)`
          # into a (pixels x lights) grid, which `fn(:sum, ...)` reduces back.
          def analyze_outer(call, errors)
            halt_pass!(errors, "outer expects exactly one argument", location: call.loc) unless call.args.size == 1

            inner = analyze_expression(call.args.first, errors)
            src_scope = Array(inner[:scope])
            halt_pass!(errors, "outer requires an array argument (got a scalar)", location: call.loc) if src_scope.empty?

            # Mint a distinct axis alias for the outer carrier so it never clashes
            # with a direct use of the same array, and tag it free so the merge
            # rule appends it as an inner axis against the surrounding scope.
            source_axis = src_scope.last
            outer_axis  = :"#{source_axis}__o"
            result_scope = src_scope[0...-1] + [outer_axis]
            @outer_axes[outer_axis] = source_axis

            @metadata_table[node_id(call)] = {
              function: call.fn,
              kind: :outer,
              outer_axis: outer_axis,
              source_axis: source_axis,
              result_type: inner[:type],
              result_scope: result_scope,
              arg_scopes: [src_scope]
            }.freeze

            debug "    Outer: #{src_scope.inspect} -> #{result_scope.inspect} (free axis #{outer_axis} over #{source_axis})"
            { type: inner[:type], scope: result_scope }
          end

          def analyze_import_call(call, errors)
            # Analyze arguments
            arg_metadata = call.args.map { |arg| analyze_expression(arg, errors) }
            arg_types = arg_metadata.map { |m| m[:type] }
            arg_scopes = arg_metadata.map { |m| m[:scope] }

            # Get the imported schemas from state
            imported_schemas = get_state(:imported_schemas, required: false) || {}
            import_meta = imported_schemas[call.fn_name]

            unless import_meta
              report_error(errors, "imported function `#{call.fn_name}` not found", location: call.loc)
              return { type: Types.scalar(:any), scope: [] }
            end

            # Get the analyzed state of the source schema
            analyzed_state = import_meta[:analyzed_state]
            src_declaration_table = analyzed_state[:declaration_table] || {}

            # Look up the imported declaration in the source schema
            src_decl_meta = src_declaration_table[call.fn_name]
            unless src_decl_meta
              report_error(errors, "declaration `#{call.fn_name}` not found in imported schema", location: call.loc)
              return { type: Types.scalar(:any), scope: [] }
            end

            result_type = src_decl_meta[:result_type] || Types.scalar(:any)
            # ImportCall broadcasts over argument scopes (like elementwise functions)
            result_scope = lub_by_prefix(arg_scopes)

            @metadata_table[node_id(call)] = {
              kind: :import_call,
              result_type: result_type,
              result_scope: result_scope,
              imported_fn: call.fn_name,
              arg_types: arg_types,
              arg_scopes: arg_scopes
            }.freeze

            debug "    ImportCall #{call.fn_name}: -> #{result_type} in #{result_scope.inspect}"
            { type: result_type, scope: result_scope }
          end

          def analyze_tuple(node, errors)
            elems           = node.args.map { |e| analyze_expression(e, errors) }
            element_types   = elems.map { |m| m[:type] }
            element_scopes  = elems.map { |m| m[:scope] }
            result_scope    = lub_by_prefix(element_scopes)

            # Create TupleType from element Types
            result_type = Types.tuple(element_types)

            @metadata_table[node_id(node)] = {
              parameter_names: [],
              result_type: result_type,
              result_scope: result_scope,
              arg_types: element_types,
              arg_scopes: element_scopes,
              last_axis_token: nil
            }.freeze

            debug "    Tuple: (#{element_types.join(', ')}) -> #{result_type} in #{result_scope.inspect}"
            { type: result_type, scope: result_scope }
          end

          def analyze_hash(node, errors)
            fields = node.pairs.map { |e| analyze_expression(e, errors) }
            fields_scopes = fields.map { |m| m[:scope] }
            scope = lub_by_prefix(fields_scopes)
            dtype = Types.scalar(:hash)

            @metadata_table[node_id(node)] = {
              type: dtype,
              scope: scope
            }.freeze
          end

          def analyze_pair(node, errors)
            value_node = analyze_expression(node.value, errors)
            dtype = Types.scalar(:pair)

            @metadata_table[node_id(node)] = {
              type: dtype,
              scope: value_node[:scope]
            }.freeze
          end

          # STRICT: requires entry with :axes and :dtype (no fallbacks)
          def analyze_input_ref(input_ref)
            entry = @input_table.find { |imp| imp[:path_fqn] == input_ref.path_fqn }
            entry or raise Kumi::Core::Errors::CompilerBug, "input path not found in input_table: #{input_ref.path_fqn}"

            axes  = entry.axes
            dtype = entry.dtype

            { type: dtype, scope: axes }
          end

          def analyze_const(node)
            type = Types.normalize(node.value.class)
            meta = { type: type, scope: [] }

            @metadata_table[node_id(node)] = meta
          end

          def analyze_index_ref(node, _errors)
            meta = @input_table.find { _1.path_fqn == node.input_fqn } or
              raise Kumi::Core::Errors::CompilerBug, "no input plan for index ref #{node.name.inspect} (fqn #{node.input_fqn.inspect})"
            axes = Array(meta[:axes])
            type = Types.scalar(:integer)

            debug "    IndexRef #{node.name}: input_fqn=#{node.input_fqn}, axes=#{axes.inspect}"

            @metadata_table[node_id(node)] = { type:, scope: axes }.freeze
            { type:, scope: axes }
          end

          def analyze_declaration_ref(ref)
            meta = @declaration_table.fetch(ref.name)
            @metadata_table[node_id(ref)] = {
              kind: :ref,
              result_type: meta[:result_type],
              result_scope: meta[:result_scope],
              referenced_name: ref.name
            }.freeze
            { type: meta[:result_type], scope: meta[:result_scope] }
          end

          # Best available location for an error about `call`. Prefer the call's
          # own loc; many operator-built calls (input.a + input.b) have none, so
          # fall back to the first argument that carries a loc, then to the
          # enclosing declaration. This keeps axis/type errors pointing at real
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

          def compute_result_scope(function_spec, arg_scopes, over_collection = false)
            case function_spec.kind
            when :elementwise, :constructor
              lub_by_prefix(arg_scopes)
            when :reduce
              if over_collection
                lub_by_prefix(arg_scopes)
              else
                child = arg_scopes.first || []
                child[0...-1]
              end
            else
              []
            end
          end

          def lub_by_prefix(list)
            return [] if list.empty?

            candidate = list.max_by(&:length)
            mergeable = list.all? do |axes|
              axes.each_with_index.all? { |tok, i| candidate[i] == tok }
            end
            return candidate if mergeable

            # Plain prefix merge failed. If the divergence is purely due to `outer`
            # (free) axes, build the outer product: the shared bound prefix plus
            # every free axis encountered, in stable order.
            merged = merge_with_outer_axes(list)
            return merged if merged

            raise Kumi::Core::Errors::SemanticError, axis_merge_error(list)
          end

          # Explain an axis-merge failure in domain terms, distinguishing a plain
          # tree/prefix mismatch from a case that involved `outer` (so the author
          # isn't left guessing why two arrays wouldn't combine).
          def axis_merge_error(list)
            involved_outer = list.flatten.uniq.any? { |a| @outer_axes&.key?(a) }
            bound_of = ->(axes) { axes.reject { |a| @outer_axes&.key?(a) } }
            details = "axes #{list.map(&:inspect).join(' and ')}"

            if involved_outer
              "cannot combine #{details}: their bound axes #{list.map { |a| bound_of.call(a).inspect }.join(' vs ')} " \
                "come from different arrays. `outer` only pairs ONE surrounding array with the outer'd one — " \
                "reduce (e.g. fn(:sum, ...)) one side to a shared level before combining."
            else
              "cannot combine #{details}: they come from different/unrelated arrays and neither axis list is a " \
                "prefix of the other. Reduce one to a shared level (e.g. fn(:sum, ...)) before combining them."
            end
          end

          # Combine axis-lists that diverge only on free (outer-introduced) axes.
          # Each list splits into [bound prefix, free axes]; the bound prefixes
          # must be prefix-compatible, then we append the union of free axes.
          # Returns nil if the lists diverge on a BOUND axis (a real error).
          def merge_with_outer_axes(list)
            return nil if @outer_axes.nil? || @outer_axes.empty?

            bound_lists = []
            free_axes   = []
            list.each do |axes|
              bound_lists << axes.reject { |a| @outer_axes.key?(a) }
              axes.each { |a| free_axes << a if @outer_axes.key?(a) && !free_axes.include?(a) }
            end
            return nil if free_axes.empty?

            bound_candidate = bound_lists.max_by(&:length) || []
            ok = bound_lists.all? do |b|
              b.each_with_index.all? { |tok, i| bound_candidate[i] == tok }
            end
            return nil unless ok

            bound_candidate + free_axes
          end

          def node_id(node) = "#{node.class}_#{node.id}"
        end
      end
    end
  end
end
