# frozen_string_literal: true

namespace :kumi do
  desc "Build verified Kumi artifacts from comma-separated paths/globs in KUMI_SCHEMAS"
  task :compile do
    require File.expand_path("../lib/kumi", __dir__)

    patterns = ENV.fetch("KUMI_SCHEMAS") do
      abort "KUMI_SCHEMAS is required (for example: app/schemas/**/*.rb)"
    end.split(",").map(&:strip).reject(&:empty?)
    paths = patterns.flat_map { |pattern| Dir.glob(pattern) }.uniq.sort
    abort "KUMI_SCHEMAS matched no files" if paths.empty?

    output_dir = ENV.fetch("KUMI_OUT_DIR", Kumi.configuration.cache_path)
    targets = ENV.fetch("KUMI_TARGETS", "ruby,javascript").split(",").map { _1.strip.to_sym }
    paths.each do |path|
      Kumi::Artifact.syntax_trees_from_path(path).each do |mod, tree|
        manifest = Kumi::Artifact.build(tree, output_dir:, targets:)
        puts "Built #{mod&.name || path}: #{File.join(output_dir, manifest.fetch('artifact_id'))}"
      end
    end
  end
end
