# Security notes for @urbankitstudio/mcp-atlas

This page describes what the server loads and what it can reach, so that you can check a
scanner's report against it. We last reviewed it on 2026-12-24 with
`@modelcontextprotocol/server` 2.6.0, zod 4.6.7 and `@urbankitstudio/atlas` 0.9.37.
`npm audit` reported 0 vulnerabilities that day.

## What gets installed

Installing this package adds six packages to your machine, counting this one:

| Package | What it does here |
|---|---|
| `@urbankitstudio/mcp-atlas` | This server |
| `@urbankitstudio/atlas` | The county and city data the server answers from |
| `@modelcontextprotocol/server` | The MCP protocol and the stdio transport |
| `@modelcontextprotocol/core` | The protocol's message schemas |
| `zod` | Checks tool arguments and protocol messages |
| `@opentelemetry/api` | Required by the MCP server package and loaded with it. This server sends no telemetry |

Version 0.4.21 installed 97 packages, because the older `@modelcontextprotocol/sdk` also
contains an HTTP server, OAuth support and a client that starts other programs.
`test/production-dependencies.test.mjs` fails if anything is added to the list above. It reads
the lockfile in our repository, which isn't part of the published package. If a later release
of the MCP server package adds a dependency, a new install gets it before our test can see it.
Run `npm ls --all` in your own project to see exactly what you have.

## What the server does when it runs

- **It makes no network requests.** Every answer comes from the installed atlas data, and
  the URLs in an answer are for you to open.
- **It starts no other programs** and runs no shell commands.
- **It reads one file through `node:fs`**, its own `package.json`, to report its version.
- **It loads four of Node's built-in modules**: `node:fs`, `node:path`, `node:url` and
  `node:process`.

We checked this in two ways on 2026-12-24. We searched our source and the installed packages
for network and process calls, and we recorded every socket, DNS lookup, `fetch` and process
start while the server answered 177 tool calls. The recorder logged nothing for the server.
In a second run we started a process, a socket, a DNS lookup and a `fetch` on purpose, and it
logged all four.

## What a scanner may still flag

- **Network access.** `@modelcontextprotocol/server` also contains code for HTTP servers.
  Its main file includes an HTTP transport, which this server never starts. A separate file,
  `dist/ext/events/node.mjs`, imports `node:http`, `node:https`, `node:net` and `node:dns`,
  and this server doesn't load it.
- **Dynamic code (`eval` or `new Function`).** zod uses the `Function` constructor to build
  faster validators, and it does so while this server runs. The copy of ajv inside
  `@modelcontextprotocol/server` contains a `new Function` call too, which didn't run in our
  check. The server doesn't need either one. When we started it with Node's
  `--disallow-code-generation-from-strings` option, it gave the same answers to the same 177 calls.
- **File system access.** This server reads its own `package.json`, as described above. The
  MCP server package also has `dist/ext/skills/node.mjs`, which imports `node:fs` and
  `node:fs/promises`, and this server doesn't load it.

## Libraries that npm audit can't see

`@modelcontextprotocol/server` 2.6.0 has these libraries built into its own files:

- ajv 8.18.0
- ajv-formats 3.0.1
- fast-uri 3.1.9
- fast-deep-equal 3.1.3
- json-schema-traverse 1.0.0
- @cfworker/json-schema 4.1.1
- content-type 1.0.5

`npm audit` reads the list of installed packages, so it doesn't check those copies. We ran it
on those exact versions separately on 2026-12-24 and it reported 0 vulnerabilities. A fix to
one of them reaches you when the MCP project releases a new version of its package, so check
these versions again whenever that package is updated.

## Tool arguments

Every free-text argument refuses control characters, line breaks and the characters that change
text direction, so nobody can use an argument to slip an extra line into the answer.

When you search by owner name, the server returns a query URL with the name inside a SQL
condition. It doubles any single quotes in the name first, so the name can't end its SQL string
early. `%` and `_` are not escaped. They work as wildcards, so a name that contains one can
match more owners than the exact text would.

## When a dependency gets an advisory

The published package has no lockfile, so a new install picks up the newest version that
each dependency's range allows. A fix released within those ranges reaches new installs
without a release from us. If you need a fix sooner, add an `overrides` entry to the
`package.json` of your own project. One in ours would have no effect on your install.
