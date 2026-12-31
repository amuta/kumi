# Verified artifacts

`Schema.compile_artifact` and `bin/kumi build` create a content-addressed directory:

```text
<output-dir>/sha256:<artifact-id>/
  manifest.json
  schema.rb
  schema.mjs
```

The identity includes the location-free schema AST, transitive imports, complete function/kernel registry, compiler and artifact format versions, configured code version, semantic profile, and code-generation hints. The manifest records structured inputs and outputs plus a SHA-256 checksum for each requested target.

Kumi 0.4.0 uses artifact format 2. Rebuild AOT artifacts from their source schemas before deployment. JIT creates new cache entries automatically.

```ruby
Pricing.compile_artifact(output_dir: "build/kumi", targets: %i[ruby javascript])

Kumi.configure do |config|
  config.cache_path = Rails.root.join("build/kumi")
  config.compilation_mode = :aot
end
```

AOT only fingerprints, verifies, and loads. Missing targets, stale identities, malformed manifests, and modified target bytes raise `Kumi::Core::Errors::ConfigurationError`. JIT uses the same format, builds through a temporary sibling, atomically renames it, and loads with `load` so `force_recompile` takes effect in the same process.

For Rails, define an application task that depends on `:environment`, then invoke the shared builder:

```ruby
task "app:kumi_compile" => :environment do
  Rake::Task["kumi:compile"].invoke
end
```

Set `KUMI_SCHEMAS` to comma-separated paths or globs, `KUMI_OUT_DIR` to the destination, and optionally `KUMI_TARGETS`.
