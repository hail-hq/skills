#!/usr/bin/env node
// Read-only contract check of the skill's curl examples against a Hail OpenAPI
// spec (JSON): methods, paths, query names, request field names and required
// fields. Never executes the examples or sends API requests. No dependencies.
// Runs here on skill PRs (live API) and in the hail repo on API PRs (that PR's
// spec), so a breaking change shows up on whichever side makes it.
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const skillPath = args.find((arg) => arg.startsWith("--skill="))?.slice(8);
const specPath = args.find((arg) => arg.startsWith("--openapi="))?.slice(10);
if (!skillPath || !specPath) {
  throw new Error("Usage: node scripts/check-api-contract.mjs --skill=skills/hail/SKILL.md --openapi=/path/to/openapi.json");
}
const entrypoint = await readFile(skillPath, "utf8");
// Installed skills keep executable examples in linked, one-level references.
const references = [...entrypoint.matchAll(/\]\((references\/[a-z-]+\.md)\)/g)].map((match) => match[1]);
const markdown = [entrypoint, ...await Promise.all([...new Set(references)].map((name) =>
  readFile(resolve(dirname(skillPath), name), "utf8")))].join("\n");
const spec = JSON.parse(await readFile(specPath, "utf8"));
const dereference = (schema) => {
  while (schema?.$ref) {
    if (!schema.$ref.startsWith("#/")) throw new Error("Only local OpenAPI references are supported");
    schema = schema.$ref.slice(2).split("/").reduce((value, key) => value?.[key], spec);
  }
  return schema;
};
let checked = 0;
for (const [, block] of markdown.matchAll(/```bash\n([\s\S]*?)```/g)) {
  for (const line of block.replace(/\\\n\s*/g, " ").split("\n")) {
    // A curl anywhere on the line counts (`RESP=$(curl ...)`, `curl ... | jq`).
    if (!/(^|[\s($|])curl\s/.test(line)) continue;
    const rawUrl = line.match(/https:\/\/api\.hail\.so[^\s"']*/)?.[0];
    if (!rawUrl) continue; // Signup is a website route, not part of the API spec.
    const url = new URL(rawUrl);
    // Every curl data flag; the body must be single-quoted so it can be read.
    const dataFlag = /\s(?:-d|--data|--data-raw|--data-binary|--json)(?:\s+|=)/;
    const hasData = dataFlag.test(line);
    // Same rule as curl: -X/--request wins, else POST with a body, else GET.
    const method = (line.match(/\s(?:-X\s*|--request[\s=]+)([A-Za-z]+)/)?.[1] ?? (hasData ? "post" : "get")).toLowerCase();
    const paths = Object.keys(spec.paths).sort((a, b) => a.includes("{") - b.includes("{"));
    const path = paths.find((candidate) => {
      const expected = candidate.split("/");
      const actual = url.pathname.split("/");
      return expected.length === actual.length && expected.every((part, index) =>
        (part.startsWith("{") && part.endsWith("}")) || part === actual[index]);
    });
    const operation = spec.paths[path]?.[method];
    if (!operation) throw new Error(`Unknown skill operation: ${method.toUpperCase()} ${url.pathname}`);
    const parameters = [...(spec.paths[path].parameters ?? []), ...(operation.parameters ?? [])].map(dereference);
    for (const name of url.searchParams.keys()) {
      if (!parameters.some((param) => param.in === "query" && param.name === name)) {
        throw new Error(`Unknown query parameter ${name} on ${path}`);
      }
    }
    const payload = line.match(/\s(?:-d|--data|--data-raw|--data-binary|--json)(?:\s+|=)'((?:[^']|'"\$[A-Z_]+"')*)'/)?.[1];
    if (hasData && payload === undefined) {
      throw new Error(`Cannot read the request body on ${url.pathname}: quote it with single quotes`);
    }
    const schema = dereference(dereference(operation.requestBody)?.content?.["application/json"]?.schema);
    if (payload) {
      // The routing example uses shell quote stitching around an ID variable.
      const body = JSON.parse(payload.replace(/'"\$([A-Z_]+)"'/g, "$1"));
      if (!schema) throw new Error(`No JSON request body declared for ${path}`);
      for (const field of schema.required ?? []) {
        if (!(field in body)) throw new Error(`Missing required field ${field} on ${path}`);
      }
      for (const field of Object.keys(body)) {
        if (!(field in (schema.properties ?? {}))) throw new Error(`Unknown request field ${field} on ${path}`);
      }
    } else if (operation.requestBody?.required) {
      throw new Error(`Missing example request body on ${path}`);
    }
    checked++;
  }
}
if (!checked) throw new Error("No API curl examples found in the skill");
console.log(`Checked ${checked} API examples: methods, paths, query names, and JSON field names/required fields match OpenAPI.`);
console.log("This does not validate field values, runtime validators, account setup, delivery, or prose. Review those separately.");
