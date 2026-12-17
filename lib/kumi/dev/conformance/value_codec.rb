# frozen_string_literal: true

module Kumi
  module Dev
    module Conformance
      # Canonical transport for values JSON cannot represent faithfully.
      module ValueCodec
        module_function

        def normalize(value)
          case value
          when Hash then value.to_h { |key, child| [key.to_s, normalize(child)] }.sort.to_h
          when Array then value.map { normalize(_1) }
          when BigDecimal then Kumi::Runtime.canonical_decimal(value)
          when Float then normalize_float(value)
          else value
          end
        end

        def normalize_float(value)
          return { "$float" => "NaN" } if value.nan?
          return { "$float" => "Infinity" } if value.infinite? == 1
          return { "$float" => "-Infinity" } if value.infinite? == -1

          value
        end
      end
    end
  end
end
