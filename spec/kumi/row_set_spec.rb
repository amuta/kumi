# frozen_string_literal: true

require "spec_helper"

RSpec.describe Kumi::RowSet do
  let(:users) { described_class.input(:users) }
  let(:groups) { described_class.input(:groups) }
  let(:members) { described_class.input("groups.group.members", parent: groups) }

  it "uses full paths and treats independently constructed copies as the same rows" do
    a = described_class.input("a.lines")
    b = described_class.input("b.lines")
    expect({ a => 1, b => 2 }.fetch(described_class.input(%i[a lines]))).to eq(1)
    expect { described_class.combine([a, b]) }.to raise_error(ArgumentError, /a.lines.*b.lines/)
    expect(a.path).to be_frozen
  end

  it "combines all ordinary inputs on a single default chain, regardless of argument order" do
    [groups, members, described_class.one].permutation.each do |order|
      expect(described_class.combine(order)).to eq(members)
    end
    expect(members.path_to(described_class.one).steps).to eq(%i[parent parent])
    expect(members.reduction_path.to).to eq(groups)
  end

  it "keeps the identity of projections, even when their endpoints match" do
    pair = described_class.pair(users, users)
    left = pair.path_to(users)
    right = pair.right_path_to(users)
    expect([left, right].map(&:to)).to eq([users, users])
    expect([left, right].uniq.size).to eq(2)
    expect(pair.reduction_path).to eq(left)
    expect(right.steps).to be_frozen
    expect { Kumi::LinkPath.new(pair, %i[left right]) }.to raise_error(ArgumentError, /right/)
  end

  it "chooses the nearest matching right side and keeps the shared parent" do
    pair = described_class.pair(members, members)
    expect(pair.over).to eq(groups)
    more = described_class.pair(pair, users)
    expect(more.right_path_to(members).steps).to eq(%i[left right])
    expect(more.right_path_to(users).steps).to eq([:right])
    expect(more.path_to(users)).to be_nil
    expect { described_class.pair(users, members, over: groups) }.to raise_error(ArgumentError)
  end

  it "substitutes an imported pair into the caller's nesting context" do
    pair = described_class.pair(users, users)
    expect(pair.remap(one: groups) { members }).to eq(described_class.pair(members, members))
    expect(pair.over).to eq(described_class.one)
  end

  it "skips filters when reducing, but preserves every projection when pulling" do
    people = described_class.where(users, :positive)
    subset = described_class.where(people, :active)
    expect(subset.level).to eq(1)
    expect(subset.reduction_path.steps).to eq(%i[source source parent])
    expect(subset.path_to(users).pull_domains).to eq([people, subset])
    expect(described_class.combine([users, subset, people])).to eq(subset)
  end

  it "resolves target paths explicitly, including when endpoints coincide" do
    pair = described_class.pair(users, users)
    expect(pair.reduction_path(:right)).to eq(pair.right_path_to(users))
    expect { pair.reduction_path(:users) }.to raise_error(ArgumentError, /ambiguous.*left or right/)
    expect(members.reduction_path(:one)).to eq(members.reduction_path("parent.parent"))
    expect { members.reduction_path("parent.right") }.to raise_error(ArgumentError, /invalid link/)
  end

  it "does not let a new grouping change an existing projection or source hash" do
    before = { users => users.reduction_path }
    by_name = described_class.distinct(users, :name)
    by_gid = described_class.distinct(users, :gid)
    expect(by_gid.group_path.from).to eq(users)
    expect(by_gid.group_path.to).to eq(by_gid)
    expect(by_gid.group_path).not_to eq(by_name.group_path)
    expect(by_name.path_to(described_class.one).pull_domains).to eq([by_name])
    expect(before.fetch(users)).to eq(users.reduction_path)
  end

  it "has no legacy dimension mechanism behind the new stamps" do
    root = File.expand_path("../../lib", __dir__)
    removed = /
      \b(?:axis_(?:broadcast|cross|outer|shift|index|to_loop)|(?:from|to|over|loop|cross|outer)_axes|
          (?:source|remap|open|last)_axis|merge_with_outer_axes|align_axes|derive_axes|lub_by_prefix|
          Carrier|JoinReducePlanningPass|Plans|result_scope|arg_scopes|last_axis_token)\b|__(?:x|o)\b
    /x
    display = %w[kumi/artifact.rb kumi/schema_metadata.rb kumi/schema_metadata/printer.rb
                 kumi/core/analyzer/passes/output_schema_pass.rb]
    violations = Dir.glob("**/*.rb", base: root).flat_map do |name|
      File.readlines(File.join(root, name)).each_with_index.filter_map do |line, i|
        next if line.lstrip.start_with?("#")

        "#{name}:#{i + 1}" if line.match?(removed) || (!display.include?(name) && line.match?(/\baxes\b/))
      end
    end
    expect(violations).to be_empty
  end
end
