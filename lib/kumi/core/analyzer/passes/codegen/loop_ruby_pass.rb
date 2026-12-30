# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          class LoopRubyPass < EmitPass
            writes :ruby_codegen_files

            def run(errors)
              emitted = super
              emitted.with(:ruby_codegen_files, emitted[:generated_files].fetch(:ruby))
            end
          end
        end
      end
    end
  end
end
