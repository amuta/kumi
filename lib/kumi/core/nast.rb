# frozen_string_literal: true

module Kumi
  module Core
    module NAST
      @next_id_mutex = Mutex.new
      @next_id = 1

      def self.next_id
        @next_id_mutex.synchronize { @next_id += 1 }
      end

      def self.reset_id_counter!
        @next_id_mutex.synchronize { @next_id = 1 }
      end

      Node = Struct.new(:id, :loc, :meta, keyword_init: true) do
        def initialize(**args)
          super
          self.id ||= NAST.next_id
          self.meta ||= {}
        end

        def accept(visitor)
          visitor.visit_node(self)
        end

        def children = []

        def each_child(&) = children.each(&)
      end

      class Const < Node
        attr_reader :value

        def initialize(value:, **k)
          super(**k)
          @value = value
        end

        def accept(visitor)
          visitor.visit_const(self)
        end
      end

      class InputRef < Node
        attr_reader :path, :fqn, :key_chain, :element_terminal

        def initialize(path:, fqn: nil, key_chain: [], element_terminal: false, **k)
          super(**k)
          @path = Array(path).map!(&:to_sym)
          @fqn  = fqn || @path.join(".")
          @key_chain = Array(key_chain).map!(&:to_sym)
          @element_terminal = !!element_terminal
        end

        def path_fqn = @fqn

        def accept(visitor)
          visitor.visit_input_ref(self)
        end
      end

      class Ref < Node
        attr_reader :name

        def initialize(name:, **k)
          super(**k)
          @name = name.to_sym
        end

        def accept(visitor)
          visitor.visit_ref(self)
        end
      end

      class IndexRef < Node
        attr_reader :name, :input_fqn

        def initialize(name:, input_fqn:, **k)
          super(**k)
          @name = name.to_sym
          @input_fqn = input_fqn
        end

        def accept(visitor) = visitor.respond_to?(:visit_index_ref) ? visitor.visit_index_ref(self) : super
      end

      class Call < Node
        attr_reader :fn, :args, :opts

        def initialize(fn:, args:, opts: {}, **k)
          super(**k)
          @fn = fn.to_sym
          @args = args
          @opts = opts
        end

        def accept(visitor)
          visitor.visit_call(self)
        end

        def children = args
      end

      class ImportCall < Node
        attr_reader :fn_name, :args, :input_mapping_keys, :source_module

        def initialize(fn_name:, args:, input_mapping_keys:, source_module:, **k)
          super(**k)
          @fn_name = fn_name.to_sym
          @args = args
          @input_mapping_keys = input_mapping_keys
          @source_module = source_module
        end

        def accept(visitor)
          visitor.respond_to?(:visit_import_call) ? visitor.visit_import_call(self) : super
        end

        def children = args + meta.fetch(:given, [])
      end

      class Tuple < Node
        attr_reader :args

        def initialize(args:, **k)
          super(**k)
          @args = args
        end

        def accept(visitor)
          visitor.visit_tuple(self)
        end

        def children = args
      end

      class Pair < Node
        attr_reader :key, :value

        def initialize(key:, value:, **k)
          super(**k)
          @key = key
          @value = value
        end

        def accept(visitor)
          visitor.visit_pair(self)
        end

        def children = [key, value].grep(Node)
      end

      class Hash < Node
        attr_reader :pairs

        def initialize(pairs:, **k)
          super(**k)
          @pairs = pairs
        end

        def accept(visitor)
          visitor.visit_hash(self)
        end

        def children = pairs
      end

      # Control: ternary select (pure, eager)
      class Select < Node
        attr_reader :cond, :on_true, :on_false

        def initialize(cond:, on_true:, on_false:, **k)
          super(**k)
          @cond = cond
          @on_true = on_true
          @on_false = on_false
        end

        def accept(visitor)
          visitor.respond_to?(:visit_select) ? visitor.visit_select(self) : super
        end

        def children = [cond, on_true, on_false]
      end

      # Fold a collection within each row.
      class Fold < Node
        attr_reader :fn, :arg

        def initialize(fn:, arg:, **k)
          super(**k)
          @fn = fn.to_sym
          @arg = arg
        end

        def accept(visitor)
          visitor.respond_to?(:visit_fold) ? visitor.visit_fold(self) : super
        end

        def children = [arg]
      end

      class Pull < Node
        attr_reader :link, :arg, :given

        def initialize(link:, arg:, given: [], **k)
          super(**k)
          @link = link
          @given = given.freeze
          @arg = arg
        end

        def accept(visitor) = visitor.respond_to?(:visit_pull) ? visitor.visit_pull(self) : super
        def children = [arg, *given]
      end

      class Reduce < Node
        attr_reader :fn, :link, :arg, :given

        def initialize(fn:, link:, arg:, given: [], **k)
          super(**k)
          @fn = fn.to_sym
          @link = link
          @given = given.freeze
          @arg = arg
        end

        def accept(visitor)
          visitor.respond_to?(:visit_reduce) ? visitor.visit_reduce(self) : super
        end

        def children = [arg, *given]
      end

      class Declaration < Node
        attr_reader :name, :body

        def initialize(name:, body:, **k)
          super(**k)
          @name = name.to_sym
          @body = body
        end

        def accept(visitor)
          visitor.visit_declaration(self)
        end

        def children = [body]

        def kind
          meta[:kind]
        end
      end

      Module = Struct.new(:decls, keyword_init: true) do
        def accept(visitor)
          visitor.visit_module(self)
        end

        def children = decls.values
      end
    end
  end
end
