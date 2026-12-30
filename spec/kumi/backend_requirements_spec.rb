# frozen_string_literal: true

RSpec.describe "backend requirements" do
  include CompilerFixture

  let(:backend) { Kumi::Compiler::Backend.new(id: :demo) { raise "unexpected emission" } }
  let(:root) { tree([field(:x, :integer)], result: call(:positive, ref(:x))) }

  def registry(*ids)
    kernels = ids.map do |id|
      Kumi::FunctionRegistry::Kernel.new(id: "#{id}:demo", fn_id: id, target: :demo, inline: "= $0")
    end
    Kumi::FunctionRegistry.compose(functions: [operation], kernels:, builtin_kernels: false)
  end

  def compile(schema, library, targets)
    Kumi::Compiler.new(registry: library, backends: [backend]).compile(schema, targets:)
  end

  it "refuses descriptors that bypass the required target set" do
    unchecked = Struct.new(:id, :requirements).new(:unchecked, [])
    expect { Kumi::Compiler.new(backends: [unchecked]) }.to raise_error(ArgumentError, /Backend/)
    expect { Kumi::Compiler::Backend.new(id: :unchecked, requirements: []) { nil } }.to raise_error(ArgumentError, /requirements/)
  end

  it "always checks both portable targets for legacy requests" do
    library = registry_for([operation, { ruby: { inline: "= $0" } }])
    [nil, [], [:ruby], [:javascript]].each do |targets|
      opts = targets ? { targets: } : {}
      expect { Kumi::Analyzer.analyze!(root, registry: library, **opts) }.to raise_error(/no kernel.*javascript/)
    end
  end

  it "checks external-only, mixed, imported and empty selections before emission" do
    expect { compile(root, registry, [:demo]) }.to raise_error(/no kernel.*on demo/)
    expect { compile(root, registry("demo.positive"), %i[demo ruby]) }.to raise_error(/no kernel.*on ruby/)
    expect { compile(root, registry, []) }.to raise_error(/no kernel.*on ruby/)
    parent = importing(root, :result, field(:n, :integer), from: :x, as: :mapped)
    expect { compile(parent, registry, [:demo]) }.to raise_error(/failed to analyze imported.*no kernel.*on demo/)
  end

  it "checks the original fold and the optimized combiner independently" do
    sum = tree([field(:a, :integer), field(:b, :integer)], total: call(:sum, tuple(ref(:a), ref(:b))))
    expect { compile(sum, registry("core.add"), [:demo]) }.to raise_error(/no kernel for agg.sum on demo/)
    expect { compile(sum, registry("agg.sum"), [:demo]) }.to raise_error(/no kernel for core.add on demo/)
  end

  it "keeps unknown targets behind schema diagnostics and deduplicates in catalog order" do
    bad = tree([], result: call(:unknown_fn))
    expect { Kumi::Analyzer.analyze!(bad, targets: [:bad]) }.to raise_error(/unknown function/)
    expect { Kumi::Analyzer.analyze!(tree([], x: lit(1)), targets: [:bad]) }.to raise_error(/unknown code generation target/)
    catalog = Kumi::Compiler::Catalog.new([backend])
    selection = catalog.resolve(%i[demo javascript ruby demo])
    expect(selection.backends.map(&:id)).to eq(%i[ruby javascript demo])
    expect(selection.requirements).to eq(%i[ruby javascript demo])
  end
end
