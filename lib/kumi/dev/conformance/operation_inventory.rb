# frozen_string_literal: true

require "yaml"

module Kumi
  module Dev
    module Conformance
      # Audits the registry against the explicit public/internal classification
      # and ensures every public operation belongs to exactly one suite.
      class OperationInventory
        def initialize(base_dir:, suite_names:, io:)
          @base_dir = base_dir
          @suite_names = suite_names
          @io = io
        end

        def verify
          inventory = read_yaml(File.join(@base_dir, "operations.yml"))
          public_ops = inventory.fetch("public").keys
          internal_ops = inventory.fetch("internal").keys
          errors = classification_errors(public_ops, internal_ops)
          errors.concat(coverage_errors(public_ops))
          emit_result?(errors, public_ops.length, internal_ops.length)
        rescue StandardError => e
          @io.puts("✗ operation inventory (#{e.message})")
          false
        end

        private

        def classification_errors(public_ops, internal_ops)
          registry_ops = function_ids
          unclassified = registry_ops - public_ops - internal_ops
          unknown = (public_ops + internal_ops) - registry_ops
          errors = []
          errors << "unclassified registry operations: #{unclassified.sort.join(', ')}" if unclassified.any?
          errors << "unknown inventory operations: #{unknown.sort.join(', ')}" if unknown.any?
          errors
        end

        def coverage_errors(public_ops)
          covered = @suite_names.flat_map do |name|
            read_yaml(File.join(@base_dir, name, "suite.yml")).fetch("covers", [])
          end
          duplicates = covered.tally.select { |_id, count| count > 1 }.keys
          [
            error_for("uncovered public operations", public_ops - covered),
            error_for("non-public operations listed as covered", covered - public_ops),
            error_for("operations covered more than once", duplicates)
          ].compact
        end

        def function_ids
          root = File.expand_path("../../../../data/functions/**/*.yaml", __dir__)
          Dir.glob(root).flat_map do |path|
            read_yaml(path).fetch("functions", []).map { _1.fetch("id").to_s }
          end.sort
        end

        def emit_result?(errors, public_count, internal_count)
          if errors.empty?
            @io.puts("✓ operation inventory (#{public_count} public, #{internal_count} internal)")
            true
          else
            @io.puts("✗ operation inventory")
            errors.each { @io.puts("  - #{_1}") }
            false
          end
        end

        def read_yaml(path)
          YAML.safe_load_file(path, permitted_classes: [], aliases: false) || {}
        end

        def error_for(label, operations)
          "#{label}: #{operations.sort.join(', ')}" if operations.any?
        end
      end
    end
  end
end
