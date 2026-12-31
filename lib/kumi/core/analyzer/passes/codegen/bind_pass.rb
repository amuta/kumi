# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          class BindPass < PassBase
            reads :loop_module, :registry, :schema_digest, :input_metadata
            writes :bound_programs

            def initialize(schema, state, backends:)
              super(schema, state)
              @backends = backends
            end

            def run(_errors)
              hints = schema.hints[:codegen] || {}
              binder = Kumi::Compiler::Binder.new(
                loop_module, registry, schema_digest:,
                                       input_contract: Input::Validator.contract(input_metadata),
                                       access: hints[:access] == :object ? :object : :hash,
                                       streaming: hints[:streaming] == true
              )
              programs = @backends.to_h { |backend| [backend.id, binder.bind(backend)] }
              state.with(:bound_programs, programs.freeze)
            end
          end
        end
      end
    end
  end
end
