# `portable-v1` conformance corpus

This directory is the reviewable semantic contract for Kumi. Compiler goldens
answer “what code did we generate?”; these suites answer “what does the public
language mean?” Every suite uses the same small file layout:

```text
<suite>/
  schema.kumi
  suite.yml                  # purpose, kind, and canonical operations covered
  expected/
    diagnostics.txt         # `<none>` or the normalized compiler diagnostic
    artifact.json           # stable manifest subset or explicit non-production
  cases/<case>/
    case.yml                 # optional execution options, such as validation
    input.json
    ruby.json
    javascript.json
    violations.json
```

Ruby and JavaScript expectations are deliberately separate. Portable behavior
normally makes them identical, but separate files prevent parity from hiding a
bug shared by both targets and make target-dependent behavior explicit.

`artifact.json` is a deep subset of the generated manifest. The token
`"<sha256>"` means “a correctly shaped content digest”; omitted volatile fields
are not ignored elsewhere in the artifact tests. Output files can use
`{"$float":"NaN"}` / `Infinity` tags and
`{"$approx": 0.0, "tolerance": 1e-15}` for bounded transcendental results.

`operations.yml` classifies every registry function. Every public canonical
operation must be covered by exactly one suite; internal compiler combiners
need an explicit reason. Adding a registry function without updating this
inventory makes conformance verification fail.

Run everything with:

```bash
bundle exec bin/kumi conformance verify
```

Or select suites by their relative path:

```bash
bundle exec bin/kumi conformance verify operations/scalars validation/structured
```

