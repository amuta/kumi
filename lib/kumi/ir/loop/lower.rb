# frozen_string_literal: true

module Kumi
  module IR
    module Loop
      # Lowers VecIR into execution-shaped LoopIR.
      #
      # Input contract (VecIR after VecValidatePass):
      # - one entry block per function, SSA registers
      # - every instruction stamped with axes and dtype
      # - load_input/load_field chains follow the DF access contract
      # - reduce over_axes are an innermost suffix of the argument axes
      #
      # Output contract (enforced by Loop::Validator):
      # - explicit loop_start/loop_end nests over axis carrier arrays
      # - reductions as acc_init/acc_step/acc_load
      # - axis_index as loop index registers
      # - axis_shift as shift_read with explicit policy
      # - vector values that escape their defining loop are materialized via
      #   array_init/array_push and read back with index_read
      class Lower
        def initialize(vec_module:, context: {})
          @vec_module = vec_module
          @context = context
        end

        def call
          plans = @context[:input_plans] || {}
          registry = @context[:registry]
          cross_axes = @context[:cross_axes] || {}
          outer_axes = @context[:outer_axes] || {}

          loop_module = Loop::Module.new(name: @vec_module.name)
          @vec_module.each_function do |vec_function|
            lowering = FunctionLowering.new(vec_function, plans: plans, registry: registry, cross_axes: cross_axes,
                                                          outer_axes: outer_axes)
            loop_module.add_function(lowering.call)
          end
          loop_module
        end

        # A loop nest under construction. Nodes are kept in a mutable tree so
        # materialization discovered later can still insert array_init/push
        # nodes at the right places.
        class LoopNode
          attr_reader :pre, :start, :body, :end_node
          attr_accessor :parent_body

          def initialize(start:, end_node:, parent_body:)
            @pre = []
            @start = start
            @body = []
            @end_node = end_node
            @parent_body = parent_body
          end
        end

        Instance = Struct.new(:axis, :elem, :idx, :node, keyword_init: true) do
          def body = node.body
        end

        DefSite = Struct.new(:node, :body, :loop_chain, :reg, keyword_init: true)
        PendingAcc = Struct.new(:vec_reg, :acc_reg, :instance, :dtype, keyword_init: true)

        # How one axis's loop gets its source array ("carrier") when opened.
        # `kind` names the strategy; only the fields that kind uses are set:
        #
        #   :root   — a top-level array, navigated from the input root.
        #             uses head_path.
        #   :nested — an array under a parent element; navigated from the
        #             parent's element via field keys. uses parent + between.
        #   :cross  — re-iterates the surrounding array (A × A') under a fresh
        #             inner index. uses head_path + source_axis.
        #   :outer  — re-iterates a DIFFERENT root array (A × B) under a fresh
        #             inner index. uses head_path + source_axis.
        #
        # :root/:cross/:outer all open from head_path; :nested opens from its
        # parent element. open_axis dispatches on `kind`.
        Carrier = Struct.new(:kind, :parent, :head_path, :between, :source_axis, keyword_init: true)

        class FunctionLowering
          ZERO_FILLS = { "integer" => 0, "float" => 0.0, "boolean" => false, "string" => "" }.freeze

          def initialize(vec_function, plans:, registry:, cross_axes: {}, outer_axes: {})
            @fn = vec_function
            @plans = plans
            @registry = registry
            @cross_axes = cross_axes || {}
            @outer_axes = outer_axes || {}

            @instrs = vec_function.blocks.flat_map(&:instructions)
            @by_reg = @instrs.each_with_object({}) { |i, h| h[i.result] = i if i.result }

            @top = []
            @stack = []
            @memo = Hash.new { |h, k| h[k] = {} }
            @def_sites = {}
            @materialized = {}
            @pending_accs = []
            @axis_table = build_axis_table

            @counter = next_reg_start
          end

          def call
            @instrs.each { |instr| lower_instruction(instr) }
            return_reg = emit_return
            close_all

            instructions = flatten(@top)
            block = Base::Block.new(name: :entry, instructions: instructions)
            Loop::Function.new(name: @fn.name, blocks: [block], return_reg: return_reg)
          end

          private

          # ---------------------------------------------------------------
          # instruction dispatch
          # ---------------------------------------------------------------

          def lower_instruction(instr)
            case instr.opcode
            when :constant, :load_input, :load_field, :axis_broadcast, :axis_index, :axis_outer
              nil # lazy: emitted at use sites
            when :map
              emit_simple(instr) do |args|
                Ops::KernelCall.new(result: instr.result, fn: instr.attributes[:fn], args: args,
                                    axes: instr.axes, dtype: instr.dtype)
              end
            when :select
              emit_simple(instr) do |args|
                Ops::Select.new(result: instr.result, cond: args[0], on_true: args[1], on_false: args[2],
                                axes: instr.axes, dtype: instr.dtype)
              end
            when :make_object
              if instr.metadata[:joint_root]
                lower_joint_root(instr)
              else
                emit_simple(instr) do |args|
                  Ops::MakeObject.new(result: instr.result, inputs: args, keys: instr.attributes[:keys],
                                      axes: instr.axes, dtype: instr.dtype)
                end
              end
            when :axis_shift
              lower_shift(instr)
            when :axis_cross
              lower_cross(instr)
            when :reduce
              lower_reduce(instr)
            else
              raise NotImplementedError, "LoopIR lowering does not handle #{instr.opcode.inspect}"
            end
          end

          def emit_simple(instr)
            resolve_pending_uses(instr.uses)
            align_nest(instr.axes)
            args = instr.uses.map { |r| read(r) }
            node = yield(args)
            emit(node)
            record_def(instr.result, node)
          end

          # The synthetic evaluator packages independently-shaped public values
          # into one scalar object. Materialize each vector once, then assemble
          # the object after all loops have closed; scalar values remain locals.
          def lower_joint_root(instr)
            values = instr.uses.map { |source| output_register(source) }
            close_all
            node = Ops::MakeObject.new(
              result: instr.result, inputs: values, keys: instr.attributes[:keys], axes: [], dtype: instr.dtype,
              metadata: instr.metadata
            )
            emit(node)
            record_def(instr.result, node)
          end

          # ---------------------------------------------------------------
          # reduce
          # ---------------------------------------------------------------

          def lower_reduce(instr)
            arg = instr.uses.first
            over = Array(instr.attributes[:over_axes]).map(&:to_sym)
            arg_axes = axes_of(arg)
            out_axes = Array(instr.axes)

            unless arg_axes.last(over.size) == over && arg_axes[0...-over.size] == out_axes
              raise ArgumentError,
                    "LoopIR reduce expects over_axes #{over.inspect} to be the innermost suffix of #{arg_axes.inspect}"
            end

            resolve_pending_uses([arg])
            align_nest(arg_axes)
            value = read(arg)

            fn = instr.attributes[:fn]
            init, nil_init = reduction_init(fn, instr.dtype)
            acc = fresh(:acc)

            first_over = @stack[out_axes.size]
            first_over.node.pre << Ops::AccInit.new(result: acc, fn: fn, init: init, nil_init: nil_init,
                                                    dtype: instr.dtype)
            emit(Ops::AccStep.new(acc: acc, value: value, fn: fn, nil_init: nil_init, dtype: instr.dtype))

            @pending_accs << PendingAcc.new(vec_reg: instr.result, acc_reg: acc, instance: first_over,
                                            dtype: instr.dtype)
          end

          # A reduction either has a true identity (seed the accumulator with it)
          # or none at all (seed from the first element via nil_init — e.g. min/max).
          #
          # A kernel that DECLARES an identity map but is missing an entry for the
          # reduction's dtype is a registry gap, not a license to fall back to
          # nil_init: that path silently double-counts the first element. Fail
          # loudly instead so a missing identity is a build bug, never a wrong
          # number.
          def reduction_init(fn, dtype)
            kernel = @registry&.kernel_for(fn, target: :ruby)
            identity = kernel&.identity
            return [nil, true] if identity.nil?

            key = dtype.to_s
            value = identity.fetch(key) { identity["any"] }
            if value.nil?
              raise Kumi::Core::Errors::CompilerBug,
                    "reduce #{fn} has an identity map but no identity for dtype #{dtype} " \
                    "(known: #{identity.keys.join(', ')})"
            end

            [value, false]
          end

          # ---------------------------------------------------------------
          # axis_shift
          # ---------------------------------------------------------------

          # Zero policy is decomposed into a clamped (always valid) read plus a
          # bounds check selecting the fill value, so the fill applies at the
          # element level even when the shifted axis is not innermost.
          def lower_shift(instr)
            src = instr.uses.first
            axes = Array(instr.axes)
            axis = instr.attributes[:axis].to_sym
            pos = axes.index(axis) or raise ArgumentError, "axis_shift axis #{axis} not in #{axes.inspect}"

            offset = instr.attributes[:offset]
            policy = instr.attributes[:policy].to_sym
            shift_info = {
              pos: pos,
              offset: offset,
              policy: policy == :zero ? :clamp : policy,
              dtype: instr.dtype
            }

            define_broadcast(src)
            src_instr = @by_reg[src]

            if load_chain?(src_instr)
              align_nest(axes)
              value = chain_read(src, shift: shift_info)
            else
              # The source must be fully collected along the shifted axis, so
              # close its loops down to the shift position before reading.
              site = @def_sites[src]
              close_one while site && shared_prefix_length(site.loop_chain) > pos
              ensure_materialized(src)
              align_nest(axes)
              value = materialized_shift_read(src, shift_info)
            end

            node =
              if policy == :zero
                in_bounds = fresh(:v)
                emit(Ops::ShiftInBounds.new(result: in_bounds, index: @stack[pos].idx,
                                            length: shift_info.fetch(:length_reg), offset: offset,
                                            dtype: :boolean))
                fill = fresh(:v)
                emit(Ops::Constant.new(result: fill, value: zero_fill(instr.dtype), axes: [], dtype: instr.dtype))
                Ops::Select.new(result: instr.result, cond: in_bounds, on_true: value, on_false: fill,
                                axes: axes, dtype: instr.dtype)
              else
                Ops::Ref.new(result: instr.result, value: value, axes: axes, dtype: instr.dtype)
              end
            emit(node)
            record_def(instr.result, node)
          end

          # axis_cross: result at (i, j) = source[j]. We open the nest to the
          # cross axes (introducing the inner cross loop) and read the source
          # load chain with its source-axis loop redirected to the cross loop's
          # index, so the value depends on j rather than i.
          def lower_cross(instr)
            src = instr.uses.first
            axes = Array(instr.axes)
            new_axis = instr.attributes[:axis].to_sym
            source_axis = instr.attributes[:source_axis].to_sym

            define_broadcast(src)
            src_instr = @by_reg[src]

            value =
              if load_chain?(src_instr)
                # Input-backed: re-walk the load chain with its source-axis loop
                # redirected to the cross index, so the value reads source[j].
                align_nest(axes)
                chain_read(src, cross: { source_axis: source_axis, new_axis: new_axis })
              elsif src_instr&.opcode == :axis_index && src_instr.attributes[:axis].to_sym == source_axis
                # cross(index over the source axis): the crossed value is just
                # the cross loop's own counter j — no materialization needed.
                align_nest(axes)
                @stack.last.idx
              else
                # Computed value (a let/ref): there is no input chain to re-walk,
                # so materialize the source along its axis once, then index that
                # array by the cross loop's independent index — the same move
                # shift uses for non-input sources.
                lower_cross_materialized(src, axes, source_axis)
              end

            node = Ops::Ref.new(result: instr.result, value: value, axes: axes, dtype: instr.dtype)
            emit(node)
            record_def(instr.result, node)
          end

          # cross(let): the source is collected over `source_axis` into a 1-D
          # array (closing its loops first so it's complete), then read at the
          # cross loop's index j instead of the enclosing index i.
          def lower_cross_materialized(src, axes, source_axis)
            unless @def_sites.key?(src)
              raise Kumi::Core::Errors::UnsupportedFeature,
                    "cross(...) only supports an input field or a value computed over the same array " \
                    "(got a source with no definition in this function)."
            end

            pos = axes.index(source_axis) or
              raise ArgumentError, "cross source axis #{source_axis.inspect} not in #{axes.inspect}"

            # The source must be FULLY collected before the cross nest reads it
            # at an independent index, so its own collection loop has to finish
            # first. Close every open loop from the source axis inward, then
            # materialize; align_nest re-opens the axes as a fresh sibling nest
            # that runs after the array is complete.
            close_one while @stack.size > pos
            ensure_materialized(src)
            align_nest(axes)

            arrays = @materialized.fetch(src)
            # Read the materialized source array at the cross index j.
            emit_index_read(arrays[pos], @stack[axes.size - 1].idx)
          end

          def materialized_shift_read(src, shift_info)
            pos = shift_info[:pos]
            site = @def_sites.fetch(src)
            arrays = @materialized.fetch(src)
            k = shared_prefix_length(site.loop_chain)
            raise ArgumentError, "axis_shift source #{src.inspect} is still collecting at the shift axis" if k > pos

            cur = arrays[k]
            (k...pos).each { |j| cur = emit_index_read(cur, @stack[j].idx) }
            cur = emit_shift_read(cur, shift_info)
            ((pos + 1)...axes_of(src).size).each { |j| cur = emit_index_read(cur, @stack[j].idx) }
            cur
          end

          def emit_shift_read(array, shift_info)
            len = emit_array_len(array)
            shift_info[:length_reg] = len
            shifted = fresh(:v)
            emit(Ops::ShiftRead.new(result: shifted, array: array, index: @stack[shift_info[:pos]].idx,
                                    length: len, offset: shift_info[:offset], policy: shift_info[:policy],
                                    dtype: shift_info[:dtype]))
            shifted
          end

          def zero_fill(dtype)
            ZERO_FILLS.fetch(dtype.to_s, 0)
          end

          # ---------------------------------------------------------------
          # return value
          # ---------------------------------------------------------------

          def emit_return
            last = @instrs.reverse.find(&:result) or raise ArgumentError, "LoopIR function has no result"
            output_register(last.result)
          end

          def output_register(ret)
            axes = axes_of(ret)
            resolve_pending_uses([ret])

            if axes.empty?
              close_all
              return read(ret)
            end

            unless @def_sites.key?(ret)
              align_nest(axes)
              value = read(ret)
              node = Ops::Ref.new(result: fresh(:v), value: value, axes: axes, dtype: @by_reg.fetch(ret).dtype)
              emit(node)
              record_def(node.result, node)
              ret = node.result
            end

            ensure_materialized(ret)
            close_all
            @materialized.fetch(ret).first
          end

          # ---------------------------------------------------------------
          # nest management
          # ---------------------------------------------------------------

          def align_nest(target_axes)
            target_axes = Array(target_axes)
            close_one while @stack.size > target_axes.size ||
                            @stack.map(&:axis) != target_axes.first(@stack.size)
            (@stack.size...target_axes.size).each { |d| open_axis(target_axes[d], d) }
          end

          def open_axis(axis, depth)
            carrier = @axis_table[axis] or raise ArgumentError, "LoopIR has no carrier for axis #{axis.inspect}"

            source =
              case carrier.kind
              when :cross, :outer
                # Re-iterate a carrier under a fresh index, independent of the
                # enclosing element. For :cross that carrier is the surrounding
                # array itself (A x A'); for :outer it's a different root array
                # (A x B). Either way it opens as a new innermost loop.
                emit_nav_path(carrier.head_path)
              when :root
                raise ArgumentError, "axis #{axis} carrier expects depth 0" unless depth.zero?

                emit_nav_path(carrier.head_path)
              when :nested
                parent = @stack.last
                unless parent && parent.axis == carrier.parent
                  raise ArgumentError,
                        "axis #{axis} carrier expects parent #{carrier.parent.inspect}, open: #{@stack.map(&:axis).inspect}"
                end
                emit_field_path(parent.elem, carrier.between)
              else
                raise ArgumentError, "axis #{axis} has unknown carrier kind #{carrier.kind.inspect}"
              end

            elem = fresh(:"#{axis}_el")
            idx = fresh(:"#{axis}_i")
            start = Ops::LoopStart.new(result: elem, source: source, axis: axis, index: idx)
            node = LoopNode.new(start: start, end_node: Ops::LoopEnd.new(axis: axis), parent_body: current_body)
            current_body << node
            @stack.push(Instance.new(axis: axis, elem: elem, idx: idx, node: node))
          end

          def close_one
            instance = @stack.pop
            flushed, @pending_accs = @pending_accs.partition { |p| p.instance.equal?(instance) }
            flushed.each do |pending|
              node = Ops::AccLoad.new(result: pending.vec_reg, acc: pending.acc_reg, dtype: pending.dtype)
              emit(node)
              record_def(pending.vec_reg, node)
            end
          end

          def close_all
            close_one until @stack.empty?
          end

          def current_body
            @stack.empty? ? @top : @stack.last.body
          end

          def emit(node)
            current_body << node
            node
          end

          def record_def(reg, node)
            @def_sites[reg] = DefSite.new(node: node, body: current_body, loop_chain: @stack.dup, reg: reg)
          end

          # Close any open loops whose pending reductions feed the given uses,
          # so acc_load results exist before they are read.
          def resolve_pending_uses(uses)
            uses.each do |use|
              use = resolve_alias(use)
              pending = @pending_accs.find { |p| p.vec_reg == use }
              next unless pending

              close_one while @stack.include?(pending.instance)
            end
          end

          # ---------------------------------------------------------------
          # reads
          # ---------------------------------------------------------------

          # Shift and cross need an independently indexable source. An optimized
          # expression such as x * 0 may have left only a lazy broadcast here.
          def define_broadcast(reg)
            instr = @by_reg.fetch(reg)
            return unless instr.opcode == :axis_broadcast && !@def_sites.key?(reg)

            emit_simple(instr) do |args|
              Ops::Ref.new(result: reg, value: args.first, axes: instr.axes, dtype: instr.dtype)
            end
          end

          def resolve_alias(reg)
            instr = @by_reg[reg]
            while instr && instr.opcode == :axis_broadcast
              reg = instr.uses.first
              instr = @by_reg[reg]
            end
            reg
          end

          def read(reg)
            reg = resolve_alias(reg)
            instr = @by_reg[reg]

            return read_computed(reg) if @def_sites.key?(reg)

            case instr&.opcode
            when :constant
              memoized([:constant, reg]) do
                node = Ops::Constant.new(result: fresh(:v), value: instr.attributes[:value],
                                         axes: [], dtype: instr.dtype)
                emit(node)
                node.result
              end
            when :load_input, :load_field
              chain_read(reg)
            when :axis_outer
              # Read the OTHER array's element at the (already-open) outer loop's
              # index. The surrounding nest is open by the consumer, so the value
              # varies over the inner pairing axis as intended.
              new_axis    = instr.attributes[:axis].to_sym
              source_axis = instr.attributes[:source_axis].to_sym
              src = resolve_alias(instr.uses.first)
              chain_read(src, cross: { source_axis: source_axis, new_axis: new_axis })
            when :axis_index
              axis = instr.attributes[:axis].to_sym
              instance = @stack.find { |i| i.axis == axis } or
                raise ArgumentError, "axis_index #{axis} read outside its loop"
              instance.idx
            else
              raise ArgumentError, "LoopIR cannot read #{reg.inspect} (#{instr&.opcode.inspect})"
            end
          end

          # Reads a value defined in a loop instance that is no longer fully
          # open. Arrays for still-open shared levels are incomplete, so the
          # read starts from the deepest shared level's array (a live local
          # that finished collecting when the diverging loop closed).
          def read_computed(reg)
            site = @def_sites.fetch(reg)
            return reg if live?(site)

            ensure_materialized(reg)
            arrays = @materialized.fetch(reg)
            return arrays.first if @stack.empty?

            k = shared_prefix_length(site.loop_chain)
            cur = arrays[k]
            (k...site.loop_chain.size).each do |j|
              cur = emit_index_read(cur, index_for_level(site.loop_chain[j]))
            end
            cur
          end

          # The materialized arrays are nested in the def site's loop_chain axis
          # order, which need not match the consumer's open-stack order (an
          # `outer`/`cross` value defined over a single inner axis can be read
          # inside a wider nest that opens other axes first). Index each level by
          # the currently-open instance whose axis matches that def-chain level,
          # not by positional depth.
          def index_for_level(def_instance)
            return def_instance.idx if @stack.any? { |i| i.equal?(def_instance) }

            match = @stack.find { |i| i.axis == def_instance.axis } or
              raise ArgumentError,
                    "LoopIR cannot read value defined over axis #{def_instance.axis.inspect}: " \
                    "no open loop for it (open: #{@stack.map(&:axis).inspect})"
            match.idx
          end

          def shared_prefix_length(chain)
            k = 0
            k += 1 while k < chain.size && @stack[k]&.equal?(chain[k])
            k
          end

          def live?(site)
            site.loop_chain.each_with_index.all? { |inst, i| @stack[i]&.equal?(inst) }
          end

          # ---------------------------------------------------------------
          # materialization
          # ---------------------------------------------------------------

          def ensure_materialized(reg)
            return if @materialized.key?(reg)

            site = @def_sites.fetch(reg) do
              raise ArgumentError, "LoopIR cannot materialize #{reg.inspect}: no definition site"
            end
            depth = site.loop_chain.size
            raise ArgumentError, "LoopIR cannot materialize scalar #{reg.inspect}" if depth.zero?

            arrays = (0...depth).map { fresh(:arr) }
            (0...depth).each { |j| site.loop_chain[j].node.pre << Ops::ArrayInit.new(result: arrays[j]) }

            insert_after(site.body, site.node, Ops::ArrayPush.new(array: arrays[depth - 1], value: reg))
            (1...depth).each do |j|
              loop_node = site.loop_chain[j].node
              insert_after(loop_node.parent_body, loop_node, Ops::ArrayPush.new(array: arrays[j - 1], value: arrays[j]))
            end

            @materialized[reg] = arrays
          end

          def insert_after(body, node, new_node)
            index = body.index { |n| n.equal?(node) } or
              raise ArgumentError, "LoopIR lost track of a definition site"
            body.insert(index + 1, new_node)
          end

          # ---------------------------------------------------------------
          # input chains
          # ---------------------------------------------------------------

          def load_chain?(instr)
            instr && %i[load_input load_field].include?(instr.opcode)
          end

          def chain_segments(reg)
            segments = []
            instr = @by_reg[reg]
            while instr
              case instr.opcode
              when :load_field
                segments.unshift(instr.attributes[:field].to_s)
                instr = @by_reg[instr.uses.first]
              when :load_input
                segments.unshift(instr.attributes[:key].to_s)
                instr = nil
              else
                raise ArgumentError, "LoopIR load chain contains #{instr.opcode.inspect}"
              end
            end
            segments
          end

          # Walks a load chain's input plan against the currently open loops.
          # Loop consumption is capped by the register's own axes: a chain
          # stamped with fewer axes than the plan has loops reads the carrier
          # array itself rather than its elements.
          # With `shift:`, the loop at `shift[:pos]` is read at a shifted index
          # instead of through its open element register.
          def chain_read(reg, shift: nil, cross: nil)
            source_instr = @by_reg[resolve_alias(reg)] || @by_reg[reg]
            fqn = chain_segments(reg).join(".")
            plan = @plans[fqn] or raise ArgumentError, "LoopIR access contract missing input plan for #{fqn.inspect}"

            limit = axes_of(reg).size
            cur = nil
            depth = 0
            keys_after_loop = []

            plan[:steps].each do |step|
              case step[:kind].to_s
              when "property_access"
                keys_after_loop << step[:key].to_sym
              when "element_access"
                nil
              when "array_loop"
                break if depth == limit

                if cross && step[:axis].to_sym == cross[:source_axis]
                  # Read the source array at the independent cross index instead
                  # of the enclosing source-axis index.
                  instance = @stack.find { |i| i.axis == cross[:new_axis] } or
                    raise ArgumentError, "LoopIR cross loop #{cross[:new_axis].inspect} not open"
                  cur = instance.elem
                elsif shift && depth == shift[:pos]
                  array = resolve_chain_keys(cur, keys_after_loop, depth)
                  cur = emit_shift_read(array, shift)
                elsif shift && depth > shift[:pos]
                  array = resolve_chain_keys(cur, keys_after_loop, depth)
                  cur = emit_index_read(array, @stack[depth].idx)
                else
                  instance = @stack[depth]
                  step_axis = step[:axis].to_sym
                  unless instance && instance.axis == step_axis
                    raise ArgumentError,
                          "LoopIR chain #{fqn} expects loop #{step_axis.inspect} at depth #{depth}, " \
                          "open: #{@stack.map(&:axis).inspect}"
                  end
                  cur = instance.elem
                end
                keys_after_loop = []
                depth += 1
              else
                raise ArgumentError, "LoopIR cannot handle plan step #{step[:kind].inspect}"
              end
            end

            resolve_chain_keys(cur, keys_after_loop, depth, dtype: source_instr&.dtype)
          end

          # Resolves trailing property keys from `base` (nil means input root).
          def resolve_chain_keys(base, keys, _depth, dtype: nil)
            # Bare array elements have no load_field instruction to perform
            # decimal conversion. Make that conversion explicit before the
            # element is compared, returned or used in arithmetic.
            if base && keys.empty? && dtype.to_s == "decimal"
              return memoized([:decimal_element, base]) do
                node = Ops::KernelCall.new(result: fresh(:v), fn: :"core.to_decimal", args: [base], dtype:)
                emit(node)
                node.result
              end
            end

            if base.nil?
              raise ArgumentError, "LoopIR chain read expects a root key" if keys.empty?

              base = emit_load_input(keys.first, dtype: keys.length == 1 ? dtype : nil)
              keys = keys[1..]
            end
            keys.each_with_index.reduce(base) do |obj, (key, index)|
              emit_load_field(obj, key, dtype: index == keys.length - 1 ? dtype : nil)
            end
          end

          def emit_nav_path(path)
            cur = nil
            Array(path).each do |kind, key|
              cur = case kind.to_sym
                    when :input then emit_load_input(key)
                    when :field then emit_load_field(cur, key)
                    else raise ArgumentError, "unknown nav step #{kind.inspect}"
                    end
            end
            cur
          end

          def emit_field_path(base, keys)
            Array(keys).reduce(base) { |obj, key| emit_load_field(obj, key) }
          end

          # ---------------------------------------------------------------
          # memoized primitive emissions
          # ---------------------------------------------------------------

          def emit_load_input(key, dtype: nil)
            memoized([:input, key.to_sym, dtype&.to_s]) do
              node = Ops::LoadInput.new(result: fresh(:v), key: key, dtype: dtype)
              emit(node)
              node.result
            end
          end

          def emit_load_field(object, field, dtype: nil)
            memoized([:field, object, field.to_sym, dtype&.to_s]) do
              node = Ops::LoadField.new(result: fresh(:v), object: object, field: field, dtype: dtype)
              emit(node)
              node.result
            end
          end

          def emit_index_read(array, index)
            memoized([:index_read, array, index]) do
              node = Ops::IndexRead.new(result: fresh(:v), array: array, index: index)
              emit(node)
              node.result
            end
          end

          def emit_array_len(array)
            memoized([:array_len, array]) do
              node = Ops::ArrayLen.new(result: fresh(:v), array: array)
              emit(node)
              node.result
            end
          end

          def memoized(key)
            body_memo = @memo[current_body.object_id]
            body_memo[key] ||= yield
          end

          # ---------------------------------------------------------------
          # helpers
          # ---------------------------------------------------------------

          def axes_of(reg)
            # A broadcast aliases its source for element reads only. Its own
            # axes determine which loops to open for a reduction or output.
            instr = @by_reg[reg]
            return Array(instr.axes) if instr

            raise ArgumentError, "unknown register #{reg.inspect}"
          end

          # Maps each axis to the {Carrier} that says how to open its loop.
          # Carriers come from two sources: the input plans give the real array
          # axes (:root / :nested), then cross/outer ops overlay re-iterated
          # axes (:cross / :outer) that reuse an existing axis's carrier.
          #
          # DFIR import inlining already canonicalized axis names to the caller's
          # plan names, so instruction stamps and plan axes agree by contract.
          def build_axis_table
            table = carriers_from_plans
            overlay_reiterated(table, kind: :cross, sources: reiteration_sources(:axis_cross, @cross_axes))
            overlay_reiterated(table, kind: :outer, sources: reiteration_sources(:axis_outer, @outer_axes))
            table
          end

          # The :root / :nested carriers, derived solely from the input plans.
          # The first loop of a plan navigates from the input root (:root); each
          # deeper loop navigates from its parent element (:nested).
          def carriers_from_plans
            table = {}
            @plans.each_value do |plan|
              axes = Array(plan[:loop_axes]).map(&:to_sym)
              loop_ixs = Array(plan[:loop_ixs])

              axes.each_with_index do |axis, j|
                carrier =
                  if j.zero?
                    Carrier.new(kind: :root, head_path: plan[:head_path_by_loop][loop_ixs[j]])
                  else
                    Carrier.new(kind: :nested, parent: axes[j - 1],
                                between: plan[:between_loops][[loop_ixs[j - 1], loop_ixs[j]]])
                  end
                store_carrier!(table, axis, carrier)
              end
            end
            table
          end

          # child_axis -> source_axis for every re-iterating op of `opcode`.
          # Read straight off the ops so a cross/outer that arrived via import
          # inlining (which the caller never analyzed) is handled like a local
          # one; the analyzer-supplied side-table is a fallback for ops the scan
          # can't see.
          def reiteration_sources(opcode, fallback)
            sources = fallback.dup
            @instrs.each do |instr|
              next unless instr.opcode == opcode

              child = instr.attributes[:axis]&.to_sym
              source = instr.attributes[:source_axis]&.to_sym
              sources[child] = source if child && source
            end
            sources
          end

          # Overlay re-iterated axes (:cross / :outer). Each one opens a fresh
          # inner loop over its source axis's carrier array, so it borrows that
          # carrier's head_path. Only top-level arrays (a :root source, which has
          # a head_path) can be re-iterated for now.
          def overlay_reiterated(table, kind:, sources:)
            sources.each do |child_axis, source_axis|
              src = table[source_axis] or
                raise ArgumentError,
                      "LoopIR #{kind} axis #{child_axis.inspect} has no carrier for source #{source_axis.inspect} " \
                      "(open axes: #{table.keys.inspect})"
              head_path = src.head_path or
                raise Kumi::Core::Errors::UnsupportedFeature,
                      "#{kind}(...) currently only works over a top-level array, not one nested " \
                      "inside another array. (axis #{source_axis.inspect})"

              store_carrier!(table, child_axis,
                             Carrier.new(kind: kind, source_axis: source_axis, head_path: head_path))
            end
          end

          def store_carrier!(table, axis, carrier)
            existing = table[axis]
            raise ArgumentError, "LoopIR found conflicting carriers for axis #{axis.inspect}" if existing && existing != carrier

            table[axis] = carrier
          end

          def next_reg_start
            max = @instrs.flat_map { |i| [i.result, *i.uses] }.compact
                         .filter_map { |r| r.to_s[/\Av(\d+)\z/, 1]&.to_i }.max
            (max || 0) + 1
          end

          def fresh(prefix)
            reg = :"#{prefix}#{@counter}"
            @counter += 1
            reg
          end

          # ---------------------------------------------------------------
          # tree flattening
          # ---------------------------------------------------------------

          def flatten(nodes, out = [])
            nodes.each do |node|
              if node.is_a?(LoopNode)
                flatten(node.pre, out)
                out << node.start
                flatten(node.body, out)
                out << node.end_node
              else
                out << node
              end
            end
            out
          end
        end
      end
    end
  end
end
