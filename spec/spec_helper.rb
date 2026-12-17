# frozen_string_literal: true

require "bundler/setup"
require "kumi"
require "open3"

require "tmpdir"

# Each RSpec process owns its cache, including when two suites run concurrently.
test_cache = Dir.mktmpdir("kumi-spec")
at_exit { FileUtils.remove_entry(test_cache) if File.directory?(test_cache) }

Kumi.configure do |config|
  config.compilation_mode = :jit
  config.cache_path = test_cache
  config.force_recompile = true
end

Dir[File.join(__dir__, "support/**/*.rb")].each { |f| require f }

RSpec::Expectations.configuration.on_potential_false_positives = :nothing

RSpec.configure do |config|
  config.expect_with :rspec do |c|
    c.syntax = :expect
  end

  config.before do
    FileUtils.rm_rf(test_cache)
  end
end

module SchemaHelper
  extend Kumi::Schema
end

module Kumi
  def self.schema(&)
    SchemaHelper.schema(&)
  end
end
