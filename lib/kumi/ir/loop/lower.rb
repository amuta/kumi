# frozen_string_literal: true

require_relative "reduction"
require_relative "target_reductions"

module Kumi
  module IR
    module Loop
      # Lowers VecIR into execution-shaped LoopIR.
      #
      # Input contract (VecIR after VecValidatePass):
      # - one entry block per function, SSA registers
      # - every instruction stamped with rows and dtype
      # - pull/reduce have resolved, typed LinkPaths
      #
      # Output contract (enforced by Loop::Validator):
      # - explicit loop_start/loop_end nests over input arrays
      # - reductions as acc_init/acc_step/acc_load
      # - index as loop index registers
      # - shift as shift_read with explicit policy
      # - vector values that escape their defining loop are materialized via
      #   array_init/array_push and read back with index_read
      class Lower
        def initialize(vec_module:, context: {})
          @vec_module = vec_module
          @context = context
        end

        def call
          plans = @context[:input_plans] || {}
          reductions = Reduction.new(@context[:registry], @context[:requirements] || DF::Validator::DEFAULT_TARGETS)

          loop_module = Loop::Module.new(name: @vec_module.name)
          @vec_module.each_function do |vec_function|
            lowering = FunctionLowering.new(vec_function, plans:, reductions:)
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

        # One instance per logical output level. A pair also retains a view
        # of its right rows, including their own ancestors and projections.
        Instance = Struct.new(:rows, :elem, :idx, :node, :right, :source, :guard, keyword_init: true) do
          def body
            return guard.body if guard

            right ? right.last.body : node.body
          end
        end

        DefSite = Struct.new(:node, :body, :loop_chain, :reg, keyword_init: true)
        PendingAcc = Struct.new(:vec_reg, :acc_reg, :instance, :dtype, keyword_init: true)

        class FunctionLowering
          include TargetReductions

          ZERO_FILLS = { "integer" => 0, "float" => 0.0, "boolean" => false, "string" => "" }.freeze

          def initialize(vec_function, plans:, reductions:)
            @fn = vec_function
            @plans = plans
            @reductions = reductions

            @instrs = vec_function.blocks.flat_map(&:instructions)
            @by_reg = @instrs.each_with_object({}) { |i, h| h[i.result] = i if i.result }

            @top = []
            @stack = []
            @memo = Hash.new { |h, k| h[k] = {} }
            @def_sites = {}
            @group_keys = {}
            @materialized = {}
            @pending_accs = []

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
            when :constant, :load_input, :load_field, :pull, :index
              nil # lazy: emitted at use sites
            when :map
              emit_simple(instr) do |args|
                Ops::KernelCall.new(result: instr.result, fn: instr.attributes[:fn], args: args,
                                    rows: instr.rows, dtype: instr.dtype, metadata: instr.metadata.slice(:origins))
              end
            when :select
              emit_simple(instr) do |args|
                Ops::Select.new(result: instr.result, cond: args[0], on_true: args[1], on_false: args[2],
                                rows: instr.rows, dtype: instr.dtype)
              end
            when :make_object
              if instr.metadata[:joint_root]
                lower_joint_root(instr)
              else
                emit_simple(instr) do |args|
                  Ops::MakeObject.new(result: instr.result, inputs: args, keys: instr.attributes[:keys],
                                      rows: instr.rows, dtype: instr.dtype, metadata: instr.metadata.slice(:origins))
                end
              end
            when :shift
              lower_shift(instr)
            when :reduce
              lower_reduce(instr)
            else
              raise NotImplementedError, "LoopIR lowering does not handle #{instr.opcode.inspect}"
            end
          end

          def emit_simple(instr)
            resolve_pending_uses(instr.uses)
            align_nest(instr.rows, instr.uses)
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
              result: instr.result, inputs: values, keys: instr.attributes[:keys], dtype: instr.dtype,
              metadata: instr.metadata
            )
            emit(node)
            record_def(instr.result, node)
          end

          # ---------------------------------------------------------------
          # reduce
          # ---------------------------------------------------------------

          def default_target?(source, target, link)
            source.path_to(target) == link && source.chain.include?(target)
          end

          def lower_reduce(instr)
            arg = instr.uses.first
            link = instr.attributes.fetch(:link)
            source = @by_reg.fetch(arg).rows
            unless link.from == source && link.to == instr.rows && !link.identity?
              raise ArgumentError, "LoopIR expected a reduction from #{source} to #{instr.rows}, got #{link}"
            end
            return lower_grouped_reduce(instr) if instr.rows.distinct? && link == instr.rows.group_path
            return lower_target_reduce(instr, link) unless instr.rows.one? || default_target?(source, instr.rows, link)

            resolve_pending_uses([arg])
            align_nest(source, [arg])
            value = read(arg)

            fn = instr.attributes[:fn]
            init, nil_init = @reductions.initialization(fn, instr.dtype)
            acc = fresh(:acc)

            first_over = @stack.fetch(instr.rows.level)
            first_over.node.pre << Ops::AccInit.new(result: acc, fn: fn, init: init, nil_init: nil_init,
                                                    dtype: instr.dtype)
            emit(Ops::AccStep.new(acc: acc, value: value, fn: fn, nil_init: nil_init, dtype: instr.dtype,
                                  metadata: instr.metadata.slice(:origins)))

            @pending_accs << PendingAcc.new(vec_reg: instr.result, acc_reg: acc, instance: first_over,
                                            dtype: instr.dtype)
          end

          # ---------------------------------------------------------------
          # shift
          # ---------------------------------------------------------------

          # Zero policy is decomposed into a clamped (always valid) read plus a
          # bounds check selecting the fill value, so the fill applies at the
          # element level even when the shifted level is not innermost.
          def lower_shift(instr)
            src = instr.uses.first
            rows = instr.rows
            target = instr.attributes.fetch(:target)
            pos = target.level - 1
            raise ArgumentError, "shift target #{target} outside #{rows}" if target.one? || !rows.path_to(target)

            offset = instr.attributes[:offset]
            policy = instr.attributes[:policy].to_sym
            shift_info = {
              pos: pos,
              offset: offset,
              policy: policy == :zero ? :clamp : policy,
              dtype: instr.dtype
            }

            define_shift_source(src)
            src_instr = @by_reg[src]

            if load_chain?(src_instr)
              align_nest(rows, [src])
              value = chain_read(src, shift: shift_info)
            else
              # The source must be fully collected along the shifted level, so
              # close its loops down to the shift position before reading.
              site = @def_sites[src]
              close_one while site && shared_physical_depth(site.loop_chain) > pos
              ensure_materialized(src)
              align_nest(rows, [src])
              value = materialized_shift_read(src, shift_info)
            end

            node =
              if policy == :zero
                in_bounds = fresh(:v)
                emit(Ops::ShiftInBounds.new(result: in_bounds, index: position(@stack[pos]),
                                            length: shift_info.fetch(:length_reg), offset: offset,
                                            dtype: :boolean))
                fill = fresh(:v)
                emit(Ops::Constant.new(result: fill, value: zero_fill(instr.dtype), dtype: instr.dtype))
                Ops::Select.new(result: instr.result, cond: in_bounds, on_true: value, on_false: fill,
                                rows: rows, dtype: instr.dtype)
              else
                Ops::Ref.new(result: instr.result, value: value, rows: rows, dtype: instr.dtype)
              end
            emit(node)
            record_def(instr.result, node)
          end

          def materialized_shift_read(src, shift_info)
            pos = shift_info[:pos]
            site = @def_sites.fetch(src)
            arrays = @materialized.fetch(src)
            k = shared_prefix_length(site.loop_chain)
            raise ArgumentError, "shift source #{src.inspect} is still collecting at the shifted level" if k > pos

            cur = arrays[k]
            (k...pos).each { |j| cur = emit_index_read(cur, position(@stack[j])) }
            cur = emit_shift_read(cur, shift_info)
            ((pos + 1)...@by_reg.fetch(src).rows.level).each { |j| cur = emit_index_read(cur, position(@stack[j])) }
            cur
          end

          def emit_shift_read(array, shift_info)
            len = emit_array_len(array)
            shift_info[:length_reg] = len
            shifted = fresh(:v)
            emit(Ops::ShiftRead.new(result: shifted, array: array, index: position(@stack[shift_info[:pos]]),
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
            rows = @by_reg.fetch(ret).rows
            resolve_pending_uses([ret])

            if rows.one?
              close_all
              return read(ret)
            end

            unless @def_sites.key?(ret)
              align_nest(rows, [ret])
              value = read(ret)
              node = Ops::Ref.new(result: fresh(:v), value: value, rows: rows, dtype: @by_reg.fetch(ret).dtype)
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

          def align_nest(rows, inputs)
            levels = rows.chain
            # Switching between a filter and its source changes the
            # current block, without finishing the physical loop.
            until @stack.empty?
              wanted = levels[@stack.size - 1]
              current = @stack.last
              current = current.source while current && !(wanted && wanted.path_to(current.rows))
              if current
                @stack[-1] = current
                break
              end
              close_one
            end
            return if @stack.size == levels.size && (@stack.empty? || @stack.last.rows == rows)

            conditions = condition_operands(rows, inputs)
            conditions.each do |where, reg|
              resolve_pending_uses([reg], shared_limit: shared_condition_depth(rows, where))
            end
            unless @stack.empty?
              source = @stack.pop
              @stack << guard_source(levels[@stack.size], source, @stack, conditions)
            end
            levels.drop(@stack.size).each do |level|
              @stack << build_instance(level, @stack, conditions)
            end
          end

          # A predicate projected on the right can depend on an unfinished
          # left-side computation. It can share only the common ancestors.
          def shared_condition_depth(rows, where)
            until rows.one?
              return rows.over.level if rows.pair? && rows.right.conditions.include?(where)

              rows = rows.default_parent
            end
            @stack.size
          end

          # At each use, trace the vector operands back to the pull supplying
          # its predicates. A materialized map or reduction may need to reopen
          # the same rows in a later traversal.
          def condition_operands(rows, inputs)
            needed = rows.conditions
            return {} if needed.empty?

            work = inputs.dup
            seen = {}
            given = {}
            until work.empty? || given.size == needed.size
              reg = work.pop
              next if seen[reg]

              seen[reg] = true
              instr = @by_reg.fetch(reg)
              if instr.opcode == :pull
                instr.rows.conditions.zip(instr.given).each do |where, predicate|
                  given[where] ||= predicate if needed.include?(where)
                end
              end
              work.concat(instr.inputs)
            end
            given
          end

          def build_instance(rows, parents, conditions, label: rows)
            return build_groups(rows, parents, label) if rows.distinct?
            return build_pair(rows, parents, conditions, label) if rows.pair?

            if rows.where?
              source = build_instance(rows.source, parents, conditions)
              return guard_source(rows, source, parents, conditions)
            end

            source = navigate(rows.path.join("."), parents)
            elem = fresh(:"#{label.display_name}_el")
            idx = fresh(:"#{label.display_name}_i")
            start = Ops::LoopStart.new(result: elem, source:, rows: label, index: idx)
            node = LoopNode.new(start:, end_node: Ops::LoopEnd.new(rows: label), parent_body: current_body)
            emit(node)
            Instance.new(rows:, elem:, idx:, node:)
          end

          # Initialization and collection surround the source loop. Only
          # computations that consume kept rows go inside the guarded body.
          def guard_source(rows, source, parents, conditions)
            return source if source.rows == rows

            prior = guard_source(rows.source, source, parents, conditions)
            build_guard(rows, prior, parents, conditions)
          end

          def build_guard(rows, source, parents, conditions)
            previous = @building_body
            @building_body = source.body
            condition = read(conditions.fetch(rows), parents + [source])
            guard = LoopNode.new(start: Ops::GuardStart.new(condition:, rows:),
                                 end_node: Ops::GuardEnd.new(rows:), parent_body: current_body)
            emit(guard)
            Instance.new(rows:, elem: source.elem, source:, node: source.node, guard:)
          ensure
            @building_body = previous
          end

          # Reuse exactly the shared ancestors, then open the right-hand
          # traversal inside the left body. Its first loop owns initialization
          # and finalization; its last body emits one value per matching row.
          def build_pair(rows, parents, conditions, label)
            previous = @building_body
            right = project(rows.left.path_to(rows.over), parents).dup
            suffix = rows.right.chain.drop(right.size)
            suffix.each do |level|
              instance = build_instance(level, right, conditions, label: level == rows.right ? label : level)
              right << instance
              @building_body = instance.body
            end
            first = right.fetch(rows.over.level).node
            Instance.new(rows:, node: first, right:)
          ensure
            @building_body = previous
          end

          # Only allocate a compact counter when a filtered or flattened
          # array is actually indexed. Plain index expressions keep the
          # original input position even under a filter.
          def position(instance)
            return instance.idx if instance.idx

            instance.idx = if instance.right && instance.right.size == instance.rows.over.level + 1
                             position(instance.right.last)
                           else
                             ordinal(instance.node, instance.body)
                           end
          end

          def ordinal(first, body)
            idx = fresh(:position)
            unit = fresh(:unit)
            first.pre << Ops::AccInit.new(result: idx, fn: :"agg.sum", init: -1, nil_init: false, dtype: :integer)
            first.pre << Ops::Constant.new(result: unit, value: 1, dtype: :integer)
            # The first use may be inside a child guard or nested loop. The
            # increment belongs at entry to this row, before those children.
            body.unshift(Ops::AccStep.new(acc: idx, value: unit, fn: :"agg.sum", nil_init: false, dtype: :integer))
            idx
          end

          def close_one
            instance = @stack.pop
            flushed, @pending_accs = @pending_accs.partition { |p| p.instance.node.equal?(instance.node) }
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
            @building_body || (@stack.empty? ? @top : @stack.last.body)
          end

          def emit(node)
            current_body << node
            node
          end

          def record_def(reg, node)
            @def_sites[reg] = DefSite.new(node: node, body: current_body, loop_chain: @stack.dup, reg: reg)
          end

          # A source reached through a right link may be a computation over
          # the very same input currently being iterated on the left. Finish
          # collecting it before opening an independent traversal.
          def resolve_pending_uses(uses, shared_limit: @stack.size)
            uses.each do |use|
              shared = shared_limit
              while (instr = @by_reg[use]) && instr.opcode == :pull && !@def_sites.key?(use)
                link = instr.attributes.fetch(:link)
                current = link.from
                link.steps.each do |step|
                  shared = [shared, current.over.level].min if step == :right
                  current = current.follow(step)
                end
                use = instr.inputs.first
              end

              pending = @pending_accs.find { |p| p.vec_reg == use }
              close_one while pending && @stack.any? { |i| i.node.equal?(pending.instance.node) }
              site = @def_sites[use]
              close_one while site && shared_physical_depth(site.loop_chain) > shared
            end
          end

          # ---------------------------------------------------------------
          # reads
          # ---------------------------------------------------------------

          def define_shift_source(reg)
            resolve_pending_uses([reg])
            instr = @by_reg.fetch(reg)
            return if load_chain?(instr) || @def_sites.key?(reg)

            align_nest(instr.rows, [reg])
            node = Ops::Ref.new(result: reg, value: read(reg), rows: instr.rows, dtype: instr.dtype)
            emit(node)
            record_def(reg, node)
          end

          def read(reg, instances = @stack)
            return read_computed(reg, instances) if @def_sites.key?(reg)

            instr = @by_reg.fetch(reg)
            case instr.opcode
            when :constant
              memoized([:constant, reg]) do
                node = Ops::Constant.new(result: fresh(:v), value: instr.attributes[:value], dtype: instr.dtype)
                emit(node)
                node.result
              end
            when :load_input, :load_field
              chain_read(reg, instances:)
            when :pull
              read(instr.inputs.first, project(instr.attributes.fetch(:link), instances))
            when :index
              instance = instances.last
              instance = instance.source while instance.source
              position(instance)
            else
              raise ArgumentError, "LoopIR cannot read #{reg.inspect} (#{instr.opcode.inspect})"
            end
          end

          def project(link, instances)
            link.steps.reduce(instances) do |chain, step|
              case step
              when :parent, :left then chain.take(chain.size - 1)
              when :right then chain.last.right
              when :source then [*chain[0...-1], chain.last.source]
              else raise ArgumentError, "LoopIR cannot project #{step.inspect}"
              end
            end
          end

          # A still-open shared loop has an incomplete array. Start from its
          # local and index only the closed levels, using projected instances.
          def read_computed(reg, instances)
            site = @def_sites.fetch(reg)
            shared = shared_prefix_length(site.loop_chain, instances)
            return reg if shared == site.loop_chain.size

            ensure_materialized(reg)
            array = @materialized.fetch(reg).fetch(shared)
            instances.drop(shared).reduce(array) do |cur, instance|
              emit_index_read(cur, position(instance))
            end
          end

          def shared_physical_depth(chain)
            k = 0
            k += 1 while k < chain.size && @stack[k]&.node&.equal?(chain[k].node)
            k
          end

          def shared_prefix_length(chain, instances = @stack)
            k = 0
            k += 1 while k < chain.size && instances[k]&.equal?(chain[k])
            k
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

          def chain_read(reg, instances: @stack, shift: nil)
            instr = @by_reg.fetch(reg)
            navigate(instr.attributes.fetch(:plan_ref), instances, shift:, dtype: instr.dtype,
                                                                   metadata: instr.metadata.slice(:origins))
          end

          # The link path has already selected each loop instance. Use the
          # plan only for physical property reads, stopping before iteration
          # when a field returns the array itself.
          def navigate(fqn, instances, shift: nil, dtype: nil, metadata: {})
            plan = @plans.fetch(fqn)
            cur = nil
            depth = 0
            keys = []
            plan.fetch(:steps).each do |step|
              case step.fetch(:kind)
              when :property_access
                keys << step.fetch(:key).to_sym
              when :element_access
                next
              when :array_loop
                break if depth == instances.size

                instance = instances.fetch(depth)
                cur = if shift && depth == shift[:pos]
                        emit_shift_read(resolve_chain_keys(cur, keys), shift)
                      elsif shift && depth > shift[:pos]
                        emit_index_read(resolve_chain_keys(cur, keys), instance.idx)
                      else
                        instance.elem
                      end
                keys = []
                depth += 1
              else
                raise ArgumentError, "LoopIR cannot handle plan step #{step[:kind].inspect}"
              end
            end
            resolve_chain_keys(cur, keys, dtype:, metadata:)
          end

          # Resolves trailing property keys from `base` (nil means input root).
          def resolve_chain_keys(base, keys, dtype: nil, metadata: {})
            # Bare array elements have no load_field instruction to perform
            # decimal conversion. Make that conversion explicit before the
            # element is compared, returned or used in arithmetic.
            if base && keys.empty? && dtype.to_s == "decimal"
              return memoized([:decimal_element, base]) do
                node = Ops::KernelCall.new(result: fresh(:v), fn: :"core.to_decimal", args: [base], dtype:, metadata:)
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
