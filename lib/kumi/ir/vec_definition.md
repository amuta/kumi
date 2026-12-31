# VecIR

VecIR represents computations over typed rows. Dimensional analysis has
already resolved each projection in SNAST. DFIR inlines declarations and
imports, substitutes inputs in row sets and paths, and rewrites tuple folds.
`Vec::Lower` rebuilds each remaining instruction with its original rows,
operands and projection. LoopIR chooses traversals and storage.

## Values and paths

A `Vec::Module` contains functions keyed by declaration name. Each function
has one entry block of pure instructions. The last result is the function
result. Each instruction has a register, an opcode, input registers,
attributes and metadata. Its stamp contains `rows: RowSet` and `dtype`.

The [row sets design](../../../docs/row-sets-design.md) defines structural
identity. A `LinkPath` follows named links from one set of rows to another.
For `p = Pair(users, users, over: One)`, the following two reads have
identical types and different meanings.

```text
i = pull(uid) link=p.left
j = pull(uid) link=p.right
d = map(j, i) fn=core.sub
s = reduce(d) fn=agg.sum link=p.left
```

For pair `(a, b)`, `i` reads the UID of `a` and `j` reads the UID of `b`.
Each result of `s` sums differences for one left user. The optimizer must
preserve both projections. Equal endpoints alone cannot justify merging
these reads.

## Instructions

| Opcode | Inputs | Contract |
| --- | --- | --- |
| `constant` | none | A literal on `One`. Inlining uses an explicit pull to project it into the caller's context. |
| `load_input` | none | Open the root input key. The plan reference identifies physical navigation. |
| `load_field` | object | Read one field. Each load carries the rows and type of that step, including array containers. |
| `map` | arguments | Apply a kernel to arguments on the same rows. |
| `select` | predicate, true value, false value | All operands share the result rows. Selection preserves row count. |
| `pull` | value, then `given` | Read an operand along a path from the result rows to the operand rows. |
| `shift` | source | Preserve the source rows. The target row set identifies which level shifts. Policies are `wrap`, `clamp` and `zero`. |
| `index` | none | Read a non-scalar row's position. A pull can project it onto other rows. |
| `reduce` | value, then `given` | Accumulate along a path from the operand rows to the result rows. |
| `make_object` | values | Combine aligned fields by key. The joint evaluator packages independent outputs and can have different input row sets. |

## Computed rows

A filter or grouping can affect a result even when the projected value is
constant. Each operation takes the registers needed to construct its rows
as ordinary inputs after the value. The accessor `given` returns those
additional inputs. A pull follows `link.pull_domains` in order.

1. Supply one boolean on the source of each filter in the result rows.
   Source filters precede dependent filters. Pairs visit left before right
   and share identical predicates.
2. Supply the grouped rows that the projection introduces. For example,
   projecting a constant onto distinct keys requires the key enumeration
   as an input so dead code removal keeps that traversal.

A grouped reduction takes one additional key on its grouping's source rows.
The internal reducer `distinct` enumerates keys in first-seen order. Its
value and key refer to the same register. Ordinary reductions need no extra
operand. Their paths can traverse multiple levels or select a pair side.

## Optimization and validation

The Vec pipeline runs constant propagation, global value numbering,
peephole simplification, stencil detection and dead code removal. Value
signatures include rows, type, paths and input registers. Any pass rewriting
a register must also rewrite uses in `given`. It must preserve the terminal
result of the block.

`Base::RowValidation` checks the path endpoints and computed-row operands
in DFIR and VecIR. `Vec::Validator` also checks legal opcodes, tuple use,
object arity and dangling registers. See the
[IR tests](../../../spec/kumi/ir) for projection, inlining and validation
cases, and [LoopIR](./loop_definition.md) for execution.
