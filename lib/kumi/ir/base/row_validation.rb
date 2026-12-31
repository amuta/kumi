# frozen_string_literal: true

module Kumi
  module IR
    module Base
      # Shared by DF and Vec. LinkPath checks the owner of every step at
      # construction. Validate its endpoints against the actual registers
      # after inlining, lowering and optimization.
      module RowValidation
        module_function

        def validate_pull!(instr, defs, stage)
          expected = instr.link.pull_domains
          given = instr.given
          unless expected.length == given.length
            raise ArgumentError, "#{stage} pull operand count mismatch: expected #{expected.length}, got #{given.length}"
          end

          expected.each_with_index do |domain, index|
            input = defs[given[index]]
            if domain.distinct?
              next if input && input.rows == domain

              raise ArgumentError, "#{stage} pull operand #{given[index]} must supply groups on #{domain}"
            end
            next if input && input.rows == domain.source && input.dtype.to_s == "boolean"

            raise ArgumentError, "#{stage} pull condition #{given[index]} must be boolean on #{domain.source}"
          end
        end

        def validate_reduction!(instr, defs, stage)
          group = instr.link.steps.last
          unless group.is_a?(RowSet) && group.distinct?
            raise ArgumentError, "#{stage} distinct requires a group link" if instr.reducer == :distinct
            raise ArgumentError, "#{stage} ungrouped reduction got a key" unless instr.given.empty?

            return
          end

          key = defs[instr.given.first]
          unless instr.given.one? && key && key.rows == group.source
            raise ArgumentError, "#{stage} grouped reduction requires one key on #{group.source}"
          end

          return if %w[integer string boolean float].include?(key.dtype.to_s)

          raise ArgumentError, "#{stage} invalid group key type #{key.dtype}"
        end

        def validate!(instr, defs, stage)
          rows = instr.rows
          raise ArgumentError, "#{stage} #{instr.opcode} missing rows" unless rows.is_a?(RowSet)

          case instr.opcode
          when :pull, :reduce
            link = instr.attributes[:link]
            raise ArgumentError, "#{stage} #{instr.opcode} missing link" unless link.is_a?(LinkPath) && (instr.opcode == :pull || !link.identity?)

            source = defs[instr.inputs.first]&.rows
            from, to = instr.opcode == :pull ? [rows, source] : [source, rows]
            raise ArgumentError, "#{stage} #{instr.opcode} link #{link} must go from #{from} to #{to}" unless link.from == from && link.to == to

            if instr.opcode == :pull
              validate_pull!(instr, defs, stage)
            else
              validate_reduction!(instr, defs, stage)
            end
          when :load_field
            source = defs[instr.inputs.first]
            raise ArgumentError, "#{stage} load_field must preserve or expand rows" unless source && rows.path_to(source.rows)
          when :shift
            target = instr.attributes[:target]
            unless target && !target.one? && rows.path_to(target) && defs[instr.inputs.first]&.rows == rows
              raise ArgumentError, "#{stage} shift target #{target} is invalid for #{rows}"
            end
          when :index
            raise ArgumentError, "#{stage} index requires non-scalar rows" if rows.one?
          when :map, :select, :fold, :array_build, :make_object
            return if instr.metadata[:joint_root]

            instr.inputs.each do |input|
              next if defs[input]&.rows == rows

              raise ArgumentError, "#{stage} #{instr.opcode} expected #{input} on #{rows}, got #{defs[input]&.rows}"
            end
          end
        end
      end
    end
  end
end
