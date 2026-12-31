# frozen_string_literal: true

module Kumi
  class Compiler
    Binding = Struct.new(:use, :kind, :decimal, :kernels, :dependencies, keyword_init: true)
  end
end
