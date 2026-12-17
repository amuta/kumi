# frozen_string_literal: true

require "bigdecimal"

module Kumi
  module Core
    module Analyzer
      module Passes
        # Sound, deliberately incomplete interval/conjunction analysis. A
        # diagnostic is emitted only when every value admitted by the declared
        # domains is excluded by the condition.
        # Mathematical operator identifiers (`op`, `fn`) mirror the IR's own
        # vocabulary and keep the interval rules compact.
        # rubocop:disable Naming/MethodParameterName
        class UnsatDetectorPass < VisitorPass
          reads :declarations, :input_metadata, :registry
          writes
          include Syntax

          Interval = Struct.new(:lower, :upper, :lower_inclusive, :upper_inclusive, keyword_init: true) do
            def self.all = new(lower: -Float::INFINITY, upper: Float::INFINITY, lower_inclusive: false, upper_inclusive: false)
            def self.point(value) = new(lower: value, upper: value, lower_inclusive: true, upper_inclusive: true)

            def empty?
              lower > upper || (lower == upper && !(lower_inclusive && upper_inclusive))
            end

            def point? = !empty? && lower == upper && lower_inclusive && upper_inclusive

            # Convert each operand before arithmetic, as the decimal kernels do.
            # In particular, adding float bounds first can exclude an exact tie.
            def decimal
              self.class.new(lower: BigDecimal(lower.to_s), upper: BigDecimal(upper.to_s),
                             lower_inclusive:, upper_inclusive:)
            end

            def intersect(other)
              lo = [lower, other.lower].max
              hi = [upper, other.upper].min
              lo_inc = (lo != lower || lower_inclusive) && (lo != other.lower || other.lower_inclusive)
              hi_inc = (hi != upper || upper_inclusive) && (hi != other.upper || other.upper_inclusive)
              self.class.new(lower: lo, upper: hi, lower_inclusive: lo_inc, upper_inclusive: hi_inc)
            end

            def to_s
              "#{lower_inclusive ? '[' : '('}#{bound(lower)}, #{bound(upper)}#{upper_inclusive ? ']' : ')'}"
            end

            private

            def bound(value)
              return "-∞" if value == -Float::INFINITY
              return "∞" if value == Float::INFINITY
              return value.to_s("F") if value.is_a?(BigDecimal)

              value.to_s
            end
          end

          COMPARISONS = %i[== != < <= > >=].freeze
          INVERT = { :== => :!=, :!= => :==, :< => :>=, :<= => :>, :> => :<=, :>= => :< }.freeze
          REVERSE = { :== => :==, :!= => :!=, :< => :>, :<= => :>=, :> => :<, :>= => :<= }.freeze

          def run(errors)
            @definitions = get_state(:declarations, required: true)
            @registry = get_state(:registry, required: true)
            @decimal_inputs = Set.new
            @base_env = collect_domains(get_state(:input_metadata) || {})

            each_decl do |decl|
              if decl.is_a?(TraitDeclaration)
                result = boolean_status(decl.expression, dup_env(@base_env), Set.new)
                report_unsat(errors, decl.name, decl.expression, result, decl.loc) if result[:status] == :unsat
              elsif decl.is_a?(ValueDeclaration) && decl.expression.is_a?(CascadeExpression)
                analyze_cascade(decl, errors)
              end
            end
            state
          end

          private

          def analyze_cascade(decl, errors)
            prior = []
            decl.expression.cases.each_with_index do |entry, index|
              condition = entry.condition
              next unless condition

              combined = prior.map { |previous| negate(previous) } + [condition]
              result = combined.reduce({ status: :sat, env: dup_env(@base_env), trace: [] }) do |memo, expression|
                break memo if memo[:status] == :unsat

                child = boolean_status(expression, memo[:env], Set.new)
                child.merge(trace: merge_trace(memo[:trace], child[:trace]))
              end
              if result[:status] == :unsat
                report_error(
                  errors,
                  diagnostic_message("cascade `#{decl.name}` case #{index + 1} is unreachable", result),
                  location: entry.loc || decl.loc
                )
              end
              prior << condition
            end
          end

          def boolean_status(expr, env, visiting)
            expr = expand_trait(expr, visiting)
            return unknown(env) unless expr

            case expr
            when Literal
              if [true, false].include?(expr.value)
                trace = expr.value ? [] : ["condition false is impossible"]
                return { status: expr.value ? :sat : :unsat, env:, interval: "boolean constant", trace: }
              end
            when CallExpression
              fn = canonical_fn(expr.fn_name)
              case fn
              when :and
                return expr.args.reduce({ status: :sat, env:, trace: [] }) do |memo, arg|
                  break memo if memo[:status] == :unsat

                  child = boolean_status(arg, memo[:env], visiting.dup)
                  child.merge(trace: merge_trace(memo[:trace], child[:trace]))
                end
              when :or
                branches = expr.args.map { |arg| boolean_status(arg, dup_env(env), visiting.dup) }
                branch_result = unsat_branch_result(branches, env)
                return branch_result if branch_result

                return unknown(env)
              when :not
                return negated_status(expr.args.first, env, visiting)
              when *COMPARISONS
                return comparison_status(fn, expr.args[0], expr.args[1], env, visiting)
              end
            end
            unknown(env)
          end

          def negated_status(expr, env, visiting)
            expanded = expand_trait(expr, visiting)
            return unknown(env) unless expanded

            if expanded.is_a?(Literal) && [true, false].include?(expanded.value)
              trace = expanded.value ? ["condition not true is impossible"] : []
              return { status: expanded.value ? :unsat : :sat, env:, interval: "negated boolean constant", trace: }
            end
            return unknown(env) unless expanded.is_a?(CallExpression)

            fn = canonical_fn(expanded.fn_name)
            if COMPARISONS.include?(fn)
              return boolean_status(CallExpression.new(INVERT.fetch(fn), expanded.args, expanded.opts, loc: expanded.loc), env,
                                    visiting)
            end

            case fn
            when :and
              # A one-term conjunction is how the Ruby cascade DSL represents
              # `on trait, ...`. Its negation has no disjunctive environment,
              # so retain the exact constraint (and its proof) instead of
              # conservatively degrading it to unknown.
              return negated_status(expanded.args.first, env, visiting) if expanded.args.one?

              branches = expanded.args.map { |arg| negated_status(arg, dup_env(env), visiting.dup) }
              branch_result = unsat_branch_result(branches, env)
              return branch_result if branch_result
            when :or
              return expanded.args.reduce({ status: :sat, env:, trace: [] }) do |memo, arg|
                break memo if memo[:status] == :unsat

                child = negated_status(arg, memo[:env], visiting.dup)
                child.merge(trace: merge_trace(memo[:trace], child[:trace]))
              end
            when :not
              return boolean_status(expanded.args.first, env, visiting)
            end
            unknown(env)
          end

          def unsat_branch_result(branches, env)
            return unless branches.all? { _1[:status] == :unsat }

            intervals = branches.filter_map { |branch| branch[:interval] }
            { status: :unsat, env:, interval: intervals.join(" or "), trace: merge_trace(*branches.map { _1[:trace] }) }
          end

          def comparison_status(op, left, right, env, visiting)
            left_fact = numeric_fact(left, env, visiting.dup)
            right_fact = numeric_fact(right, env, visiting.dup)
            return unknown(env) unless left_fact && right_fact

            left_interval, right_interval = operand_intervals([left_fact, right_fact])
            condition = "#{render(left)} #{op} #{render(right)}"
            trace = merge_trace(left_fact[:trace], right_fact[:trace])

            unless comparison_possible?(op, left_interval, right_interval)
              return {
                status: :unsat, env:, interval: "#{left_interval} #{op} #{right_interval}",
                trace: trace + ["condition #{condition} is impossible"]
              }
            end

            constrained = apply_direct_constraint(op, left, right, env)
            constrained ||= apply_direct_constraint(REVERSE.fetch(op), right, left, env)
            if constrained&.dig(:status) == :unsat
              return {
                status: :unsat, env: constrained[:env], interval: constrained[:interval],
                trace: trace + ["condition #{condition} is impossible"]
              }
            end

            if constrained && constrained[:merged] != constrained[:before]
              trace << "condition #{condition} narrows #{constrained[:label]} to #{constrained[:merged]}"
            end
            { status: :sat, env: constrained ? constrained[:env] : env, trace: }
          end

          def comparison_possible?(op, left, right)
            case op
            when :==
              !left.intersect(right).empty?
            when :!=
              !(left.point? && right.point? && left.lower == right.lower)
            when :<
              left.lower < right.upper && !(left.lower == right.upper && (!left.lower_inclusive || !right.upper_inclusive))
            when :<=
              left.lower < right.upper || (left.lower == right.upper && left.lower_inclusive && right.upper_inclusive)
            when :>
              comparison_possible?(:<, right, left)
            when :>=
              comparison_possible?(:<=, right, left)
            end
          end

          def apply_direct_constraint(op, variable_node, literal_node, env)
            key = variable_key(variable_node)
            value = literal_numeric(literal_node)
            return nil unless key && value
            return nil if op == :!= # a hole cannot be represented by one interval

            value = BigDecimal(value.to_s) if @decimal_inputs.include?(key)

            bound = case op
                    when :== then Interval.point(value)
                    when :< then Interval.new(lower: -Float::INFINITY, upper: value, lower_inclusive: false, upper_inclusive: false)
                    when :<= then Interval.new(lower: -Float::INFINITY, upper: value, lower_inclusive: false, upper_inclusive: true)
                    when :> then Interval.new(lower: value, upper: Float::INFINITY, lower_inclusive: false, upper_inclusive: false)
                    when :>= then Interval.new(lower: value, upper: Float::INFINITY, lower_inclusive: true, upper_inclusive: false)
                    end
            return nil unless bound

            merged = (env[key] || Interval.all).intersect(bound)
            next_env = dup_env(env)
            next_env[key] = merged
            result = {
              status: merged.empty? ? :unsat : :sat, env: next_env, key:, label: render(variable_node),
              before: env[key] || Interval.all, merged:
            }
            result[:interval] = "#{key}=#{merged}" if merged.empty?
            result
          end

          def numeric_fact(expr, env, visiting)
            case expr
            when Literal
              numeric_literal_fact(expr)
            when InputReference, InputElementReference
              input_fact(expr, env)
            when DeclarationReference
              declaration_fact(expr, env, visiting)
            when CallExpression
              fn = canonical_fn(expr.fn_name)
              # Only the two-argument min/max overloads are pointwise. A
              # reduction can return null on empty input, outside Interval.
              return nil if %i[min max].include?(fn) && expr.args.size != 2

              facts = expr.args.map { |arg| numeric_fact(arg, env, visiting.dup) }
              return nil if facts.any?(&:nil?)

              result = interval_operation(fn, operand_intervals(facts))
              return nil unless result

              label = render(expr)
              { interval: result, decimal: facts.any? { _1[:decimal] }, label:,
                trace: merge_trace(*facts.map { _1[:trace] }) + ["#{label} ∈ #{result}"] }
            end
          end

          def operand_intervals(facts)
            intervals = facts.map { _1[:interval] }
            facts.any? { _1[:decimal] } ? intervals.map(&:decimal) : intervals
          end

          def numeric_literal_fact(expr)
            return unless expr.value.is_a?(Numeric)

            { interval: Interval.point(expr.value), decimal: expr.value.is_a?(BigDecimal), label: render(expr), trace: [] }
          end

          def input_fact(expr, env)
            key = variable_key(expr)
            current = env[key] || Interval.all
            declared = @base_env[key] || Interval.all
            label = render(expr)
            trace = ["#{label} ∈ #{declared}"]
            { interval: current, decimal: @decimal_inputs.include?(key), label:, trace: }
          end

          def declaration_fact(expr, env, visiting)
            key = expr.name.to_sym
            return nil if visiting.include?(key)

            declaration = @definitions[key]
            return nil unless declaration

            visiting << key
            source = numeric_fact(declaration.expression, env, visiting)
            return nil unless source

            equation = "#{key} = #{render_equation_expression(declaration.expression)}"
            source_range = "#{source[:label]} ∈ #{source[:interval]}"
            trace = source[:trace].dup
            trace.pop if trace.last == source_range
            trace.push(equation, "therefore #{key} ∈ #{source[:interval]}")
            source.merge(label: key.to_s, trace:)
          end

          def render_equation_expression(expression)
            rendered = render(expression)
            return rendered[1...-1] if rendered.start_with?("(") && rendered.end_with?(")")

            rendered
          end

          def interval_operation(fn, args)
            left, right = args
            case fn
            when :add
              interval(left.lower + right.lower, left.upper + right.upper)
            when :sub
              interval(left.lower - right.upper, left.upper - right.lower)
            when :mul
              products = [left.lower * right.lower, left.lower * right.upper, left.upper * right.lower, left.upper * right.upper]
              return nil if products.any? { |product| product.respond_to?(:nan?) && product.nan? }

              interval(products.min, products.max)
            when :min
              interval([left.lower, right.lower].min, [left.upper, right.upper].min)
            when :max
              interval([left.lower, right.lower].max, [left.upper, right.upper].max)
            when :clamp
              value, lo, hi = args
              interval([value.lower, lo.lower].max.clamp(-Float::INFINITY, hi.upper),
                       [value.upper, hi.upper].min.clamp(lo.lower, Float::INFINITY))
            end
          rescue FloatDomainError
            nil
          end

          def interval(lower, upper)
            Interval.new(lower:, upper:, lower_inclusive: true, upper_inclusive: true)
          end

          def expand_trait(expr, visiting)
            return expr unless expr.is_a?(DeclarationReference)

            declaration = @definitions[expr.name]
            return expr unless declaration.is_a?(TraitDeclaration)
            return nil if visiting.include?(expr.name)

            visiting << expr.name
            declaration.expression
          end

          def negate(expr)
            if expr.is_a?(CallExpression)
              fn = canonical_fn(expr.fn_name)
              return CallExpression.new(INVERT.fetch(fn), expr.args, expr.opts, loc: expr.loc) if COMPARISONS.include?(fn)
              return expr.args.first if fn == :not
            end
            CallExpression.new(:not, [expr], {}, loc: expr.respond_to?(:loc) ? expr.loc : nil)
          end

          def canonical_fn(name)
            lexical = Kumi::Core::Analyzer::FnAliases.canonical(name)
            direct = {
              "core.eq" => :==, "core.neq" => :!=, "core.lt" => :<, "core.lte" => :<=,
              "core.gt" => :>, "core.gte" => :>=, "core.and" => :and, "core.or" => :or,
              "core.not" => :not, "core.add" => :add, "core.sub" => :sub,
              "core.mul" => :mul, "core.div" => :div, "core.mod" => :mod,
              "core.pow" => :pow, "cascade_and" => :and,
              "add" => :add, "sub" => :sub, "subtract" => :sub,
              "mul" => :mul, "multiply" => :mul,
              "min" => :min, "max" => :max, "clamp" => :clamp
            }[lexical.to_s]
            return direct if direct

            resolved = @registry.resolve_id(lexical)
            {
              "core.eq" => :==, "core.neq" => :!=, "core.lt" => :<, "core.lte" => :<=,
              "core.gt" => :>, "core.gte" => :>=, "core.and" => :and, "core.or" => :or,
              "core.not" => :not, "core.add" => :add, "core.sub" => :sub,
              "core.mul:numeric" => :mul, "core.min" => :min, "core.max" => :max,
              "core.clamp" => :clamp
            }[resolved] || name.to_sym
          rescue Kumi::Core::Errors::CompilerBug
            name.to_sym
          end

          def collect_domains(nodes, prefix = [], out = {})
            nodes.each do |name, node|
              path = prefix + [name.to_sym]
              if node.container == :scalar
                key = path.join(".")
                bounds = domain_interval(node.domain)
                if node.type.to_s == "decimal"
                  @decimal_inputs << key
                  @decimal_inputs << name.to_sym if prefix.empty?
                  bounds = bounds.decimal
                end
                out[key] = bounds
                out[name.to_sym] = bounds if prefix.empty?
              else
                collect_domains(node.children || {}, path, out)
              end
            end
            out
          end

          def domain_interval(domain)
            return Interval.all unless domain.is_a?(Range) && domain.begin.is_a?(Numeric) && domain.end.is_a?(Numeric)

            Interval.new(lower: domain.begin, upper: domain.end, lower_inclusive: true, upper_inclusive: !domain.exclude_end?)
          end

          def variable_key(node)
            case node
            when InputReference then node.name.to_sym
            when InputElementReference then Array(node.path).map(&:to_sym).join(".")
            end
          end

          def literal_numeric(node)
            node.value if node.is_a?(Literal) && node.value.is_a?(Numeric)
          end

          def dup_env(env) = env.transform_values(&:dup)
          def unknown(env) = { status: :unknown, env:, trace: [] }

          def merge_trace(*traces)
            traces.flatten.compact.each_with_object([]) do |line, merged|
              merged << line unless merged.include?(line)
            end
          end

          def report_unsat(errors, name, expression, result, location)
            report_error(
              errors,
              diagnostic_message("conjunction `#{name}` is impossible", result, fallback: render(expression)),
              location:
            )
          end

          def diagnostic_message(header, result, fallback: nil)
            trace = Array(result[:trace])
            trace = ["condition #{fallback} is impossible"] if trace.empty? && fallback
            return "#{header}: inferred #{result[:interval]}" if trace.empty?

            "#{header}:\n#{trace.map { |line| "  #{line}" }.join("\n")}"
          end

          def render(expression)
            Kumi::Core::ExpressionRenderer.render(expression)
          rescue StandardError
            expression.inspect
          end
        end
        # rubocop:enable Naming/MethodParameterName
      end
    end
  end
end
