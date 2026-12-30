# frozen_string_literal: true

require_relative "../kernel_template"

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          module Loop
            module Ruby
              # Serializes LoopIR into Ruby. Every opcode maps to a fixed
              # syntax shape; all semantic decisions were made by Loop::Lower.
              class Emitter
                # access: :hash (default) reads inputs via indifferent hash access
                # with key-presence checks; :object reads via method calls
                # (input.x, obj.field) so a kernel can run directly over an object
                # graph (e.g. an ActiveRecord record and its associations).
                def initialize(registry, access: :hash)
                  @registry = registry
                  @access = access
                  @buffer = OutputBuffer.new
                  @helper_kernels = []
                  @helper_names = HelperNames.new
                end

                def emit(loop_module, schema_digest:)
                  @buffer.reset!
                  @helper_kernels.clear
                  @helper_names = HelperNames.new
                  @decimal_used = loop_module.functions.values.any? do |fn|
                    fn.blocks.any? { |block| block.instructions.any? { |instr| decimal_dtype?(instr.dtype) } }
                  end
                  @buffer.emit_header(schema_digest, require_bigdecimal: @decimal_used)

                  loop_module.each_function do |fn|
                    emit_function(fn)
                  end

                  emit_helpers
                  @buffer.emit_footer
                  @buffer.to_s
                end

                private

                def emit_function(fn)
                  method_name = fn.joint_evaluator? ? "evaluate" : "_#{fn.name}"
                  @register_dtypes = fn.entry_block.instructions.each_with_object({}) do |instr, dtypes|
                    dtypes[instr.result] = instr.dtype if instr.result
                  end
                  @buffer.write "def self.#{method_name}(input)"
                  @buffer.indented do
                    fn.entry_block.instructions.each do |instr|
                      emit_instruction(instr)
                    end
                    @buffer.write "return #{reg(fn.return_reg)}"
                  end
                  @buffer.write "end\n"
                end

                def emit_instruction(instr)
                  case instr.opcode
                  when :constant
                    @buffer.write "#{reg(instr.result)} = #{format_literal(instr.attributes[:value])}"
                  when :load_input
                    key = instr.attributes[:key]
                    expr = read_input(key)
                    expr = decimal_coercion(expr) if decimal_dtype?(instr.dtype)
                    @buffer.write "#{reg(instr.result)} = #{expr}"
                  when :load_field
                    field = instr.attributes[:field]
                    obj = reg(instr.inputs.first)
                    expr = read_field(obj, field)
                    expr = decimal_coercion(expr) if decimal_dtype?(instr.dtype)
                    @buffer.write "#{reg(instr.result)} = #{expr}"
                  when :kernel_call
                    args = instr.inputs.map { reg(_1) }
                    @buffer.write "#{reg(instr.result)} = #{kernel_expr(instr.attributes[:fn], args, instr: instr)}"
                  when :select
                    cond, on_true, on_false = instr.inputs.map { reg(_1) }
                    result = reg(instr.result)
                    @buffer.write "#{result} = #{cond} ? #{on_true} : #{on_false}"
                    @buffer.write "#{result} = __kumi_decimal(#{result}) unless #{result}.nil?" if decimal_dtype?(instr.dtype)
                  when :make_object
                    keys = Array(instr.attributes[:keys])
                    values = instr.inputs.map { reg(_1) }
                    @buffer.write "#{reg(instr.result)} = #{format_object(keys, values, joint: instr.metadata[:joint_root])}"
                  when :ref
                    @buffer.write "#{reg(instr.result)} = #{reg(instr.inputs.first)}"
                  when :loop_start
                    source = reg(instr.inputs.first)
                    elem = reg(instr.result)
                    idx = reg(instr.attributes[:index])
                    @buffer.write "#{source}.each_with_index do |#{elem}, #{idx}|"
                    @buffer.indent!
                  when :loop_end
                    @buffer.dedent!
                    @buffer.write "end"
                  when :array_init
                    @buffer.write "#{reg(instr.result)} = []"
                  when :array_push
                    @buffer.write "#{reg(instr.inputs[0])} << #{reg(instr.inputs[1])}"
                  when :array_len
                    @buffer.write "#{reg(instr.result)} = #{reg(instr.inputs.first)}.length"
                  when :index_read
                    @buffer.write "#{reg(instr.result)} = #{reg(instr.inputs[0])}[#{reg(instr.inputs[1])}]"
                  when :shift_read
                    emit_shift_read(instr)
                  when :shift_in_bounds
                    index, length = instr.inputs.map { reg(_1) }
                    out = reg(instr.result)
                    offset = instr.attributes[:offset]
                    @buffer.write "#{out}_j = #{index} - (#{offset})"
                    @buffer.write "#{out} = #{out}_j >= 0 && #{out}_j < #{length}"
                  when :acc_init
                    init = instr.attributes[:nil_init] ? "nil" : format_literal(instr.attributes[:init])
                    init = decimal_coercion(init) if decimal_dtype?(instr.dtype) && !instr.attributes[:nil_init]
                    @buffer.write "#{reg(instr.result)} = #{init}"
                  when :acc_step
                    emit_acc_step(instr)
                  when :acc_load
                    @buffer.write "#{reg(instr.result)} = #{reg(instr.inputs.first)}"
                  else
                    raise Kumi::Core::Errors::UnsupportedFeature, "Ruby loop codegen does not support opcode #{instr.opcode.inspect}"
                  end
                end

                def read_input(key)
                  @access == :object ? "input.#{key}" : "input.key?(\"#{key}\") ? input[\"#{key}\"] : input[:#{key}]"
                end

                def read_field(obj, field)
                  @access == :object ? "#{obj}.#{field}" : "#{obj}.key?(\"#{field}\") ? #{obj}[\"#{field}\"] : #{obj}[:#{field}]"
                end

                def emit_shift_read(instr)
                  array, index, length = instr.inputs.map { reg(_1) }
                  out = reg(instr.result)
                  offset = instr.attributes[:offset]

                  case instr.attributes[:policy]
                  when :wrap
                    @buffer.write "#{out} = #{array}[((#{index} - (#{offset})) % #{length} + #{length}) % #{length}]"
                  when :clamp
                    @buffer.write "#{out} = #{array}[(#{index} - (#{offset})).clamp(0, #{length} - 1)]"
                  else
                    raise Kumi::Core::Errors::UnsupportedFeature,
                          "Ruby loop codegen does not support shift policy #{instr.attributes[:policy].inspect}"
                  end
                end

                def emit_acc_step(instr)
                  acc = reg(instr.inputs[0])
                  value = reg(instr.inputs[1])
                  if @decimal_used && decimal_dtype?(instr.dtype)
                    expression = decimal_kernel_expr(instr.attributes[:fn], [acc, value])
                    if instr.attributes[:nil_init]
                      # Nested min/max reductions may pass an empty group's nil.
                      @buffer.write "#{acc} = (#{acc}.nil? ? #{value} : #{expression}) unless #{value}.nil?"
                    else
                      @buffer.write "#{acc} = #{expression}"
                    end
                    return
                  end
                  kernel = @registry.kernel_for(instr.attributes[:fn], target: :ruby)
                  template = kernel.inline
                  if template.nil? || template.strip.empty?
                    raise Kumi::Core::Errors::UnsupportedFeature, "no Ruby inline template for #{instr.attributes[:fn].inspect}"
                  end

                  @buffer.write "#{acc} ||= #{value}" if instr.attributes[:nil_init]
                  step = KernelTemplate.render(template, [acc, value])
                  @buffer.write "#{acc} #{step}"
                end

                def kernel_expr(fn_id, args, instr: nil)
                  return decimal_kernel_expr(fn_id, args) if @decimal_used && decimal_operation?(fn_id, instr)

                  kernel = @registry.kernel_for(fn_id, target: :ruby)
                  inline = kernel.inline
                  return apply_inline(inline, args) if inline && !inline.strip.empty?

                  KernelTemplate.check_helper!(kernel)
                  @helper_kernels << kernel
                  "#{kernel_method_name(kernel.fn_id)}(#{args.join(', ')})"
                end

                def decimal_operation?(fn_id, instr)
                  id = fn_id.to_s
                  return true if %w[core.to_decimal core.decimal_div core.round_decimal].include?(id)
                  return decimal_inputs?(instr) if %w[core.eq core.neq core.gt core.gte core.lt core.lte core.div core.to_string].include?(id)
                  return false unless instr && decimal_dtype?(instr.dtype)

                  %w[core.abs core.add core.sub core.mul:numeric core.mod core.max core.min core.pow core.clamp].include?(id)
                end

                def decimal_inputs?(instr)
                  instr&.inputs&.any? { |input| decimal_dtype?(@register_dtypes[input]) }
                end

                def decimal_kernel_expr(fn_id, args)
                  id = fn_id.to_s
                  decimal = ->(arg) { decimal_coercion(arg) }
                  case id
                  when "core.to_decimal" then decimal.call(args[0])
                  when "core.to_string" then %(#{args[0]}.zero? ? "0" : #{decimal.call(args[0])}.to_s("F").delete_suffix(".0"))
                  when "core.div" then "#{args[0]}.to_f / #{args[1]}.to_f"
                  when "core.add", "agg.sum" then "#{decimal.call(args[0])} + #{decimal.call(args[1])}"
                  when "core.sub" then "#{decimal.call(args[0])} - #{decimal.call(args[1])}"
                  when "core.mul:numeric" then "#{decimal.call(args[0])} * #{decimal.call(args[1])}"
                  when "core.mod" then "#{decimal.call(args[0])} % #{decimal.call(args[1])}"
                  when "core.abs" then "#{decimal.call(args[0])}.abs"
                  when "core.max", "agg.max" then "[#{decimal.call(args[0])}, #{decimal.call(args[1])}].max"
                  when "core.min", "agg.min" then "[#{decimal.call(args[0])}, #{decimal.call(args[1])}].min"
                  when "core.clamp" then "#{decimal.call(args[0])}.clamp(#{decimal.call(args[1])}, #{decimal.call(args[2])})"
                  when "core.pow"
                    kernel = @registry.kernel_for(fn_id, target: :ruby)
                    @helper_kernels << kernel
                    "#{kernel_method_name(kernel.fn_id)}(#{decimal.call(args[0])}, #{args[1]})"
                  when "core.decimal_div", "core.round_decimal"
                    # The Ruby round kernel delegates to the same exact quotient
                    # helper, even when decimal_div isn't called by the schema.
                    @helper_kernels << @registry.kernel_for("core.decimal_div", target: :ruby) if id == "core.round_decimal"
                    kernel = @registry.kernel_for(fn_id, target: :ruby)
                    @helper_kernels << kernel
                    "#{kernel_method_name(kernel.fn_id)}(#{args.join(', ')})"
                  when "core.eq" then "#{decimal.call(args[0])} == #{decimal.call(args[1])}"
                  when "core.neq" then "#{decimal.call(args[0])} != #{decimal.call(args[1])}"
                  when "core.gt" then "#{decimal.call(args[0])} > #{decimal.call(args[1])}"
                  when "core.gte" then "#{decimal.call(args[0])} >= #{decimal.call(args[1])}"
                  when "core.lt" then "#{decimal.call(args[0])} < #{decimal.call(args[1])}"
                  when "core.lte" then "#{decimal.call(args[0])} <= #{decimal.call(args[1])}"
                  else
                    raise Kumi::Core::Errors::UnsupportedFeature, "unsupported Ruby decimal operation #{fn_id.inspect}"
                  end
                end

                def apply_inline(template, args)
                  KernelTemplate.render(template, args).sub(/^=\s*/, "")
                end

                def emit_helpers
                  helpers = @helper_kernels.uniq { _1.id }
                  return if helpers.empty? && !@decimal_used

                  @buffer.section("private") do
                    if @decimal_used
                      @buffer.write "def self.__kumi_decimal(value)", 1
                      @buffer.write "if (value.is_a?(Integer) || value.is_a?(Float)) && value.finite? && value.abs > 9_007_199_254_740_991", 2
                      @buffer.write 'raise Kumi::DecimalError, "unsafe integer cannot be converted to decimal"', 3
                      @buffer.write "end", 2
                      @buffer.write "decimal = value.is_a?(BigDecimal) ? value : BigDecimal(value.to_s)", 2
                      @buffer.write 'raise Kumi::DecimalError, "decimal must be finite" unless decimal.finite?', 2
                      @buffer.write "decimal", 2
                      @buffer.write "rescue ArgumentError => e", 1
                      @buffer.write "raise Kumi::DecimalError, e.message", 2
                      @buffer.write "end\n", 1
                    end
                    helpers.each do |kernel|
                      next unless kernel.impl && !kernel.impl.strip.empty?

                      fn_name = kernel_method_name(kernel.fn_id)
                      impl_lines = kernel.impl.strip.split("\n", 2)
                      args = impl_lines.first.gsub(/[()]/, "").strip
                      body = impl_lines[1..].join("\n").strip

                      @buffer.write "def self.#{fn_name}(#{args})", 1
                      @buffer.write body, 2
                      @buffer.write "end\n", 1
                    end
                  end
                end

                def kernel_method_name(fn_id)
                  @helper_names.fetch(fn_id)
                end

                def reg(sym)
                  return "nil" unless sym

                  name = sym.to_s
                  return "t#{name[1..]}" if name.start_with?("v") && name[1..].to_i.to_s == name[1..]

                  name
                end

                def format_literal(value)
                  return decimal_coercion(value.to_s.inspect) if value.is_a?(BigDecimal)

                  value.inspect
                end

                def decimal_dtype?(dtype)
                  dtype.respond_to?(:kind) ? dtype.kind == :decimal : dtype == :decimal
                end

                def decimal_coercion(expr)
                  "__kumi_decimal(#{expr})"
                end

                def format_object(keys, values, joint:)
                  return joint ? "{}" : "[]" if keys.empty?

                  if !joint && tuple_keys?(keys)
                    "[#{values.join(', ')}]"
                  else
                    pairs = keys.zip(values).map { |k, v| "\"#{k}\" => #{v}" }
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
