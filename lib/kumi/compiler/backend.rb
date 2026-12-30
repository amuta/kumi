# frozen_string_literal: true

module Kumi
  class Compiler
    # The factory creates an emitter responding to emit(Program) with
    # GeneratedFiles. Requirements name kernel targets. An optional supports
    # predicate receives each OperationUse before any emitter is constructed.
    # Use :joint only when the backend intentionally omits leaf entrypoints.
    # The full input contract includes declared fields absent from the loops.
    class Backend
      attr_reader :id, :requirements, :entrypoints, :factory, :supports

      # An ordinary backend binds the declared kernels, including decimal
      # operations. Built-ins also have specialized decimal implementations.
      def kernel_targets = requirements
      def decimal_implementation(_use) = nil

      def initialize(id:, requirements: [id], entrypoints: :all, supports: nil, &factory)
        @id = id.to_sym
        @requirements = requirements.map(&:to_sym).uniq.freeze
        raise ArgumentError, "empty kernel requirements" if @requirements.empty?
        raise ArgumentError, "expected :all or :joint entrypoints" unless %i[all joint].include?(entrypoints)

        @entrypoints = entrypoints
        @supports = supports
        raise ArgumentError, "missing emitter factory" unless factory

        @factory = factory
        freeze
      end
    end
  end
end
