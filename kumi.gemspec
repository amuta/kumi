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

  # A source archive and a checkout must produce the same runtime package.
  spec.bindir = "bin"
  spec.executables = ["kumi"]
  spec.files = %w[LICENSE.txt README.md CHANGELOG.md bin/kumi tasks/compile.rake] +
               Dir.glob(%w[lib/**/*.{rb,mjs} data/**/*.{json,yaml} conformance/**/*.{json,kumi,txt,yml}], base: __dir__)
  spec.require_paths = ["lib"]

  spec.add_dependency "bigdecimal", ">= 3.1"
  spec.add_dependency "mutex_m", "~> 0.3.0"
  spec.add_dependency "zeitwerk", "~> 2.6.0"
end
