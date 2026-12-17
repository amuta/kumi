# frozen_string_literal: true

require "spec_helper"

RSpec.describe "interval UNSAT analysis" do
  def define_schema(&block)
    Class.new do
      extend Kumi::Schema

      schema(&block)
    end
  end

  it "rejects an impossible inequality derived through arithmetic" do
    expect do
      define_schema do
        input { integer :x, domain: 0..10 }
        value :doubled, input.x * 2
        trait :impossible, doubled > 30
        value :result do
          on impossible, 1
          base 0
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError) { |error|
      expect(error.message).to include(<<~PROOF.strip)
        conjunction `impossible` is impossible:
          input.x ∈ [0, 10]
          doubled = input.x * 2
          therefore doubled ∈ [0, 20]
          condition doubled > 30 is impossible
      PROOF
    }
  end

  it "preserves each step in a multi-declaration derivation" do
    expect do
      define_schema do
        input { integer :x, domain: 1..3 }
        value :doubled, input.x * 2
        value :shifted, doubled + 1
        trait :impossible, shifted > 7
        value :result do
          on impossible, 1
          base 0
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError) { |error|
      expect(error.message).to include(<<~PROOF.strip)
        conjunction `impossible` is impossible:
          input.x ∈ [1, 3]
          doubled = input.x * 2
          therefore doubled ∈ [2, 6]
          shifted = doubled + 1
          therefore shifted ∈ [3, 7]
          condition shifted > 7 is impossible
      PROOF
    }
  end

  it "keeps satisfiable near-boundary inequalities" do
    schema = define_schema do
      input { integer :x, domain: 0..10 }
      value :doubled, input.x * 2
      trait :possible, doubled >= 20
      value :result do
        on possible, 1
        base 0
      end
    end

    expect(schema.evaluate({ x: 10 })).to eq("doubled" => 20, "result" => 1)
  end

  it "rejects conjunctions whose direct bounds have an empty intersection" do
    expect do
      define_schema do
        input { integer :x, domain: 0..100 }
        trait :impossible, fn(:and, input.x < 20, input.x >= 20)
        value :result do
          on impossible, 1
          base 0
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError) { |error|
      expect(error.message).to include(<<~PROOF.strip)
        conjunction `impossible` is impossible:
          input.x ∈ [0, 100]
          condition input.x < 20 narrows input.x to [0, 20)
          condition input.x >= 20 is impossible
      PROOF
    }
  end

  it "explains why a later cascade case is shadowed" do
    expect do
      define_schema do
        input { integer :x, domain: 0..100 }
        trait :low, input.x < 10
        trait :lower, input.x < 5
        value :category do
          on low, 1
          on lower, 2
          base 3
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError) { |error|
      expect(error.message).to include(<<~PROOF.strip)
        cascade `category` case 2 is unreachable:
          input.x ∈ [0, 100]
          condition input.x >= 10 narrows input.x to [10, 100]
          condition input.x < 5 is impossible
      PROOF
    }
  end

  it "reports a fallback shadowed by an always-true earlier case" do
    expect do
      define_schema do
        input { integer :age, domain: 18..99 }
        trait :adult, input.age >= 18
        value :tier do
          on adult, "adult"
          base "fallback"
        end
      end
    end.to raise_error(Kumi::Core::Errors::SemanticError) { |error|
      expect(error.message).to include(<<~PROOF.strip)
        cascade `tier` case 2 is unreachable:
          input.age ∈ [18, 99]
          condition input.age < 18 is impossible
      PROOF
    }
  end

  it "has no false positives over representative small finite domains" do
    cases = {
      below_domain: [->(x) { x < 0 }, -> { input.x < 0 }],
      above_derived: [->(x) { x * 2 > 8 }, -> { fn(:gt, fn(:multiply, input.x, 2), 8) }],
      empty_conjunction: [->(x) { x < 2 && x >= 2 }, -> { fn(:and, input.x < 2, input.x >= 2) }]
    }

    cases.each do |name, (ruby_condition, schema_condition)|
      expect((0..4).none?(&ruby_condition)).to be(true), name.to_s
      expect do
        define_schema do
          input { integer :x, domain: 0..4 }
          trait :reported_unsat, instance_exec(&schema_condition)
          value :result do
            on reported_unsat, 1
            base 0
          end
        end
      end.to raise_error(Kumi::Core::Errors::SemanticError, /reported_unsat/)
    end
  end
end
