# frozen_string_literal: true

module Kumi
  module Dev
    module Conformance
      # Structural matcher for corpus JSON. Outputs are exact by default;
      # manifests opt into deep-subset matching to omit deliberately volatile
      # metadata. Special tokens remain small and visible in expected files.
      class ExpectationMatcher
        SHA256 = /\Asha256:[0-9a-f]{64}\z/

        def compare(expected, actual, label, subset: false, path: label)
          actual = ValueCodec.normalize(actual)
          special = compare_special(expected, actual, path)
          return special if special

          case expected
          when Hash then compare_hash(expected, actual, subset:, path:)
          when Array then compare_array(expected, actual, subset:, path:)
          else compare_scalar(expected, actual, path)
          end
        end

        private

        def compare_special(expected, actual, path)
          if expected == "<sha256>"
            return [] if actual.is_a?(String) && actual.match?(SHA256)

            return ["#{path}: expected sha256, got #{actual.inspect}"]
          end
          return unless expected.is_a?(Hash) && expected.key?("$approx")

          target = expected.fetch("$approx")
          tolerance = expected.fetch("tolerance")
          return [] if actual.is_a?(Numeric) && (actual - target).abs <= tolerance

          ["#{path}: expected #{target} ± #{tolerance}, got #{actual.inspect}"]
        end

        def compare_hash(expected, actual, subset:, path:)
          return ["#{path}: expected object, got #{actual.inspect}"] unless actual.is_a?(Hash)

          failures = expected.flat_map do |key, value|
            if actual.key?(key)
              compare(value, actual[key], path, subset:, path: "#{path}.#{key}")
            else
              ["#{path}.#{key}: missing"]
            end
          end
          extra = actual.keys - expected.keys
          failures << "#{path}: unexpected keys #{extra.join(', ')}" if !subset && extra.any?
          failures
        end

        def compare_array(expected, actual, subset:, path:)
          return ["#{path}: expected array, got #{actual.inspect}"] unless actual.is_a?(Array)
          return ["#{path}: expected #{expected.length} entries, got #{actual.length}"] unless expected.length == actual.length

          expected.each_index.flat_map do |index|
            compare(expected[index], actual[index], path, subset:, path: "#{path}[#{index}]")
          end
        end

        def compare_scalar(expected, actual, path)
          same_numeric_type = !expected.is_a?(Numeric) || !actual.is_a?(Numeric) || expected.instance_of?(actual.class)
          return [] if expected == actual && same_numeric_type

          ["#{path}: expected #{expected.inspect}, got #{actual.inspect}"]
        end
      end
    end
  end
end
