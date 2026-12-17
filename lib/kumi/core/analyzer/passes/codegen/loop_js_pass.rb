# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          class LoopJsPass < PassBase
            reads :loop_module, :registry, :schema_digest, :input_metadata
            writes :javascript_codegen_files

            def run(_errors)
              loop_module = get_state(:loop_module, required: true)
              registry = get_state(:registry, required: true)
              schema_digest = get_state(:schema_digest)
              streaming = schema.hints.dig(:codegen, :streaming) == true
              input_contract = Kumi::Core::Input::Validator.contract(get_state(:input_metadata, required: true))

              emitter = Codegen::Loop::Js::Emitter.new(registry)
              src = emitter.emit(loop_module, schema_digest: schema_digest, streaming: streaming, input_contract:)

              state.with(:javascript_codegen_files, { "codegen.mjs" => src })
            end
          end
        end
      end
    end
  end
end
