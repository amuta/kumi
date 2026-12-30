# frozen_string_literal: true

module Kumi
  module FunctionRegistry
    class Composition
      def initialize(builtin_kernels:)
        @functions = Loader.load_functions(DEFAULT_FUNCTIONS_DIR, Function)
        @kernels = builtin_kernels ? Loader.load_kernels(DEFAULT_KERNELS_DIR, Kernel) : {}
        @reserved = @functions.keys + @functions.values.flat_map(&:aliases) + ["core.select"]
        @pairs = @kernels.keys.map { |fn, target| [canonical(fn), target] }.to_set
        @ids = @kernels.values.map(&:id).to_set
      end

      def build(functions, kernels)
        functions = functions.sort_by { |fn| fn.is_a?(Function) ? fn.id.to_s : "" }
        functions.each do |fn|
          raise ArgumentError, "expected a Function record" unless fn.is_a?(Function) && fn.id.is_a?(String) && !fn.id.empty?
          raise ArgumentError, "duplicate or reserved function #{fn.id}" if @reserved.include?(fn.id) || @functions.key?(fn.id)

          @functions[fn.id] = fn
        end
        functions.each { |fn| check_function(fn) }
        kernels.each { |kernel| add_kernel(kernel) }
        Instance.new(owned(@functions), owned(@kernels)).freeze
      end

      private

      def canonical(name)
        name == "core.select" ? SELECT_ID : name
      end

      def check_function(fn)
        raise ArgumentError, "invalid function kind for #{fn.id}" unless %i[elementwise reduce].include?(fn.kind)
        raise ArgumentError, "invalid aliases for #{fn.id}" unless fn.aliases.is_a?(Array) && fn.aliases.all?(String)
        raise ArgumentError, "invalid parameters for #{fn.id}" unless fn.params.is_a?(Array) && fn.params.all?(Hash)
        raise ArgumentError, "duplicate parameters for #{fn.id}" unless fn.param_names.uniq == fn.param_names

        fn.aliases.each do |name|
          if @reserved.include?(name) || (@functions.key?(name) && name != fn.id)
            raise ArgumentError, "reserved alias #{name}"
          end
        end
        fn.dtype_rule.call(fn.param_names.to_h { |name| [name, Core::Types.scalar(:integer)] })
        check_expansion(fn.expand) if fn.expand
        combiner = (fn.options || {}).transform_keys(&:to_sym)[:tuple_fold_combiner]
        return unless combiner

        op = @functions[combiner.to_s]
        raise ArgumentError, "invalid tuple combiner #{combiner}" unless op&.elementwise? && op.params.size == 2
      rescue KeyError, NoMethodError, Core::Errors::CompilerBug => e
        raise ArgumentError, "invalid definition #{fn.id}: #{e.message}"
      end

      def check_expansion(part)
        return unless part.is_a?(Hash) && part.key?("fn")

        name = part.fetch("fn").to_s
        args = part.fetch("args", [])
        candidates = @functions.values.select { |fn| fn.id == name || fn.aliases.include?(name) }
        unless candidates.any? { |fn| !fn.expand && fn.params.size == args.size }
          raise ArgumentError, "invalid expansion reference #{name}/#{args.size}"
        end
        args.each { |arg| check_expansion(arg) }
      end

      def add_kernel(kernel)
        unless kernel.is_a?(Kernel) && kernel.id.is_a?(String) && !kernel.id.empty? && kernel.target.is_a?(Symbol)
          raise ArgumentError, "invalid Kernel record"
        end

        fn = canonical(kernel.fn_id)
        pair = [fn, kernel.target]
        raise ArgumentError, "unknown kernel function #{fn}" unless @functions.key?(fn)
        raise ArgumentError, "duplicate kernel id #{kernel.id}" unless @ids.add?(kernel.id)
        raise ArgumentError, "duplicate kernel for #{pair}" unless @pairs.add?(pair)

        @kernels[pair] = kernel
      end

      # Only data crosses this boundary. Rebuild the records without taking
      # ownership of provider strings, nested configuration or memoized state.
      def owned(value)
        case value
        when Function, Kernel then value.class.new(**owned(value.to_h)).freeze
        when Array then value.map { |item| owned(item) }.freeze
        when Hash then value.to_h { |key, item| [owned(key), owned(item)] }.freeze
        when String then value.dup.freeze
        when Symbol, Numeric, true, false, nil then value
        else raise ArgumentError, "unsupported registry data #{value.class}"
        end
      end
    end
  end
end
