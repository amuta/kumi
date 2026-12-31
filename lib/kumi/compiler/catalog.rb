# frozen_string_literal: true

module Kumi
  class Compiler
    class Catalog
      PORTABLE = IR::DF::Validator::DEFAULT_TARGETS
      BUILTINS = [
        PortableBackend.new(id: :ruby, requirements: PORTABLE) { Core::Analyzer::Passes::Codegen::Loop::Ruby::Emitter.new },
        PortableBackend.new(id: :javascript, requirements: PORTABLE) { Core::Analyzer::Passes::Codegen::Loop::Js::Emitter.new }
      ].freeze

      Selection = Struct.new(:backends, :requirements, :unknown, keyword_init: true) do
        # Preserve diagnostic precedence. A malformed schema fails first.
        def check!
          return if unknown.empty?

          raise Core::Errors::ConfigurationError, "unknown code generation target(s): #{unknown.join(', ')}"
        end
      end

      def initialize(extensions)
        raise ArgumentError, "expected Backend descriptors" unless extensions.all?(Backend)

        @backends = (BUILTINS + extensions).freeze
        @ids = @backends.map(&:id).freeze
        raise ArgumentError, "duplicate backend id" unless @ids.uniq == @ids
      end

      def resolve(targets)
        wanted = Array(targets).map(&:to_sym)
        selected = @backends.select { |backend| wanted.include?(backend.id) }
        required = selected.empty? ? PORTABLE : selected.flat_map(&:requirements).uniq
        Selection.new(backends: selected.freeze, requirements: required.freeze, unknown: (wanted - @ids).freeze).freeze
      end
    end
  end
end
