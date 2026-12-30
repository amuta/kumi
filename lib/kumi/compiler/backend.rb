# frozen_string_literal: true

module Kumi
  class Compiler
    class Backend
      attr_reader :id, :requirements, :entrypoints, :factory, :supports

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
