# LoopIR Definition

LoopIR is the execution-materialization layer between VecIR and codegen. It
turns row sets and link paths into explicit loops, accumulators, and
materialized arrays so that emitters can serialize it one opcode at a time
without inferring shapes or reduction behavior.

## Object Model

- **Module** (`Kumi::IR::Loop::Module`) — functions keyed by declaration name,
  produced by `Loop::Lower.new(vec_module:, context:)`.
- **Function** (`Kumi::IR::Loop::Function`) — single entry block plus
  `return_reg`, the register holding the declaration's final value.
- Flat instruction streams use balanced `loop_start` / `loop_end` and
  `guard_start` / `guard_end` markers.

`Loop::Lower` requires two context entries:

- `input_plans` — `precomputed_plan_by_fqn`, the access-planner table that maps
  input FQNs to navigation steps. An Input identifies its array by full
  path. Each field read uses its own navigation plan.
- `registry` — used to resolve reduction identities for `acc_init`.

## Core Ops

Scalar/value ops (one Ruby/JS expression each):

- `constant(value)`
- `load_input(key)` — root input key only
- `load_field(object, field)` — one property read off a concrete object
- `kernel_call(fn, args)` — element-level kernel application
- `select(cond, on_true, on_false)`
- `make_object(inputs, keys)` — tuple (`_0.._n` keys) or hash
- `ref(value)` — register alias

Execution structure:

- `loop_start(source, rows, index)` iterates an input array and defines the
  element register (result) and index register (attribute)
- `loop_end(rows)`
- `guard_start(condition, rows)` / `guard_end(rows)` execute their body
  only when the condition holds. Following instructions always run.
- `table_init` creates an ordered table. `table_read(table, keys, fallback)`
  supplies an initial value for missing entries. `table_write(table, keys,
  value)` updates one entry. `table_keys(table)` lists keys in first-seen
  order.
- `array_init` / `array_push(array, value)` — collect values that escape their
  defining loop
- `array_len(array)` / `index_read(array, index)`
- `shift_read(array, index, length, offset, policy)` — reads
  `array[index - offset]` under `wrap` or `clamp` policy
- `shift_in_bounds(index, length, offset)` — bounds predicate used to lower the
  `zero` shift policy as `select(in_bounds, value, fill)`
- `acc_init(fn, init, nil_init)` / `acc_step(acc, value, fn, nil_init)` /
  `acc_load(acc)` — reduction execution structure; `nil_init` marks reducers
  without an identity. The first non-null item becomes the accumulator.
  Only subsequent non-null items reach the step. Empty and all-null groups
  yield null. With an identity, initialize from the checked typed seed and
  apply the step to every item, including the first.

An accumulator kernel implements one step. Its optional `inline` is an
assignment suffix with `$0` for the accumulator and `$1` for the item.
In its absence call `impl(accumulator, item)` and assign the return value.
Each target can choose independently. `fold_inline` describes a whole
collection. Tuple rewrites in DFIR use the explicit `tuple_fold_combiner`
and can bypass the accumulator entirely.

## Lowering Contract

Input (VecIR after `VecValidatePass`):

- SSA registers, each stamped with a RowSet and dtype
- Load instructions carry the full navigation plan reference in the caller
- Each `pull` or `reduce` carries a resolved LinkPath. Predicates and grouping
  keys are ordinary register operands.

Guarantees on output (enforced by `Loop::Validator`):

- Only the execution opcodes listed above survive
- Loop and guard markers balance, with matching rows and block kinds
- Registers in a loop or guard body stay local to that block
- Every function has a defined `return_reg`

How VecIR semantics are materialized:

- **Pairs** open the left traversal and then the matching right rows. Both
  sides use the same open instances through the shared parent. The right
  traversal can span several physical loops and still produce one output
  level.
- **Pulls** read through the selected loop instances. Following `left` or
  `parent` returns to the enclosing traversal. Following `right` selects the
  matching right instances, including their own hidden projections if the
  right side is itself a pair.
- **Filters** execute a guarded block in the source loop. Following `source`
  reads the current source element. A fused loop can update both a filtered
  and an unfiltered total. The guard surrounds only the filtered updates.
- **`index`** reads the original input position. When a shift or another
  traversal needs to index materialized filtered rows, a separate counter
  advances inside the guard. The first kept row has position zero.
- **`shift`** becomes a `shift_read` against a fully collected array (the
  source's loops are closed first) or against the input array for lazy load
  chains. The `zero` policy adds `shift_in_bounds` and `select`.
- **Default reductions and flattening** place `acc_init` before the first
  reduced loop, `acc_step` in the innermost body, and `acc_load` after the
  reduced loops close.
- **Explicit projections** such as `right` on a pair and `source` on a filter
  can target rows outside the enclosing output levels. Update a table keyed
  by every projected target position. After all writes, iterate the target in
  its own order. Read the seed for a target with no contributions.
- **Grouping** uses one table per parent with scalar key values. Iterate
  `table_keys` to emit distinct keys or their accumulated totals. Each
  grouping has independent storage.
- **Escaping vectors** (values used outside their defining loop instance, and
  vector return values) are collected with `array_init`/`array_push` and read
  back with `index_read`.
- **Load chains** are never materialized; they re-read input fields at each use
  site by walking the input plan against the open loops.

## Notes for Emitters

Emitters serialize each opcode to a fixed syntax shape and track indentation
for loop and guard blocks. They resolve kernel inline templates from the
registry. Decisions about row identity and rank belong in `Loop::Lower`.
