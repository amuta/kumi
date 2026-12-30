# frozen_string_literal: true

module Kumi
  module FunctionRegistry
    class Composition
      def initialize(builtin_kernels:)
        @functions = Loader.load_functions(DEFAULT_FUNCTIONS_DIR, Function)
        @kernels = builtin_kernels ? Loader.load_kernels(DEFAULT_KERNELS_DIR, Kernel) : {}
        @reserved = @functions.keys + @functions.values.flat_map(&:aliases) + ["core.select"]
        @pairs = @kernels.keys.to_set { |fn, target| [canonical(fn), target] }
        @ids = @kernels.values.to_set(&:id)
      end

      def build(functions, kernels)
        functions = functions.sort_by { |fn| fn.is_a?(Function) ? fn.id.to_s : "" }
        functions.each { |function| add_function(function) }
        # Resolve references after all providers have registered their names.
        check_references(functions)
        kernels.each { |kernel| add_kernel(kernel) }
        Instance.new(owned(@functions), owned(@kernels)).freeze
      end

      private

      def canonical(name)
        name == "core.select" ? SELECT_ID : name
      end

      def add_function(function)
        raise ArgumentError, "expected a Function record" unless function.is_a?(Function) && function.id.is_a?(String) && !function.id.empty?

        id = function.id
        raise ArgumentError, "duplicate or reserved function #{id}" if @reserved.include?(id) || @functions.key?(id)

        @functions[id] = function
      end

      def check_references(functions)
        functions.each { |function| check_function(function) }
      end

      def check_function(function)
        check_signature(function)
        check_aliases(function)
        check_expansion(function.expand) if function.expand
        combiner = (function.options || {}).transform_keys(&:to_sym)[:tuple_fold_combiner]
        return unless combiner

        op = @functions[combiner.to_s]
        raise ArgumentError, "invalid tuple combiner #{combiner}" unless op&.elementwise? && op.params.size == 2
      rescue KeyError, NoMethodError, Core::Errors::CompilerBug => e
        raise ArgumentError, "invalid definition #{function.id}: #{e.message}"
      end

      def check_signature(function)
        raise ArgumentError, "invalid function kind for #{function.id}" unless %i[elementwise reduce].include?(function.kind)

        params = function.params
        raise ArgumentError, "invalid parameters for #{function.id}" unless params.is_a?(Array) && params.all?(Hash)

        names = function.param_names
        raise ArgumentError, "duplicate parameters for #{function.id}" unless names.uniq == names

        function.dtype_rule.call(names.to_h { |name| [name, Core::Types.scalar(:integer)] })
      end

      def check_aliases(function)
        aliases = function.aliases
        raise ArgumentError, "invalid aliases for #{function.id}" unless aliases.is_a?(Array) && aliases.all?(String)

        aliases.each do |name|
          raise ArgumentError, "reserved alias #{name}" if @reserved.include?(name) || (@functions.key?(name) && name != function.id)
        end
      end

      def check_expansion(part)
        return unless part.is_a?(Hash) && part.key?("fn")

        name = part.fetch("fn").to_s
        args = part.fetch("args", [])
        candidates = definitions_for(name)
        unless candidates.any? { |fn| !fn.expand && fn.params.size == args.size }
          raise ArgumentError, "invalid expansion reference #{name}/#{args.size}"
        end

        args.each { |arg| check_expansion(arg) }
      end

      def definitions_for(name)
        @functions.values.select { |fn| fn.id == name || Array(fn.aliases).include?(name) }
      end

      def check_kernel(kernel)
        return if kernel.is_a?(Kernel) && kernel.id.is_a?(String) && !kernel.id.empty? && kernel.target.is_a?(Symbol)

        raise ArgumentError, "invalid Kernel record"
      end

      def add_kernel(kernel)
        check_kernel(kernel)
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
