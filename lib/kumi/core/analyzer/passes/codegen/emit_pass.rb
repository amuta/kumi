# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          class EmitPass < PassBase
            reads :bound_programs
            optional_reads :generated_files
            writes :generated_files

            def initialize(schema, state, backends:)
              super(schema, state)
              @backends = backends
            end

            def run(_errors)
              files = (generated_files || {}).dup
              @backends.each do |backend|
                emitter = backend.factory.call
                result = emitter.emit(bound_programs.fetch(backend.id))
                unless result.is_a?(Kumi::Compiler::GeneratedFiles)
                  raise Errors::ConfigurationError, "#{backend.id} emitter must return GeneratedFiles"
                end

                files[backend.id] = result.files
              end
              state.with(:generated_files, files.freeze)
            end
          end
        end
      end
    end
  end
end
