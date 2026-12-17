# frozen_string_literal: true

require "date"
require "digest"
require "open3"

module KumiReleaseTasks
  VERSION_FILE = "lib/kumi/version.rb"
  CHANGELOG_FILE = "CHANGELOG.md"
  VERSION_PATTERN = /\A\d+\.\d+\.\d+(?:\.[0-9A-Za-z]+)*\z/
  MODULE_HEADER = /^module Kumi::Compiled::KUMI_[0-9a-f]{64}$/

  module_function

  def requested_version
    version = ENV.fetch("VERSION") { abort "Missing VERSION. Example: bundle exec rake release:prepare VERSION=0.2.1" }
    abort "Invalid VERSION=#{version.inspect}" unless version.match?(VERSION_PATTERN) && Gem::Version.correct?(version)

    version
  end

  def current_version
    File.read(VERSION_FILE)[/VERSION = "([^"]+)"/, 1] || abort("Could not read current version from #{VERSION_FILE}")
  end

  def ensure_release_files_match!(version)
    abort "VERSION=#{version} does not match #{VERSION_FILE} (#{current_version})" unless current_version == version
    abort "Missing #{version} section in #{CHANGELOG_FILE}" unless File.read(CHANGELOG_FILE).include?("## [#{version}]")
    abort "Gemfile.lock does not contain kumi (#{version})" unless File.read("Gemfile.lock").include?("    kumi (#{version})")
  end

  def ensure_clean_git!
    status, result = Open3.capture2("git", "status", "--porcelain")
    abort "Cannot determine Git worktree status" unless result.success?
    return if status.empty? || ENV["ALLOW_DIRTY"] == "1"

    abort "Worktree is not clean. Commit release changes first."
  end

  def run!(*command)
    puts "$ #{command.join(' ')}"
    system(*command) || abort("Command failed: #{command.join(' ')}")
  end

  def update_changelog(version, date: Date.today.iso8601)
    content = File.read(CHANGELOG_FILE)
    abort "#{CHANGELOG_FILE} already contains a #{version} section" if content.include?("## [#{version}]")

    match = content.match(/\A## \[Unreleased\]\n(?<body>.*?)(?=\n## \[|\z)/m) ||
            abort("Could not find top-level ## [Unreleased] section in #{CHANGELOG_FILE}")
    body = match[:body].strip
    abort "Refusing to release with an empty Unreleased changelog" if body.empty? && ENV["ALLOW_EMPTY_CHANGELOG"] != "1"

    File.write(CHANGELOG_FILE, content.sub(match[0]) { "## [Unreleased]\n\n## [#{version}] – #{date}\n#{body}\n" })
  end

  def prepare(version)
    abort "Version must increase from #{current_version}" unless Gem::Version.new(version) > Gem::Version.new(current_version)

    # Module names include the compiler version. Refresh those digests without
    # accepting any unrelated code generation changes during a version bump.
    goldens = Dir["golden/*/expected/schema_ruby.rb"]
    saved = [VERSION_FILE, CHANGELOG_FILE, "Gemfile.lock", *goldens].to_h { |path| [path, File.read(path)] }
    update_changelog(version)
    File.write(VERSION_FILE, saved.fetch(VERSION_FILE).sub(/VERSION = "[^"]+"/, %(VERSION = "#{version}")))
    run!("bundle", "lock", "--local")
    ensure_release_files_match!(version)
    refresh_module_names(goldens, saved)
    completed = true
  ensure
    restore_files(saved) if saved && !completed
  end

  def restore_files(saved)
    saved.each do |path, original|
      File.write(path, original) unless File.exist?(path) && File.read(path) == original
    end
  end

  def refresh_module_names(goldens, saved)
    run!("bundle", "exec", "bin/kumi", "golden", "update", "--repr", "schema_ruby")
    goldens.each do |path|
      next if saved.fetch(path).sub(MODULE_HEADER, "") == File.read(path).sub(MODULE_HEADER, "")

      abort "Unexpected generated code changes in #{path}. Review the golden changes separately."
    end
  end

  def verify
    version = current_version
    ensure_release_files_match!(version)
    path = gem_path(version)
    checksum = Digest::SHA256.file(path).hexdigest
    Rake::Task[:rubocop].invoke if ENV["STRICT"] == "1"
    run!({ "KUMI_TEST_GEM" => path }, "bundle", "exec", "rspec", "--format", "progress")
    run!("bundle", "exec", "bin/kumi", "golden", "verify")
    abort "Package changed during verification" unless Digest::SHA256.file(path).hexdigest == checksum

    puts "Verified Kumi #{version} (SHA-256 #{checksum})."
  end

  def gem_path(version)
    File.expand_path("pkg/kumi-#{version}.gem")
  end
end

namespace :release do
  desc "Prepare the next version, changelog, lockfile and generated module names"
  task :prepare do
    version = KumiReleaseTasks.requested_version
    KumiReleaseTasks.prepare(version)
    puts "Prepared Kumi #{version}. Review the release changes before publishing."
  end

  desc "Verify the packaged gem, specs, conformance and golden suite. STRICT=1 also runs RuboCop."
  task verify: :build do
    KumiReleaseTasks.verify
  end

  desc "Build and install the current gem locally"
  task install: :verify do
    KumiReleaseTasks.run!("gem", "install", KumiReleaseTasks.gem_path(KumiReleaseTasks.current_version), "--no-document")
  end

  task :preflight do
    KumiReleaseTasks.ensure_release_files_match!(KumiReleaseTasks.requested_version)
    KumiReleaseTasks.ensure_clean_git!
    Rake::Task["release:verify"].invoke
    KumiReleaseTasks.ensure_clean_git!
  end

  desc "Push the verified gem to RubyGems with an explicit VERSION"
  task publish: :preflight do
    version = KumiReleaseTasks.requested_version
    KumiReleaseTasks.run!("gem", "push", KumiReleaseTasks.gem_path(version), "--host", "https://rubygems.org")
  end
end

# Bundler also registers 'rake release' and individual push tasks.
%w[release:source_control_push release:rubygem_push].each do |name|
  Rake::Task[name].enhance(["release:preflight"])
end
