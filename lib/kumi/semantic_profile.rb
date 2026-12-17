# frozen_string_literal: true

require "json"

module Kumi
  # Loads the versioned, machine-readable cross-target semantics contract.
  module SemanticProfile
    DEFAULT = "portable-v1"
    ROOT = File.expand_path("../../data/semantic_profiles", __dir__)

    module_function

    def fetch(name = DEFAULT)
      id = name.to_s
      path = File.join(ROOT, "#{id}.json")
      raise Kumi::Core::Errors::ConfigurationError, "unknown semantic profile #{id.inspect}" unless File.file?(path)

      JSON.parse(File.read(path)).freeze
    end
  end
end
