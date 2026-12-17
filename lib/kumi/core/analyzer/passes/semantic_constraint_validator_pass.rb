# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        class SemanticConstraintValidatorPass < VisitorPass
          optional_reads :registry, :imported_schemas
          writes

          def run(errors)
            @registry = state[:registry]
            # Visit value and trait declarations
            each_decl do |decl|
              visit(decl) { |node| validate_semantic_constraints(node, decl, errors) }
            end

            # Visit input declarations
            schema.inputs.each do |input_decl|
              visit(input_decl) { |node| validate_semantic_constraints(node, input_decl, errors) }
            end
            state
          end

          private

          def validate_semantic_constraints(node, _decl, errors)
            case node
            when Kumi::Syntax::TraitDeclaration
              validate_trait_expression(node, errors)
            when Kumi::Syntax::CaseExpression
              validate_cascade_condition(node, errors)
            when Kumi::Syntax::CallExpression
              validate_function_call(node, errors)
            when Kumi::Syntax::InputDeclaration
              validate_input_declaration(node, errors)
            end
          end

          def validate_trait_expression(trait, errors)
            return if trait.expression.is_a?(Kumi::Syntax::CallExpression)

            report_error(
              errors,
              "trait `#{trait.name}` must have a boolean expression",
              location: trait.loc,
              type: :semantic
            )
          end

          def validate_cascade_condition(when_case, errors)
            condition = when_case.condition

            case condition
            when Kumi::Syntax::DeclarationReference
              # Valid: trait reference
              nil
            when Kumi::Syntax::CallExpression
              # Valid if it's a boolean composition of traits (all?, any?, none?)
              return if boolean_trait_composition?(condition)

              # For now, allow other CallExpressions - they'll be validated by other passes
              nil
            when Kumi::Syntax::Literal
              # Allow literal conditions (like true/false) - they might be valid
              nil
            else
              # Only reject truly invalid conditions like InputReference or complex expressions
              report_error(
                errors,
                "cascade condition must be trait reference",
                location: when_case.loc,
                type: :semantic
              )
            end
          end

          def validate_function_call(call_expr, errors)
            fn_name = call_expr.fn_name

            skip = [:cascade_and] # TODO: - hack
            return if skip.include? fn_name

            # Skip validation for imported functions - they're pure schema methods
            imported_schemas = state[:imported_schemas] || {}
            return if imported_schemas.key?(fn_name)

            # Check if it's a built-in function in the registry (non-raising, so
            # the located error below is what the user actually sees).
            if @registry.function?(fn_name)
              validate_decimal_call(call_expr, errors)
              return
            end

            report_error(
              errors,
              "unknown function `#{fn_name}`",
              location: call_expr.loc,
              type: :semantic
            )
          end

          def validate_decimal_call(call_expr, errors)
            resolved = @registry.resolve_id(call_expr.fn_name)
            return unless %w[core.decimal_div core.round_decimal].include?(resolved)

            scale_index = resolved == "core.decimal_div" ? 2 : 1
            mode_index = resolved == "core.decimal_div" ? 3 : 2
            scale = call_expr.args[scale_index]
            mode = call_expr.args[mode_index]
            unless scale.is_a?(Kumi::Syntax::Literal) && scale.value.is_a?(Integer) && !scale.value.negative?
              report_error(errors, "#{call_expr.fn_name} scale must be a nonnegative integer literal", location: scale&.loc || call_expr.loc)
            end
            valid_modes = %w[half_even half_up down up floor ceiling]
            unless mode.is_a?(Kumi::Syntax::Literal) && valid_modes.include?(mode.value.to_s)
              report_error(
                errors,
                "#{call_expr.fn_name} rounding mode must be one of #{valid_modes.join(', ')} as a literal",
                location: mode&.loc || call_expr.loc
              )
            end
            return unless resolved == "core.decimal_div"

            divisor = call_expr.args[1]
            return unless divisor.is_a?(Kumi::Syntax::Literal) && divisor.value.respond_to?(:zero?) && divisor.value.zero?

            report_error(errors, "decimal_div divisor must not be zero", location: divisor.loc || call_expr.loc)
          end

          def validate_input_declaration(input_decl, errors)
            return unless input_decl.type == :array && input_decl.children.any?

            # Recursively validate children
            input_decl.children.each { |child| validate_input_declaration(child, errors) }
          end

          def boolean_trait_composition?(call_expr)
            # Allow boolean composition functions that operate on trait collections
            %i[all? any? none?].include?(call_expr.fn_name)
          end
        end
      end
    end
  end
end
