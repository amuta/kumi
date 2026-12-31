# frozen_string_literal: true

module Kumi
  class ExpressionKey
    # Resolve aliases and imports before folding. Cache shared subexpressions
    # by syntax node identity, including repeated arguments of a macro.
    class Builder
      def initialize(decls, imports, registry)
        @decls = decls
        @imports = imports
        @registry = registry
        @keys = {}.compare_by_identity
      end

      def key(node)
        @keys[node] ||= node.accept(self)
      end

      def arguments(node)
        node.input_mapping_keys.map(&:to_sym).zip(node.args.map { |arg| key(arg) }).to_h.freeze
      end

      def visit_ref(node) = key(@decls.fetch(node.name).body)
      def visit_input_ref(node) = ExpressionKey.new(:input, node.path)
      def visit_index_ref(node) = ExpressionKey.new(:index, node.input_fqn.split(".").map(&:to_sym), [], name: node.name)
      def visit_const(node) = ExpressionKey.new(:const, node.value)
      def visit_tuple(node) = ExpressionKey.new(:tuple, nil, node.args.map { |arg| key(arg) })
      def visit_hash(node) = ExpressionKey.new(:hash, nil, node.pairs.map { |pair| key(pair) })
      def visit_pair(node) = ExpressionKey.new(:pair, node.key, [key(node.value)])

      def visit_call(node)
        fn = @registry.resolve_id(node.fn).to_sym
        ExpressionKey.new(:call, fn, node.args.map { |arg| key(arg) }, node.opts)
      end

      def visit_import_call(node)
        child = @imports.fetch(node.fn_name).fetch(:analyzed_state)
        decls = child.fetch(:unfolded_nast_module).decls
        builder = self.class.new(decls, child[:imported_schemas], @registry)
        builder.key(decls.fetch(node.fn_name).body).substitute(arguments(node))
      end
    end
  end
end
