# frozen_string_literal: true

module Kumi
  # The identity of a predicate/key excludes ids, source locations and
  # declaration aliases. Keep the tree so imports can substitute arguments
  # before comparing it with the caller's own expressions.
  class ExpressionKey
    NAST = Core::NAST

    attr_reader :kind, :value, :args, :opts

    def initialize(kind, value = nil, args = [], opts = {})
      @kind = kind
      @value = immutable(value)
      @args = args.freeze
      @opts = immutable(opts || {})
      freeze
    end

    def ==(other)
      other.is_a?(ExpressionKey) && kind == other.kind && value.eql?(other.value) && args == other.args && opts.eql?(other.opts)
    end
    alias eql? ==

    def hash = [kind, value, args, opts].hash

    def substitute(arguments)
      return substitute_input(arguments) if %i[input index].include?(kind)
      return self if args.empty?

      self.class.new(kind, value, args.map { |arg| arg.substitute(arguments) }, opts)
    end

    def to_nast(loc)
      case kind
      when :input then NAST::InputRef.new(path: value.dup, loc:)
      when :index then NAST::IndexRef.new(name: opts.fetch(:name), input_fqn: value.join("."), loc:)
      when :const then NAST::Const.new(value:, loc:)
      else composite_node(loc)
      end
    end

    def inspect
      case kind
      when :input, :index then value.join(".")
      when :const then value.inspect
      else "#{value || kind}(#{args.map(&:inspect).join(', ')})#{opts.inspect unless opts.empty?}"
      end
    end
    alias to_s inspect

    private

    def substitute_input(arguments)
      root, *tail = value
      argument = arguments.fetch(root)
      return argument if tail.empty? && kind == :input

      raise ArgumentError, "expected an input path for #{root}" unless argument.kind == :input

      self.class.new(kind, argument.value + tail, [], opts)
    end

    def composite_node(loc)
      children = args.map { |arg| arg.to_nast(loc) }
      case kind
      when :call
        key = args.last if %i[where distinct].include?(value)
        NAST::Call.new(fn: value, args: children, opts:, loc:, meta: { key: })
      when :tuple then NAST::Tuple.new(args: children, loc:)
      when :hash then NAST::Hash.new(pairs: children, loc:)
      when :pair then NAST::Pair.new(key: value, value: children.first, loc:)
      else raise Core::Errors::CompilerBug, "unrecognized expression key #{kind}"
      end
    end

    def immutable(object)
      case object
      when Array then object.map { |item| immutable(item) }.freeze
      when Hash then object.to_h { |k, v| [immutable(k), immutable(v)] }.freeze
      when String, Regexp then object.dup.freeze
      else object
      end
    end
  end
end
