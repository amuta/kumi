# frozen_string_literal: true

module Kumi
  module IR
    module DF
      autoload :Validator, "kumi/ir/df/validator"

      class Function < Base::Function; end

      class Graph < Base::Module
        def self.from_snast(snast_module, **_opts)
          name = snast_module.respond_to?(:name) ? snast_module.name : :anonymous
          new(name:)
        end

        def pretty_print(io: $stdout)
          Kumi::IR::Printer.print(self, io:)
        end
      end

      class Builder < Base::Builder
        def constant(result:, value:, rows:, dtype:, metadata: {})
          append Ops::Constant.new(result:, value:, rows:, dtype:, metadata:)
        end

        def load_input(result:, key:, rows:, dtype:, chain: [], metadata: {}, source_plan: nil, plan_ref: nil)
          append Ops::LoadInput.new(result:, key:, rows:, dtype:, chain:, metadata:, source_plan:, plan_ref:)
        end

        def load_field(result:, object:, field:, rows:, dtype:, metadata: {}, plan_ref: nil)
          append Ops::LoadField.new(result:, object:, field:, rows:, dtype:, metadata:, plan_ref:)
        end

        def map(result:, fn:, args:, rows:, dtype:, metadata: {})
          append Ops::Map.new(result:, fn:, args:, rows:, dtype:, metadata:)
        end

        def select(result:, cond:, on_true:, on_false:, rows:, dtype:, metadata: {})
          append Ops::Select.new(result:, cond:, on_true:, on_false:, rows:, dtype:, metadata:)
        end

        def reduce(result:, fn:, arg:, rows:, link:, dtype:, given: [], metadata: {})
          append Ops::Reduce.new(result:, fn:, arg:, rows:, link:, dtype:, given:, metadata:)
        end

        def fold(result:, fn:, arg:, rows:, dtype:, metadata: {})
          append Ops::Fold.new(result:, fn:, arg:, rows:, dtype:, metadata:)
        end

        def decl_ref(result:, name:, rows:, dtype:, metadata: {})
          append Ops::DeclRef.new(result:, name:, rows:, dtype:, metadata:)
        end

        def make_object(result:, inputs:, keys:, rows:, dtype:, metadata: {})
          append Ops::MakeObject.new(result:, inputs:, keys:, rows:, dtype:, metadata:)
        end

        def array_build(result:, elements:, rows:, dtype:, metadata: {})
          append Ops::ArrayBuild.new(result:, elements:, rows:, dtype:, metadata:)
        end

        def array_get(result:, array:, index:, rows:, dtype:, oob:, metadata: {})
          append Ops::ArrayGet.new(result:, array:, index:, rows:, dtype:, oob:, metadata:)
        end

        def array_len(result:, array:, rows:, dtype:, metadata: {})
          append Ops::ArrayLen.new(result:, array:, rows:, dtype:, metadata:)
        end

        def index(result:, rows:, dtype:, metadata: {})
          append Ops::Index.new(result:, rows:, dtype:, metadata:)
        end

        def import_call(result:, fn_name:, source_module:, args:, mapping_keys:, bindings:, rows:, dtype:, metadata: {})
          append Ops::ImportCall.new(result:, fn_name:, source_module:, args:, mapping_keys:, bindings:, rows:, dtype:, metadata:)
        end

        def shift(result:, source:, target:, offset:, policy:, rows:, dtype:, metadata: {})
          append Ops::Shift.new(result:, source:, target:, offset:, policy:, rows:, dtype:, metadata:)
        end

        def pull(result:, value:, link:, rows:, dtype:, given: [], metadata: {})
          append Ops::Pull.new(result:, value:, link:, rows:, dtype:, given:, metadata:)
        end

        private

        def append(node)
          @current_block.append(node)
          node.result
        end
      end
    end
  end
end
