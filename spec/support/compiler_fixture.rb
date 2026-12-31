# frozen_string_literal: true

module CompilerFixture
  S = Kumi::Syntax
  R = Kumi::FunctionRegistry

  def at(line = 1) = S::Location.new(file: "fixture.kumi", line:, column: 4)
  def field(name, type, *children) = S::InputDeclaration.new(name, nil, type, children, nil, loc: at)
  def ref(*path) = S::InputElementReference.new(path, loc: at)
  def lit(value) = S::Literal.new(value, loc: at)
  def tuple(*args) = S::ArrayExpression.new(args, loc: at)
  def call(name, *args, **options) = S::CallExpression.new(name, args, options, loc: at(7))

  def tree(inputs, imports: [], **values)
    decls = values.map { |name, expr| S::ValueDeclaration.new(name, expr, loc: at) }
    S::Root.new(inputs, decls, [], imports, loc: at)
  end

  def registry_for(*rows)
    functions = R::Loader.load_functions(R::DEFAULT_FUNCTIONS_DIR, R::Function)
    kernels = R::Loader.load_kernels(R::DEFAULT_KERNELS_DIR, R::Kernel)
    rows.each do |fn, targets|
      functions[fn.id] = fn
      targets.each do |target, attrs|
        kernels[[fn.id, target]] = R::Kernel.new(id: "#{fn.id}:#{target}", fn_id: fn.id, target:, **attrs)
      end
    end
    R::Instance.new(functions, kernels)
  end

  def importing(source, name, input, from:, as:)
    mod = Module.new
    mod.define_singleton_method(:__kumi_syntax_tree__) { source }
    decl = S::ImportDeclaration.new([name], mod, loc: at(3))
    expr = S::ImportCall.new(name, { from => ref(input.name) }, loc: at(5))
    tree([input], imports: [decl], as => expr)
  end

  def operation(id = "demo.positive", name: id.split(".").last, constraint: "integer", result: "boolean", **attrs)
    R::Function.new(id:, aliases: [name], kind: :elementwise, options: {},
                    params: [{ "name" => "x", "dtype" => constraint }],
                    dtype: { "rule" => "scalar", "kind" => result }, **attrs)
  end

  def target_kernel(fn_id, target, **attrs)
    R::Kernel.new(id: "#{fn_id}:#{target}", fn_id:, target:, **attrs)
  end

  def both(inline) = { ruby: { inline: }, javascript: { inline: } }

  def evaluate_both(root, registry, input)
    state = Kumi::Analyzer.analyze!(root, registry:).state
    run_sources(root, state, input)
  end

  def run_sources(root, state, input)
    ruby = state.dig(:ruby_codegen_files, "codegen.rb")
    js = state.dig(:javascript_codegen_files, "codegen.mjs")
    payload = JSON.generate(input)
    ruby += "\nputs JSON.generate(Kumi::Compiled::#{root.digest}.evaluate(JSON.parse(STDIN.read)))"
    js += "\nconsole.log(JSON.stringify(evaluate(#{payload})))"
    [[RbConfig.ruby, "-Ilib", "-rkumi", "-rjson", "-e", ruby], ["node", "--input-type=module", "-e", js]].map do |cmd|
      out, err, status = Open3.capture3(*cmd, stdin_data: payload)
      raise err unless status.success?

      JSON.parse(out)
    end
  end
end
