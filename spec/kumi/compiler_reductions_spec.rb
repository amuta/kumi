# frozen_string_literal: true

RSpec.describe "external reduction kernels" do
  include CompilerFixture

  def difference(name)
    operation("demo.#{name}", kind: :reduce, params: [{ "name" => "source_value" }],
                              dtype: { "rule" => "element_of", "param" => "source_value" },
                              reduction_strategy: :first_element, options: { tuple_fold_combiner: "core.sub" })
  end

  def library(mixed)
    kernels = [
      target_kernel("agg.sum", :tape, inline: "add", identity: { "integer" => 0 }),
      target_kernel("agg.min", :tape, inline: "min"),
      target_kernel("demo.diff", :tape, inline: "subtract"),
      target_kernel("demo.diff_helper", :tape, impl: "subtract"),
      target_kernel("core.sub", :tape, inline: "subtract")
    ]
    if mixed
      kernels << target_kernel("demo.diff_helper", :ruby, impl: "(a, b)\n  a - b")
      kernels << target_kernel("demo.diff_helper", :javascript, impl: "(a, b) { return a - b; }")
      %i[ruby javascript].each { |target| kernels << target_kernel("demo.diff", target, inline: "-= $1") }
    end
    Kumi::FunctionRegistry.compose(functions: [difference(:diff), difference(:diff_helper)], kernels:, builtin_kernels: mixed)
  end

  let(:root) do
    rows = field(:rows, :array, field(:row, :hash, field(:xs, :array, field(:x, :integer))))
    xs = ref(:rows, :row, :xs, :x)
    triple = tuple(ref(:a), ref(:b), ref(:extra))
    helper = call(:diff_helper, xs)
    tree([rows, field(:a, :integer), field(:b, :integer), field(:extra, :integer)],
         sum: call(:sum, xs), min: call(:min, xs), diff: call(:diff, xs), helper:,
         nested: call(:diff, helper), ordered: call(:diff_helper, triple))
  end

  let(:examples) { [[], [[], []], [[], [8], [], [8, 3], [8, 3, 1], [8, 3]]] }

  def expected(rows)
    differences = rows.map { |xs| xs.reduce(:-) }
    { "sum" => rows.map(&:sum), "min" => rows.map(&:min), "diff" => differences,
      "helper" => differences, "nested" => differences.compact.reduce(:-), "ordered" => 4 }
  end

  [false, true].each do |mixed|
    it "executes both seed strategies #{mixed ? 'alongside Ruby and JS' : 'without portable kernels'}" do
      backend = Kumi::Compiler::Backend.new(id: :tape, entrypoints: :joint,
                                            supports: ->(use) { CompilerFixture::TapeEmitter::OPS.include?(use.opcode) }) { CompilerFixture::TapeEmitter.new }
      compiler = Kumi::Compiler.new(registry: library(mixed), backends: [backend])
      state = compiler.compile(root, targets: mixed ? %i[tape ruby javascript] : [:tape]).state
      tape = JSON.parse(state.fetch(:generated_files).fetch(:tape).fetch("program.json"))
      examples.each do |rows|
        input = { "rows" => rows.map { |xs| { "xs" => xs } }, "a" => 8, "b" => 3, "extra" => 1 }
        expect(CompilerFixture::TapeEmitter.execute(tape, input)).to eq(expected(rows))
        expect(run_sources(root, state, input)).to eq([expected(rows)] * 2) if mixed
      end
    end
  end
end
