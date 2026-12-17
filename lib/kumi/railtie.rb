# frozen_string_literal: true

return unless defined?(Rails::Railtie)

module Kumi
  # Makes the shared artifact builder available as `rake kumi:compile` in a
  # Rails application without making Rails a Kumi runtime dependency.
  class Railtie < Rails::Railtie
    rake_tasks do
      load File.expand_path("../../tasks/compile.rake", __dir__)
    end
  end
end
