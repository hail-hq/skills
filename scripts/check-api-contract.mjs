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
const references = [...entrypoint.matchAll(/\]\(((?:\.\/)?references\/[\w./-]+\.md)(?:#[^)]*)?\)/g)].map((match) => match[1]);
const markdown = [entrypoint, ...await Promise.all([...new Set(references)].map((name) =>
  readFile(resolve(dirname(skillPath), name), "utf8")))].join("\n");
const spec = JSON.parse(await readFile(specPath, "utf8"));
// A mismatch between the skill and the spec exits 2; any other error (a
// missing file, an unreadable spec) throws and exits 1. Callers can tell a
// stale skill from a check that did not run.
const mismatch = (message) => {
  console.error(`Error: ${message}`);
  process.exit(2);
};
const dereference = (schema) => {
  while (schema?.$ref) {
    if (!schema.$ref.startsWith("#/")) throw new Error("Only local OpenAPI references are supported");
    schema = schema.$ref.slice(2).split("/").reduce((value, key) => value?.[key], spec);
  }
  return schema;
};
// The curl command alone: up to the first `|`, `&&`, `;` or closing `)` outside
// quotes, so a flag in a later command (`| cut -d= -f2`) is not read as curl's.
const curlCommand = (text) => {
  let quote = null;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"') quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && depth-- === 0) return text.slice(0, i);
    else if (c === "|" || c === ";" || (c === "&" && text[i + 1] === "&")) return text.slice(0, i);
  }
  return text;
};
let checked = 0;
for (const [, block] of markdown.replace(/\r\n/g, "\n").matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
  for (const fullLine of block.replace(/\\\n\s*/g, " ").split("\n")) {
    // A curl anywhere on the line counts (`RESP=$(curl ...)`, `curl ... | jq`).
    const start = fullLine.search(/(^|[\s($|])curl\s/);
    if (start < 0) continue;
    const line = curlCommand(fullLine.slice(start));
    // A quoted URL runs to its closing quote (it can hold `&`); a bare one
    // stops at shell syntax.
    const urlMatch = line.match(/(["']?)(https:\/\/api\.hail\.so[^\s"']*)/);
    const rawUrl = urlMatch && (urlMatch[1] ? urlMatch[2] : urlMatch[2].match(/^[^();|&]*/)[0]);
    if (!rawUrl) continue; // Signup is a website route, not part of the API spec.
    const url = new URL(rawUrl);
    // Every curl data flag; the body must be single-quoted so it can be read.
    const dataFlag = /\s(?:-d|--data|--data-raw|--data-binary|--json)(?:\s+|=)/;
    const hasData = dataFlag.test(line);
    // Same rule as curl: -X/--request wins, then -I (HEAD), -G (GET), -T
    // (PUT), a body or -F (POST), else GET.
    const flag = (re) => re.test(line);
    const method = (line.match(/\s(?:-X\s*|--request[\s=]+)([A-Za-z]+)/)?.[1]
      ?? (flag(/\s(?:-I|--head)\s/) ? "head"
        : flag(/\s(?:-G|--get)\s/) ? "get"
        : flag(/\s(?:-T|--upload-file)\s/) ? "put"
        : hasData || flag(/\s(?:-F|--form)\s/) ? "post" : "get")).toLowerCase();
    const paths = Object.keys(spec.paths).sort((a, b) => a.includes("{") - b.includes("{"));
    const path = paths.find((candidate) => {
      const expected = candidate.split("/");
      const actual = url.pathname.split("/");
      return expected.length === actual.length && expected.every((part, index) =>
        (part.startsWith("{") && part.endsWith("}")) || part === actual[index]);
    });
    const operation = spec.paths[path]?.[method];
    if (!operation) mismatch(`Unknown skill operation: ${method.toUpperCase()} ${url.pathname}`);
    const parameters = [...(spec.paths[path].parameters ?? []), ...(operation.parameters ?? [])].map(dereference);
    for (const name of url.searchParams.keys()) {
      if (!parameters.some((param) => param.in === "query" && param.name === name)) {
        mismatch(`Unknown query parameter ${name} on ${path}`);
      }
    }
    const payload = line.match(/\s(?:-d|--data|--data-raw|--data-binary|--json)(?:\s+|=)'((?:[^']|'"\$[A-Z_]+"')*)'/)?.[1];
    if (hasData && payload === undefined) {
      mismatch(`Cannot read the request body on ${url.pathname}: quote it with single quotes`);
    }
    const schema = dereference(dereference(operation.requestBody)?.content?.["application/json"]?.schema);
    if (payload) {
      // The routing example uses shell quote stitching around an ID variable.
      let body;
      try {
        body = JSON.parse(payload.replace(/'"\$([A-Z_]+)"'/g, "$1"));
      } catch {
        mismatch(`Request body on ${path} is not JSON`);
      }
      if (!schema) mismatch(`No JSON request body declared for ${path}`);
      for (const field of schema.required ?? []) {
        if (!(field in body)) mismatch(`Missing required field ${field} on ${path}`);
      }
      for (const field of Object.keys(body)) {
        if (!(field in (schema.properties ?? {}))) mismatch(`Unknown request field ${field} on ${path}`);
      }
    } else if (dereference(operation.requestBody)?.required) {
      mismatch(`Missing example request body on ${path}`);
    }
    checked++;
  }
}
if (!checked) mismatch("No API curl examples found in the skill");
console.log(`Checked ${checked} API examples: methods, paths, query names, and JSON field names/required fields match OpenAPI.`);
console.log("This does not validate field values, runtime validators, account setup, delivery, or prose. Review those separately.");
