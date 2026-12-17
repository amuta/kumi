# Migrating to Kumi 0.2

Kumi 0.2 is a correctness-focused breaking release.

## Decimal output is text

Public decimal values, including nested values, are canonical strings. Replace callers that expect Ruby `BigDecimal` or JavaScript `Number`; parse explicitly only where a consumer truly needs host arithmetic. Use `decimal_div` or `round_decimal` for rounded exact results because `/` remains float-producing.

## Validate at trust boundaries

Validation remains opt-in:

```ruby
violations = Pricing.validate(payload)
result = Pricing.evaluate(payload, validate: true)
```

Integers outside the JavaScript safe range and noncanonical decimal strings are rejected. Missing and null now produce distinct violations with portable `path`, `code`, `expected`, `actual`, and `message` fields.

## Prefer joint evaluation

`Schema.evaluate` and `result.to_h` compute public values together and share dependencies and loops. `result[:name]` and generated `_name` exports remain for targeted execution.

## Replace cache files with artifacts

Run `bin/kumi build` or `rake kumi:compile`; point AOT at the artifact root. The former `pack` command and one-file AOT cache are removed. AOT rejects missing, stale, wrong-target, or tampered artifacts rather than compiling at runtime.

## Review new UNSAT errors

The compiler now proves impossible inequalities, derived numeric ranges, negated comparisons, and unreachable cascade cases. Diagnostics include the conflicting expression and interval. The analyzer is conservative: an incomplete proof remains unknown and does not reject the schema.
