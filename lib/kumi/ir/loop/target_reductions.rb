# frozen_string_literal: true

module Kumi
  module IR
    module Loop
      # Non-default reductions may revisit a target in multiple iterations.
      # Accumulate by projected position or by group key, then enumerate the
      # target in its own order. Both use the ordinary reduction kernel.
      module TargetReductions
        private

        def accumulate_by(instr, pre, keys)
          table = fresh(:totals)
          pre << Ops::TableInit.new(result: table)
          fn = instr.attributes.fetch(:fn)
          if fn == :distinct
            emit(Ops::TableWrite.new(table:, keys:, value: keys.first))
            return [table, nil]
          end

          seed = fresh(:seed)
          init, nil_init = @reductions.initialization(fn, instr.dtype)
          pre << Ops::AccInit.new(result: seed, fn:, init:, nil_init:, dtype: instr.dtype)
          acc = fresh(:acc)
          emit(Ops::TableRead.new(result: acc, table:, keys:, fallback: seed, dtype: instr.dtype))
          emit(Ops::AccStep.new(acc:, value: read(instr.inputs.first), fn:, nil_init:, dtype: instr.dtype,
                                metadata: instr.metadata.slice(:origins)))
          emit(Ops::TableWrite.new(table:, keys:, value: acc))
          [table, seed]
        end

        def lower_target_reduce(instr, link)
          resolve_pending_uses(instr.uses)
          align_nest(link.from, instr.uses)
          # Include every projected position so different parents' first
          # children never share a total.
          keys = project(link, @stack).map { |instance| position(instance) }
          table, seed = accumulate_by(instr, @stack.first.node.pre, keys)
          close_all

          # The untouched seed supplies results even for an empty left side.
          align_nest(link.to, instr.uses)
          keys = @stack.map { |instance| position(instance) }
          emit_total(instr, table, keys, seed)
        end

        def lower_grouped_reduce(instr)
          rows = instr.rows
          resolve_pending_uses(instr.uses)
          align_nest(rows.source, instr.uses)
          pre = @stack.fetch(rows.over.level).node.pre
          table, seed = accumulate_by(instr, pre, [read(instr.given.fetch(0))])
          close_one while @stack.size > rows.over.level

          # Keep the insertion-ordered key array available to consumers that
          # reopen this traversal, including those in a different parent loop.
          keys = Ops::TableKeys.new(result: fresh(:keys), table:)
          emit(keys)
          record_def(keys.result, keys)
          @group_keys[rows] = keys.result
          align_nest(rows, instr.uses)
          emit_total(instr, table, [@stack.last.elem], seed)
        end

        def emit_total(instr, table, keys, seed)
          stamp = { result: instr.result, rows: instr.rows, dtype: instr.dtype }
          node = if seed
                   Ops::TableRead.new(table:, keys:, fallback: seed, **stamp)
                 else
                   Ops::Ref.new(value: keys.first, **stamp)
                 end
          emit(node)
          record_def(instr.result, node)
        end

        def build_groups(rows, parents, label)
          source = read_computed(@group_keys.fetch(rows), parents)
          elem = fresh(:key)
          idx = fresh(:key_index)
          start = Ops::LoopStart.new(result: elem, source:, rows: label, index: idx)
          node = Lower::LoopNode.new(start:, end_node: Ops::LoopEnd.new(rows: label), parent_body: current_body)
          emit(node)
          Lower::Instance.new(rows:, elem:, idx:, node:)
        end
      end
    end
  end
end
