/**
 * Every answer that gives an endpoint says how old its data is, in the sentences of the installed atlas
 * (`dataAge`, 0.9.44). The answers come from the built server over stdio, so this also fails when a tool
 * stops calling the helper.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { atlas, countyHasEndpoint, dataAge } from "@urbankitstudio/atlas";
import { ownerSearchPolicy } from "../dist/search-policy.js";

const SERVER = fileURLToPath(new URL("../dist/server.js", import.meta.url));

/** Start the built server and hand `run` a tool caller. */
async function withServer(run) {
  const proc = spawn(process.execPath, [SERVER], { stdio: ["pipe", "pipe", "ignore"] });
  const waiting = new Map();
  let buffer = "";
  let nextId = 1;
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    for (let nl = buffer.indexOf("\n"); nl !== -1; nl = buffer.indexOf("\n")) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const message = JSON.parse(line);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });
  const send = (message) => proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  const request = (method, params) =>
    new Promise((done, fail) => {
      const id = nextId++;
      const timer = setTimeout(() => fail(new Error(`no answer to ${method} within 30 s`)), 30_000);
      waiting.set(id, (message) => {
        clearTimeout(timer);
        done(message);
      });
      send({ id, method, params });
    });
  try {
    await request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "data-age-test", version: "0.0.0" },
    });
    send({ method: "notifications/initialized" });
    return await run(async (name, args) => (await request("tools/call", { name, arguments: args })).result?.content?.[0]?.text ?? "");
  } finally {
    proc.kill();
  }
}

/** The first county whose data is in this state and that has one endpoint and an owner query. */
function countyWith(outdated) {
  for (const file of atlas.byStateSlug.values()) {
    for (const c of file.counties) {
      if (!countyHasEndpoint(c) || c.endpoints.length !== 1) continue;
      const age = dataAge(c.endpoints[0]);
      if (age && age.outdated === outdated && ownerSearchPolicy(c, c.endpoints[0]).field) return { c, note: age.note };
    }
  }
  assert.fail(`fixture: a county with outdated === ${outdated} exists in the installed atlas`);
}

test("the three tools that give an endpoint print its data age, for outdated, current and undated data", async () => {
  const cases = [countyWith(true), countyWith(false), countyWith(null)];
  assert.match(cases[0].note, /treat this data as outdated/, "CONTROL: the outdated county's note says so");
  assert.equal(new Set(cases.map((x) => x.note)).size, 3, "CONTROL: three different notes");
  await withServer(async (call) => {
    for (const { c, note } of cases) {
      const answers = {
        find_county: await call("find_county", { query: `${c.county} ${c.state}` }),
        get_parcel_endpoint: await call("get_parcel_endpoint", { state: c.state, county: c.county }),
        build_owner_query: await call("build_owner_query", { state: c.state, county: c.county, owner_name: "SMITH" }),
      };
      for (const [tool, text] of Object.entries(answers)) {
        assert.ok(text.includes(c.endpoints[0].url), `CONTROL ${tool} ${c.id}: the answer gives the endpoint`);
        const lines = text.split("\n").map((l) => l.trim());
        assert.equal(lines.filter((l) => l === `Data age: ${note}`).length, 1, `${tool} says once how old ${c.id}'s data is`);
      }
    }
  });
});

test("every endpoint in the installed atlas has a data age, so no answer leaves it out", () => {
  const without = [];
  let endpoints = 0;
  for (const file of atlas.byStateSlug.values()) {
    for (const c of file.counties) {
      for (const ep of c.endpoints) {
        endpoints++;
        if (!dataAge(ep)) without.push(c.id);
      }
    }
  }
  assert.ok(endpoints >= 1299, `CONTROL: endpoints read: ${endpoints}`);
  assert.deepEqual(without, []);
});
