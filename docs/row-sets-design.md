# Row sets design

> **Implemented in Kumi 0.4.0.** “Today” and the baseline
> counts below refer to the compiler before this migration. See
> [schema syntax](SYNTAX.md#filter-rows-and-project-values) for executable
> examples. The design uses shorthand like `people.uid` for `pull(people, uid)`.

## Problem

In Core, a set of rows can only come from an input array. A calculation can't
produce one. There is no way to express "the users with `uid > 0`" as rows, so
a filter becomes a value on every user (*today*):

```text
names = select(person, users.user.name, "")   :[:users]   => ["", "ada", "lin"]
```

`cross` and `outer` are special cases added around the same gap. Flatten and
group by don't exist.

Today's axis list, such as `[:groups, :members]`, answers three questions at
once: which rows these are, which values can be used here, and where a
reduction returns. The answers agree for input arrays. They differ for
computed rows: filtered users can use values from `users`, but their sum goes
to a single value, not back to `users`.

## Types

A **RowSet** says how its rows are made. A **Link** is a named function from
each row of one row set to exactly one row of another.

| RowSet | Its rows | Links (default first) |
| --- | --- | --- |
| `One` | a single row | none |
| `Input(path)` | the elements of an input array | `parent`: the enclosing array, or `One` |
| `Where(source, condition)` | the source rows that pass | `source` |
| `Pair(left, right, over)` | every left and right row that share the same `over` row | `left`, `right` |
| `Distinct(source, key, over)` | one row per key within each `over` row | `parent`: the `over` row |

Each `Distinct` defines its own `group` link from the source to that
grouping. For example, `by_gid.group` and `by_name.group` can both start at
`users`. Neither changes `users` or its default chain.

- `source` is one-to-one. Every other link can be many-to-one.
- The **default chain** follows default links down to `One`. It replaces the
  axis list.
- The **level** of a row set is the number of many-to-one links on that chain.
  It is the nesting depth of the output. A filter doesn't add a level.

Every value has the type `{rows: RowSet, dtype: Type}`.

### Link paths

A **LinkPath** is an ordered sequence of named links. Each link starts
where the preceding link ends. The empty path is the identity. Path identity
includes the owner and name of each link, even when the endpoints match.

For `P = Pair(users, users, over: One)`, both `P.left` and `P.right` lead to
`users`. On pair `(ada, lin)`, pulling `uid` along `P.left` gives 1000 and
pulling it along `P.right` gives 1001. A pass that merges these reads
because their types match changes the answer.

### `over`

`Pair` over `One` is every combination. Over a shared parent, it pairs rows
within each parent. That covers three cases:

```text
cross(users.uid)                Pair(users, users, over: One)
cross(members)                  Pair(members, members, over: groups)
members of the filtered groups  Pair(big_groups, members, over: groups)
```

`over` includes the paths from each side to the shared row set. Use each
side's default chain, including the empty path for a side already there.
Compare the identity of the shared row, even when two rows have equal
field values. `cross` pairs its argument with itself over its default
reduction target and reads the argument along `right`.

The last case matters. Its reductions return to `big_groups`, so groups that
were filtered out don't come back as empty results.

## Rules

**1. Same rows.** Two row sets are the same when they are built the same way
from the same parts. Identify an input by its full path in the caller.
Substitute import arguments in row sets and paths before comparing them.
Compare resolved conditions and keys before optional optimizations such as
constant folding. No algebra is applied, so `a and b` differs
from `b and a`. The optimizer may merge equal work, but it never decides
whether a program is valid.

Core currently runs `ConstantFoldingPass` before dimensional analysis.
Before introducing conditions or keys, preserve their resolved expression
identity through that pass or move folding after identity is established.

**2. Combining values.** For ordinary arguments, use the deepest argument's
row set if its default chain contains all the others. Pull each argument
along that chain. Equal rows need no pull. If no such argument exists,
report the incompatible row sets. Apply this rule to all arguments of a
call together, including the condition and branches of `select`.

**Resolving `outer`.** During dimensional analysis, `outer(v)` requests a
right side on the rows of `v`. The request can wait for a left side.

1. Elementwise operations on requests for the same rows and scalars
   preserve the request. Compute the expression on the requested rows.
   References through `let` and imports preserve it after input substitution.
   Analyze the imported definition at the use site before finalizing the
   caller's rows. DFIR inlining is too late to decide this.
2. At a use with ordinary non-scalar arguments, combine those arguments
   first to get the left side. Walk its default chain from nearest to
   farthest. If a pair already has the requested rows on its right, follow
   the path to that pair and then its `right` link.
3. Otherwise, start at the requested rows' default reduction target. Follow
   its default chain to the first row set also on the left's default chain.
   Build `Pair(left, requested, over)` there. Pull the ordinary arguments
   through `left` and the requested expression through `right`.
4. Resolve distinct requests in argument order when a left side exists.
   Reject distinct requests without a left side and name both row sets.
   A single pending request consumed directly by a row reduction, `cross`
   or an output uses its own source rows. Reject `outer` and `cross` on
   scalars.

For example, in the existing [outer_let golden](../golden/outer_let/schema.kumi),
`lx` combines several light fields with a scalar. Its value lives on
`lights`. Only `px - lx` needs `Pair(pixels, lights, over: One)`. Resolve
each use separately so another consumer can pair the same `lx` with a
different left side. Emit concrete rows and paths in SNAST. No pending
request, flag or lookup table survives dimensional analysis.

In `cross(uid) + outer(uid)` both reads use the same right side, including
self-pairs. Three users give nine results. For two independent inner users,
write `cross(uid) + cross(cross(uid))`, which gives 27. The language fixes
these results. The optimizer chooses how to compute them.

Two different filters on `users` can't be combined. The error should suggest a
single filter with both conditions. Ordinary alignment never follows a
`right` link implicitly.

**3. Reducing.** By default, a reduction follows the default chain through the
first many-to-one link:

| Value on | Returns to |
| --- | --- |
| `users` | `One` |
| `members` | `groups` |
| `Where(users, …)` | `One` |
| `Where(members, …)` | `groups` |
| `Pair(users, groups)` | `users` |

An explicit reduction can supply a path. A target alone is shorthand only
when it selects one path unambiguously. Consider structural links toward
ancestors and require grouping links to be named explicitly. Reject a
missing or ambiguous path and show the alternatives. For a self-pair,
omitting the target means `left`, whereas naming `users` alone is ambiguous.
For the matrix `[[1, 2], [3, 4]]`, summing along `left` gives `[3, 7]`
and along `right` gives `[4, 6]`. Flatten follows `members.parent.parent`
to `One`. Group by follows a link such as `by_gid.group`.

Initialize a result for every target row, including those with no source
rows. A sum over an empty right side returns zero for each left row.

**Folding a collection.** A `fold` works inside a value and preserves its
rows. In [tuples_and_arrays](../golden/tuples_and_arrays/schema.kumi),
`max([selected_value, points.x])` returns one maximum per point. Only the
subsequent `sum` reduces the rows to `One`.

**4. Conditions.** A condition must be a boolean on the source, or on a row
set that can be pulled onto it.

**5. Order.** `Where` keeps the source order. `Pair` goes through left, then
right. `Distinct` uses first appearance.

## In each layer

| Layer | Change |
| --- | --- |
| Syntax, NAST | A row set is its own kind of node, and can be named and imported |
| Dimensional analysis | Builds row sets and applies the rules, in one place |
| SNAST | Stamps `{rows, dtype}` instead of `{axes, dtype}` |
| DFIR, VecIR | `pull` and `reduce` carry a resolved LinkPath in `link`. `fold` retains its input rows |
| LoopIR | Row sets become loops, guarded blocks and lookups |
| Output schema, artifacts | Keep `axes`, derived from the default chain |

Each load is stamped with the row set of the value it returns. Today every
step of a load carries the final array's axes.

Input plans describe how to reach data. Keep property accesses, array
iteration steps, index positions and missing-key policies. Use the full
input path to connect an `Input` to its navigation steps. All logical
alignment, nesting and reduction decisions come from RowSet and LinkPath.

### Conditions and keys are operands

A row set's type holds its condition as an expression, which is the same in
every function. The IR also needs the register that computed it. An operation
that constructs or traverses computed rows takes the necessary conditions
and keys as operands. This includes a grouped reduction that consumes a key
without an earlier `pull`.

```text
v20 = map(v17, v19) fn=core.gt                            :users
v13 = pull(v17) link=people.source given=[v20]            :people
v14 = reduce(v13) fn=agg.sum link=people.source.parent    :One
```

As ordinary operands, they are already covered by dead code removal,
renumbering and inlining. A side table would need support in every pass.
Validate their row sets and types against the path at each use.
A pull carries the predicates in dependency order followed by any grouping
domains introduced by its path. This keeps `pull(by_gid, 1)` iterable even
when nothing else in the function reads the keys. A grouped reduction takes
its key as an input. Both grouped and right-side reductions use ordered
accumulator tables, keyed by the expression value or the full projected
position respectively.

### Loops

| RowSet | LoopIR |
| --- | --- |
| `Input` | a loop, as today |
| `Where` | the source loop with a guarded block |
| `Pair` | the left loop with the matching right rows inside |
| `Distinct` | one accumulator per key, then a loop over the keys |

The guard must be a block, not "skip to the next row". Loops are fused, so an
unfiltered sum can share the same loop.

## Invariants

There must be one way to do each thing. The refactor is finished only when
all of these hold:

1. **One type for rows.** Every value in SNAST, DFIR and VecIR has a RowSet.
   None has an axis list.
2. **One place for the rules.** Passes ask the RowSet whether rows are the
   same, what can be pulled, and where a reduction returns. They never compare
   lists or names.
3. **One way to move values.** That is `pull`, with `reduce` to collapse them.
4. **One way to pair rows.** `cross` and `outer` are only syntax. After
   dimensional analysis there is only `Pair`.
5. **One way to filter** (step 2). `sum_if`, `count_if` and `mean_if` become
   reductions over `Where`, instead of replacing rows with zeros.
6. **No side tables.** A value's rows are known from the value itself, never
   from its name or a separate table.
7. **Links must fit.** A `pull` path goes from the result's row set to the
   operand's. A `reduce` path goes from the operand's to the result's. Check
   the owner, direction and continuity of every step after each lowering.
   Include the full path in deduplication and inlining.
8. **The optimizer keeps rows.** No pass changes the row set of an output.
9. **Unique paths.** Dimensional analysis resolves each implicit operation
   to exactly one path. Later passes preserve the selected projections.
10. **No reconstruction.** Lowering never infers row identity from names,
    nesting depth, navigation steps, register numbers or loop counters.
11. **Immutable identity.** A new filter, pair or grouping leaves existing
    row sets, their equality, hashes and default chains unchanged.
12. **Optimization independence.** With optional optimizations on or off,
    the same schemas are valid and outputs agree in shape, order,
    cardinality and values.
13. **Backend independence.** Ruby and JavaScript receive resolved loops,
    guards and lookups. Neither backend decides how to align rows.

### What gets removed

| Today | Replaced by |
| --- | --- |
| `axis_broadcast`, `axis_cross`, `axis_outer` | `pull` |
| `axis_shift`, `axis_index` | `shift` and `index`, taking a row set |
| `from_axes`, `to_axes`, `over_axes`, `source_axis`, `last_axis_token` | resolved paths |
| `cross_axes` and `outer_axes` tables, `__x` and `__o` in IR names | `Pair` |
| Six prefix checks in five files, plus `merge_with_outer_axes`, `align_axes` and `derive_axes` | methods on RowSet |
| `remap_axis` in the import inliner | input substitution in RowSets, expressions and LinkPaths |
| `Plans::InputPlan`, its `axes` and `open_axis` fields, axis lists in `AccessPlannerV2` | move the live input plan out of `Plans`. Keep navigation and use `Input(path)` or `One` for rows |
| `loop_axes`, `axis_to_loop` in `PrecomputeAccessPathsPass` | physical step offsets and full input paths |
| Axis-based anchors and LoopIR's `Carrier` table | resolved paths and navigation for each `Input` |
| `JoinReducePlanningPass`, `Plans::Scope`, `Plans::Join`, `Plans::Reduce` | remove after moving `InputPlan` and migrating its consumers |
| The unused interpreter in `core/ir` | move the profiler first, since every compile uses it |

Update input and index analysis, terminal information, contract checks,
import inlining, artifact readers, debug printers and their specs together.
The word `axes` stays only in the output schema, schema metadata and
artifacts as a display list derived from the default chain. Reading an
artifact must never restore a second source of row identity.

A spec inventories legacy uses in `lib/` by file and identifier, including
axis lists stored under names such as `scope`. Allow only the display and
serialization boundaries above. Fail on new uses. The inventory of remaining
legacy uses can only shrink and must be empty by the end of step 1.
Also inspect IR objects and run path validators. A name check alone cannot
detect a renamed axis list or a swapped self-pair projection.

## Goldens

Add the step 1 cases before the refactor. Record the current behavior
separately for intentional changes. The expressions below use shorthand.
Unless a case overrides the input, use these rows in this order.

```text
users   root uid=0 gid=0 · ada uid=1000 gid=7 · lin uid=1001 gid=7
groups  root gid=0 [] · sudo gid=7 [ada, bob] · empty gid=9 []
uid     users.uid
```

### Step 1 — Input rows and pairs

| Golden | Expression or setup | Expected result |
| --- | --- | --- |
| `pair_same_array` | `count_if(cross(users.gid) == users.gid, true)` | `[1, 2, 2]` |
| `pair_other_array` | `count_if(groups.gid == outer(users.gid), true)` | `[1, 2, 0]` |
| `pair_shared_side` | `sum(cross(uid) + outer(uid))` | `[4002, 4002, 4002]` |
| `pair_independent` | `sum(cross(uid) + cross(cross(uid)))` | `[2001, 5001, 5004]` for each of the three users |
| `pair_direction` | `sum(10 * uid + cross(uid))` | `[2001, 32001, 32031]` |
| | `sum(10 * cross(uid) + uid)` | `[20010, 23010, 23013]` |
| `pair_nested` | With member lists `[[ada, bob], [cam], []]`, return `cross(members.name)` | `[[[ada, bob], [ada, bob]], [[cam]], []]` |
| `pair_empty` | With `groups=[]`, return `uid + outer(groups.gid)` and its sum per user | `[[], [], []]` and `[0, 0, 0]` |
| `pair_import_identity` | Import a function returning `cross(v)`, bind `v` to `uid`, then evaluate `sum(imported + cross(uid))` | `[4002, 4002, 4002]`, one shared pair |
| `outer_reuse` | Let `v = outer(uid) + 1`. Return `sum(groups.gid + v)`, `sum(uid + v)` and `sum(v)` | `[2004, 2025, 2031]`, `[2004, 5004, 5007]` and `2004` |
| `sibling_paths` | `sum(a.lines.x) + sum(b.lines.y)`, with `x=[1]`, `y=[2]` | `3` |

Today `pair_shared_side` gives the same result as `pair_independent`.
Only the former changes. Check the unreduced shapes too, 3 × 3 and
3 × 3 × 3 respectively. Today `sibling_paths` fails with "conflicting
carriers for axis :lines".

Keep the existing `outer_let`, `cross_import` and `tuples_and_arrays`
cases. Check that an imported pending expression also works in place of
`v` in `outer_reuse`. Reject ordinary `users` combined with `groups` and
two different pending right sides with no left side. Name both row sets
in each diagnostic.

### Steps 2–4 — Computed rows and explicit targets

| Step | Golden | Expression or setup | Expected result |
| --- | --- | --- | --- |
| 2 | `filter_rows` | For `people = where(users, uid > 0)`, return names and `min(people.uid)` | `["ada", "lin"]` and `1000` |
| 2 | `filter_empty` | For `where(users, uid < 0)`, return names, count and sum of UIDs | `[]`, `0`, `0` |
| 2 | `filter_fused` | Sum UIDs where `uid > 1000` and sum `uid + 1` over all users | `1001` and `2004`. In the fused loop only the first update is guarded |
| 2 | `filter_nested` | Count members of groups with members, using the filtered groups as the left side | `[2]` |
| 2 | `filter_pair` | Names of the groups matching each user's `gid` | `[["root"], ["sudo"], ["sudo"]]` |
| 3 | `flatten` | `count(members)` along `parent.parent` to `One` | `2` |
| 3 | `pair_targets` | For UIDs `[0, 1]`, sum `2 * uid + cross(uid) + 1` separately along `left` and `right` | `[3, 7]` and `[4, 6]` |
| 4 | `group_by` | User count per `gid` | Keys `[0, 7]`, counts `[1, 2]` |
| 4 | `group_multiple_keys` | Group the same users by `gid` and by `uid > 1000` in both declaration orders | Counts `[1, 2]` and `[2, 1]` respectively. Ordinary `sum(uid)` remains `2001` |
| 4 | `group_nested` | Group member names within each parent for `[["z", "a", "z"], [], ["a", "a"]]` | Keys `[["z", "a"], [], ["a"]]`, counts `[[2, 1], [], [2]]`, totals `[3, 0, 2]` |

Reject two different filters on `users` combined by ordinary alignment.
Reject `to: users` on the self-pair in `pair_targets` and list both paths.
Check invalid paths and missing condition or key operands in IR validator
specs.

## Plan

Run the applicable goldens on Ruby and JavaScript with optional optimizations
enabled and disabled at each step. Compare runtime results, including empty
and nested shapes. Check the optimized loop structure separately.

**Step 0 — Establish the baseline.** Add the step 1 fixtures and diagnostic tests.
Record current outputs, generated loops and materializations. Mark expected
changes explicitly. Add the shrinking inventory of legacy uses. Specify
path resolution and pending `outer` behavior before changing the compiler.

**Step 1 — Replace axes.** Implement `One`, `Input`, `Pair` and LinkPath
without new surface syntax. Migrate input planning through code generation,
including import substitution and validators. Remove the old mechanisms
listed above. Finish this step before introducing computed rows.

The existing goldens contain 390 combinations. Of these, 387 follow the
default chain and three attach an `outer`. All 382 row reductions in their
VecIR and optimized DFIR remove one level. Collection folds preserve rows.

Step 1 is complete when all of the following hold.

- Every applicable invariant except the step 2 filtering rule holds. The
  legacy inventory is empty, including compiler-internal axis lists.
- Existing goldens keep their results. Full input paths fix `sibling_paths`.
  Mixed `cross` and `outer` on the same right side share that side as
  specified by `pair_shared_side`. No existing golden mixes them today.
- Review changes to IR snapshots, display names and generated identifiers.
  `users + outer(users)` and `cross(users)` share one display name. Replace
  specs that depend on `__o` or `__x` spellings with checks on projections,
  loop structure and executed results.
- For unchanged workloads preserve equivalent loop structure and performance.
  Compare against the baseline for extra traversals, nested loops and
  materialized arrays. Investigate regressions before proceeding.

**Step 2 — Filter rows.** Add `Where`, guarded blocks and the filtering
invariant. Replace the conditional expansions in
[`data/functions/agg/numeric.yaml`](../data/functions/agg/numeric.yaml).
Align the arguments first so `sum_if(1, condition)` uses the condition's
rows. Preserve `count_if(value, expected)` as a count filtered by equality.
Run the existing conditional aggregation and conformance cases.

**Step 3 — Explicit reduction paths.** Expose path selection and flattening.
Support right-side targets using accumulators indexed by target row.
Validate ambiguous targets and unknown options before lowering.

**Step 4 — Group rows.** Add `Distinct`, grouping-specific links and key
operands. Reuse target accumulators and emit keys in first-seen order within
each parent. Verify that independent groupings coexist.

## Syntax and behavior

| Question | Decision |
| --- | --- |
| How is a filter written in both frontends? | `let :people, where(input.users, …)`, then `pull(people, input.users.user.uid)` |
| How does a reduction name its target? | Use `to:` with a target, a named grouping, or a path such as `"source.right"`. Unknown reduction options are errors |
| Which values can be grouped? | Use integer, float, string or boolean keys. Reduce values on the same source rows as the keys or project a scalar onto those rows |
| What does `shift` do on filtered rows? | Uses the previous row that was kept |
| What does `index` return on filtered rows? | The position in the source |
| Is a filter of a filter the same as one filter with `and`? | No. It holds the same rows but is a different row set |
| What does `axes` show for a filter? | A new name. Reusing `users` would suggest that positions still match |
| What do empty reductions return? | As today: `sum` 0, `min` nil, `mean` NaN. Filters will make these common |
| How do null keys group? | A null value in a supported key type forms a single group |
| Should summing a group's value over its members warn? | No. It is valid today, though it counts the value repeatedly |

## Not covered

- Proving that differently written conditions are equal.
- Lookups by key. A user's `gid` may match no group, so it isn't a link. Use a
  filtered pair.
- Compatibility with frontends that depend on axis names.
