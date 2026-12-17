# frozen_string_literal: true

require "json"
require "open3"
require "tmpdir"

module GeneratedJavascript
  # Run the exported module in Node so checks exercise the public boundary.
  def js(schema, input, expression = "m.evaluate(input, {validate: true})")
    Dir.mktmpdir("kumi-js") do |dir|
      schema.write_source(File.join(dir, "schema.mjs"), platform: :javascript)
      runner = <<~JS
        import * as m from "./schema.mjs";
        import {readFileSync} from "node:fs";
        const input = JSON.parse(readFileSync(0, "utf8"));
        process.stdout.write(JSON.stringify(#{expression}));
      JS
      output, error, status = Open3.capture3("node", "--input-type=module", "-e", runner, chdir: dir, stdin_data: JSON.generate(input))
      raise "Node failed: #{error}" unless status.success?

      JSON.parse(output)
    end
  end
end
