# frozen_string_literal: true

require "spec_helper"
require "tmpdir"

RSpec.describe "artifact runtime" do
  around do |example|
    previous = Kumi.configuration
    Dir.mktmpdir("kumi-runtime") do |dir|
      config = previous.dup
      config.cache_path = dir
      config.compilation_mode = :jit
      config.force_recompile = false
      Kumi.instance_variable_set(:@configuration, config)
      example.run
    end
  ensure
    Kumi.instance_variable_set(:@configuration, previous)
  end

  let(:directory) { Kumi.configuration.cache_path }
  let(:schema) do
    named_schema("ArtifactDouble") do
      input { integer :x }
      value :doubled, input.x * 2
    end
  end

  def named_schema(name, &block)
    mod = stub_const(name, Module.new)
    mod.extend(Kumi::Schema)
    mod.schema(&block)
    mod
  end

  def precompile
    manifest = schema.compile_artifact(output_dir: directory, targets: [:ruby])
    Kumi.configuration.compilation_mode = :aot
    allow(Kumi::Analyzer).to receive(:analyze!).and_raise("AOT ran the analyzer")
    File.join(directory, manifest.fetch("artifact_id"))
  end

  it "validates on cold AOT startup without invoking the analyzer" do
    precompile
    expect(schema.validate(x: 5)).to be_empty
    expect { schema.validate!({}) }.to raise_error(Kumi::InputValidationError)
  end

  it "provides metadata as the first AOT operation" do
    precompile
    expect(schema.schema_metadata.inputs).to eq(x: { type: :integer })
  end

  it "exposes a direct leaf before any other AOT operation" do
    precompile
    expect(schema._doubled(x: 5)).to eq(10)
  end

  it "exposes a direct leaf before any other JIT operation and replaces it on redefinition" do
    expect(schema._doubled(x: 5)).to eq(10)
    schema.schema do
      input { integer :x }
      value :tripled, input.x * 3
    end
    expect(schema).not_to respond_to(:_doubled)
    expect(schema._tripled(x: 5)).to eq(15)
  end

  it "accepts keyword updates and replaces equivalent JSON keys without mutating the original input" do
    precompile
    original = { "x" => 2 }.freeze
    result = schema.from(original)
    expect(result.update(x: 3, validate: true)[:doubled]).to eq(6)
    expect(result.update({ "x" => 4 })[:doubled]).to eq(8)
    expect { result.update(x: false, validate: true) }.to raise_error(Kumi::InputValidationError)
    expect(result.to_h).to eq("doubled" => 8)
    expect(result.from(x: 5).to_h).to eq("doubled" => 10)
    expect(original).to eq("x" => 2)
  end

  it "preserves the input form after AOT evaluation" do
    precompile
    expect(schema.evaluate({ x: 5 })).to eq("doubled" => 10)
    expect(schema.schema_metadata.inputs).to eq(x: { type: :integer })
  end

  it "round-trips nested names, ranges, plans, dependencies and types on cache hits" do
    definition = proc do
      input do
        array :groups do
          hash :group do
            array(:prices) { decimal :price, domain: 0...100 }
          end
        end
      end
      let :prices, input.groups.group.prices.price
      value :totals, fn(:sum, prices)
    end
    original = named_schema("ArtifactOriginal", &definition)
    original.evaluate({ groups: [] })
    expected = original.schema_metadata
    allow(Kumi::Analyzer).to receive(:analyze!).and_raise("unexpected cache miss")

    methods = %i[to_h inputs input_tree input_plan outputs]
    %i[jit aot].each do |mode|
      Kumi.configuration.compilation_mode = mode
      cached = named_schema("ArtifactCached#{mode}", &definition)
      cached.evaluate({ groups: [] })
      actual = cached.schema_metadata
      methods.each do |method|
        expect(actual.public_send(method)).to eq(expected.public_send(method))
      end
      expect(actual.read_by(:groups)).to eq(expected.read_by(:groups))
      expect(cached.validate(groups: [{ prices: ["100"] }]).first.path).to eq(["groups", 0, "prices", 0])
    end
  end

  it "keeps Ruby type objects, enum values and bare hashes intact on cache hits" do
    model = named_schema("ArtifactEnums") do
      input do
        key :kind, type: :symbol, domain: %i[small large]
        key :qty, type: :integer
        hash :bag
        decimal :price, domain: ["0.25", "1.5"]
      end
      value :amount, input.qty * input.price
    end
    input = { kind: :small, qty: 3, bag: {}, price: "0.25" }
    expect(model.validate(input)).to be_empty
    original = model.schema_metadata
    model.compile_artifact(output_dir: directory, targets: [:ruby])
    allow(Kumi::Analyzer).to receive(:analyze!).and_raise("unexpected cache miss")
    %i[jit aot].each do |mode|
      Kumi.configuration.compilation_mode = mode
      expect(model.evaluate(input, validate: true)).to eq("amount" => "0.75")
      expect(model.schema_metadata.inputs).to eq(original.inputs)
      expect(model.schema_metadata.input_tree).to eq(original.input_tree)
      expect(model.validate(input.merge(kind: :other)).map(&:code)).to eq(["domain"])
    end
  end

  it "retains exact decimal domain boundaries in AOT" do
    upper_bound = BigDecimal("1.00000000000000001")
    model = named_schema("ArtifactDecimalRange") do
      input { decimal :amount, domain: 0..upper_bound }
      value :payment, input.amount
    end
    model.compile_artifact(output_dir: directory)
    Kumi.configuration.compilation_mode = :aot
    expect(model.validate(amount: "1.00000000000000001")).to be_empty
    expect(model.validate(amount: "1.00000000000000002").map(&:code)).to eq(["domain"])
    expect(model.schema_metadata.input_field(:amount).domain).to eq(0..upper_bound)
  end

  it "keeps a verified Ruby target when adding JavaScript or rebuilding either one" do
    schema.compile_artifact(output_dir: directory, targets: [:ruby])
    manifest = schema.compile_artifact(output_dir: directory, targets: [:javascript])
    expect(manifest.fetch("targets").keys).to contain_exactly("ruby", "javascript")
    Kumi.configuration.force_recompile = true
    schema.compile_artifact(output_dir: directory, targets: [:ruby])
    path = File.join(directory, manifest.fetch("artifact_id"))
    expect(Kumi::Artifact.valid?(path, required_targets: %i[ruby javascript])).to be(true)
  end

  it "rejects stale artifact identities when the compiler changes" do
    precompile
    Kumi.configuration.code_version = "other-compiler"
    expect { schema.validate(x: 5) }.to raise_error(Kumi::Core::Errors::ConfigurationError, /missing/)
  end

  it "rejects a modified input contract before loading code" do
    path = File.join(precompile, "manifest.json")
    manifest = JSON.parse(File.read(path))
    manifest.fetch("inputs").clear
    File.write(path, JSON.generate(manifest))
    expect { schema.validate(x: 5) }.to raise_error(Kumi::Core::Errors::ConfigurationError, /checksum/)
  end

  it "rejects malformed manifests in AOT and repairs them in JIT" do
    path = File.join(precompile, "manifest.json")
    File.write(path, "[]")
    expect { schema.schema_metadata }.to raise_error(Kumi::Core::Errors::ConfigurationError, /format/)
    Kumi.configuration.compilation_mode = :jit
    allow(Kumi::Analyzer).to receive(:analyze!).and_call_original
    expect(schema._doubled(x: 5)).to eq(10)
  end

  it "loads identical schema digests concurrently" do
    precompile
    copies = Array.new(4) do |i|
      named_schema("ArtifactCopy#{i}") do
        input { integer :x }
        value :doubled, input.x * 2
      end
    end
    threads = copies.map { |copy| Thread.new { copy._doubled(x: 5) } }
    expect(threads.map(&:value)).to eq([10] * copies.size)
  end

  it "validates object access through nested arrays, including missing fields" do
    model = named_schema("ArtifactObjects") do
      codegen access: :object
      input do
        array(:items) { hash(:item) { integer :qty, domain: 1..5 } }
      end
      value :total, fn(:sum, input.items.item.qty)
    end
    root = Struct.new(:items)
    item = Struct.new(:qty)
    good = root.new([item.new(3)])
    bad = root.new([item.new(6), Object.new])
    expect(model.evaluate(good, validate: true)).to eq("total" => 3)
    expect(model.validate(bad).map(&:path)).to eq([["items", 0, "qty"], ["items", 1, "qty"]])
    expect { model.from(good).from(bad, validate: true) }.to raise_error(Kumi::InputValidationError)
  end
end
