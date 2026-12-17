# frozen_string_literal: true

module Kumi
  module Dev
    # Human-readable, executable semantic corpus for a Kumi profile. Unlike IR
    # goldens, conformance suites pin public behavior: target outputs, input
    # violations, compiler diagnostics, and the stable portion of artifacts.
    module Conformance
      DEFAULT_BASE_DIR = File.expand_path("../../../conformance/portable-v1", __dir__)
      NONE = "<none>"

      module_function

      def verify!(*names, base_dir: DEFAULT_BASE_DIR, io: $stdout)
        Runner.new(base_dir:, io:).verify(names: normalize_names(names))
      end

      def list(base_dir: DEFAULT_BASE_DIR, io: $stdout)
        Runner.new(base_dir:, io:).list
      end

      def normalize_names(names)
        normalized = Array(names).flatten.compact.map(&:to_s).reject(&:empty?)
        normalized.empty? ? nil : normalized
      end

      class Runner
        attr_reader :base_dir, :io

        def initialize(base_dir: DEFAULT_BASE_DIR, io: $stdout)
          @base_dir = File.expand_path(base_dir)
          @io = io
          @suite_verifier = SuiteVerifier.new(base_dir: @base_dir)
        end

        def list
          suite_names.each { io.puts(_1) }
        end

        def verify(names: nil)
          selected = names || suite_names
          success = names.nil? ? OperationInventory.new(base_dir:, suite_names:, io:).verify : true
          selected.each do |name|
            failures = @suite_verifier.verify(name)
            if failures.empty?
              io.puts("✓ #{name}")
            else
              success = false
              io.puts("✗ #{name}")
              failures.each { |failure| io.puts("  - #{failure}") }
            end
          end
          success
        end

        private

        def suite_names
          Dir.glob(File.join(base_dir, "**", "suite.yml"))
             .map { |path| File.dirname(path).delete_prefix("#{base_dir}/") }
             .sort
        end
      end
    end
  end
end
