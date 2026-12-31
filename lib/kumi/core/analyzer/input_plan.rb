# frozen_string_literal: true

module Kumi
  module Core
    module Analyzer
      # Array containers are values on their enclosing rows. Reading an element
      # or its synthetic index moves onto the container's own element_rows.
      InputPlan = Struct.new(
        :source_path, :rows, :element_rows, :dtype, :key_policy, :missing_policy,
        :navigation_steps, :path_fqn, keyword_init: true
      )
    end
  end
end
