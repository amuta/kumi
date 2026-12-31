# frozen_string_literal: true

require "json"

module Kumi
  module Dev
    module IR
      module_function

      def to_text(graph) = PrettyPrinter.print_ir_graph(graph)

      def to_json(graph, pretty: true)
        pretty ? JSON.pretty_generate(graph.to_h) : JSON.generate(graph.to_h)
      end
    end
  end
end
