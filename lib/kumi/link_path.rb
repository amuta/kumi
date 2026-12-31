# frozen_string_literal: true

module Kumi
  # A projection from a row to an ancestor. The steps distinguish e.g. the
  # two projections of a self-pair, even when both endpoints are identical.
  class LinkPath
    attr_reader :from, :steps, :to

    # An explicit target name must have exactly one structural route.
    # Search only as far as the second match, enough to explain a tie.
    def self.resolve(from, target)
      name = target.to_s
      parts = name.split(".", -1)
      return new(from, parts.map(&:to_sym)) if %w[left right source parent].include?(parts.first)

      paths = []
      collect_paths(from, name, [], paths)
      raise ArgumentError, "unknown reduction target #{target.inspect} from #{from}" if paths.empty?

      if paths.size > 1
        alternatives = paths.map { |path| path.join(".") }.join(" or ")
        raise ArgumentError, "ambiguous reduction target #{target.inspect} from #{from}: use #{alternatives}"
      end

      new(from, paths.first)
    end

    def self.collect_paths(rows, name, prefix, paths)
      return if paths.size > 1

      if !prefix.empty? && target?(rows, name)
        paths << prefix
      elsif !rows.one?
        collect_paths(rows.default_parent, name, prefix + [rows.default_step], paths)
        collect_paths(rows.right, name, prefix + [:right], paths) if rows.pair?
      end
    end

    def self.target?(rows, name)
      (rows.one? && name.casecmp?("one")) || (rows.input? && rows.path.join(".") == name)
    end
    private_class_method :collect_paths, :target?

    def initialize(from, steps)
      raise ArgumentError, "expected a RowSet" unless from.is_a?(RowSet)

      @from = from
      @steps = steps.dup.freeze
      @to = @steps.reduce(from) { |rows, step| rows.follow(step) }
      freeze
    end

    def remap(one: RowSet.one, arguments: {}, &substitute)
      mapped = steps.map do |step|
        step.is_a?(RowSet) ? step.remap(one:, arguments:, &substitute) : step
      end
      LinkPath.new(from.remap(one:, arguments:, &substitute), mapped)
    end

    def identity? = steps.empty?
    def pull_domains = from.conditions + (from.groupings - to.groupings)

    def ==(other)
      other.is_a?(LinkPath) && from == other.from && steps == other.steps
    end
    alias eql? ==
    def hash = [from, steps].hash

    def to_s
      ([from] + steps.map { |step| step.is_a?(RowSet) ? "group(#{step.key.inspect})" : step }).join(".")
    end
    alias inspect to_s
  end
end
