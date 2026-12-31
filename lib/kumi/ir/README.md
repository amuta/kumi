# Kumi IR architecture

The compiler resolves row identity and alignment during dimensional
analysis. Its intermediate representations preserve those decisions while
transforming expressions into executable loops.

```text
SNAST → DFIR → VecIR → LoopIR → Ruby / JavaScript
```

For a broader view, see [compiler architecture](../../../docs/ARCHITECTURE.md)
and the [row sets design](../../../docs/row-sets-design.md).

## Layers

- **Base** provides instructions, blocks, functions, modules and builders.
  Its row validator checks projections and reduction paths in DFIR and VecIR.
- **DFIR** lowers stamped SNAST into a register graph. It inlines
  declarations and imports, substitutes caller inputs in row identities,
  preserves a plan reference for each load and canonicalizes tuple folds.
  Folding a tuple preserves its rows. A reduction follows a link path.
- **[VecIR](./vec_definition.md)** carries a row set and a type on every
  value. It makes projections, filter predicates, grouping keys and
  reduction paths explicit. Optimization preserves the chosen projections
  and each function's result.
- **[LoopIR](./loop_definition.md)** chooses loop nests, guards, accumulator
  lifetimes and materialized values. It resolves projections to reads,
  including the two sides of a self-pair.
- **Emitters** translate validated LoopIR into target syntax. All alignment
  and grouping decisions have already been made.

## Validators

Apply the validator at each representation boundary. DFIR checks legal
operations, kernel availability, access plans and resolved paths. VecIR
checks register usage and row contracts after vector optimizations. LoopIR
checks the execution structure. Each layer should report a broken contract
at its source.

## Testing and inspection

Inspect the first stage at which an output changes. For a single schema,
`bin/kumi pp <repr> <schema>` prints a representation. The golden runner
compares snapshots by stage.

```bash
bundle exec bin/kumi golden_v2 verify --repr frontend <schema>
bundle exec bin/kumi golden_v2 verify --repr df <schema>
bundle exec bin/kumi golden_v2 verify --repr vec <schema>
bundle exec bin/kumi golden_v2 verify --repr loop <schema>
bundle exec bin/kumi golden_v2 verify --repr codegen <schema>
bundle exec bin/kumi golden_v2 verify --repr runtime <schema>
```

Runtime cases execute the generated Ruby and JavaScript with the fixture's
input. Tests for individual passes live in [spec/kumi/ir](../../../spec/kumi/ir).
