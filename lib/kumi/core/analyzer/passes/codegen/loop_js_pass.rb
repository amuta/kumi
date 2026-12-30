# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          class LoopJsPass < EmitPass
            writes :javascript_codegen_files

            def run(errors)
              emitted = super
              emitted.with(:javascript_codegen_files, emitted[:generated_files].fetch(:javascript))
            end
          end
        end
      end
    end
  end
end
