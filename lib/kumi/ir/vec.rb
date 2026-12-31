# frozen_string_literal: true

module Kumi
  module IR
    module Vec
      autoload :Ops, "kumi/ir/vec/ops"
      autoload :Passes, "kumi/ir/vec/passes"
      autoload :Pipeline, "kumi/ir/vec/pipeline"
      autoload :Lower, "kumi/ir/vec/lower"
      autoload :Validator, "kumi/ir/vec/validator"

      class Function < Base::Function; end

      class Module < Base::Module
        def self.from_df(df_module, context: {})
          Lower.new(df_module: df_module).call
        end
      end

      class Builder < Base::Builder
        def constant(result:, value:, rows:, dtype:, metadata: {})
          append Ops::Constant.new(result:, value:, rows:, dtype:, metadata:)
        end

        def load_input(result:, key:, rows:, dtype:, chain: [], plan_ref: nil, metadata: {})
          append Ops::LoadInput.new(result:, key:, rows:, dtype:, chain:, plan_ref:, metadata:)
        end

        def load_field(result:, object:, field:, rows:, dtype:, plan_ref: nil, metadata: {})
          append Ops::LoadField.new(result:, object:, field:, rows:, dtype:, plan_ref:, metadata:)
        end

        def map(result:, fn:, args:, rows:, dtype:, metadata: {})
          append Ops::Map.new(result:, fn:, args:, rows:, dtype:, metadata:)
        end

        def select(result:, cond:, on_true:, on_false:, rows:, dtype:, metadata: {})
          append Ops::Select.new(result:, cond:, on_true:, on_false:, rows:, dtype:, metadata:)
        end

        def pull(result:, value:, link:, rows:, dtype:, given: [], metadata: {})
          append Ops::Pull.new(result:, value:, link:, rows:, dtype:, given:, metadata:)
        end

        def shift(result:, source:, target:, offset:, policy:, rows:, dtype:, metadata: {})
          append Ops::Shift.new(result:, source:, target:, offset:, policy:, rows:, dtype:, metadata:)
        end

        def index(result:, rows:, dtype:, metadata: {})
          append Ops::Index.new(result:, rows:, dtype:, metadata:)
        end

        def reduce(result:, fn:, arg:, rows:, link:, dtype:, given: [], metadata: {})
          append Ops::Reduce.new(result:, fn:, arg:, rows:, link:, dtype:, given:, metadata:)
        end

        private

        def append(node)
          current_block.append(node)
          node.result
        end
      end
    end
  end
end
