# frozen_string_literal: true

module Kumi
  module IR
    module Loop
      class Builder < Base::Builder
        def constant(result:, value:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::Constant.new(result:, value:, rows:, dtype:, metadata:)
        end

        def load_input(result:, key:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::LoadInput.new(result:, key:, rows:, dtype:, metadata:)
        end

        def load_field(result:, object:, field:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::LoadField.new(result:, object:, field:, rows:, dtype:, metadata:)
        end

        def kernel_call(result:, fn:, args:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::KernelCall.new(result:, fn:, args:, rows:, dtype:, metadata:)
        end

        def select(result:, cond:, on_true:, on_false:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::Select.new(result:, cond:, on_true:, on_false:, rows:, dtype:, metadata:)
        end

        def make_object(result:, inputs:, keys:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::MakeObject.new(result:, inputs:, keys:, rows:, dtype:, metadata:)
        end

        def ref(result:, value:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::Ref.new(result:, value:, rows:, dtype:, metadata:)
        end

        def loop_start(result:, source:, rows:, index:, metadata: {})
          append Ops::LoopStart.new(result:, source:, rows:, index:, metadata:)
        end

        def loop_end(rows:, metadata: {})
          append Ops::LoopEnd.new(rows:, metadata:)
        end

        def guard_start(condition:, rows:, metadata: {})
          append Ops::GuardStart.new(condition:, rows:, metadata:)
        end

        def guard_end(rows:, metadata: {})
          append Ops::GuardEnd.new(rows:, metadata:)
        end

        def array_init(result:, metadata: {})
          append Ops::ArrayInit.new(result:, metadata:)
        end

        def array_push(array:, value:, metadata: {})
          append Ops::ArrayPush.new(array:, value:, metadata:)
        end

        def array_len(result:, array:, metadata: {})
          append Ops::ArrayLen.new(result:, array:, metadata:)
        end

        def index_read(result:, array:, index:, rows: RowSet.one, dtype: nil, metadata: {})
          append Ops::IndexRead.new(result:, array:, index:, rows:, dtype:, metadata:)
        end

        def shift_read(result:, array:, index:, length:, offset:, policy:, dtype: nil, metadata: {})
          append Ops::ShiftRead.new(result:, array:, index:, length:, offset:, policy:, dtype:, metadata:)
        end

        def acc_init(result:, fn:, init:, nil_init:, dtype: nil, metadata: {})
          append Ops::AccInit.new(result:, fn:, init:, nil_init:, dtype:, metadata:)
        end

        def acc_step(acc:, value:, fn:, nil_init:, metadata: {})
          append Ops::AccStep.new(acc:, value:, fn:, nil_init:, metadata:)
        end

        def acc_load(result:, acc:, dtype: nil, metadata: {})
          append Ops::AccLoad.new(result:, acc:, dtype:, metadata:)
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
