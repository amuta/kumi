# frozen_string_literal: true

module Kumi
  module IR
    module DF
      class Lower
        NAST = Kumi::Core::NAST

        def initialize(snast_module:, registry:, input_table:, input_metadata: nil)
          @snast_module = snast_module
          @registry = registry
          @input_table = input_table
          @input_metadata = input_metadata
          @graph = Graph.new(name: snast_module.respond_to?(:name) ? snast_module.name : :anonymous)
          @reg_counter = 0
          @access_contract = AccessContract.new(@input_table)
        end

        def call
          @snast_module.decls.each do |name, decl|
            lower_declaration(name, decl)
          end
          @graph
        end

        private

        def lower_declaration(name, decl)
          function = Function.new(name:, blocks: [Base::Block.new(name: :entry)])
          @graph.add_function(function)
          builder = Builder.new(ir_module: @graph, function: function)
          @declaration_location = decl.loc
          @memo = {}
          lower_expr(decl.body, builder)
        end

        def lower_expr(node, builder)
          return @memo[node.object_id] if @memo.key?(node.object_id)

          result =
            case node
            when NAST::Const
              emit_constant(node, builder)
            when NAST::InputRef
              emit_input(node, builder)
            when NAST::Call
              emit_call(node, builder)
            when NAST::Select
              emit_select(node, builder)
            when NAST::Pull
              emit_pull(node, builder)
            when NAST::Reduce
              emit_reduce(node, builder)
            when NAST::Fold
              emit_fold(node, builder)
            when NAST::ImportCall
              emit_import_call(node, builder)
            when NAST::Ref
              emit_decl_ref(node, builder)
            when NAST::Hash
              emit_hash(node, builder)
            when NAST::Tuple
              emit_tuple(node, builder)
            when NAST::IndexRef
              emit_index_ref(node, builder)
            else
              raise NotImplementedError, "DF lowering not yet implemented for #{node.class}"
            end

          @memo[node.object_id] = result
        end

        def origin(node)
          location = node.loc || @declaration_location
          location ? { origins: [location].freeze } : {}
        end

        def emit_constant(node, builder)
          result = next_reg
          builder.constant(result:, value: node.value, rows: rows_of(node), dtype: dtype_of(node), metadata: origin(node))
        end

        def emit_input(node, builder)
          segments = Array(node.path)
          raise "InputRef without path" if segments.empty?

          current = nil
          path = []
          segments.each do |field|
            path << field
            plan = @access_contract.plan_for!(path)
            stamp = {
              rows: plan ? plan.rows : rows_of(node),
              dtype: plan ? plan.dtype : dtype_of(node),
              metadata: origin(node),
              plan_ref: plan&.path_fqn
            }
            current = if current
                        builder.load_field(result: next_reg, object: current, field:, **stamp)
                      else
                        builder.load_input(result: next_reg, key: field, chain: @access_contract.load_input_chain_for(node), **stamp)
                      end
          end
          current
        end

        def emit_pull(node, builder)
          value = lower_expr(node.arg, builder)
          given = node.given.map { lower_expr(_1, builder) }
          builder.pull(result: next_reg, value:, given:, link: node.link, rows: rows_of(node), dtype: dtype_of(node), metadata: origin(node))
        end

        def emit_call(node, builder)
          return emit_shift(node, builder) if %i[shift roll].include?(node.fn)

          args = node.args.map { lower_expr(_1, builder) }
          fn_id = node.fn
          result = next_reg
          builder.map(result:, fn: fn_id, args:, rows: rows_of(node), dtype: dtype_of(node), metadata: origin(node))
        end

        def emit_select(node, builder)
          cond = lower_expr(node.cond, builder)
          on_true = lower_expr(node.on_true, builder)
          on_false = lower_expr(node.on_false, builder)
          result = next_reg
          builder.select(
            result:,
            cond:,
            on_true:,
            on_false:,
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_reduce(node, builder)
          arg = lower_expr(node.arg, builder)
          given = node.given.map { lower_expr(_1, builder) }
          fn_id = node.fn
          result = next_reg
          builder.reduce(
            result:,
            fn: fn_id,
            arg:,
            given:,
            rows: rows_of(node),
            link: node.link,
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_fold(node, builder)
          arg = lower_expr(node.arg, builder)
          fn_id = node.fn
          out_dtype = fold_result_type(fn_id, dtype_of(node.arg))
          result = next_reg
          builder.fold(
            result:,
            fn: fn_id,
            arg:,
            rows: rows_of(node),
            dtype: out_dtype,
            metadata: origin(node)
          )
        end

        def emit_decl_ref(node, builder)
          result = next_reg
          builder.decl_ref(
            result:,
            name: node.name,
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_tuple(node, builder)
          elems = node.args.map { lower_expr(_1, builder) }
          result = next_reg
          builder.array_build(
            result:,
            elements: elems,
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_hash(node, builder)
          keys = []
          vals = []
          node.pairs.each do |pair|
            keys << pair.key
            vals << lower_expr(pair.value, builder)
          end
          result = next_reg
          builder.make_object(
            result:,
            inputs: vals,
            keys: keys,
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_import_call(node, builder)
          # Caller context operands follow the formal arguments. Inlining
          # uses them to project literals even if the callee drops an input.
          args = [*node.args, *node.meta.fetch(:given, [])].map { lower_expr(_1, builder) }
          result = next_reg
          builder.import_call(
            result:,
            fn_name: node.fn_name,
            source_module: node.source_module,
            args: args,
            mapping_keys: node.input_mapping_keys,
            bindings: node.meta.fetch(:bindings),
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def emit_index_ref(node, builder)
          result = next_reg
          builder.index(
            result:,
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: { source: node.input_fqn }
          )
        end

        def emit_shift(node, builder)
          source_node, offset_node = node.args
          raise "shift/roll requires source and offset" unless source_node && offset_node

          offset = literal_offset!(offset_node)
          opts = merge_shift_opts(node)

          target = rows_of(source_node)
          opts[:axis_offset].times { target = target.reduction_path.to unless target.one? }
          raise "shift axis_offset #{opts[:axis_offset]} out of range" if target.one? || opts[:axis_offset].negative?

          source = lower_expr(source_node, builder)
          builder.shift(
            result: next_reg,
            source:,
            target:,
            offset: offset,
            policy: opts[:policy],
            rows: rows_of(node),
            dtype: dtype_of(node),
            metadata: origin(node)
          )
        end

        def dtype_of(node)
          normalize_dtype(node.meta.dig(:stamp, :dtype))
        end

        def rows_of(node)
          node.meta.fetch(:stamp).fetch(:rows)
        end

        def normalize_dtype(dtype)
          return nil if dtype.nil?
          return dtype if dtype.is_a?(Kumi::Core::Types::Type)

          Kumi::Core::Types.normalize(dtype)
        end

        def next_reg
          @reg_counter += 1
          :"v#{@reg_counter}"
        end

        def literal_offset!(node)
          val = node.is_a?(NAST::Const) ? node.value : nil
          raise "shift offset must be integer literal" unless val.is_a?(Integer)

          val
        end

        def merge_shift_opts(node)
          defaults = function_options(node.fn)
          opts = call_options(node)
          policy = (opts[:policy] || defaults[:policy] || default_policy_for(node.fn)).to_sym
          axis_offset = Integer(opts[:axis_offset] || defaults[:axis_offset] || 0)
          { policy:, axis_offset: }
        end

        def call_options(node)
          raw = node.opts || {}
          raw = raw[:opts] if raw.respond_to?(:key?) && raw.key?(:opts)
          raw.each_with_object({}) do |(k, v), h|
            key = k.respond_to?(:to_sym) ? k.to_sym : k
            h[key] = v
          end
        end

        def default_policy_for(fn)
          fn == :roll ? :wrap : :zero
        end

        def function_options(fn)
          @registry.function(fn).options || {}
        end

        def fold_result_type(fn_id, input_dtype)
          rule = @registry.function(fn_id).dtype_rule
          return input_dtype unless rule

          param_names = @registry.function(fn_id).param_names
          named = { param_names.first => input_dtype }
          rule.call(named) || input_dtype
        end
      end
    end
  end
end
