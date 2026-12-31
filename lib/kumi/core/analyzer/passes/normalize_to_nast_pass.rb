# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class NormalizeToNASTPass < PassBase
          reads :declarations, :evaluation_order, :index_table, :registry
          optional_reads :imported_schemas
          writes :nast_module, :unfolded_nast_module, :macro_calls

          NAST = Kumi::Core::NAST
          SELECT_ID = Kumi::FunctionRegistry::SELECT_ID

          def run(errors)
            decls = get_state(:declarations)
            order = get_state(:evaluation_order)
            @index_table = get_state(:index_table)
            @registry = get_state(:registry)

            calls = {}
            nast_decls = {}
            order.each do |name|
              ast = decls[name] or next
              @macro_calls = []
              body = normalize_expr(ast.expression, errors)
              calls[name] = @macro_calls unless @macro_calls.empty?
              nast_decls[name] = NAST::Declaration.new(name: name, body: body, loc: ast.loc, meta: { kind: ast.kind })
            end

            nast = NAST::Module.new(decls: nast_decls)
            builder = ExpressionKey::Builder.new(nast_decls, imported_schemas, @registry)
            nast_decls.each_value { |decl| capture_keys(decl.body, builder) }
            debug "NAST decl keys: #{nast.decls.keys.inspect}"
            state.with(:nast_module, nast).with(:unfolded_nast_module, nast).with(:macro_calls, calls)
          end

          private

          def capture_keys(node, builder)
            if node.is_a?(NAST::Call) && %i[where distinct].include?(node.fn) && node.args.any?
              node.meta[:key] = builder.key(node.args.last)
            elsif node.is_a?(NAST::ImportCall)
              node.meta[:arguments] = builder.arguments(node)
            end
            node.children.each { |arg| capture_keys(arg, builder) }
          end

          def normalize_expr(node, errors)
            case node
            when Kumi::Syntax::Literal
              NAST::Const.new(value: node.value, loc: node.loc)

            when Kumi::Syntax::InputReference
              NAST::InputRef.new(path: [node.name], loc: node.loc)

            when Kumi::Syntax::InputElementReference
              NAST::InputRef.new(path: node.path, loc: node.loc)

            when Kumi::Syntax::DeclarationReference
              NAST::Ref.new(name: node.name, loc: node.loc)

            when Kumi::Syntax::ImportCall
              normalize_import_call(node, errors)

            when Kumi::Syntax::CallExpression
              # Special handling section - very clear what's happening
              case node.fn_name
              when :cascade_and
                # Desugar cascade_and into chained binary core.and operations
                normalize_cascade_and(node.args, errors, node.loc)
              when :index
                normalize_index_ref(node, errors, node.loc)
              else
                normalize_call_expression(node, errors)
              end
            when Kumi::Syntax::CascadeExpression
              normalize_cascade(node, errors)
            when Kumi::Syntax::ArrayExpression
              args = node.elements.map { |a| normalize_expr(a, errors) }
              NAST::Tuple.new(args: args, loc: node.loc)
            when Kumi::Syntax::HashExpression
              pairs = node.pairs.map do |k, v|
                NAST::Pair.new(
                  key: k.value,
                  value: normalize_expr(v, errors)
                )
              end

              NAST::Hash.new(pairs:, loc: node.loc)
            else
              add_error(errors, node&.loc, "Unsupported AST node: #{node&.class}")
              NAST::Const.new(value: nil, loc: node&.loc)
            end
          end

          def normalize_call_expression(node, errors)
            name = FnAliases::MAP[node.fn_name] || node.fn_name
            func = @registry.function(name) if @registry.function?(name)
            if node.opts && !node.opts.empty? && func && !Kumi::FunctionRegistry.builtin_ids.include?(func.id)
              halt_pass!(errors, "#{name} does not support call options; use explicit arguments", node:, type: :type)
            end

            options = node.opts || {}
            if func&.reduce?
              unknown = options.keys - (name == :distinct ? [] : [:to])
              halt_pass!(errors, "unknown reduction option #{unknown.first.inspect}", node:) if unknown.any?
              if options.key?(:to)
                target = options[:to]
                target = target.value if target.is_a?(Kumi::Syntax::Literal)
                unless target.is_a?(String) || target.is_a?(Symbol)
                  halt_pass!(errors, "reduction target must be a named grouping or link path", node:)
                end
                options = { to: target }
              end
            elsif options.key?(:to)
              halt_pass!(errors, "only a row reduction can name a target", node:)
            end

            args = node.args.map { |arg| normalize_expr(arg, errors) }
            return NAST::Call.new(fn: name.to_sym, args:, opts: options, loc: node.loc) unless func&.expand

            if args.size != func.params.size
              halt_pass!(errors, "#{name} expects #{func.params.size} argument(s), got #{args.size}", node:, type: :type)
            end
            # Retain constrained arguments even if expansion drops or folds them.
            @macro_calls << NAST::Call.new(fn: name.to_sym, args:, loc: node.loc) if func.params.any? { |param| param["dtype"] }
            MacroExpander.expand(func, args, node.loc, errors, target: options[:to], registry: @registry)
          end

          def normalize_cascade(cas, errors)
            # Find the base case (condition = true)
            base = cas.cases.find do |c|
              c.condition.is_a?(Kumi::Syntax::Literal) && c.condition.value == true
            end
            default_expr = base ? base.result : Kumi::Syntax::Literal.new(nil, loc: cas.loc)
            branches = cas.cases.reject { |c| c.equal?(base) }

            # Build nested if expression (reverse order)
            else_n = normalize_expr(default_expr, errors)
            branches.reverse_each do |br|
              cond = normalize_expr(br.condition, errors)
              val = normalize_expr(br.result, errors)
              else_n = NAST::Call.new(fn: SELECT_ID, args: [cond, val, else_n], loc: br.condition.loc)
            end
            else_n
          end

          def normalize_cascade_and(args, errors, loc)
            # Desugar cascade_and into chained binary core.and operations
            case args.size
            when 0
              # Edge case: no arguments - should probably be an error
              add_error(errors, loc, "cascade_and requires at least one argument")
              NAST::Const.new(value: true, loc: loc)
            when 1
              # Single argument: no 'and' needed, just normalize the argument
              normalize_expr(args[0], errors)
            else
              # Multiple arguments: create right-associative binary tree
              # cascade_and(a, b, c) -> and(a, and(b, c))
              normalized_args = args.map { |arg| normalize_expr(arg, errors) }
              build_right_associative_and(normalized_args, loc)
            end
          end

          def normalize_index_ref(n, errors, loc)
            idx_name_n = normalize_expr(n.args.first, errors)

            debug "normalize_index_ref: idx_name_n=#{idx_name_n.inspect}, is Const? #{idx_name_n.is_a?(NAST::Const)}, value=#{idx_name_n.respond_to?(:value) ? idx_name_n.value.inspect : 'N/A'}"

            unless idx_name_n.is_a?(NAST::Const) && idx_name_n.value.is_a?(Symbol)
              halt_pass!(errors, "index() needs a symbol literal, e.g. index(:i)", location: loc)
            end

            idx_name = idx_name_n.value
            idx_meta = @index_table[idx_name]
            unless idx_meta
              known = @index_table.keys
              hint = known.empty? ? "no arrays declare an index" : "declared indices: #{known.map { |k| ":#{k}" }.join(', ')}"
              halt_pass!(errors,
                         "index(:#{idx_name}) refers to an undeclared index — #{hint}. " \
                         "Declare it on an array, e.g. `array :rows, index: :#{idx_name}`.",
                         location: loc)
            end

            NAST::IndexRef.new(name: idx_name, input_fqn: idx_meta[:fqn])
          end

          def build_right_associative_and(normalized_args, loc)
            # Build: and(first, and(second, and(third, ...)))
            normalized_args.reverse.reduce do |right, left|
              NAST::Call.new(fn: :"core.and", args: [left, right], loc: loc)
            end
          end

          def normalize_import_call(node, errors)
            imported_schemas = get_state(:imported_schemas, required: false) || {}

            import_meta = imported_schemas[node.fn_name]
            unless import_meta
              add_error(errors, node.loc, "imported function `#{node.fn_name}` not found in imported_schemas")
              return NAST::Const.new(value: nil, loc: node.loc)
            end

            # Don't inline the source expression. Instead, create an NAST::ImportCall node
            # that represents a call to the compiled schema function.
            # The compiled schema handles its own internal dependencies.

            # Normalize the arguments (the values being passed)
            args = node.input_mapping.map do |_param_name, caller_expr|
              normalize_expr(caller_expr, errors)
            end

            NAST::ImportCall.new(
              fn_name: node.fn_name,
              args: args,
              input_mapping_keys: node.input_mapping.keys,
              source_module: import_meta[:source_module],
              loc: node.loc
            )
          end
        end
      end
    end
  end
end
