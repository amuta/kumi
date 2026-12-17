# frozen_string_literal: true

module Kumi
  module Core
    module RubyParser
      class SchemaBuilder
        include GuardRails
        include Syntax
        include ErrorReporting

        DSL_METHODS = %i[value trait input ref literal fn select shift roll cross outer index import codegen
                         to_decimal to_integer to_float to_string].freeze

        def initialize(context)
          @context = context
          @converter = ExpressionConverter.new(context)
        end

        def let(name = nil, expr = nil, &blk)
          update_location
          validate_value_args(name, expr, blk)

          expression = blk ? build_cascade(&blk) : ensure_syntax(expr)
          @context.values << Kumi::Syntax::ValueDeclaration.new(name, expression, hints: { inline: true }, loc: @context.current_location)
        end

        def value(name = nil, expr = nil, &blk)
          update_location
          validate_value_args(name, expr, blk)

          expression = blk ? build_cascade(&blk) : ensure_syntax(expr)
          @context.values << Kumi::Syntax::ValueDeclaration.new(name, expression, loc: @context.current_location)
        end

        def trait(*args, **kwargs)
          update_location
          raise_syntax_error("keyword trait syntax not supported", location: @context.current_location) unless kwargs.empty?
          build_positional_trait(args)
        end

        def input(&)
          return InputProxy.new(@context) unless block_given?

          raise_syntax_error("input block already defined", location: @context.current_location) if @context.input_block_defined?
          @context.mark_input_block_defined!

          update_location
          input_builder = InputBuilder.new(@context)
          input_builder.instance_eval(&)
        end

        def ref(name)
          update_location
          Kumi::Syntax::DeclarationReference.new(name, loc: @context.current_location)
        end

        def literal(value)
          update_location
          Kumi::Syntax::Literal.new(value, loc: @context.current_location)
        end

        def import(*names, from:)
          update_location

          unless from.is_a?(Module) || from.is_a?(Class)
            raise_syntax_error(
              "import 'from:' must reference a module or class",
              location: @context.current_location
            )
          end

          import_decl = Kumi::Syntax::ImportDeclaration.new(names, from, loc: @context.current_location)
          @context.imports << import_decl
          @context.imported_names.merge(names)
        end

        # Two independently optional hints each need presence and value checks.
        # rubocop:disable Metrics/AbcSize
        def codegen(**kwargs)
          update_location
          unknown = kwargs.keys - %i[streaming access]
          unless unknown.empty?
            raise_syntax_error(
              "unknown codegen option(s): #{unknown.map(&:inspect).join(', ')}",
              location: @context.current_location
            )
          end

          if kwargs.key?(:streaming) && ![true, false].include?(kwargs[:streaming])
            raise_syntax_error("codegen streaming: must be true or false", location: @context.current_location)
          end

          if kwargs.key?(:access) && !%i[hash object].include?(kwargs[:access])
            raise_syntax_error("codegen access: must be :hash or :object", location: @context.current_location)
          end

          @context.merge_root_hint(:codegen, kwargs)
        end
        # rubocop:enable Metrics/AbcSize

        def fn(fn_name, *args, **kwargs)
          update_location

          if args.empty? && !kwargs.empty? && @context.imported_names.include?(fn_name)
            mapping = build_import_mapping(kwargs)
            Kumi::Syntax::ImportCall.new(fn_name, mapping, loc: @context.current_location)
          else
            expr_args = args.map { ensure_syntax(_1) }
            Kumi::Syntax::CallExpression.new(fn_name, expr_args, kwargs, loc: @context.current_location)
          end
        end

        def select(condition, value_when_true, value_when_false)
          update_location
          condition_expr = ensure_syntax(condition)
          true_expr = ensure_syntax(value_when_true)
          false_expr = ensure_syntax(value_when_false)
          Kumi::Syntax::CallExpression.new(:__select__, [condition_expr, true_expr, false_expr], loc: @context.current_location)
        end

        def roll(*args, **kwargs)
          args_expr = args.map { ensure_syntax(_1) }
          Kumi::Syntax::CallExpression.new(:roll, args_expr, kwargs, loc: @context.current_location)
        end

        def shift(*args, **kwargs)
          args_expr = args.map { ensure_syntax(_1) }
          Kumi::Syntax::CallExpression.new(:shift, args_expr, kwargs, loc: @context.current_location)
        end

        def cross(*args, **kwargs)
          args_expr = args.map { ensure_syntax(_1) }
          Kumi::Syntax::CallExpression.new(:cross, args_expr, kwargs, loc: @context.current_location)
        end

        def index(name)
          update_location
          Kumi::Syntax::CallExpression.new(:index, [ensure_syntax(name)], {}, loc: @context.current_location)
        end

        %i[to_decimal to_integer to_float to_string].each do |fn_name|
          define_method(fn_name) do |arg|
            update_location
            Kumi::Syntax::CallExpression.new(fn_name, [ensure_syntax(arg)], {}, loc: @context.current_location)
          end
        end

        # `outer(v)` re-exposes a value from a DIFFERENT array as a fresh inner
        # axis, so it can be paired all-pairs with the surrounding (outer) axis.
        # Where `cross` self-joins one array (A x A'), `outer` joins two distinct
        # arrays (A x B): `pixel_x - outer(light_x)` builds the (pixels x lights)
        # grid, then `fn(:sum, ...)` reduces the light axis back to per-pixel.
        def outer(*args, **kwargs)
          args_expr = args.map { ensure_syntax(_1) }
          Kumi::Syntax::CallExpression.new(:outer, args_expr, kwargs, loc: @context.current_location)
        end

        def method_missing(method_name, *args, &)
          if args.empty? && !block_given?
            update_location
            # Create proxy for declaration references (traits/values)
            DeclarationReferenceProxy.new(method_name, @context)
          else
            super
          end
        end

        def respond_to_missing?(_method_name, _include_private = false)
          true
        end

        private

        def build_import_mapping(kwargs)
          mapping = {}
          kwargs.each do |field_name, expr|
            mapping[field_name] = @converter.ensure_syntax(expr)
          end
          mapping
        end

        def update_location
          # Use caller_locations(2, 1) to skip the DSL method and get the actual user code location
          # Stack: [0] update_location, [1] DSL method (value/trait/etc), [2] user's DSL code
          caller_location = caller_locations(2, 1).first

          @context.current_location = Location.new(
            file: caller_location.path,
            line: caller_location.lineno,
            column: 0
          )
        end

        def validate_value_args(name, expr, blk)
          raise_syntax_error("value requires a name as first argument", location: @context.current_location) if name.nil?
          unless name.is_a?(Symbol)
            raise_syntax_error("The name for 'value' must be a Symbol, got #{name.class}",
                               location: @context.current_location)
          end

          has_expr = !expr.is_a?(NilClass)
          has_block = blk

          if has_expr && has_block
            raise_syntax_error("value '#{name}' cannot be called with both an expression and a block", location: @context.current_location)
          elsif !has_expr && !has_block
            raise_syntax_error("value '#{name}' requires an expression or a block", location: @context.current_location)
          end
        end

        def build_positional_trait(args)
          case args.size
          when 0
            raise_syntax_error("trait requires a name and expression", location: @context.current_location)
          when 1
            name = args.first
            raise_syntax_error("trait '#{name}' requires an expression", location: @context.current_location)
          when 2
            name, expression = args
            validate_trait_name(name)
            expr = ensure_syntax(expression)
            @context.traits << Kumi::Syntax::TraitDeclaration.new(name, expr, loc: @context.current_location)
          else
            build_operator_trait_syntax(args)
          end
        end

        # The explicit operator form: `trait :name, lhs, :op, rhs[, rhs...]`.
        # (Three positional args after the name — lhs, operator, rhs — is the
        # minimum; extra trailing args become additional rhs operands.)
        def build_operator_trait_syntax(args)
          if args.size == 3
            name, = args
            raise_syntax_error("trait '#{name}' requires exactly 3 arguments: lhs, operator, and rhs", location: @context.current_location)
          end

          if args.size == 4
            name, lhs, operator, rhs = args
            build_operator_trait(name, lhs, operator, [rhs])
          else
            name, lhs, operator, *rhs = args
            build_operator_trait(name, lhs, operator, rhs)
          end
        end

        def build_operator_trait(name, lhs, operator, rhs)
          validate_trait_name(name)
          validate_operator(operator)

          rhs_exprs = rhs.map { |r| ensure_syntax(r) }
          expr = Kumi::Syntax::CallExpression.new(operator, [ensure_syntax(lhs)] + rhs_exprs, loc: @context.current_location)
          @context.traits << Kumi::Syntax::TraitDeclaration.new(name, expr, loc: @context.current_location)
        end

        def validate_trait_name(name)
          return if name.is_a?(Symbol)

          raise_syntax_error("The name for 'trait' must be a Symbol, got #{name.class}", location: @context.current_location)
        end

        def validate_operator(operator)
          unless operator.is_a?(Symbol)
            raise_syntax_error("expects a symbol for an operator, got #{operator.class}", location: @context.current_location)
          end

          return if Sugar::COMPARISON_OPS.include?(operator)

          raise_syntax_error("unsupported operator `#{operator}`", location: @context.current_location)
        end

        def build_cascade(&)
          cascade_builder = DslCascadeBuilder.new(@converter, @context.current_location)
          cascade_builder.instance_eval(&)
          Kumi::Syntax::CascadeExpression.new(cascade_builder.cases, loc: @context.current_location)
        end

        def ensure_syntax(obj)
          @converter.ensure_syntax(obj)
        end
      end
    end
  end
end
