# frozen_string_literal: true

module Kumi
  class Compiler
    class GeneratedFiles
      attr_reader :files

      def initialize(files)
        raise ArgumentError, "expected nonempty file map" unless files.is_a?(Hash) && !files.empty?

        @files = files.to_h do |name, source|
          raise ArgumentError, "invalid generated file #{name.inspect}" unless valid_name?(name) && source.is_a?(String) && !source.empty?

          [name.dup.freeze, source.dup.freeze]
        end.freeze
        freeze
      end

      private

      def valid_name?(name)
        name.is_a?(String) && name.match?(%r{\A[\w.-]+(?:/[\w.-]+)*\z}) && !name.split("/").intersect?(%w[. ..])
      end
    end
  end
end
