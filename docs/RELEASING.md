# Releasing

Commit the implementation and its `Unreleased` changelog entry first. Start
release preparation with a clean worktree on the branch you intend to publish.

## Prepare a Version

```sh
bundle exec rake release:prepare VERSION=0.4.0
```

This updates:

- `lib/kumi/version.rb`
- `CHANGELOG.md`
- `Gemfile.lock`
- `golden/*/expected/schema_ruby.rb` (version-dependent module names only)

The task moves the current `Unreleased` changelog content into a dated release section. It refuses to release an empty changelog unless `ALLOW_EMPTY_CHANGELOG=1` is set.

## Verify Locally

```sh
bundle exec rake release:verify
```

This builds `pkg/kumi-<version>.gem`, runs the specs and golden checks, and
verifies that the package checksum stayed the same. The specs exercise a
temporary installation. Use `bundle exec rake release:install` if you also
want to install the verified gem in your local Ruby environment.

To include the full RuboCop task in release verification:

```sh
STRICT=1 bundle exec rake release:verify
```

## Publish to RubyGems

```sh
bundle exec rake release:publish VERSION=0.4.0
```

The publish task requires the explicit `VERSION` to match `lib/kumi/version.rb`, reruns release verification, then runs `gem push`.
It also requires a clean git worktree so the published gem matches committed source. Use `ALLOW_DIRTY=1` only for a deliberate emergency publish.

## Suggested Git Flow

```sh
git diff
bundle exec rake release:verify
git add lib/kumi/version.rb CHANGELOG.md Gemfile.lock 'golden/*/expected/schema_ruby.rb'
git diff --cached --check
git commit -m "Prepare Kumi 0.4.0"
bundle exec rake release:publish VERSION=0.4.0
git tag v0.4.0
git push origin HEAD --tags
```
