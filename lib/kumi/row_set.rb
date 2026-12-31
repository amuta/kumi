# frozen_string_literal: true

module Kumi
  # Structural row identity. Display labels and register names never participate
  # in alignment. All ordinary alignment follows the unique default chain.
  class RowSet
    include Links
    include Display

    attr_reader :kind, :level, :depth

    # Only constructor arguments participate in structural equality. Depth
    # counts links for alignment, level counts output array dimensions.
    def initialize(kind, **parts)
      @kind = kind
      @parts = parts.freeze
      @depth = one? ? 0 : default_parent.depth + 1
      @level = if one?
                 0
               else
                 default_parent.level + (where? ? 0 : 1)
               end
      freeze
    end
    private_class_method :new

    def one? = kind == :one
    def input? = kind == :input
    def pair? = kind == :pair
    def where? = kind == :where
    def distinct? = kind == :distinct

    def path = @parts[:path]
    def parent = distinct? ? over : @parts[:parent]
    def left = @parts[:left]
    def right = @parts[:right]
    def over = @parts[:over]
    def source = @parts[:source]
    def condition = @parts[:condition]
    def key = @parts[:key]

    ONE = new(:one)
    def self.one = ONE

    def self.input(path, parent: one)
      segments = path.is_a?(Array) ? path : path.to_s.split(".")
      raise ArgumentError, "expected a full input path" if segments.empty?

      new(:input, path: segments.map(&:to_sym).freeze, parent: parent)
    end

    def self.where(source, condition)
      raise ArgumentError, "cannot filter a scalar" if source.one?

      new(:where, source:, condition: immutable(condition))
    end

    # Copy expression keys before freezing so the analyzer can still work
    # with its own mutable AST and option values.
    def self.immutable(value)
      case value
      when Array then value.map { |item| immutable(item) }.freeze
      when Hash then value.to_h { |k, v| [immutable(k), immutable(v)] }.freeze
      when String then value.dup.freeze
      else value
      end
    end
    private_class_method :immutable

    def self.distinct(source, key, over: source.reduction_path.to)
      raise ArgumentError, "invalid grouping of #{source} over #{over}" unless source.path_to(over) && source.level > over.level

      new(:distinct, source:, key: immutable(key), over:)
    end

    def self.pair(left, right, over: nil)
      raise ArgumentError, "cannot pair a scalar" if left.one? || right.one?

      unless over
        over = right.reduction_path.to
        over = over.default_parent until left.path_to(over)
      end
      unless left.path_to(over) && right.path_to(over) && over.level < right.level
        raise ArgumentError, "pairing #{left} with #{right} requires a shared parent, got #{over}"
      end

      new(:pair, left: left, right: right, over: over)
    end

    def self.combine(arguments)
      target = arguments.max_by(&:depth) || RowSet.one
      arguments.each do |source|
        next if target.path_to(source)

        raise ArgumentError, "cannot combine #{target} and #{source}. Use a single filter with both conditions." if target.where? && source.where?

        raise ArgumentError, "cannot combine #{target} and #{source}: unrelated rows. Reduce one side or use outer."
      end
      target
    end

    def remap(one: RowSet.one, arguments: {}, &substitute)
      return one if one?
      return yield(self) if input?

      mapped = @parts.transform_values do |part|
        case part
        when RowSet then part.remap(one:, arguments:, &substitute)
        when ExpressionKey then arguments.empty? ? part : part.substitute(arguments)
        else part
        end
      end
      rebuild(mapped)
    end

    def ==(other)
      equal?(other) || (other.is_a?(RowSet) && kind == other.kind && @parts.eql?(other.parts))
    end
    alias eql? ==
    def hash = [kind, @parts].hash

    protected

    attr_reader :parts

    private

    def rebuild(mapped)
      case kind
      when :where then RowSet.where(mapped[:source], mapped[:condition])
      when :distinct then RowSet.distinct(mapped[:source], mapped[:key], over: mapped[:over])
      when :pair then RowSet.pair(mapped[:left], mapped[:right], over: mapped[:over])
      end
    end
  end
end
