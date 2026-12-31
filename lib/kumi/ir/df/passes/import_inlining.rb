# frozen_string_literal: true

module Kumi
  module IR
    module DF
      module Passes
        class ImportInlining < Kumi::IR::Passes::Base
          require_relative "../../passes/register_generator"

          def initialize(loader: nil)
            @loader = loader
          end

          def run(graph:, context: {})
            loader = @loader || build_loader(context)
            return graph unless loader

            functions = graph.functions.values.map { |fn| rewrite_function(fn, loader) }
            Kumi::IR::DF::Graph.new(name: graph.name, functions: functions)
          end

          private

          attr_reader :loader

          def build_loader(context)
            imported = context[:imported_schemas]
            return nil unless imported && !imported.empty?

            Kumi::IR::DF::ImportLoader.new(imported)
          end

          def rewrite_function(fn, loader)
            reg_gen = Kumi::IR::Passes::RegisterGenerator.new(fn)
            defs = {}
            new_blocks = fn.blocks.map { |block| rewrite_block(block, loader, reg_gen, defs) }
            Kumi::IR::DF::Function.new(
              name: fn.name,
              parameters: fn.parameters,
              blocks: new_blocks
            )
          end

          def rewrite_block(block, loader, reg_gen, defs)
            replacements = {}
            new_instructions = []

            record = lambda do |new_instr|
              new_instructions << new_instr
              result = new_instr.defs.first
              defs[result] = new_instr if result
            end

            block.each do |instr|
              new_inputs = instr.uses.map { |reg| replacements.fetch(reg, reg) }

              if instr.opcode == :import_call
                inlined, result_reg = inline_import(instr, new_inputs, loader, reg_gen, defs)
                if inlined
                  inlined.each(&record)
                  if (result = instr.defs.first)
                    replacements[result] = result_reg
                  end
                  next
                end
              end

              record.call(Support::InstructionCloner.clone(instr, new_inputs))
            end

            Kumi::IR::Base::Block.new(name: block.name, instructions: new_instructions)
          end

          def inline_import(instr, resolved_inputs, loader, reg_gen, caller_defs)
            attrs = instr.attributes || {}
            fn_name = attrs[:fn_name]&.to_sym
            return skip(nil, "import_call has no fn_name") unless fn_name

            callee = loader.function(fn_name)
            # A partial pipeline can leave imports unresolved for a later pass.
            return skip(fn_name, "callee not found in loader") unless callee
            return skip(fn_name, "callee references declarations (not self-contained)") if references_declarations?(callee)

            mapping_keys = Array(attrs[:mapping_keys]).map(&:to_sym)
            context = attrs.fetch(:bindings).fetch(RowSet.one)
            projection = context.path_to(RowSet.one)
            expected = mapping_keys.length + projection.pull_domains.length
            unless expected == resolved_inputs.length
              return skip(fn_name, "arg count mismatch: expected #{expected} operands vs #{resolved_inputs.length} inputs")
            end

            arg_map = mapping_keys.zip(resolved_inputs).to_h
            given = resolved_inputs.drop(mapping_keys.length)
            caller_fqns = plan_references(callee, arg_map, caller_defs)
            inliner = Kumi::IR::DF::ImportInliner.new(bindings: attrs.fetch(:bindings))
            remapped_fn = inliner.remap_function(callee)

            # Past this point we have committed to inlining: the callee resolved,
            # is self-contained, and arity matched. Any failure here is a broken
            # IR contract, not a benign "can't inline this" — fail loudly rather
            # than silently dropping to a slower (and likely also-broken) path.
            block = remapped_fn.entry_block or
              abort_inline(fn_name, "remapped callee has no entry block")

            value_map = {}
            emitted = []

            block.instructions.each do |callee_instr|
              if callee_instr.opcode == :load_input
                key = callee_instr.attributes[:key]&.to_sym
                arg_reg = arg_map[key] or
                  abort_inline(fn_name, "load_input #{key.inspect} has no matching argument")

                value_map[callee_instr.defs.first] = arg_reg
                next
              end

              new_inputs = callee_instr.uses.map do |reg|
                value_map.fetch(reg) do
                  abort_inline(fn_name, "use #{reg.inspect} unmapped while inlining #{callee_instr.opcode}")
                end
              end

              callee_result = callee_instr.defs.first
              if callee_instr.opcode == :constant && !projection.identity?
                literal = reg_gen.next
                emitted << Support::InstructionCloner.clone(callee_instr, [], result: literal,
                                                                              metadata: callee_instr.metadata.merge(rows: RowSet.one))
                projected = reg_gen.next
                emitted << Ops::Pull.new(value: literal, result: projected, given:, link: projection, rows: context,
                                         dtype: callee_instr.dtype, metadata: callee_instr.metadata)
                value_map[callee_result] = projected
                next
              end

              new_result = callee_result ? reg_gen.next : nil
              cloned_attrs = callee_instr.attributes
              if cloned_attrs && cloned_attrs[:plan_ref] && (fqn = caller_fqns[callee_result])
                cloned_attrs = cloned_attrs.merge(plan_ref: fqn)
              end
              cloned = Support::InstructionCloner.clone(
                callee_instr,
                new_inputs,
                metadata: callee_instr.metadata,
                attributes: cloned_attrs,
                result: new_result
              )
              emitted << cloned
              value_map[callee_result] = new_result if callee_result
            end

            final_reg = value_map[block.terminal_instruction&.defs&.first] or
              abort_inline(fn_name, "no final result register after inlining")

            [emitted, final_reg]
          end

          # Benign skip: the import legitimately can't be inlined and stays as an
          # import_call. Logged (KUMI_DEBUG_IMPORT_INLINING=1) so a lost fusion
          # opportunity is never silent. Returns nil so the caller leaves the op.
          def skip(fn_name, reason)
            warn "[ImportInlining] skip #{fn_name.inspect}: #{reason} (left as import_call)" if ENV["KUMI_DEBUG_IMPORT_INLINING"] == "1"
            nil
          end

          # Contract violation: inlining was committed and then hit an
          # impossible state. Raising beats a silent slow path that would also
          # be wrong — surfaces the real bug at compile time.
          def abort_inline(fn_name, reason)
            raise Kumi::Core::Errors::SemanticError,
                  "ImportInlining failed for #{fn_name.inspect}: #{reason}. " \
                  "This indicates malformed IR at the import boundary; please report it."
          end

          # Only physical navigation uses plan references. Logical identity
          # has already been resolved by dimensional analysis.
          def plan_references(callee, args, defs)
            paths = {}
            callee.blocks.each do |block|
              block.each do |instr|
                case instr.opcode
                when :load_input
                  arg = args[instr.attributes[:key]]
                  paths[instr.result] = defs[arg]&.attributes&.dig(:plan_ref)
                when :load_field
                  parent = paths[instr.inputs.first]
                  paths[instr.result] = "#{parent}.#{instr.attributes[:field]}" if parent
                end
              end
            end
            paths
          end

          def references_declarations?(function)
            function.blocks.any? do |block|
              block.any? { |instr| instr.opcode == :decl_ref }
            end
          end
        end
      end
    end
  end
end
