# frozen_string_literal: true

require "json"
require "open3"
require "tmpdir"

module Kumi
  module Dev
    module Conformance
      # Executes one compiled artifact through both public target boundaries.
      class TargetRuntime
        def initialize(result:, ruby_module:, javascript_path:)
          @result = result
          @ruby_module = ruby_module
          @javascript_path = javascript_path
        end

        def ruby(input, validate:)
          Kumi.const_get(:Schema) # Loads CompiledSchemaWrapper through schema.rb.
          names = @result.state.fetch(:output_schema).filter_map { |name, spec| name if spec[:kind] == :value }
          wrapper = Kumi::CompiledSchemaWrapper.new(
            @ruby_module, input, input_metadata: @result.state.fetch(:input_metadata), value_names: names, validate:
          )
          ValueCodec.normalize(wrapper.to_h)
        rescue Kumi::InputValidationError => e
          { "$error" => e.class.name, "violations" => ValueCodec.normalize(e.violations.map(&:to_h)) }
        rescue StandardError => e
          { "$error" => e.class.name, "message" => e.message }
        end

        def javascript(input, validate:)
          Dir.mktmpdir("kumi-conformance-js") do |dir|
            runner_path = File.join(dir, "runner.mjs")
            File.write(runner_path, javascript_runner(input, validate:))
            output, error, status = Open3.capture3("node", runner_path)
            raise "Node failed: #{error}" unless status.success?

            JSON.parse(output)
          end
        end

        def self.load_ruby_module(path)
          source = File.read(path)
          module_name = source.match(/module (Kumi::Compiled::\S+)/)&.captures&.first
          raise "generated Ruby artifact has no compiled module" unless module_name

          eval(source, TOPLEVEL_BINDING, path) unless Object.const_defined?(module_name) # rubocop:disable Security/Eval
          Object.const_get(module_name)
        end

        private

        def javascript_runner(input, validate:)
          <<~JS
            import * as schema from #{@javascript_path.inspect};
            const input = #{JSON.generate(input)};
            const encode = (value) => {
              if (typeof value === "number" && Number.isNaN(value)) return {"$float": "NaN"};
              if (value === Infinity) return {"$float": "Infinity"};
              if (value === -Infinity) return {"$float": "-Infinity"};
              if (Array.isArray(value)) return value.map(encode);
              if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
              return value;
            };
            let output;
            try {
              output = encode(schema.evaluate(input, {validate: #{validate ? 'true' : 'false'}}));
            } catch (error) {
              output = error.violations
                ? {"$error": error.name, "violations": encode(error.violations)}
                : {"$error": error.name, "message": error.message};
            }
            process.stdout.write(JSON.stringify({output, violations: encode(schema.validate(input))}));
          JS
        end
      end
    end
  end
end
