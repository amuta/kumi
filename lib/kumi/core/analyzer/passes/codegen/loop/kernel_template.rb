# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      module Passes
        module Codegen
          module Loop
            module KernelTemplate
              module_function

              def render(template, args)
                template.strip.gsub(/\$(\d+)/) do |token|
                  args.fetch(Regexp.last_match(1).to_i) do
                    raise Errors::UnsupportedFeature, "kernel placeholder #{token} out of range for #{args.size} arguments"
                  end
                end
              end

              def check_helper!(kernel)
                return unless kernel.impl.to_s.strip.empty?

                raise Errors::UnsupportedFeature, "missing #{kernel.target} implementation for #{kernel.fn_id}"
              end
            end

            class HelperNames
              def initialize
                @names = {}
                @owners = { "__core_decimal_div" => "core.decimal_div" }
              end

              def fetch(id)
                @names[id] ||= begin
                  name = "__#{id.to_s.gsub(/[^a-zA-Z0-9_]/, '_')}"
                  name += "_" while @owners.key?(name) && @owners[name] != id
                  @owners[name] = id
                  name
                end
              end
            end
          end
        end
      end
    end
  end
end
