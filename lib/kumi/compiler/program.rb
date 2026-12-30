# frozen_string_literal: true

module Kumi
  class Compiler
    class Program
      attr_reader :target, :functions, :bindings, :input_contract, :schema_digest, :access, :streaming

      def initialize(target:, functions:, bindings:, context:)
        @target = target
        @functions = functions.freeze
        @bindings = bindings.freeze
        @input_contract = context.input_contract
        @schema_digest = context.schema_digest
        @access = context.access
        @streaming = context.streaming
        @by_instruction = bindings.to_h { |b| [b.use.instruction, b] }.freeze
        freeze
      end

      def binding_for(instruction) = @by_instruction.fetch(instruction)
    end
  end
end
