# frozen_string_literal: true

module Kumi
  module IR
    module Testing
      module SnastFactory
        module_function

        def build
          builder = ModuleBuilder.new
          yield builder
          builder.build
        end

        def snast_module(declarations = {})
          decls = declarations.transform_values { ensure_declaration(_1) }
          Kumi::Core::NAST::Module.new(decls:)
        end

        def declaration(name, body:, kind: :value, rows: RowSet.one, dtype: nil, meta: {}, loc: nil, id: nil)
          declarative_meta = meta.dup
          declarative_meta[:kind] ||= kind
          declarative_meta[:stamp] ||= stamp(rows:, dtype:)

          Kumi::Core::NAST::Declaration.new(
            id: id,
            name: name,
            body:,
            loc: loc,
            meta: declarative_meta
          )
        end

        def const(value, dtype:, rows: RowSet.one, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Const.new(value:, loc:, meta: node_meta, id:)
        end

        def input_ref(path:, rows:, dtype:, key_chain: [], loc: nil, id: nil, fqn: nil, meta: {})
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::InputRef.new(
            path: Array(path),
            fqn: fqn,
            key_chain: key_chain,
            loc:,
            meta: node_meta,
            id:
          )
        end

        def ref(name:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Ref.new(name:, loc:, meta: node_meta, id:)
        end

        def tuple(args:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Tuple.new(args:, loc:, meta: node_meta, id:)
        end

        def hash(pairs:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Hash.new(pairs:, loc:, meta: node_meta, id:)
        end

        def pair(key:, value:, rows: RowSet.one, dtype: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Pair.new(key:, value:, meta: node_meta, id:)
        end

        def call(fn:, args:, rows: RowSet.one, dtype: nil, loc: nil, opts: {}, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Call.new(fn:, args:, opts:, loc:, meta: node_meta, id:)
        end

        def select(cond:, on_true:, on_false:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Select.new(cond:, on_true:, on_false:, loc:, meta: node_meta, id:)
        end

        def fold(fn:, arg:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Fold.new(fn:, arg:, loc:, meta: node_meta, id:)
        end

        def pull(arg:, rows:, given: [])
          stamp = arg.meta.fetch(:stamp)
          link = rows.path_to(stamp.fetch(:rows))
          Kumi::Core::NAST::Pull.new(arg:, link:, given:, loc: nil, meta: { stamp: stamp.merge(rows:) }, id: nil)
        end

        def reduce(fn:, arg:, link:, given: [], rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::Reduce.new(fn:, arg:, link:, given:, loc:, meta: node_meta, id:)
        end

        def index_ref(name:, input_fqn:, rows: RowSet.one, dtype: nil, loc: nil, meta: {}, id: nil)
          node_meta = merge_stamp(meta, rows:, dtype:)
          Kumi::Core::NAST::IndexRef.new(name:, input_fqn:, loc:, meta: node_meta, id:)
        end

        def stamp(rows:, dtype:)
          return nil if rows.nil? && dtype.nil?

          {
            rows:,
            dtype: normalize_dtype(dtype)
          }
        end

        def merge_stamp(meta, rows:, dtype:)
          out = meta.dup
          s = stamp(rows:, dtype:)
          out[:stamp] = (out[:stamp] || {}).merge(s) if s
          out
        end

        def normalize_dtype(dtype)
          return nil if dtype.nil?
          return dtype if dtype.is_a?(Kumi::Core::Types::Type)

          Kumi::Core::Types.normalize(dtype)
        end

        def ensure_declaration(val)
          return val if val.is_a?(Kumi::Core::NAST::Declaration)

          raise ArgumentError, "expected NAST::Declaration, got #{val.class}"
        end

        class ModuleBuilder
          def initialize
            @decls = {}
          end

          def declaration(name, **opts, &block)
            raise ArgumentError, "declaration requires block" unless block

            body = yield
            @decls[name.to_sym] = SnastFactory.declaration(name, body:, **opts)
          end

          def build
            SnastFactory.snast_module(@decls)
          end
        end
      end
    end
  end
end
