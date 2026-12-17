# frozen_string_literal: true

require "spec_helper"
require "json"
require "tmpdir"

RSpec.describe Kumi::Artifact do
  def artifact_schema
    Class.new do
      extend Kumi::Schema

      schema do
        input { decimal :amount }
        value :doubled, input.amount * 2
      end
    end
  end

  it "builds a verified, target-selective content-addressed directory" do
    Dir.mktmpdir("kumi-artifacts") do |dir|
      schema = artifact_schema
      manifest = schema.compile_artifact(output_dir: dir, targets: [:ruby])
      artifact_dir = File.join(dir, manifest.fetch("artifact_id"))

      expect(manifest.fetch("semantic_profile")).to eq("portable-v1")
      expect(manifest.fetch("compiler_version")).to eq(Kumi::VERSION)
      expect(File.exist?(File.join(artifact_dir, "schema.rb"))).to be(true)
      expect(File.exist?(File.join(artifact_dir, "schema.mjs"))).to be(false)
      expect(described_class.load_manifest(artifact_dir, required_targets: [:ruby]))
        .to eq(manifest)
    end
  end

  it "rejects modified target bytes" do
    Dir.mktmpdir("kumi-artifacts") do |dir|
      manifest = artifact_schema.compile_artifact(output_dir: dir, targets: [:ruby])
      artifact_dir = File.join(dir, manifest.fetch("artifact_id"))
      File.write(File.join(artifact_dir, "schema.rb"), "# modified\n")

      expect { described_class.load_manifest(artifact_dir, required_targets: [:ruby]) }
        .to raise_error(Kumi::Core::Errors::ConfigurationError, /checksum mismatch/)
    end
  end

  it "loads an AOT schema without invoking analysis or code generation" do
    Dir.mktmpdir("kumi-artifacts") do |dir|
      mod = Module.new
      stub_const("KumiArtifactAotSchema", mod)
      mod.extend(Kumi::Schema)
      mod.schema do
        input { decimal :amount }
        value :doubled, input.amount * 2
      end
      mod.compile_artifact(output_dir: dir, targets: [:ruby])

      previous_mode = Kumi.configuration.compilation_mode
      previous_path = Kumi.configuration.cache_path
      previous_force = Kumi.configuration.force_recompile
      Kumi.configuration.compilation_mode = :aot
      Kumi.configuration.cache_path = dir
      Kumi.configuration.force_recompile = false
      allow(Kumi::Analyzer).to receive(:analyze!).and_raise("AOT invoked the analyzer")

      expect(mod.evaluate({ "amount" => "1.25" })).to eq("doubled" => "2.5")
      expect(mod.schema_metadata.value_names).to eq([:doubled])
      expect(mod.schema_metadata.input_fields.map(&:address)).to eq(["amount"])
    ensure
      Kumi.configuration.compilation_mode = previous_mode
      Kumi.configuration.cache_path = previous_path
      Kumi.configuration.force_recompile = previous_force
    end
  end
end
