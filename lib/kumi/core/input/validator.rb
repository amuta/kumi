# frozen_string_literal: true

require "bigdecimal"
require "json"

module Kumi
  module Core
    module Input
      # Recursive portable-v1 input contract shared by execution and tooling.
      # Structural validation necessarily concentrates branching here; keeping
      # one engine prevents Ruby execution and generated contracts from drifting.
      # rubocop:disable Metrics/ClassLength, Metrics/AbcSize, Metrics/CyclomaticComplexity, Metrics/MethodLength, Metrics/PerceivedComplexity
      class Validator
        SAFE_INTEGER_MIN = -9_007_199_254_740_991
        SAFE_INTEGER_MAX = 9_007_199_254_740_991
        DECIMAL_PATTERN = /\A(?!-0\z)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?\z/
        MISSING = Object.new.freeze

        class << self
          def validate(context, input_meta, access: :hash)
            violations = []
            unless input_object?(context, access)
              violations << violation([], :type, "object", actual_type(context), "input must be an object")
              return violations
            end

            input_meta.each do |name, node|
              value = read_key(context, name, access)
              validate_node(value, node, [name.to_s], violations, access)
            end
            violations
          end

          # Kept as the historical entry point. Metadata hashes from the old
          # flat validator retain their permissive missing-field behavior.
          def validate_context(context, input_meta)
            return validate(context, input_meta) if input_meta.values.any? { |node| node.respond_to?(:container) }

            violations = []
            context.each do |field, value|
              meta = input_meta[field]
              next unless meta

              unless TypeMatcher.matches?(value, meta[:type]) || meta[:type] == :any
                violations << legacy_violation(field, :type, meta[:type], value)
                next
              end
              if meta[:domain] && !Domain::Validator.validate_field(field, value, meta[:domain])
                violations << legacy_violation(field, :domain, meta[:domain], value)
              end
            end
            violations
          end

          def coerce_decimals(context, input_meta)
            return context unless context.is_a?(Hash)

            copy = context.dup
            input_meta.each do |name, node|
              key = present_key(copy, name)
              next unless key

              copy[key] = coerce_node(copy[key], node)
            end
            copy
          end

          def type_matches?(value, declared_type) = TypeMatcher.matches?(value, declared_type)
          def infer_type(value) = TypeMatcher.infer_type(value)
          def format_type(type) = TypeMatcher.format_type(type)

          def canonical_decimal?(value)
            value.is_a?(String) && DECIMAL_PATTERN.match?(value)
          end

          def decimal_value(value)
            case value
            when BigDecimal
              raise ArgumentError, "decimal must be finite" unless value.finite?

              value
            when Float, Integer
              raise ArgumentError, "decimal cannot be converted from a nonfinite float" unless value.finite?
              raise ArgumentError, "unsafe integer cannot be converted to decimal" unless value.between?(SAFE_INTEGER_MIN, SAFE_INTEGER_MAX)

              BigDecimal(value.to_s)
            when String
              raise ArgumentError, "invalid canonical decimal #{value.inspect}" unless canonical_decimal?(value)

              BigDecimal(value)
            else
              raise ArgumentError, "cannot convert #{actual_type(value)} to decimal"
            end
          end

          def canonical_decimal(value)
            decimal = value.is_a?(BigDecimal) ? value : decimal_value(value)
            text = decimal.to_s("F")
            text = text.sub(/\.0+\z/, "").sub(/(\.\d*?)0+\z/, "\\1")
            text == "-0" ? "0" : text
          end

          def contract(input_meta)
            input_meta.transform_keys(&:to_s).transform_values { |node| contract_node(node) }
          end

          def structured_domain(domain) = domain_contract(domain)

          private

          def contract_node(node)
            container = node_attr(node, :container)
            base = { "kind" => expected(node) }
            domain = node_attr(node, :domain)
            base["domain"] = domain_contract(domain, decimal: base["kind"] == "decimal") if domain
            case container
            when :array
              child = node_attr(node, :children)&.values&.first
              base["element"] = contract_node(child) if child
            when :hash, :object
              base["fields"] = contract(node_attr(node, :children) || {})
            end
            base
          end

          # JSON numbers larger than a safe integer lose precision in JS.
          # Encode such decimal bounds as text before the runtime sees them.
          def domain_contract(domain, decimal: false)
            encode = lambda do |bound|
              next bound unless decimal && bound.is_a?(Numeric)
              next bound if !bound.is_a?(BigDecimal) && bound.between?(SAFE_INTEGER_MIN, SAFE_INTEGER_MAX)

              canonical_decimal(BigDecimal(bound.to_s))
            end
            if domain.is_a?(Range)
              {
                "type" => "range", "min" => encode.call(domain.begin), "max" => encode.call(domain.end),
                "exclusive_end" => domain.exclude_end?
              }
            else
              values = domain.respond_to?(:to_a) ? domain.to_a : Array(domain)
              { "type" => "enum", "values" => values.map(&encode) }
            end
          end

          def validate_node(value, node, path, violations, access)
            if value.equal?(MISSING)
              violations << violation(path, :missing, expected(node), "missing", "input #{format_path(path)} is required")
              return
            end

            container = node_attr(node, :container)
            case container
            when :array
              unless value.is_a?(Array)
                violations << type_violation(path, "array", value)
                return
              end
              child = node_attr(node, :children)&.values&.first
              value.each_with_index { |item, index| validate_node(item, child, path + [index], violations, access) } if child
              validate_domain(value, node, path, violations)
            when :hash, :object
              unless input_object?(value, access)
                violations << type_violation(path, "object", value)
                return
              end
              (node_attr(node, :children) || {}).each do |name, child|
                child_path = path + [name.to_s]
                validate_node(read_key(value, name, access), child, child_path, violations, access)
              end
              validate_domain(value, node, path, violations)
            else
              validate_scalar(value, node, path, violations)
            end
          end

          def validate_scalar(value, node, path, violations)
            kind = scalar_kind(node_attr(node, :type))
            if value.nil?
              return validate_domain(value, node, path, violations) if %i[null any].include?(kind)

              violations << type_violation(path, kind, value)
              return
            end

            case kind
            when :integer
              unless value.is_a?(Integer)
                violations << type_violation(path, kind, value)
                return
              end
              unless value.between?(SAFE_INTEGER_MIN, SAFE_INTEGER_MAX)
                violations << violation(path, :unsafe_integer, "safe integer", value.to_s,
                                        "input #{format_path(path)} must be between #{SAFE_INTEGER_MIN} and #{SAFE_INTEGER_MAX}")
                return
              end
            when :decimal
              unless decimal_input?(value)
                code = value.is_a?(String) || value.is_a?(Numeric) ? :invalid_decimal : :type
                violations << violation(path, code, "decimal", actual_type(value),
                                        "input #{format_path(path)} must be a canonical decimal")
                return
              end
            else
              unless kind == :any || TypeMatcher.matches?(value, kind)
                violations << type_violation(path, kind, value)
                return
              end
            end
            validate_domain(value, node, path, violations)
          end

          def decimal_input?(value)
            case value
            when BigDecimal then value.finite?
            when Integer, Float then value.finite? && value.between?(SAFE_INTEGER_MIN, SAFE_INTEGER_MAX)
            else canonical_decimal?(value)
            end
          end

          def validate_domain(value, node, path, violations)
            domain = node_attr(node, :domain)
            return unless domain

            decimal = scalar_kind(node_attr(node, :type)) == :decimal
            return if domain_valid?(value, domain, decimal:)

            expected = domain_contract(domain, decimal:).to_json
            violations << violation(path, :domain, expected, actual_value(value),
                                    "input #{format_path(path)} is outside domain #{expected}")
          end

          def domain_valid?(value, domain, decimal:)
            if domain.is_a?(Range) && !decimal && (domain.begin.is_a?(Numeric) || domain.end.is_a?(Numeric))
              return value.is_a?(Numeric) && value.finite? && domain.cover?(value)
            end
            return domain.respond_to?(:include?) && domain.include?(value) unless decimal

            value = decimal_value(value)
            return Array(domain).any? { |candidate| BigDecimal(candidate.to_s) == value } unless domain.is_a?(Range)
            return false if domain.begin && value < BigDecimal(domain.begin.to_s)
            return true unless domain.end

            upper = BigDecimal(domain.end.to_s)
            domain.exclude_end? ? value < upper : value <= upper
          rescue ArgumentError, TypeError
            false
          end

          def coerce_node(value, node)
            case node_attr(node, :container)
            when :array
              child = node_attr(node, :children)&.values&.first
              value.is_a?(Array) && child ? value.map { |item| coerce_node(item, child) } : value
            when :hash, :object
              return value unless value.is_a?(Hash)

              copy = value.dup
              (node_attr(node, :children) || {}).each do |name, child|
                key = present_key(copy, name)
                copy[key] = coerce_node(copy[key], child) if key
              end
              copy
            else
              scalar_kind(node_attr(node, :type)) == :decimal ? decimal_value(value) : value
            end
          rescue ArgumentError
            value
          end

          def scalar_kind(type)
            type.respond_to?(:kind) ? type.kind : type.to_sym
          rescue NoMethodError
            :any
          end

          def node_attr(node, name)
            node.respond_to?(name) ? node.public_send(name) : node[name]
          end

          def input_object?(value, access)
            return value.is_a?(Hash) unless access == :object

            !value.nil? && !value.is_a?(Array) && !value.is_a?(Hash)
          end

          def read_key(record, name, access)
            if access == :object
              return MISSING unless record.respond_to?(name)

              return record.public_send(name)
            end

            key = present_key(record, name)
            key ? record[key] : MISSING
          end

          def present_key(hash, name)
            string = name.to_s
            symbol = name.to_sym
            return string if hash.key?(string)
            return symbol if hash.key?(symbol)

            nil
          end

          def expected(node)
            container = node_attr(node, :container)
            return container.to_s if %i[array hash object].include?(container)

            scalar_kind(node_attr(node, :type)).to_s
          end

          def actual_type(value)
            return "missing" if value.equal?(MISSING)
            return "null" if value.nil?
            return "boolean" if [true, false].include?(value)
            return "integer" if value.is_a?(Integer)
            return "decimal" if value.is_a?(BigDecimal)
            return "float" if value.is_a?(Float)
            return "string" if value.is_a?(String)
            return "array" if value.is_a?(Array)
            return "object" if value.is_a?(Hash)

            value.class.name
          end

          def actual_value(value)
            case value
            when nil then "null"
            when BigDecimal then canonical_decimal(value)
            when String, Array, Hash then value.to_json
            else value.inspect
            end
          end

          def type_violation(path, expected, value)
            violation(path, :type, expected, actual_type(value),
                      "input #{format_path(path)} must be #{expected}, got #{actual_type(value)}")
          end

          def violation(path, code, expected, actual, message)
            Kumi::InputViolation.new(path:, code:, expected:, actual:, message:)
          end

          def legacy_violation(field, code, expected, value)
            violation([field.to_sym], code, TypeMatcher.format_type(expected), actual_type(value),
                      "Field :#{field} expected #{TypeMatcher.format_type(expected)}, got #{value.inspect}")
          end

          def format_path(path)
            path.each_with_object(+"") do |part, text|
              text << (if part.is_a?(Integer)
                         "[#{part}]"
                       else
                         (text.empty? ? part : ".#{part}")
                       end)
            end
          end
        end
      end
      # rubocop:enable Metrics/ClassLength, Metrics/AbcSize, Metrics/CyclomaticComplexity, Metrics/MethodLength, Metrics/PerceivedComplexity
    end
  end
end
