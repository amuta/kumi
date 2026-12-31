# frozen_string_literal: true

module Kumi
  class RowSet
    # Display labels are only for diagnostics, generated variable names and
    # the schema boundary. They need not be unique.
    module Display
      def display_name
        return :one if one?
        return path.last if input?
        return :"#{source.display_name}_filtered" if where?
        return :"#{source.display_name}_groups" if distinct?

        :"#{right.display_name}_pair"
      end

      def display_axes = chain.map(&:display_name)

      def to_s
        return "One" if one?
        return path.join(".") if input?
        return "Where(#{source}, #{condition.inspect})" if where?
        return "Distinct(#{source}, #{key.inspect}, over: #{over})" if distinct?

        "Pair(#{left}, #{right}, over: #{over})"
      end
      alias inspect to_s
    end
  end
end
