# frozen_string_literal: true

require "spec_helper"
require "timeout"

RSpec.describe "DFIR compilation isolation" do
  include CompilerFixture

  def interleave(pass, first, second)
    ready = Queue.new
    resume = Queue.new
    worker = Thread.new do
      hook = TracePoint.new(:call) do |event|
        next unless event.defined_class == pass && event.method_id == :rewrite_function

        hook.disable
        ready << :paused
        resume.pop
      end
      hook.enable(target_thread: Thread.current, &first)
    ensure
      ready << :finished
    end
    begin
      expect(Timeout.timeout(10) { ready.pop }).to eq(:paused)
      other = second.call
    ensure
      resume << :continue
      worker.join
    end
    [worker.value, other]
  end

  def reduction(combiner)
    sum = Kumi::FunctionRegistry.load.function(:sum)
    fn = Kumi::FunctionRegistry::Function.new(**sum.to_h, id: "demo.combine", aliases: ["combine"], options: { tuple_fold_combiner: combiner })
    kernel = { inline: "+= $1", identity: { "integer" => 0 } }
    kernels = %i[ruby javascript].map do |target|
      Kumi::FunctionRegistry::Kernel.new(id: "#{fn.id}:#{target}", fn_id: fn.id, target:, **kernel)
    end
    registry = Kumi::FunctionRegistry.compose(functions: [fn], kernels:)
    root = tree([field(:a, :integer), field(:b, :integer)], total: call(:combine, tuple(ref(:a), ref(:b))))
    lambda do
      state = Kumi::Analyzer.analyze!(root, registry:, targets: []).state
      state[:df_module].fetch_function(:total).entry_block.instructions.filter_map { |i| i.attributes[:fn] }
    end
  end

  def imported(name)
    array = ->(name) { field(name, :array, field(:item, :integer)) }
    source = tree([array.call(:items)], subtotal: call(:sum, ref(:items, :item)))
    root = importing(source, :subtotal, array.call(name), from: :items, as: :total)
    lambda do
      state = Kumi::Analyzer.analyze!(root, targets: []).state
      state[:df_module].fetch_function(:total).entry_block.instructions.map(&:rows)
    end
  end

  it "uses each compilation's own tuple combiner" do
    a = reduction("core.add")
    b = reduction("core.sub")
    controls = [a.call, b.call]
    expect(controls).to eq([[:"core.add"], [:"core.sub"]])
    expect(interleave(Kumi::IR::DF::Passes::TupleFoldCanonicalization, a, b)).to eq(controls)
    expect(a.call).to eq(controls.first)
  end

  it "uses each caller's input plans when remapping imported arrays" do
    a = imported(:prices)
    b = imported(:weights)
    controls = [a.call, b.call]
    expect(controls).to match([include(Kumi::RowSet.input(:prices)), include(Kumi::RowSet.input(:weights))])
    expect(interleave(Kumi::IR::DF::Passes::ImportInlining, a, b)).to eq(controls)
  end

  it "keeps a concurrent diagnostic local and supports reuse after failure" do
    a = reduction("core.add")
    invalid = tree([], result: call(:unknown_operation, lit(1)))
    failure = lambda do
      expect { Kumi::Analyzer.analyze!(invalid) }.to raise_error(/unknown_operation/)
    end
    expect(interleave(Kumi::IR::DF::Passes::TupleFoldCanonicalization, a, failure).first).to eq(a.call)
  end
end
