# frozen_string_literal: true

module Kumi
  module Core
    module Errors
      class Error < StandardError; end

      class LocatedError < Error
        attr_reader :location

        def initialize(message, location = nil)
          super(message)
          @location = location
        end

        # Extract location components cleanly
        def location_file
          @location&.file
        end

        def location_line
          @location&.line
        end

        def location_column
          @location&.column
        end

        # Aliases for convenient access
        alias path location_file
        alias line location_line
        alias column location_column

        # Check if location information is present and valid
        def has_location?
          @location && @location.file && @location.line && @location.line > 0
        end

        # Format location for error messages, or nil when there is no location
        # to show — callers must not invent an "at ?" placeholder. Delegates to
        # Location#to_s so the whole codebase renders locations one way.
        def format_location
          return nil unless @location

          @location.to_s
        end

        # `file:line:col: message`. The location goes in front (the convention
        # editors and humans scan for) and exactly once: if the underlying
        # message already starts with this location it is not prepended again.
        def to_s
          prefix = format_location
          base = super
          return base if prefix.nil? || base.start_with?("#{prefix}:")

          "#{prefix}: #{base}"
        end
      end

      class UnknownFunction < Error; end

      class AnalysisError < Error; end

      # An internal compiler invariant was violated — a "this should never
      # happen" condition, not a problem with the user's schema. Raising this
      # (instead of a bare RuntimeError or a SemanticError) keeps invariant
      # failures from being presented to users as if they wrote bad input, and
      # frames them as a bug to report.
      class CompilerBug < Error
        def initialize(message)
          super("internal compiler error (please report): #{message}")
        end
      end

      # A construct the schema uses is valid but not supported by the current
      # backend/target (e.g. a codegen target that lacks an opcode or shift
      # policy). Distinct from CompilerBug (a violated invariant) and from a
      # user error (the schema is well-formed) — it names the missing capability.
      class UnsupportedFeature < Error; end

      # Kumi was used or configured incorrectly by the host application: no schema
      # defined, an unknown compilation mode, a schema not precompiled in :aot
      # mode. The schema itself may be fine — the call site or configuration is
      # wrong, so the message tells the operator what to do.
      class ConfigurationError < Error; end

      class SemanticError < LocatedError; end

      class TypeError < SemanticError; end

      class FieldMetadataError < SemanticError; end

      class SyntaxError < LocatedError; end

      class CompilationError < Error; end

      class RuntimeError < Error; end

      class DomainViolationError < Error
        attr_reader :violations

        def initialize(violations)
          @violations = violations
          super(format_message)
        end

        def single_violation?
          violations.size == 1
        end

        def multiple_violations?
          violations.size > 1
        end

        private

        def format_message
          if single_violation?
            violations.first[:message]
          else
            "Multiple domain violations:\n#{violations.map { |v| "  - #{v[:message]}" }.join("\n")}"
          end
        end
      end

      class InputValidationError < Error
        TYPE_CODES = %w[type unsafe_integer invalid_decimal missing].freeze

        attr_reader :violations

        def initialize(violations)
          @violations = violations
          super(format_message)
        end

        def single_violation?
          violations.size == 1
        end

        def multiple_violations?
          violations.size > 1
        end

        def type_violations
          violations.select { |v| TYPE_CODES.include?(violation_code(v)) }
        end

        def domain_violations
          violations.select { |v| violation_code(v) == "domain" }
        end

        def type_violations?
          type_violations.any?
        end

        def domain_violations?
          domain_violations.any?
        end

        private

        # Accept the portable-v1 `code` shape while retaining compatibility
        # with violations produced by the pre-0.2 validator API.
        def violation_code(violation)
          code = violation[:code]
          return code.to_s if code

          case violation[:type]&.to_sym
          when :type_violation then "type"
          when :domain_violation then "domain"
          else violation[:type].to_s
          end
        end

        def format_message
          if single_violation?
            violations.first[:message]
          else
            message_parts = []

            if type_violations?
              message_parts << "Type violations:"
              type_violations.each { |v| message_parts << "  - #{v[:message]}" }
            end

            if domain_violations?
              message_parts << "Domain violations:"
              domain_violations.each { |v| message_parts << "  - #{v[:message]}" }
            end

            message_parts.join("\n")
          end
        end
      end
    end
  end
end
