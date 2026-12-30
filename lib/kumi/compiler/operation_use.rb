# frozen_string_literal: true

module Kumi
  class Compiler
    OperationUse = Struct.new(:entrypoint, :instruction, :argument_types, keyword_init: true) do
      def fn = instruction.attributes[:fn]
      def opcode = instruction.opcode
      def attributes = instruction.attributes
      def result_type = instruction.dtype
      def origins = instruction.metadata.fetch(:origins, [])
      def location = origins.first
    end
  end
end
