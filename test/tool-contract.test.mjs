/**
 * The tools as a client sees them, held to test/tool-contract.json.
 *
 * Agents choose a tool by its name and description, and recorded agent
 * evaluations in another repository pin that text. The fixture was taken from
 * the published 0.4.20, so an SDK or zod upgrade that rewrites a name, title,
 * description, argument or required list fails here. Change the fixture only
 * for a change you mean to make.
 *
 * {counties} stands for the atlas total, which moves with atlas releases.
 * $schema and execution are left out: the SDK writes them, not this package.
 *
 * Runs against the BUILT server (dist/server.js), so build first.
 * Usage: node --test test/tool-contract.test.mjs   (or npm run test:policy)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { atlas } from "@urbankitstudio/atlas";

const expected = JSON.parse(readFileSync(new URL("./tool-contract.json", import.meta.url), "utf8"));

const input = [
  {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "contract-test", version: "1" } },
  },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
];
const run = spawnSync(process.execPath, [fileURLToPath(new URL("../dist/server.js", import.meta.url))], {
  input: input.map((m) => JSON.stringify(m)).join("\n") + "\n",
  encoding: "utf8",
  timeout: 15000,
});
const listed = run.stdout
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  .find((message) => message.id === 2)?.result?.tools;

test("tools/list returns the same tools in the same order", () => {
  assert.ok(Array.isArray(listed), "the server answered tools/list");
  assert.deepEqual(listed.map((t) => t.name), expected.map((t) => t.name));
});

for (const want of expected) {
  const got = listed?.find((t) => t.name === want.name);

  test(`${want.name}: title, description and annotations are unchanged`, () => {
    assert.equal(got?.title, want.title);
    assert.equal(got?.description, want.description.replace("{counties}", String(atlas.totals.counties)));
    assert.deepEqual(got?.annotations, want.annotations);
  });

  test(`${want.name}: arguments and required arguments are unchanged`, () => {
    assert.deepEqual(got?.inputSchema?.required ?? [], want.inputSchema.required ?? []);
    const { $schema, ...inputSchema } = got?.inputSchema ?? {};
    assert.deepEqual(inputSchema, want.inputSchema);
  });
}
