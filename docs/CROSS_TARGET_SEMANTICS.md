# Cross-Target Semantics

Kumi 0.2 promises **defined portable semantics**, not unconditional identity for every host-language operation. The selected profile is recorded in analyzer state, generated manifests, and artifact identity. Its machine-readable definition is [`data/semantic_profiles/portable-v1.json`](../data/semantic_profiles/portable-v1.json).

## `portable-v1`

- Booleans, structures, safe integers, and supported string operations have exact Ruby/JavaScript parity.
- Integers are portable from `-9007199254740991` through `9007199254740991`; execution that overflows that range is outside the contract.
- Decimal inputs accept canonical strings, safe integers, finite floats, and Ruby `BigDecimal`. Decimal results are recursively serialized as canonical plain strings.
- JavaScript non-decimal equality is strict (`===`/`!==`).
- String length counts Unicode codepoints. Non-ASCII case conversion remains target-runtime-dependent.
- Negative array indexes count from the end; out-of-range access yields `nil`/`null`.
- Missing and null are distinct during validation. Unknown object keys are ignored.
- Finite float arithmetic follows IEEE-754. Transcendental functions are compared with operation-specific tolerances rather than bit identity.

## Exact decimals

Generated JavaScript uses a dependency-free signed `BigInt` coefficient plus a nonnegative scale. Ruby uses `BigDecimal`. Both normalize public values to a string with no exponent, leading plus, or unnecessary zeroes; zero is `"0"`.

Addition, subtraction, multiplication, remainder, comparisons, min/max/clamp, reductions, and nonnegative integer powers stay exact. Ordinary `/` deliberately returns a float. Use:

```ruby
value :unit, fn(:decimal_div, input.total, input.count, 2, :half_even)
value :display, fn(:round_decimal, input.total, 2, :half_up)
```

Rounding modes are `half_even`, `half_up`, `down`, `up`, `floor`, and `ceiling`. Scale and mode must be literals. Decimal division by zero and invalid decimal conversions raise typed decimal errors on both generated targets.

## Pinned host-language edges

- Float `to_string` retains Ruby's `.0`, signed zero, and exponent formatting.
- String `to_integer` and `to_float` follow Ruby parsing, including zero for nonnumeric text.
- A negative float base raised to a fractional exponent produces `NaN`, not Ruby `Complex`.
- Empty sum is zero; empty min/max are null-like. JSON serializes `NaN` and infinities differently, so the conformance harness transports those values explicitly.

Every portable claim belongs in the Ruby-versus-real-Node conformance corpus at
`conformance/portable-v1`. New target behavior must first be added to the
machine-readable profile, then to both kernels and a suite with separate Ruby
and JavaScript expectations. Run it with `bundle exec bin/kumi conformance verify`.
