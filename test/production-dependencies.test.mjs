/**
 * What installing this package brings with it, read from package-lock.json.
 *
 * An install of 0.4.20 came to 97 packages, among them express, hono, jose and
 * cross-spawn, which serve HTTP, handle OAuth tokens and start processes. A
 * stdio server uses none of that. The list below is the whole production tree,
 * so any new package fails here, whatever it is called. Before adding a name,
 * check what the package does and update SECURITY-NOTES.md.
 *
 * Usage: node --test test/production-dependencies.test.mjs   (or npm run test:policy)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ALLOWED = [
  "@modelcontextprotocol/core",
  "@modelcontextprotocol/server",
  "@opentelemetry/api",
  "@urbankitstudio/atlas",
  "zod",
];

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));

/** Package names in the lockfile that a production install gets (nested copies count once). */
const production = [
  ...new Set(
    Object.entries(lock.packages)
      .filter(([path, entry]) => path !== "" && !entry.dev)
      .map(([path]) => path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length)),
  ),
].sort();

test("the lockfile marks development packages, so the production list means something", () => {
  assert.equal(lock.packages["node_modules/typescript"]?.dev, true);
});

test("the production tree is exactly the reviewed packages", () => {
  assert.deepEqual(production, ALLOWED);
});
