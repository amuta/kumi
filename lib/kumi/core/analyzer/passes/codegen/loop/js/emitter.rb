# frozen_string_literal: true

require_relative "../kernel_template"

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          module Loop
            module Js
              # Serializes LoopIR into JavaScript. Every opcode maps to a fixed
              # syntax shape; all semantic decisions were made by Loop::Lower.
              class Emitter
                def emit(program)
                  @program = program
                  streaming = program.streaming
                  input_contract = program.input_contract
                  reset!
                  emit_validation_runtime(input_contract)

                  @decimal_used = program.functions.any? do |fn|
                    fn.blocks.any? { |block| block.instructions.any? { |instr| decimal_dtype?(instr.dtype) } }
                  end
                  # Validation covers every declared input, including fields
                  # that were optimized out of the executable.
                  emit_decimal_runtime if @decimal_used || decimal_domain?(input_contract)

                  program.functions.each do |fn|
                    emit_function(fn)
                    emit_streaming_function(fn) if streaming
                  end

                  emit_helpers
                  Kumi::Compiler::GeneratedFiles.new("codegen.mjs" => to_s)
                end

                private

                # Decides, per streaming function, which arrays and records can be
                # materialized into caller-owned or module-persistent buffers
                # instead of fresh allocations.
                #
                # - managed arrays: the returned array plus any array built solely to
                #   be pushed into a managed array. They are written by cursor and
                #   truncated, so the previous call's storage is reused.
                # - managed objects: records built solely to be pushed into a managed
                #   array. The previous call's element at the same slot is mutated
                #   instead of allocating a new object.
                # - persisted scratch: intermediate arrays that are only written by
                #   push and read by index, hoisted to module scope. Reads are always
                #   bounded by the current call's loops, so stale tails are inert.
                class StreamPlan
                  attr_reader :target_reg, :managed_arrays, :managed_objects, :persisted_scratch

                  def initialize(fn)
                    @fn = fn
                    instrs = fn.entry_block.instructions

                    producer_idx = {}
                    producer = {}
                    use_count = Hash.new(0)
                    pushes = [] # [instruction index, parent reg, child reg]
                    excluded = {}
                    init_depth = {}
                    pushed_somewhere = {}
                    depth = 0

                    instrs.each_with_index do |instr, idx|
                      if instr.result
                        producer[instr.result] = instr
                        producer_idx[instr.result] = idx
                      end
                      instr.inputs.each { |r| use_count[r] += 1 }
                      case instr.opcode
                      when :array_push
                        pushes << [idx, instr.inputs[0], instr.inputs[1]]
                        pushed_somewhere[instr.inputs[1]] = true
                      when :loop_start
                        excluded[instr.inputs.first] = true
                        depth += 1
                      when :loop_end then depth -= 1
                      when :array_len then excluded[instr.inputs.first] = true
                      when :shift_read then excluded[instr.inputs[0]] = true
                      when :array_init then init_depth[instr.result] = depth
                      end
                    end

                    @target_reg = direct_return_array_reg(fn)
                    @managed_arrays = {} # reg => parent reg (nil for reuse roots)
                    @managed_objects = {} # reg => parent reg
                    @persisted_scratch = {}

                    # Persistence is only safe for arrays created once per call whose
                    # identity never escapes into another array.
                    instrs.each do |instr|
                      next unless instr.opcode == :array_init
                      next if instr.result == @target_reg
                      next if excluded[instr.result] || pushed_somewhere[instr.result]
                      next unless init_depth[instr.result].zero?

                      @persisted_scratch[instr.result] = true
                    end

                    roots = {}
                    roots[@target_reg] = true if @target_reg
                    @persisted_scratch.each_key { |r| roots[r] = true }
                    return if roots.empty?

                    @managed_arrays[@target_reg] = nil if @target_reg
                    reusable = roots.dup
                    loop do
                      changed = false
                      pushes.each do |push_idx, parent, child|
                        next unless reusable.key?(parent)
                        next if reusable.key?(child) || @managed_objects.key?(child)

                        prod = producer[child]
                        next unless prod

                        case prod.opcode
                        when :array_init
                          next if excluded[child]

                          pushes_into = pushes.count { |_, p, _| p == child }
                          pushed = pushes.count { |_, _, c| c == child }
                          next unless pushed == 1 && use_count[child] == pushes_into + 1

                          @managed_arrays[child] = parent
                          reusable[child] = true
                          changed = true
                        when :make_object
                          next unless use_count[child] == 1 && producer_idx[child] + 1 == push_idx
                          next if Array(prod.attributes[:keys]).empty?

                          @managed_objects[child] = parent
                          changed = true
                        end
                      end
                      break unless changed
                    end
                  end

                  def cursor?(reg)
                    @managed_arrays.key?(reg) || @persisted_scratch.key?(reg)
                  end

                  private

                  def direct_return_array_reg(fn)
                    direct = fn.entry_block.instructions.any? do |instr|
                      instr.opcode == :array_init && instr.result == fn.return_reg
                    end
                    direct ? fn.return_reg : nil
                  end
                end

                def reset!
                  @out = []
                  @indent = 0
                  @helper_kernels = []
                  @helper_names = HelperNames.new
                end

                def to_s = @out.join

                def emit_function(fn)
                  method_name = fn.joint_evaluator? ? "evaluate" : "_#{fn.name}"
                  signature = method_name == "evaluate" ? "input, { validate = false } = {}" : "input"
                  write "export function #{method_name}(#{signature}) {"
                  indented do
                    if method_name == "evaluate"
                      validation_guard = "if (validate) { const violations = __kumiValidate(input); " \
                                         "if (violations.length) throw new KumiInputError(violations); }"
                      write validation_guard
                    end
                    emit_instructions(fn)
                    returned = @decimal_used ? "__kumiSerialize(#{reg(fn.return_reg)})" : reg(fn.return_reg)
                    write "return #{returned};"
                  end
                  write "}\n"
                end

                def emit_streaming_function(fn)
                  plan = StreamPlan.new(fn)

                  plan.persisted_scratch.each_key do |scratch|
                    write "const #{scratch_name(fn, scratch)} = [];"
                  end

                  write "export function _#{fn.name}_stream(input, target = {}) {"
                  indented do
                    write "let __streamTarget = target[\"#{fn.name}\"] ?? (target[\"#{fn.name}\"] = []);" if plan.target_reg

                    emit_instructions(fn, plan: plan)

                    if plan.target_reg
                      target_var = reg(plan.target_reg)
                      cursor = cursor_name(plan.target_reg)
                      write "#{target_var}.length = #{cursor};"
                    end
                    result = reg(fn.return_reg)
                    result = "__kumiSerialize(#{result}, true)" if @decimal_used
                    write %(target["#{fn.name}"] = #{result};)
                    write %(return target["#{fn.name}"];)
                  end
                  write "}\n"
                end

                def emit_instructions(fn, plan: nil)
                  @loop_depth = 0
                  fn.entry_block.instructions.each do |instr|
                    emit_instruction(instr, fn: fn, plan: plan)
                  end
                end

                def emit_instruction(instr, fn: nil, plan: nil)
                  case instr.opcode
                  when :constant
                    write "let #{reg(instr.result)} = #{format_literal(instr.attributes[:value])};"
                  when :load_input
                    key = instr.attributes[:key]
                    expr = "input[\"#{key}\"]"
                    expr = "__kumiDecimal(#{expr})" if decimal_dtype?(instr.dtype)
                    write "let #{reg(instr.result)} = #{expr};"
                  when :load_field
                    field = instr.attributes[:field]
                    expr = "#{reg(instr.inputs.first)}[\"#{field}\"]"
                    expr = "__kumiDecimal(#{expr})" if decimal_dtype?(instr.dtype)
                    write "let #{reg(instr.result)} = #{expr};"
                  when :kernel_call
                    args = instr.inputs.map { reg(_1) }
                    write "let #{reg(instr.result)} = #{kernel_expr(instr.attributes[:fn], args, instr: instr)};"
                  when :select
                    cond, on_true, on_false = instr.inputs.map { reg(_1) }
                    result = reg(instr.result)
                    write "let #{result} = #{cond} ? #{on_true} : #{on_false};"
                    write "if (#{result} !== null) #{result} = __kumiDecimal(#{result});" if decimal_dtype?(instr.dtype)
                  when :make_object
                    emit_make_object(instr, plan)
                  when :ref
                    write "let #{reg(instr.result)} = #{reg(instr.inputs.first)};"
                  when :loop_start
                    source = reg(instr.inputs.first)
                    elem = reg(instr.result)
                    idx = reg(instr.attributes[:index])
                    write "for (let #{idx} = 0; #{idx} < #{source}.length; #{idx}++) {"
                    @indent += 1
                    @loop_depth += 1
                    write "let #{elem} = #{source}[#{idx}];"
                  when :guard_start
                    write "if (#{reg(instr.inputs.first)}) {"
                    @indent += 1
                  when :loop_end, :guard_end
                    @indent -= 1
                    @loop_depth -= 1 if instr.opcode == :loop_end
                    write "}"
                  when :array_init
                    emit_array_init(instr, fn, plan)
                  when :array_push
                    emit_array_push(instr, plan)
                  when :array_len
                    write "let #{reg(instr.result)} = #{reg(instr.inputs.first)}.length;"
                  when :index_read
                    write "let #{reg(instr.result)} = #{reg(instr.inputs[0])}[#{reg(instr.inputs[1])}];"
                  when :shift_read
                    emit_shift_read(instr)
                  when :shift_in_bounds
                    index, length = instr.inputs.map { reg(_1) }
                    out = reg(instr.result)
                    offset = instr.attributes[:offset]
                    write "let #{out}_j = #{index} - (#{offset});"
                    write "let #{out} = #{out}_j >= 0 && #{out}_j < #{length};"
                  when :table_init
                    write "const #{reg(instr.result)} = new Map();"
                  when :table_read, :table_write
                    table, *keys, value = instr.inputs.map { reg(_1) }
                    # Only nested position tuples use a compound key. Scalar
                    # group keys use Map directly, preserving first-seen order.
                    key = keys.one? ? keys.first : "JSON.stringify([#{keys.join(', ')}])"
                    if instr.opcode == :table_read
                      write "let #{reg(instr.result)} = #{table}.has(#{key}) ? #{table}.get(#{key}) : #{value};"
                    else
                      write "#{table}.set(#{key}, #{value});"
                    end
                  when :table_keys
                    write "const #{reg(instr.result)} = Array.from(#{reg(instr.inputs.first)}.keys());"
                  when :acc_init
                    init = instr.attributes[:nil_init] ? "null" : format_literal(instr.attributes[:init])
                    init = "__kumiDecimal(#{init})" if decimal_dtype?(instr.dtype) && !instr.attributes[:nil_init]
                    write "let #{reg(instr.result)} = #{init};"
                  when :acc_step
                    emit_acc_step(instr)
                  when :acc_load
                    write "let #{reg(instr.result)} = #{reg(instr.inputs.first)};"
                  else
                    raise Kumi::Core::Errors::UnsupportedFeature, "JS loop codegen does not support opcode #{instr.opcode.inspect}"
                  end
                end

                def emit_array_init(instr, fn, plan)
                  out = reg(instr.result)
                  if plan.nil? || !plan.cursor?(instr.result)
                    write "let #{out} = [];"
                    return
                  end

                  if instr.result == plan.target_reg
                    write "let #{out} = __streamTarget;"
                  elsif (parent = plan.managed_arrays[instr.result])
                    write "let #{out} = #{reg(parent)}[#{cursor_name(parent)}];"
                    write "#{out} ??= [];"
                  else
                    write "let #{out} = #{scratch_name(fn, instr.result)};"
                  end
                  write "let #{cursor_name(instr.result)} = 0;"
                end

                def emit_array_push(instr, plan)
                  parent, child = instr.inputs
                  unless plan&.cursor?(parent)
                    write "#{reg(parent)}.push(#{reg(child)});"
                    return
                  end

                  write "#{reg(child)}.length = #{cursor_name(child)};" if plan.managed_arrays.key?(child)
                  write "#{reg(parent)}[#{cursor_name(parent)}++] = #{reg(child)};"
                end

                def emit_make_object(instr, plan)
                  keys = Array(instr.attributes[:keys])
                  values = instr.inputs.map { reg(_1) }
                  parent = plan&.managed_objects&.[](instr.result)
                  unless parent
                    write "let #{reg(instr.result)} = #{format_object(keys, values, joint: instr.metadata[:joint_root])};"
                    return
                  end

                  out = reg(instr.result)
                  write "let #{out} = #{reg(parent)}[#{cursor_name(parent)}];"
                  if tuple_keys?(keys)
                    write "#{out} ??= new Array(#{keys.size});"
                    write "#{out}.length = #{keys.size};"
                    values.each_with_index { |v, i| write "#{out}[#{i}] = #{v};" }
                  else
                    write "#{out} ??= {};"
                    keys.zip(values).each { |k, v| write "#{out}[\"#{k}\"] = #{v};" }
                  end
                end

                def cursor_name(sym)
                  "__c#{reg(sym)}"
                end

                def scratch_name(fn, sym)
                  "__s_#{fn.name}_#{reg(sym)}"
                end

                def emit_shift_read(instr)
                  array, index, length = instr.inputs.map { reg(_1) }
                  out = reg(instr.result)
                  offset = instr.attributes[:offset]

                  case instr.attributes[:policy]
                  when :wrap
                    write "let #{out} = #{array}[(((#{index} - (#{offset})) % #{length}) + #{length}) % #{length}];"
                  when :clamp
                    write "let #{out} = #{array}[Math.min(Math.max(#{index} - (#{offset}), 0), #{length} - 1)];"
                  else
                    raise Kumi::Core::Errors::UnsupportedFeature,
                          "JS loop codegen does not support shift policy #{instr.attributes[:policy].inspect}"
                  end
                end

                def emit_acc_step(instr)
                  acc = reg(instr.inputs[0])
                  value = reg(instr.inputs[1])
                  binding = @program.binding_for(instr)
                  step = if binding.kind == :inline
                           "#{acc} #{KernelTemplate.render(binding.kernels.first.inline, [acc, value])};"
                         else
                           "#{acc} = #{kernel_expr(binding.use.fn, [acc, value], instr:)};"
                         end
                  return write(step) unless instr.attributes[:nil_init]

                  write "if (#{acc} === null) {"
                  indented { write "#{acc} = #{value};" }
                  write "} else if (#{value} !== null) {"
                  indented { write step }
                  write "}"
                end

                # An inline kernel expands in place; a kernel that only provides
                # an `impl` (a multi-line function body, e.g. Ruby-compatible
                # float formatting) is emitted once as a module-level helper and
                # called by name — mirroring the Ruby emitter so both targets can
                # share the same kernel shape for non-trivial semantics.
                def kernel_expr(fn_id, args, instr:)
                  binding = @program.binding_for(instr)
                  if binding.decimal
                    quoted = fn_id.to_s.inspect
                    return "__kumiDecimalOp(#{quoted}, #{args.join(', ')})"
                  end
                  kernel = binding.kernels.fetch(0)
                  return apply_inline(kernel.inline, args) if binding.kind == :inline

                  unless kernel.impl && !kernel.impl.strip.empty?
                    raise Kumi::Core::Errors::UnsupportedFeature,
                          "no JS inline or impl kernel for #{fn_id.inspect}"
                  end

                  @helper_kernels << kernel
                  # JS numbers alone cannot tell integer zero from a signed float result.
                  args = [*args, dtype_kind(instr.dtype) == :integer] if fn_id.to_s == "core.mod"
                  "#{kernel_method_name(kernel.fn_id)}(#{args.join(', ')})"
                end

                def apply_inline(template, args)
                  KernelTemplate.render(template, args).sub(/^=\s*/, "")
                end

                # Emit each used impl-only kernel once as a module-level function.
                # A JS impl is a complete signature+body, e.g. "(value) { ... }",
                # so the helper is `function __fn_id(value) { ... }`.
                def emit_helpers
                  @helper_kernels.uniq(&:id).each do |kernel|
                    next unless kernel.impl && !kernel.impl.strip.empty?

                    write "function #{kernel_method_name(kernel.fn_id)}#{kernel.impl.strip}"
                  end
                end

                def kernel_method_name(fn_id)
                  @helper_names.fetch(fn_id)
                end

                def write(line)
                  @out << ("  " * @indent) << line << "\n"
                end

                def indented
                  @indent += 1
                  yield
                  @indent -= 1
                end

                def reg(sym)
                  return "null" unless sym

                  name = sym.to_s
                  return "t#{name[1..]}" if name.start_with?("v") && name[1..].to_i.to_s == name[1..]

                  name
                end

                def format_literal(value)
                  case value
                  when nil then "null"
                  when BigDecimal then "__kumiDecimal(#{value.to_s.inspect})"
                  when Symbol then value.to_s.inspect
                  else value.inspect
                  end
                end

                def dtype_kind(dtype) = dtype.respond_to?(:kind) ? dtype.kind : dtype

                def decimal_dtype?(dtype) = dtype_kind(dtype) == :decimal

                def emit_decimal_runtime
                  decimal_runtime_source.each_line { |line| write(line.chomp) }
                end

                def emit_validation_runtime(contract)
                  write "const __kumiInputContract = #{JSON.generate(contract)};"
                  validation_runtime_source.each_line { |line| write(line.chomp) }
                end

                def decimal_domain?(contract)
                  return false unless contract.is_a?(Hash)
                  return true if contract["kind"] == "decimal" && contract["domain"]

                  contract.each_value.any? { |child| decimal_domain?(child) }
                end

                def validation_runtime_source
                  <<~'JS'
                    export class KumiInputError extends Error {
                      constructor(violations) {
                        super(violations.map((v) => v.message).join("\n"));
                        this.name = "KumiInputError";
                        this.violations = violations;
                      }
                    }
                    const __kumiMissing = Symbol("missing");
                    const __kumiDecimalPattern = /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/;
                    function __kumiPath(path) {
                      return path.map((part, index) => typeof part === "number" ? `[${part}]` : `${index ? "." : ""}${part}`).join("");
                    }
                    function __kumiActual(value) {
                      if (value === __kumiMissing) return "missing";
                      if (value === null) return "null";
                      if (Array["isArray"](value)) return "array";
                      if (typeof value === "number") return Number.isInteger(value) ? "integer" : "float";
                      if (typeof value === "object") return "object";
                      return typeof value;
                    }
                    function __kumiActualValue(value) {
                      if (typeof value === "string" || Array["isArray"](value) || (value && typeof value === "object")) return JSON.stringify(value);
                      return String(value);
                    }
                    function __kumiViolation(path, code, expected, actual, message) {
                      return { path, code, expected: String(expected), actual: String(actual), message };
                    }
                    function __kumiDomainValid(value, domain) {
                      if (!domain) return true;
                      if (domain.type === "enum") return domain.values.some((candidate) => candidate === value);
                      if ((typeof domain.min === "number" || typeof domain.max === "number") && !Number.isFinite(value)) return false;
                      if (domain.min !== null && value < domain.min) return false;
                      return domain.max === null || (domain.exclusive_end ? value < domain.max : value <= domain.max);
                    }
                    function __kumiValidateNode(value, spec, path, out) {
                      const address = __kumiPath(path);
                      if (value === __kumiMissing) {
                        out.push(__kumiViolation(path, "missing", spec.kind, "missing", `input ${address} is required`));
                        return;
                      }
                      if (spec.kind === "array") {
                        if (!Array["isArray"](value)) out.push(__kumiViolation(path, "type", "array", __kumiActual(value), `input ${address} must be array, got ${__kumiActual(value)}`));
                        else {
                          if (spec.element) value.forEach((item, index) => __kumiValidateNode(item, spec.element, path.concat(index), out));
                          if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), JSON.stringify(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
                        }
                        return;
                      }
                      if (spec.kind === "hash" || spec.kind === "object") {
                        if (!value || Array["isArray"](value) || typeof value !== "object") out.push(__kumiViolation(path, "type", "object", __kumiActual(value), `input ${address} must be object, got ${__kumiActual(value)}`));
                        else Object.entries(spec.fields || {}).forEach(([name, child]) => __kumiValidateNode(Object.hasOwn(value, name) ? value[name] : __kumiMissing, child, path.concat(name), out));
                        return;
                      }
                      if (spec.kind === "integer") {
                        if (typeof value !== "number" || !Number.isInteger(value)) out.push(__kumiViolation(path, "type", "integer", __kumiActual(value), `input ${address} must be integer, got ${__kumiActual(value)}`));
                        else if (!Number.isSafeInteger(value)) out.push(__kumiViolation(path, "unsafe_integer", "safe integer", String(value), `input ${address} must be between -9007199254740991 and 9007199254740991`));
                        else if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
                        return;
                      }
                      if (spec.kind === "decimal") {
                        const valid = (typeof value === "string" && __kumiDecimalPattern.test(value)) || (typeof value === "number" && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)));
                        if (!valid) out.push(__kumiViolation(path, typeof value === "string" || typeof value === "number" ? "invalid_decimal" : "type", "decimal", __kumiActual(value), `input ${address} must be a canonical decimal`));
                        else if (spec.domain && !__kumiDecimalDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
                        return;
                      }
                      const matches = spec.kind === "any" || (spec.kind === "null" && value === null) ||
                        (spec.kind === "float" && typeof value === "number" && Number.isFinite(value)) ||
                        (spec.kind === "string" && typeof value === "string") ||
                        (spec.kind === "boolean" && typeof value === "boolean");
                      if (!matches) out.push(__kumiViolation(path, "type", spec.kind, __kumiActual(value), `input ${address} must be ${spec.kind}, got ${__kumiActual(value)}`));
                      else if (!__kumiDomainValid(value, spec.domain)) out.push(__kumiViolation(path, "domain", JSON.stringify(spec.domain), __kumiActualValue(value), `input ${address} is outside domain ${JSON.stringify(spec.domain)}`));
                    }
                    function __kumiValidate(input) {
                      const out = [];
                      if (!input || Array["isArray"](input) || typeof input !== "object") return [__kumiViolation([], "type", "object", __kumiActual(input), "input must be an object")];
                      Object.entries(__kumiInputContract).forEach(([name, spec]) => __kumiValidateNode(Object.hasOwn(input, name) ? input[name] : __kumiMissing, spec, [name], out));
                      return out;
                    }
                    export function validate(input) { return __kumiValidate(input); }
                  JS
                end

                def decimal_runtime_source
                  <<~'JS'
                    export class KumiDecimalError extends TypeError {
                      constructor(message) { super(message); this.name = "KumiDecimalError"; }
                    }
                    function __kumiPow10(n) {
                      if (!Number.isInteger(n) || n < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
                      // Do not retain every intermediate power for high-precision inputs.
                      return 10n ** BigInt(n);
                    }
                    function __kumiParts(value) {
                      if (value instanceof __KumiDecimal) return [value.coefficient, value.scale];
                      if (typeof value === "bigint") return [value, 0];
                      let text;
                      if (typeof value === "number") {
                        if (!Number.isFinite(value)) throw new KumiDecimalError("decimal cannot be converted from a nonfinite float");
                        if (Number.isInteger(value) && !Number.isSafeInteger(value)) throw new KumiDecimalError("unsafe integer cannot be converted to decimal");
                        text = String(value);
                      } else if (typeof value === "string") {
                        text = value;
                      } else {
                        throw new KumiDecimalError(`cannot convert ${value === null ? "null" : typeof value} to decimal`);
                      }
                      const match = text.match(/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
                      if (!match) throw new KumiDecimalError(`invalid decimal ${JSON.stringify(text)}`);
                      const fraction = match[3] || "";
                      const exponent = Number(match[4] || 0);
                      if (!Number.isSafeInteger(exponent)) throw new KumiDecimalError("decimal exponent is out of range");
                      let coefficient = BigInt((match[1] || "") + match[2] + fraction);
                      let scale = fraction.length - exponent;
                      if (scale < 0) { coefficient *= __kumiPow10(-scale); scale = 0; }
                      return [coefficient, scale];
                    }
                    class __KumiDecimal {
                      constructor(coefficient, scale = 0) {
                        coefficient = BigInt(coefficient);
                        while (coefficient !== 0n && scale > 0 && coefficient % 10n === 0n) { coefficient /= 10n; scale--; }
                        this.coefficient = coefficient === 0n ? 0n : coefficient;
                        this.scale = coefficient === 0n ? 0 : scale;
                        Object.freeze(this);
                      }
                      toString() {
                        const negative = this.coefficient < 0n;
                        let digits = (negative ? -this.coefficient : this.coefficient).toString();
                        if (this.scale > 0) {
                          digits = digits.padStart(this.scale + 1, "0");
                          digits = digits.slice(0, -this.scale) + "." + digits.slice(-this.scale);
                        }
                        return (negative ? "-" : "") + digits;
                      }
                    }
                    function __kumiDecimal(value) {
                      if (value instanceof __KumiDecimal) return value;
                      const [coefficient, scale] = __kumiParts(value);
                      return new __KumiDecimal(coefficient, scale);
                    }
                    function __kumiAlign(a, b) {
                      const scale = Math.max(a.scale, b.scale);
                      return [a.coefficient * __kumiPow10(scale - a.scale), b.coefficient * __kumiPow10(scale - b.scale), scale];
                    }
                    function __kumiCompare(left, right) {
                      const [a, b] = __kumiAlign(__kumiDecimal(left), __kumiDecimal(right));
                      return a < b ? -1 : a > b ? 1 : 0;
                    }
                    function __kumiDecimalDomainValid(value, domain) {
                      const decimal = __kumiDecimal(value);
                      if (domain.type === "enum") return domain.values.some((candidate) => __kumiCompare(decimal, candidate) === 0);
                      if (domain.min !== null && __kumiCompare(decimal, domain.min) < 0) return false;
                      if (domain.max === null) return true;
                      const upper = __kumiCompare(decimal, domain.max);
                      return domain.exclusive_end ? upper < 0 : upper <= 0;
                    }
                    const __kumiModes = new Set(["half_even", "half_up", "down", "up", "floor", "ceiling"]);
                    function __kumiRoundQuotient(numerator, denominator, mode) {
                      if (denominator === 0n) throw new KumiDecimalError("decimal division by zero");
                      if (!__kumiModes.has(mode)) throw new KumiDecimalError(`invalid decimal rounding mode ${JSON.stringify(mode)}`);
                      let q = numerator / denominator;
                      const r = numerator % denominator;
                      if (r === 0n || mode === "down") return q;
                      const positive = (numerator < 0n) === (denominator < 0n);
                      const away = positive ? 1n : -1n;
                      if (mode === "up") return q + away;
                      if (mode === "floor") return positive ? q : q - 1n;
                      if (mode === "ceiling") return positive ? q + 1n : q;
                      const ar = r < 0n ? -r : r;
                      const ad = denominator < 0n ? -denominator : denominator;
                      const twice = ar * 2n;
                      if (twice > ad || (twice === ad && (mode === "half_up" || (q < 0n ? -q : q) % 2n === 1n))) q += away;
                      return q;
                    }
                    function __kumiRoundDecimal(value, scale, mode) {
                      if (!Number.isInteger(scale) || scale < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
                      const decimal = __kumiDecimal(value);
                      if (decimal.scale <= scale) return decimal;
                      return new __KumiDecimal(__kumiRoundQuotient(decimal.coefficient, __kumiPow10(decimal.scale - scale), mode), scale);
                    }
                    function __kumiDecimalDiv(value, divisor, scale, mode) {
                      if (!Number.isInteger(scale) || scale < 0) throw new KumiDecimalError("decimal scale must be a nonnegative integer");
                      const a = __kumiDecimal(value), b = __kumiDecimal(divisor);
                      const numerator = a.coefficient * __kumiPow10(b.scale + scale);
                      const denominator = b.coefficient * __kumiPow10(a.scale);
                      return new __KumiDecimal(__kumiRoundQuotient(numerator, denominator, mode), scale);
                    }
                    function __kumiDecimalOp(fn, ...args) {
                      if (fn === "core.to_decimal") return __kumiDecimal(args[0]);
                      if (fn === "core.round_decimal") return __kumiRoundDecimal(args[0], args[1], String(args[2]));
                      if (fn === "core.decimal_div") return __kumiDecimalDiv(args[0], args[1], args[2], String(args[3]));
                      if (["core.eq", "core.neq", "core.gt", "core.gte", "core.lt", "core.lte"].includes(fn)) {
                        if (!(args[0] instanceof __KumiDecimal) && !(args[1] instanceof __KumiDecimal)) {
                          if (fn === "core.eq") return args[0] === args[1];
                          if (fn === "core.neq") return args[0] !== args[1];
                          if (fn === "core.gt") return args[0] > args[1];
                          if (fn === "core.gte") return args[0] >= args[1];
                          if (fn === "core.lt") return args[0] < args[1];
                          return args[0] <= args[1];
                        }
                        const comparison = __kumiCompare(args[0], args[1]);
                        if (fn === "core.eq") return comparison === 0;
                        if (fn === "core.neq") return comparison !== 0;
                        if (fn === "core.gt") return comparison > 0;
                        if (fn === "core.gte") return comparison >= 0;
                        if (fn === "core.lt") return comparison < 0;
                        return comparison <= 0;
                      }
                      if (fn === "core.div") return Number(args[0]) / Number(args[1]);
                      const a = __kumiDecimal(args[0]);
                      if (fn === "core.abs") return new __KumiDecimal(a.coefficient < 0n ? -a.coefficient : a.coefficient, a.scale);
                      if (fn === "core.pow") {
                        const exponent = args[1] instanceof __KumiDecimal ? Number(args[1].toString()) : Number(args[1]);
                        if (!Number.isInteger(exponent) || exponent < 0) throw new KumiDecimalError("decimal power requires a nonnegative integer exponent; use decimal_div for negative powers");
                        return new __KumiDecimal(a.coefficient ** BigInt(exponent), a.scale * exponent);
                      }
                      if (fn === "core.clamp") {
                        const lo = __kumiDecimal(args[1]), hi = __kumiDecimal(args[2]);
                        return __kumiCompare(a, lo) < 0 ? lo : (__kumiCompare(a, hi) > 0 ? hi : a);
                      }
                      const b = __kumiDecimal(args[1]);
                      if (fn === "core.mul:numeric") return new __KumiDecimal(a.coefficient * b.coefficient, a.scale + b.scale);
                      if (fn === "core.max" || fn === "agg.max") return __kumiCompare(a, b) >= 0 ? a : b;
                      if (fn === "core.min" || fn === "agg.min") return __kumiCompare(a, b) <= 0 ? a : b;
                      const [ac, bc, scale] = __kumiAlign(a, b);
                      if (fn === "core.add" || fn === "agg.sum") return new __KumiDecimal(ac + bc, scale);
                      if (fn === "core.sub") return new __KumiDecimal(ac - bc, scale);
                      if (fn === "core.mod") return new __KumiDecimal(((ac % bc) + bc) % bc, scale);
                      throw new KumiDecimalError(`unsupported decimal operation ${fn}`);
                    }
                    function __kumiSerialize(value, reuse = false) {
                      if (value instanceof __KumiDecimal) return value.toString();
                      if (!value || typeof value !== "object") return value;
                      if (!reuse) {
                        if (Array["isArray"](value)) return value.map(item => __kumiSerialize(item));
                        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, __kumiSerialize(v)]));
                      }
                      // Preserve streaming buffers and record identities across calls.
                      for (const key of Object.keys(value)) {
                        const item = value[key];
                        const serialized = __kumiSerialize(item, true);
                        if (serialized !== item) value[key] = serialized;
                      }
                      return value;
                    }
                  JS
                end

                def format_object(keys, values, joint:)
                  return joint ? "{}" : "[]" if keys.empty?

                  if !joint && tuple_keys?(keys)
                    "[#{values.join(', ')}]"
                  else
                    pairs = keys.zip(values).map { |k, v| "\"#{k}\": #{v}" }
                    "{ #{pairs.join(', ')} }"
                  end
                end

                def tuple_keys?(keys)
                  return false if keys.empty?

                  keys = keys.map(&:to_s)
                  return false unless keys.all? { |k| k.match?(/^_\d+$/) }

                  expected = (0...keys.size).map { |i| "_#{i}" }
                  keys == expected
                end
              end
            end
          end
        end
      end
    end
  end
end
