# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        # SNAST is the last place where source declarations and all their
        # arguments are visible together, before lowering to registers.
        class ContractCheckerPass < PassBase
          reads :snast_module, :input_table
          writes

          def run(_errors)
            @inputs = input_table.to_h do |plan|
              raise Errors::CompilerBug, "invalid input plan: #{plan.inspect}" unless plan.is_a?(InputPlan) && plan.rows.is_a?(RowSet)

              [plan.path_fqn, plan]
            end
            @validated = {}.compare_by_identity
            @declarations = snast_module.decls
            @declarations.each_value { |decl| validate(decl) }
            state
          end

          private

          def validate(node)
            return @validated[node] if @validated.key?(node)

            stamp = node.meta.fetch(:stamp)
            rows = stamp.fetch(:rows)
            raise Errors::CompilerBug, "invalid stamp on #{node.class}: #{stamp}" unless rows.is_a?(RowSet) && stamp[:dtype]

            operands = node.children.map { |child| validate(child) }
            case node
            when NAST::InputRef then check(rows, @inputs.fetch(node.path_fqn).rows, node)
            when NAST::IndexRef then check(rows, @inputs.fetch(node.input_fqn).rows, node)
            when NAST::Ref then check(rows, @declarations.fetch(node.name).meta.fetch(:stamp).fetch(:rows), node)
            when NAST::Const then check(rows, RowSet.one, node)
            when NAST::Pull
              check_path(node, rows, operands.first)
              check_operands(node, node.link, node.given)
            when NAST::Reduce
              check_path(node, operands.first, rows)
              expected = node.link.steps.last == rows ? [rows.source] : []
              raise Errors::CompilerBug, "reduce to #{rows} has invalid grouping operands" unless operands.drop(1) == expected
            when NAST::ImportCall
              context = node.meta.fetch(:bindings).fetch(RowSet.one)
              operands.take(node.args.length).each { |operand| check(operand, context, node) }
              check_operands(node, context.path_to(RowSet.one), node.meta.fetch(:given))
            when NAST::Call
              if %i[shift roll].include?(node.fn)
                check(operands.first, rows, node)
                check(operands.last, RowSet.one, node)
              else
                operands.each { |operand| check(operand, rows, node) }
              end
            else
              operands.each { |operand| check(operand, rows, node) }
            end
            @validated[node] = rows
          end

          def check_operands(node, link, given)
            domains = link.pull_domains
            raise Errors::CompilerBug, "#{node.class} on #{link.from} expects #{domains.size} domain operands" if domains.size != given.size

            domains.zip(given) do |domain, operand|
              stamp = operand.meta.fetch(:stamp)
              check(stamp.fetch(:rows), domain.where? ? domain.source : domain, node)
              if domain.where? && stamp.fetch(:dtype) != Types.scalar(:boolean)
                raise Errors::CompilerBug, "#{node.class} on #{link.from} requires a boolean condition"
              end
            end
          end

          def check_path(node, from, to)
            link = node.link
            return if link.is_a?(LinkPath) && !link.identity? && link.from == from && link.to == to

            raise Errors::CompilerBug, "#{node.class} requires a path from #{from} to #{to}, got #{link.inspect}"
          end

          def check(actual, expected, node)
            return if actual == expected

            raise Errors::CompilerBug, "#{node.class} requires rows #{expected}, got #{actual}"
          end
        end
      end
    end
  end
end
