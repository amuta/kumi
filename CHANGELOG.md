## [Unreleased]

## [0.4.0] – 2026-12-31

### Added
- Filter rows with `where` and read another field on those rows with `pull`.
- Group rows with `distinct`. Keys keep their first-seen order within each parent.
- Use `to:` on reductions to select a grouping, either side of a pair, or
  an ancestor such as `:one` for a total across nested arrays.
- Compose function and kernel libraries with `Kumi::FunctionRegistry.compose`
  and register custom backends with `Kumi::Compiler`. Each backend receives
  a checked program and returns generated files.

### Changed
- **Breaking change.** `cross(uid) + outer(uid)` now reads the same right-hand
  user twice. Three users produce 9 results instead of 27. To keep two
  independent inner users, use `cross(uid) + cross(cross(uid))`.
- Unknown reduction options now raise a compile-time error.
- The compiler uses row sets and explicit paths throughout. Output metadata
  retains `axes` as display labels. Pair labels now end in `_pair`.

### Fixed
- Keep nested self-pairs within their parent and distinguish sibling arrays
  with the same field name by their full input paths.
- Isolate compiler passes across concurrent analyses and preserve import
  dependencies when resuming from a checkpoint.
- Validate extension calls before expansion and initialize reduction
  accumulators once for both inline and helper kernels.
- Parse numeric prefixes consistently across Ruby 3.1 through 3.4.

### Upgrading
- Rebuild precompiled artifacts with `bin/kumi build` or `rake kumi:compile`
  before deploying. The artifact format is now 2 and participates in the
  cache key. JIT users get fresh artifacts automatically.

## [0.3.0] – 2026-12-21

### Fixed
- Preserve exact integer remainders and downstream decisions in generated
  JavaScript near the safe-integer limit. Keep the sign of floating-point zero.
- Match Ruby's float formatting and numeric string parsing in JavaScript,
  including exponent notation, digit separators and leading whitespace.
- Check null against the declared domain of an `any` field. Require finite
  numbers for numeric ranges on both targets, rejecting coercible strings
  and booleans during validation.

### Upgrading
- Regenerate JavaScript modules to use the corrected runtime helpers. If
  an enum should accept null, include it explicitly in the allowed values.

## [0.2.0] – 2026-12-17

### Added
- Proof-oriented UNSAT diagnostics that show input domains, derived intervals,
  conjunction narrowing, and why later cascade cases are unreachable.
- A golden-style `portable-v1` conformance corpus and `kumi conformance verify`
  runner covering every public operation, Ruby/JavaScript outputs, recursive
  violations, compiler diagnostics, and stable artifact metadata.
- Versioned `portable-v1` semantics, recursive structured validation, safe-integer enforcement, and matching generated JavaScript validation errors.
- Exact dependency-free JavaScript decimals backed by `BigInt`, canonical recursive decimal serialization, explicit rounded division, and six rounding modes.
- A jointly optimized all-value evaluator while retaining leaf functions.
- Conservative interval-based inequality/domain UNSAT diagnostics and unreachable cascade detection.
- Content-addressed, checksummed Ruby/JavaScript artifacts with verified JIT/AOT loading, `bin/kumi build`, and `rake kumi:compile`.

### Fixed
- Align mixed integer/float comparisons and one-sided range validation across Ruby and JavaScript.
- Keep decimal literals and interval proofs exact, and serialize decimal zeros and streaming results consistently.
- Discover preloaded Ruby schemas during artifact builds and keep joint outputs keyed even with no public values or tuple-like names.
- Preserve array shapes when optimizations turn a vector into a broadcast constant.
- Handle collection min/max in interval analysis, decimal reductions, standalone rounding and precise decimal comparisons.
- Restore cold AOT validation, metadata, direct leaf calls and incremental multi-target builds.
- Ship the CLI, build task, semantic profile and runtime files in the gem.
- `fetch` is now a real two-argument, false-preserving hash operation on both
  targets; its registry entry previously had no backend kernels.
- `mean_if` now lowers directly to masked numerator and denominator sums instead
  of leaving a nested `sum_if` macro that SNAST could not lower.
- Joint evaluation excludes internal `let` declarations from public results.

### Changed
- Ruby 3.1+ and JavaScript `BigInt` are required. `bigdecimal` is an explicit runtime dependency.
- Decimal public results are canonical strings; validation remains opt-in.
- Cross-target claims now describe defined portable semantics rather than unconditional identity.
- Named schema definitions are lazy so application files can be discovered without compiling.

### Removed
- The incomplete one-file cache/AOT path and obsolete `pack` CLI.

## [0.1.0] – 2026-06-20
### Added
- **Parser rewrite integration** (kumi-parser ≥ 0.1.0): new lexer/parser/grammar with located, framed parse errors. Semantic and parse errors now render on one `file:line:col` format; no more `?:?`.
- **Cross-target semantics doc + parity tests** (`docs/CROSS_TARGET_SEMANTICS.md`): pinned Ruby/JS contracts for `to_string(float)`, `to_integer`/`to_float` of strings, and `pow` with a negative base and fractional exponent, each backed by a spec running Ruby against real node JS.
- **Cross-references** beyond plain input fields: cross-axis (`A × A'`) iteration in Loop lowering, usable through `let`.
- **Optimization passes**: algebraic identity folding (`x*1`, `x/1`, `x-0`, integer `x+0`/`x*0`) in Vec constant propagation and a Loop-layer copy-cleanup pass.
- `SchemaMetadata`: the schema's algebra exposed as read-only data.

### Changed
- **Type system consolidated** under one `Core::Types` namespace (Registry/Profile/System/DtypeRule) with a per-target `Profile` seam; decimal > float > integer promotion lattice.
- Compiler invariants, backend capability limits, and registry/schema/IR faults are now typed errors that break loudly instead of silently degrading.
- `__select__` condition is typed `boolean`; the JS Loop emitter supports `impl`-only kernels (emitted once as a module-level helper), mirroring Ruby.

### Fixed
- `to_string(float)`, string `to_integer`/`to_float`, and `pow` of a negative base produced divergent results between Ruby and JS; kernels rewritten so both targets agree.
- Typo'd input paths (`input.nope`) report a clean located user error instead of a compiler bug deep in dimensional analysis.
- `PeepholeSimplify` could drop a def while keeping a stale use.

### Removed
- Vestigial `return_stamp` IR field, dead IRv2/pack tooling, and duplicated `RegisterGenerator`/terminal-instruction lookups across IR passes.

## [0.0.40] – 2026-06-15
### Added
- LoopIR optimization pipeline (`Kumi::IR::Loop::Pipeline`), previously empty, now runs two passes on every compile:
  - **LoopFusion** — merges sibling loops over the same axis and source into one traversal, hoisting independent scalar barriers above the loop. Stencil consumers (shifts, lengths, re-iteration of a partially built array) and accumulator reads correctly block fusion.
  - **ArrayContraction** — replaces intermediate arrays that are filled and read back at the same index within one loop with the scalar that fills them, eliminating the materialization entirely.
- `outer(...)` usable from text schemas (requires kumi-parser ≥ 0.0.33, now the pinned version). Golden `outer_let` covers the text path with Ruby/JS parity.

### Changed
- Streaming exports throw a `TypeError` when the target aliases an input array (silent zero-length corruption before; feedback loops must double-buffer) and when a typed-array target is passed for record outputs (silently produced an empty buffer before).
- Array input arity errors now explain the element rule (Kumi maps over arrays by default, so the element must be named) and show the correct single-child form, instead of a cryptic type error.
- The schema digest (compiled module name + compile-cache key) no longer folds in `RUBY_VERSION`. Generated code is plain Ruby with identical semantics across supported Rubies, so the digest is now Ruby-version-independent; this also lets the codegen goldens verify across the full CI Ruby matrix.

### Fixed
- Ruby DSL `let` raised `ArgumentError: struct size differs` since 0.0.37 (`inline: true` leaked into the `ValueDeclaration` struct instead of the `hints:` channel; the text frontend was unaffected).
- `outer`/`cross` value used through a `let` that lives purely on the inner pairing axis (no dependence on the outer-consuming axis) read `nil` past the inner array's length (`nil can't be coerced into Float`). The materialized read indexed by positional loop depth instead of by the value's own axis; it now matches by axis. Affected both Ruby and JS codegen.

## [0.0.37] – 2026-06-11
### Added
- Streaming hints for JS codegen

## [0.0.35] – 2026-06-11
### Added
- **Dataflow IR Pipeline:** New DF IR graph, typed operations, validation, import inlining, broadcast simplification, CSE, load deduplication, tuple/object canonicalization, and golden artifact coverage.
- **Vector IR Pipeline:** New VecIR builder, lowerer, validator, axis canonicalization, constant propagation, GVN, DCE, peephole simplification, stencil detection, and focused specs.
- **Loop IR Pipeline:** New LoopIR builder/lowerer/validator and Ruby/JavaScript loop codegen path replacing the legacy LIR codegen pipeline.
- **IR Tooling:** Shared IR base types, pass pipeline infrastructure, pretty printers, SNAST factory helpers, and expanded golden v2 output artifacts for DF/Vec/Loop stages.
- **Regression Coverage:** External installed-gem loading spec that builds and installs the gem in an isolated `GEM_HOME` so runtime packaging issues are caught.

### Changed
- Removed the legacy LIR pipeline and refreshed golden outputs to the DF/Vec/Loop representation stack.
- Updated generated Ruby and JavaScript output to use the LoopIR-backed codegen path.
- Hardened kernel definitions and docs around numeric reductions, string aggregations, arithmetic helpers, and min/max empty-array behavior.
- Revised architecture, schema import, golden test, and development documentation around the new IR pipeline.

### Fixed
- Runtime `require "kumi"` no longer loads golden-test support files or leaks the Zeitwerk loader as a top-level `AUTOLOADER` constant.
- Golden shared schemas are loaded only through `Kumi.load_shared_schemas!`, preserving test support behavior without coupling it to normal gem loading.

## [0.0.33] – 2025-11-05
### Added
- **Peephole Optimization Helper:** `Kumi::Core::LIR::Peephole` plus specs for safer peephole transforms, inline Ruby clamp kernel, richer LIR dumps, and refreshed golden files
- **Import Diagnostics:** Clearer errors with available declaration hints when imports fail

### Changed
- Default `Kumi.configure.compilation_mode` now `:jit`; override via config or `KUMI_COMPILATION_MODE`
- Improved constant propagation output formatting for Ruby/JS codegen

## [0.0.32] – 2025-10-23
### Added
- **Schema Imports:** Reuse declarations from other schemas with `import :name, from: Module` syntax
- **Improved Import Errors:** Clearer messages with available declaration hints when imports fail
- Documentation: `docs/COMPOSED_SCHEMAS.md` and `docs/SCHEMA_IMPORTS.md`

## [0.0.31] – 2025-10-22
### Changed
- Documentation for schema imports in README and SYNTAX

## [0.0.30] – 2025-10-21
### Changed
- **Analyzer Refactoring:** PassManager now centralizes pass orchestration, replacing manual orchestration in Analyzer.run_analysis_passes
- Removed unused API surface: batch_update, .phases, with_phase, recoverable, phase_id methods

### Added
- ExecutionPhase, ExecutionResult, PassFailure for structured pass execution metadata
- PassManager handles checkpoint integration, debug logging, profiling, and error handling

### Fixed
- PassManager error handling now returns failures instead of raising, allowing proper error threshold checks

## [0.0.29] – 2025-10-21
### Changed
- Tests and development cleanup


## [0.0.28] – 2025-10-20
### Changed
- Error location formatting now uses explicit `line=` and `column=` keywords for clarity
- Location extraction prioritizes structured Location objects over message parsing
- Default file label changed from "(string)" to "schema" for better UX

### Fixed
- Removed redundant location information from error messages
- Parse error messages now properly format location details

## [0.0.27] – 2025-10-20
### Added
- Decimal type system for precise money/bignum calculations
- Conversion functions (to_decimal, to_integer, to_float, to_string)
- Automatic documentation generation system for IDE support
- VSCode extension with schema block detection

## [0.0.26] – 2025-10-17
### Added
- UNSAT detection via constraint propagation through operations
- Documentation for UNSAT detection in `docs/UNSAT_DETECTION.md`

### Changed
- Moved `UnsatDetector` to work over SNAST for full resolution context (axes/types)
- Refactored Typing system, added proper typing metadata on data/functions

## [0.0.25] – 2025-10-17
### Fixed
- Fix inlining bug caused by previous fix

## [0.0.24] – 2025-10-16
### Fixed
- Bug when inlining of declarations with multiple axis reductions.

## [0.0.23] – 2025-10-13
### Fixed
- OutputSchemaPass now excludes inline `:let` declarations from output_schema metadata, matching JS/Ruby codegen behavior

## [0.0.22] – 2025-10-13
### Removed
- Legacy analyzer passes and compiler components referencing old Registry and Runtime APIs
- Obsolete test files that depended on removed infrastructure

## [0.0.21] – 2025-10-13
Fix - update Gemfile.lock to current version

## [0.0.20] – 2025-10-13
Fix - Remove require of pry gem on runtime.

## [0.0.19] – 2025-10-13
### Added
- **Ruby & JavaScript Code Generation:** The compiler now directly generates clean, idiomatic Ruby and JavaScript (MJS) code from Kumi schemas, removing the need for a complex runtime interpreter.
- **IRv2:** A new, backend-agnostic intermediate representation (IR) that simplifies the compilation process and improves performance.
- **New Language Features:**
    - First-class `select` expressions for conditional logic.
    - `fold` expressions for reductions over tuples.
    - Hash expressions for creating and manipulating hash maps.
    - Tuple-based syntax for array literals.
- **Tooling:**
    - `InputFormSchemaPass` for generating minimal form schemas from Kumi files.
    - `OutputSchemaPass` for extracting output metadata.

### Changed
- **Compiler Architecture:** The compiler has been redesigned around the new IRv2 and code generation backend.
- **Syntax:** Array literals now use a tuple-based syntax `(1, 2, 3)` instead of `[1, 2, 3]`.

### Removed
- **Legacy Runtime:** The old, interpreter-based runtime and legacy FunctionRegistry have been removed in favor of direct code generation.
- **`align_to`:** The `align_to` operator has been removed from the language.

### Performance
- **Reduced Overhead:** By generating direct Ruby/JavaScript code, the runtime overhead of the interpreter is eliminated, resulting in significant performance improvements.
- **Optimizations:** New optimization passes, including loop fusion and inlining, have been added to the compiler.

## [0.0.18] – 2025-09-03
- Fixed bug missing updated Gemfile.lock

## [0.0.17] – 2025-09-03

### Removed  
- Reverted experimental function registry v2 implementation
- Cleaned up unused analyzer passes and simplified unsat detector logic

## [0.0.16] – 2025-08-22

### Performance
- Input accessor code generation replaces nested lambda chains with compiled Ruby methods
- Fix cache handling in Runtime - it was being recreated on updates
- Add early shortcut for Analyzer Passes.

## [0.0.15] – 2025-08-21
### Added
- (DX) Schema-aware VM profiling with multi-schema performance analysis
- DAG-based execution optimization with pre-computed dependency resolution

### Performance
- Reference operations eliminated as VM bottleneck via O(1) hash lookups

## [0.0.14] – 2025-08-21
### Added
- Text schema frontend with `.kumi` file format support
- `bin/kumi parse` command for schema analysis and golden file testing
- LoadInputCSE optimization pass to eliminate redundant load operations
- Runtime accessor caching with precise field-based invalidation
- VM profiler with wall time, CPU time, and cache hit rate analysis
- Structured analyzer debug system with state inspection
- Checkpoint system for capturing and comparing analyzer states
- State serialization (StateSerde) for golden testing and regression detection
- Debug object printers with configurable truncation
- Multi-run averaging for stable performance benchmarking

### Fixed
- VM targeting for `__vec` twin declarations that were failing to resolve
- Demand-driven reference resolution with proper name indexing and cycle detection
- Accessor cache invalidation now uses precise field dependencies instead of clearing all caches
- StateSerde JSON serialization issues with frozen hashes, Sets, and Symbols

### Performance
- 14x improvement on update-heavy workloads (1.88k → 26.88k iterations/second)
- 30-40% reduction in IR module size for schemas with repeated field access
- Eliminated load_input performance bottleneck that was consuming ~99% of execution time
- Optional caching system (enabled via KUMI_VM_CACHE=1) for performance-critical scenarios

## [0.0.13] – 2025-08-14
### Added
- Runtime performance optimizations for interpreter execution
- Input load deduplication to cache loaded input values and avoid redundant operations
- Constant folding optimization to evaluate literal expressions during compilation
- Accessor memoization with proper cache isolation per input context
- Selective cache invalidation for incremental updates

### Fixed
- Cache isolation between different input contexts preventing cross-context pollution
- Cascade mutual exclusion tests now pass correctly with proper trait evaluation
- Incremental update performance with targeted cache clearing

## [0.0.12] – 2025-08-14
### Added
- Hash objects input declarations with `hash :field do ... end` syntax
- Complete hash object integration with arrays, nesting, and broadcasting

## [0.0.11] – 2025-08-13
### Added
- Intermediate Representation (IR) and slot-based VM interpreter.
- Scope-aware vector semantics (alignment, lift, hierarchical indices).
- Debug tooling: IR dump, VM/lowering traces via DEBUG_* flags.

### Changed
- Analyzer now lowers to IR via `LowerToIRPass`.
- Access modes: `:read`, `:ravel`, `:each_indexed`, `:materialize`.

### Removed (BREAKING)
- JavaScript transpiler (legacy compiler).

### Requirements
- Ruby >= 3.1 (Was >= 3.0)

### Notes
- No expected DSL changes for typical schemas; report regressions.
