# frozen_string_literal: true

module Kumi
  class RowSet
    # Projection and reduction rules shared by all row constructors.
    module Links
      def default_parent = where? ? source : left || parent

      # The grouping itself identifies a group projection. Two independent
      # groupings of an input never have to mutate it to register their links.
      def group_path
        raise ArgumentError, "expected grouped rows" unless distinct?

        LinkPath.new(source, [self])
      end

      def default_step
        return :source if where?

        pair? ? :left : :parent
      end

      # Ordered slots for predicate operands on a pull. Both sides can use
      # the same predicate, evaluated on their respective source rows.
      def conditions
        return source.conditions + [self] if where?
        return left.conditions | right.conditions if pair?
        return over.conditions if distinct?

        []
      end

      # A pull may be the only consumer of a grouping in this function.
      # Keep the key domain available even when no grouped value is read.
      def groupings
        return over.groupings + [self] if distinct?
        return source.groupings if where?
        return left.groupings | right.groupings if pair?

        []
      end

      def follow(step)
        return default_parent if !one? && step == default_step
        return right if pair? && step == :right
        return step if step.is_a?(RowSet) && step.distinct? && step.source == self

        raise ArgumentError, "invalid link #{step.inspect} on #{self}"
      end

      def reduction_path(target = nil)
        raise ArgumentError, "cannot reduce a scalar" if one?

        return LinkPath.resolve(self, target) unless target.nil?

        steps = where? ? [:source, *source.reduction_path.steps] : [default_step]
        LinkPath.new(self, steps)
      end

      def path_to(ancestor)
        find_path { |rows| [] if rows == ancestor }
      end

      def right_path_to(request)
        find_path { |rows| [:right] if rows.pair? && rows.right == request }
      end

      def chain
        result = []
        current = self
        until current.one?
          result << current
          current = current.reduction_path.to
        end
        result.reverse
      end

      private

      def find_path
        current = self
        steps = []
        loop do
          suffix = yield current
          return LinkPath.new(self, steps + suffix) if suffix
          return if current.one?

          steps << current.default_step
          current = current.default_parent
        end
      end
    end
  end
end
