# frozen_string_literal: true

require "bigdecimal"

module Kumi
  # Public-boundary normalization shared by wrappers and generated Ruby.
  module Runtime
    module_function

    def serialize(value)
      case value
      when BigDecimal
        Kumi::Core::Input::Validator.canonical_decimal(value)
      when Array
        value.map { |item| serialize(item) }
      when Hash
        value.each_with_object({}) { |(key, item), out| out[key.to_s] = serialize(item) }
      else
        value
      end
    end
  end
end
