# UNSAT Detection & Constraint Analysis

Kumi includes static analysis to detect **unsatisfiable constraints**—impossible conditions that can never be true given input domains.

## How It Works

### Direct Contradictions
Kumi detects when the same variable is constrained to multiple different values:

```ruby
schema do
  input { integer :x }

  # ✓ Detected as UNSAT: x cannot be both 5 and 10
  trait :impossible, fn(:and, input.x == 5, input.x == 10)
end
```

### Domain Violations
Kumi checks when constraints violate input domains:

```ruby
schema do
  input { integer :age, domain: 0..150 }

  # ✓ Detected as UNSAT: age can never be 200
  trait :impossible_age, input.age == 200
end
```

### Derived intervals and inequalities
Kumi propagates constraints through operations to detect derived impossibilities:

```ruby
schema do
  input { integer :x, domain: 0..10 }

  value :doubled, fn(:mul, input.x, 2)  # doubled ∈ [0, 20]

  # ✓ Detected as UNSAT: doubled can never exceed 20
  trait :impossible_doubled, doubled > 30
end
```

Derived values can feed other derived values; Kumi retains those intermediate
steps in the proof:

```ruby
schema do
  input { integer :x, domain: 0..10 }

  value :doubled, input.x * 2
  value :shifted, doubled + 1

  # ✓ Detected as UNSAT: shifted ∈ [1, 21]
  trait :impossible_shifted, shifted > 30
end
```

## Error Messages

Impossible constraints raise `Kumi::Core::Errors::SemanticError` with the
short derivation that proved the condition impossible:

```
conjunction `impossible_doubled` is impossible:
  input.x ∈ [0, 10]
  doubled = input.x * 2
  therefore doubled ∈ [0, 20]
  condition doubled > 30 is impossible
```

For contradictory conjunctions, the proof shows each narrowing in order:

```
conjunction `impossible` is impossible:
  input.x ∈ [0, 100]
  condition input.x < 20 narrows input.x to [0, 20)
  condition input.x >= 20 is impossible
```

Unreachable cascade cases use the same vocabulary. Negations of earlier cases
first narrow the environment, followed by the later condition that cannot hold.
All messages appear at schema compilation time, catching bugs before execution.

## When UNSAT Detection Runs

UNSAT detection runs in the analyzer's lowering pipeline (the `UnsatDetectorPass`,
right after SNAST is built), at which point:
- Function IDs are resolved
- Type information is inferred
- Dimensional metadata is computed

This ensures detection has access to complete operation semantics.

Intervals propagate through add, subtract, multiply, min, max, and clamp. The
analyzer handles `==`, `!=`, `<`, `<=`, `>`, and `>=`, conjunctions,
disjunctions, negation, trait expansion, and prior cascade cases. It never
reports UNSAT when a proof is incomplete; unsupported operations or constraints
that require a non-interval representation remain unknown.
