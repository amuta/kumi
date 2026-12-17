import fs from "node:fs";
import { pathToFileURL } from "node:url";

const [modulePath, inputPath, names] = process.argv.slice(2);
const schema = await import(pathToFileURL(modulePath));
const input = JSON.parse(fs.readFileSync(inputPath, "utf8"));
const leaves = Object.fromEntries(names.split(",").filter(Boolean).map(name => [
  name, schema["_" + name](input)
]));
const joint = schema.evaluate ? schema.evaluate(input) : {};
console.log(JSON.stringify({leaves, joint}));
