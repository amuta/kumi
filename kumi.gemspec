# frozen_string_literal: true

require_relative "lib/kumi/version"

Gem::Specification.new do |spec|
  spec.name = "kumi"
  spec.version = Kumi::VERSION
  spec.authors = ["André Muta"]
  spec.email = ["andremuta@gmail.com"]

  spec.summary = "Kumi is a declarative rules-and-calculation DSL for Ruby that compiles your business logic into a typed, analyzable \
                  dependency graph with vector semantics over ragged data. It does static checks at definition time, lowers to a small \
                  IR, and compiles to zero-runtime modules"
  spec.homepage      = "https://github.com/amuta/kumi"
  spec.license       = "MIT"
  spec.required_ruby_version = ">= 3.1.0"

  spec.metadata["allowed_push_host"] = "https://rubygems.org"

  spec.metadata["homepage_uri"] = spec.homepage
  spec.metadata["source_code_uri"] = "#{spec.homepage}/tree/main"
  spec.metadata["changelog_uri"]   = "#{spec.homepage}/blob/main/CHANGELOG.md"
  spec.metadata["rubygems_mfa_required"] = "true"

  # Specify which files should be added to the gem when it is released.
  # The `git ls-files -z` loads the files in the RubyGem that have been added into git.
  gemspec = File.basename(__FILE__)
  spec.files = IO.popen(%w[git ls-files -z], chdir: __dir__, err: IO::NULL) do |ls|
    ls.readlines("\0", chomp: true).reject do |f|
      (f == gemspec) ||
        !File.file?(File.join(__dir__, f)) ||
        f.end_with?(".gem") ||
        f.start_with?(*%w[bin/ test/ spec/ features/ .git .github appveyor Gemfile])
    end
  end
  spec.require_paths = ["lib"]

  # Uncomment to register a new dependency of your gem
  # spec.add_dependency "example-gem", "~> 1.0"
  spec.add_dependency "bigdecimal", ">= 3.1"
  spec.add_dependency "mutex_m", "~> 0.3.0"
  spec.add_dependency "zeitwerk", "~> 2.6.0"

  # For more information and examples about making a new gem, check out our
  # guide at: https://bundler.io/guides/creating_gem.html
end
