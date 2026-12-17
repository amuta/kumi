# frozen_string_literal: true

require "json"

module Kumi
  # One portable input-contract failure. The five public fields intentionally
  # match generated JavaScript validation results and JSON manifests.
  class InputViolation
    ATTRIBUTES = %i[path code expected actual message].freeze

    attr_reader(*ATTRIBUTES)

    def initialize(path:, code:, expected:, actual:, message:)
      @path = path.freeze
      @code = code.to_s.freeze
      @expected = expected.to_s.freeze
      @actual = actual.to_s.freeze
      @message = message.to_s.freeze
      freeze
    end

    def to_h
      { path:, code:, expected:, actual:, message: }
    end

    def as_json(*) = to_h

    def to_json(*args) = to_h.to_json(*args)

    # Hash-like access keeps older validator consumers source-compatible while
    # the serializable representation stays on the portable-v1 shape.
    def [](key)
      key = key.to_sym if key.respond_to?(:to_sym)
      return public_send(key) if ATTRIBUTES.include?(key)
      return legacy_type if key == :type
      return path.last if key == :field
      return expected if key == :expected_type
      return actual if key == :actual_type

      nil
    end

    def ==(other)
      other.is_a?(InputViolation) && to_h == other.to_h
    end

    private

    def legacy_type
      code == "domain" ? :domain_violation : :type_violation
    end
  end
end
