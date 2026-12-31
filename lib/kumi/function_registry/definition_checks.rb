# frozen_string_literal: true

module Kumi
  module FunctionRegistry
    module DefinitionChecks
      module_function

      def validate!(functions)
        aliases = Hash.new { |h, k| h[k] = [] }
        functions.each_value do |fn|
          fn.params.each { |param| domain(param["dtype"]) }
          validate_template(fn, fn.expand) if fn.expand
          fn.aliases.each { |name| aliases[name] << fn }
        end

        check_overloads(aliases)
      end

      def check_overloads(aliases)
        aliases.each do |name, candidates|
          candidates.sort_by(&:id).combination(2) do |a, b|
            next unless a.expand || b.expand || tied?(a.params, b.params)

            raise ArgumentError, "ambiguous alias #{name} for #{a.id} and #{b.id}"
          end
        end
      end

      # Scoring gives one extra point per constrained parameter. A tie is
      # reachable only when every pair of accepted domains intersects.
      def tied?(left, right)
        return false unless left.size == right.size
        return false unless left.count { _1["dtype"] } == right.count { _1["dtype"] }

        left.zip(right).all? { |a, b| domain(a["dtype"]).intersect?(domain(b["dtype"])) }
      end

      def domain(name)
        profile = Core::Types::Profile.default
        kinds = Core::Types::Registry::KINDS + %i[array tuple]
        return kinds unless name
        return profile.category_kinds(name) if profile.category?(name)
        raise ArgumentError, "unknown parameter constraint #{name}" unless kinds.include?(name.to_sym)

        [name.to_sym]
      end

      def validate_template(function, part)
        if part.is_a?(Hash)
          return if part.key?("const")
          return part.fetch("args", []).each { |arg| validate_template(function, arg) } if part.key?("fn")
        elsif part.is_a?(String) && part.match?(/\A\$[1-9]\d*\z/) && part[1..].to_i <= function.params.size
          return
        end
        raise ArgumentError, "invalid macro placeholder or expression #{part.inspect} for #{function.id}"
      end
    end
  end
end
