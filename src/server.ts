#!/usr/bin/env node
/**
 * @urbankitstudio/mcp-atlas
 *
 * MCP server exposing UrbanKit Studio's verified county parcel ArcGIS REST atlas.
 * Runs over stdio — compatible with Claude Desktop, Cursor, and any MCP client.
 *
 * Tools:
 *   list_counties       – list covered counties (optional state filter)
 *   find_county         – fuzzy-match a county, return endpoints + searchable fields
 *   get_parcel_endpoint – return the full REST service URL + ready sample query
 *   build_owner_query   – construct exact ArcGIS REST query for an owner name
 *   get_city_datasets   – a city's code-violation, building-permit and zoning-case
 *                         datasets, with a ready query URL for a street
 */

import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import {
  atlas,
  atlasIndex,
  slugify,
  countySlugFromName,
  countyHasEndpoint,
  coverageAnswer,
  coverageAnswerText,
  dataAge,
  queryFieldName,
} from "@urbankitstudio/atlas";
import type { CountyRecord, CountyRequestRef } from "@urbankitstudio/atlas";
import {
  ownerSearchPolicy,
  ownerWhereClause,
  ownerCoverageLabel,
  buildArcgisOwnerQuery,
  ownerQueryRowsNote,
  ownerTableNotes,
  escapeSqlLiteral,
  confidentialLine,
  excludedOwnersNote,
  fieldRoleLines,
  ownerAnswerRoleLines,
  parcelEndpointSamples,
  ownerRefusal,
  ownerLine,
  type OwnerSearchPolicy,
} from "./search-policy.js";
import { freeText, toolArgs } from "./tool-input.js";
import {
  getCityDatasets,
  CITY_REF_MAX_LEN,
  CITY_STATE_MAX_LEN,
  CITY_STREET_MAX_LEN,
} from "./city-datasets.js";

// Re-exported so the package's public surface is unchanged by the move.
export { escapeSqlLiteral };

const PKG_VERSION: string = JSON.parse(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8"),
).version;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// This server carries no network tool of its own, so a county it cannot serve
// (the atlas has no record, or records it with no public endpoint) gets the
// atlas package's coverage answer: why, when we checked, and the free request
// path on the hosted server. The text is the one the hosted MCP, the REST API
// and the `uks` CLI print, and it is pure, so every surface gives the same one.
function coverageText(record: CountyRecord | undefined, ref: CountyRequestRef): string | null {
  const block = coverageAnswer(record, ref);
  return block ? coverageAnswerText(block) : null;
}

function recordRef(c: CountyRecord): CountyRequestRef {
  return { state: c.state, county: c.county, fips: c.countyFips };
}

/** True when the text is a state abbreviation, name or slug ("il", "new york", "new-york"), in any case. */
function namesState(text: string): boolean {
  const t = text.trim().toLowerCase();
  return atlasIndex.states.some(
    (s) => s.abbrev.toLowerCase() === t || s.name.toLowerCase() === t || s.slug === slugify(t)
  );
}

/**
 * The state a request ref may carry: the caller's text when it names a state,
 * else "" so the answer asks for a FIPS code instead of sending a made-up
 * state_slug ("zz", "ill"). The hosted get_county_endpoint does the same.
 */
function refState(text: string): string {
  const t = text.trim();
  return namesState(t) ? t : "";
}

// Whether an owner query is offered, and how it is scoped, is decided ONLY in
// ./search-policy.ts. Matching the column name is not enough, and that gap cost
// a real trial user: they paid for owner data, ran Los Angeles County, got
// nothing back, and the atlas had said the field was there the whole time.

/** A shared layer's county predicate, printed so a caller ANDs it into any query of their own. */
function scopeLine(owner: OwnerSearchPolicy): string | null {
  return owner.scopeWhere
    ? `Scope: ${owner.scopeWhere} (shared layer; AND this into every query)`
    : null;
}

/**
 * The statement the publisher's terms require wherever its data is shown (a
 * credit line, or a disclaimer such as Springfield's for Greene MO), verbatim
 * and never shortened, on every answer about a county record that carries one,
 * with or without an endpoint. Empty when the record names none. The hosted
 * MCP, the REST API and the `uks` CLI key on the record the same way.
 */
function creditLine(c: CountyRecord): string {
  return c.credit ? `Data credit: ${c.credit}` : "";
}

/**
 * A record that answers for only part of its county says so (atlas 0.9.11,
 * `partialCoverage`), from the structured field and never from the notes text,
 * so an empty answer is not read as "no parcel here" for a place the record
 * does not cover. Since atlas 0.9.13 a not-covered place is one where the
 * record's parcel layer returns no owners; another endpoint of the record may
 * still be searchable by owner name there, so the line points to the notes.
 * Empty when the record covers its whole county.
 */
function partialCoverageLine(c: CountyRecord): string {
  const p = c.partialCoverage;
  if (!p) return "";
  const covers = p.covers.length > 0 ? `covers ${p.covers.join(", ")} only; ` : "";
  return `Partial coverage: ${covers}not covered: ${p.notCovered.join(", ")} (checked ${p.checked}). The parcel layer returns no owners in the places not covered; the notes say whether their owners can be searched another way.`;
}

/**
 * How old the endpoint's data is (atlas 0.9.44, `dataAsOf`), in the package's own sentences, so an agent can
 * tell its user when an owner may have changed. Empty when the record carries no date information.
 */
function dataAgeLine(ep: CountyRecord["endpoints"][number]): string {
  const age = dataAge(ep);
  return age ? `Data age: ${age.note}` : "";
}

function formatCountySummary(c: CountyRecord): string {
  if (!countyHasEndpoint(c)) {
    return [
      `${c.county}, ${c.stateName} (${c.state})`,
      `FIPS: ${c.countyFips ?? "n/a"}`,
      coverageText(c, recordRef(c)),
      c.notes ? `Notes: ${c.notes}` : "",
      partialCoverageLine(c),
      creditLine(c),
    ]
      .filter(Boolean)
      .join("\n");
  }
  const epSummary =
    c.endpoints
      .map((ep) => {
        const owner = ownerSearchPolicy(c, ep);
        const searchable = ep.searchFields
          .filter((sf) => sf.searchable)
          .map((sf) => `${queryFieldName(sf)} (${sf.label})`)
          .join(", ");
        const scope = scopeLine(owner);
        const confidential = confidentialLine(owner);
        const age = dataAgeLine(ep);
        return [
          `  URL: ${ep.url}`,
          `  Service: ${ep.serviceType}/layer ${ep.layerIndex}`,
          `  Status: ${ep.status} (verified ${ep.lastVerified})`,
          ...(age ? [`  ${age}`] : []),
          ...(scope ? [`  ${scope}`] : []),
          ...(confidential ? [`  ${confidential}`] : []),
          `  Searchable fields: ${searchable || "none"}`,
          ...fieldRoleLines(ep).map((l) => `  ${l}`),
          `  ${ownerLine(owner)}`,
          `  License: ${ep.license}`,
        ].join("\n");
      })
      .join("\n---\n");
  return [
    `${c.county}, ${c.stateName} (${c.state})`,
    `FIPS: ${c.countyFips ?? "n/a"}`,
    `Endpoints (${c.endpoints.length}):`,
    epSummary,
    c.notes ? `Notes: ${c.notes}` : "",
    partialCoverageLine(c),
    creditLine(c),
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

const server = new McpServer(
  // Read from package.json rather than restated here. This line said 0.1.0
  // while the package was 0.1.6 - six releases of drift, and every MCP client
  // that asked the server its version got the wrong answer.
  { name: "mcp-atlas", version: PKG_VERSION },
  {
    instructions:
      "UrbanKit Atlas MCP server. Use list_counties to discover coverage, find_county or get_parcel_endpoint to get the ArcGIS REST URL, and build_owner_query to construct a ready-to-fire owner-name lookup URL. get_city_datasets describes a covered city's code-violation, building-permit and zoning-case datasets and returns a ready query URL for a street; it holds no owner data. When an answer carries a 'Data credit:' line, the publisher requires that statement wherever its data is shown: show it verbatim with the county's results.",
  }
);

// ---------------------------------------------------------------------------
// Tool: list_counties
// ---------------------------------------------------------------------------

server.registerTool(
  "list_counties",
  {
    title: "List covered counties",
    description:
      `Browse what the atlas covers. Answers "is this county covered?" and "what can I search there?" with one line per county: state, name, slug, and whether owner-name search is available or the county publishes parcel numbers only. Deliberately returns NO endpoint URLs or field names; call get_parcel_endpoint for one county's technical record. Filter with a state abbreviation ('IL') or name ('Illinois'), or omit state for all ~${atlas.totals.counties} counties.`,
    inputSchema: toolArgs({
      state: freeText()
        .optional()
        .describe(
          "Optional: two-letter state abbreviation (e.g. 'IL') or full state name (e.g. 'Illinois')"
        ),
    }),
  },
  ({ state }) => {
    const stateFilter = state?.trim().toLowerCase();

    const rows: string[] = [];

    for (const stateEntry of atlasIndex.states) {
      if (!stateEntry.populated) continue;

      // Filter by state if provided
      if (stateFilter) {
        const matchAbbrev = stateEntry.abbrev.toLowerCase() === stateFilter;
        const matchName = stateEntry.name.toLowerCase() === stateFilter;
        const matchSlug = stateEntry.slug === slugify(stateFilter);
        if (!matchAbbrev && !matchName && !matchSlug) continue;
      }

      const stateFile = atlas.byStateSlug.get(stateEntry.slug);
      if (!stateFile) continue;

      const covered = stateFile.counties.filter(countyHasEndpoint);
      for (const c of covered) {
        // A caller scanning this column is deciding whether to spend a request.
        // ownerCoverageLabel documents what each label promises; "owner+APN"
        // means build_owner_query will actually return a URL.
        const ownerCoverage = ownerCoverageLabel(c);
        rows.push(
          `${c.state} | ${c.county.padEnd(20)} | ${c.countySlug.padEnd(24)} | ${ownerCoverage}`
        );
      }
    }

    if (rows.length === 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: stateFilter
              ? `No covered counties found for state "${state}". Check state name/abbreviation.`
              : "No counties found (unexpected — check atlas data).",
          },
        ],
      };
    }

    const header =
      "ST | County               | Slug                     | Coverage";
    const divider = "-".repeat(header.length);
    const totals = `\nTotal: ${rows.length} counties`;

    return {
      content: [
        {
          type: "text" as const,
          text: [header, divider, ...rows, divider, totals].join("\n"),
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool: find_county
// ---------------------------------------------------------------------------

server.registerTool(
  "find_county",
  {
    title: "Resolve an uncertain county reference",
    description:
      "Use when you do NOT already know the exact state and county. Fuzzy-matches one free-text reference ('Kane', 'Cook County IL', a misspelling, or a 5-digit FIPS code) against every covered county and names each county it matched, so an ambiguous reference comes back as a list to choose from rather than a silent guess. Each match carries that county's technical record, the same record get_parcel_endpoint returns for one county. Call get_parcel_endpoint directly whenever you already hold an exact state and county; come here only to turn a vague, misspelled or coded reference into definite ones.",
    inputSchema: toolArgs({
      query: freeText()
        .min(2)
        .describe(
          "County name, 'County Name State' (e.g. 'Kane IL'), or 5-digit FIPS code"
        ),
    }),
  },
  ({ query }) => {
    // Commas and any run of spaces are one space: "Cook County, IL". A tab or a
    // line break never gets here: the schema refuses it (./tool-input.ts).
    const q = query.toLowerCase().replace(/[\s,]+/g, " ").trim();
    if (q.length < 2) {
      return {
        content: [
          { type: "text" as const, text: "Give a county name, 'Name ST', or a 5-digit FIPS code." },
        ],
        isError: true,
      };
    }

    // FIPS lookup
    const isFips = /^\d{5}$/.test(q);

    const matches: CountyRecord[] = [];

    // Parse optional state suffix: "Kane IL", "Kane Illinois", "Kings New York". The
    // last two words are tried as a state first, then the last one; a tail that names
    // no state stays part of the county name, so "Kane County" and "Orleans Parish"
    // stay whole.
    let countyPart = q;
    let statePart: string | null = null;
    const words = q.split(" ");
    if (words.length > 2 && namesState(words.slice(-2).join(" "))) {
      countyPart = words.slice(0, -2).join(" ");
      statePart = words.slice(-2).join(" ");
    } else if (words.length > 1 && namesState(words[words.length - 1])) {
      countyPart = words.slice(0, -1).join(" ");
      statePart = words[words.length - 1];
    }

    for (const stateEntry of atlasIndex.states) {
      if (!stateEntry.populated) continue;
      const stateFile = atlas.byStateSlug.get(stateEntry.slug);
      if (!stateFile) continue;

      for (const county of stateFile.counties) {
        if (isFips) {
          if (county.countyFips === q) matches.push(county);
          continue;
        }

        if (statePart) {
          const stateOk =
            stateEntry.abbrev.toLowerCase() === statePart ||
            stateEntry.name.toLowerCase() === statePart ||
            stateEntry.slug === slugify(statePart);
          if (!stateOk) continue;
        }

        const slug = countySlugFromName(countyPart);
        if (
          county.countySlug === slug ||
          county.county.toLowerCase() === countyPart ||
          county.county.toLowerCase().startsWith(countyPart)
        ) {
          matches.push(county);
        }
      }
    }

    if (matches.length === 0) {
      // statePart is set only for a trailing word that names a state, so a junk
      // word ("Nowhere County ZZ") is never sent as the request's state_slug.
      const ref: CountyRequestRef = isFips
        ? { state: q.slice(0, 2), fips: q }
        : statePart
          ? { state: statePart, county: countyPart }
          : { state: "", county: q };
      return {
        content: [{ type: "text" as const, text: coverageText(undefined, ref) as string }],
      };
    }

    const text = matches.map(formatCountySummary).join("\n\n" + "=".repeat(60) + "\n\n");

    return {
      content: [
        {
          type: "text" as const,
          text: matches.length > 1 ? `${matches.length} matches:\n\n${text}` : text,
        },
      ],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_parcel_endpoint
// ---------------------------------------------------------------------------

server.registerTool(
  "get_parcel_endpoint",
  {
    title: "Get one county's parcel endpoint record",
    description:
      "The default lookup once the county is known. Takes an exact state and county and returns that county's ArcGIS REST service URL, layer index, searchable field names, verified owner/taxpayer field (or why no owner query is offered), the county's Scope predicate when the layer is shared statewide or regionally (AND it into any query of your own), the exclusion for owners the county flags confidential when the layer carries such a flag (AND it in too), a generic sample ?where=…&f=json query, and the UrbanKit deep-link. If the county name is uncertain, misspelled, or you hold only a FIPS code, call find_county first. To search for a named person or company, call build_owner_query rather than editing the sample query by hand.",
    inputSchema: toolArgs({
      state: freeText()
        .describe("Two-letter state abbreviation (e.g. 'IL') or full state name"),
      county: freeText()
        .describe("County name (e.g. 'Kane' or 'Kane County')"),
    }),
  },
  ({ state, county }) => {
    const stateSlug = slugify(state.trim());
    const countySlug = countySlugFromName(county.trim());

    // Try exact slug match first, then abbrev match
    let countyRecord: CountyRecord | undefined;

    for (const stateEntry of atlasIndex.states) {
      if (!stateEntry.populated) continue;
      const abbrevMatch =
        stateEntry.abbrev.toLowerCase() === state.trim().toLowerCase();
      const slugMatch = stateEntry.slug === stateSlug;
      const nameMatch = stateEntry.name.toLowerCase() === state.trim().toLowerCase();
      if (!abbrevMatch && !slugMatch && !nameMatch) continue;

      const stateFile = atlas.byStateSlug.get(stateEntry.slug);
      if (!stateFile) continue;

      countyRecord = stateFile.counties.find(
        (c) => c.countySlug === countySlug
      );
      if (countyRecord) break;
    }

    if (!countyRecord) {
      return {
        content: [
          {
            type: "text" as const,
            text: coverageText(undefined, { state: refState(state), county: county.trim() }) as string,
          },
        ],
      };
    }

    if (!countyHasEndpoint(countyRecord)) {
      return {
        content: [{ type: "text" as const, text: formatCountySummary(countyRecord) }],
      };
    }

    const lines: string[] = [
      `${countyRecord.county} County, ${countyRecord.stateName} (${countyRecord.state})`,
      `FIPS: ${countyRecord.countyFips ?? "n/a"}`,
      "",
    ];

    countyRecord.endpoints.forEach((ep, i) => {
      const owner = ownerSearchPolicy(countyRecord, ep);
      const ownerField = owner.field;
      const samples = parcelEndpointSamples(ep, owner);
      const scope = scopeLine(owner);
      const confidential = confidentialLine(owner);
      const age = dataAgeLine(ep);

      lines.push(`Endpoint ${i + 1}:`);
      lines.push(`  URL:         ${ep.url}`);
      lines.push(`  Service:     ${ep.serviceType}`);
      lines.push(`  Layer index: ${ep.layerIndex}`);
      lines.push(`  Layer name:  ${ep.layerName}`);
      lines.push(`  Status:      ${ep.status} (verified ${ep.lastVerified})`);
      if (age) lines.push(`  ${age}`);
      lines.push(`  CORS:        ${ep.corsEnabled === null ? "unknown" : ep.corsEnabled}`);
      lines.push(`  License:     ${ep.license}${ep.licenseUrl ? ` (${ep.licenseUrl})` : ""}`);
      if (scope) lines.push(`  ${scope}`);
      if (confidential) lines.push(`  ${confidential}`);
      lines.push("");
      lines.push("  Searchable fields:");
      ep.searchFields
        .filter((sf) => sf.searchable)
        .forEach((sf) => lines.push(`    ${queryFieldName(sf).padEnd(20)} – ${sf.label}`));
      for (const roleLine of fieldRoleLines(ep)) lines.push(`  ${roleLine}`);
      lines.push("");
      lines.push(`  ${ownerLine(owner)}`);
      // parcelEndpointSamples withholds the atlas's sample on any flagged
      // layer and on an owner layer with role columns; the sample owner query
      // carries the exclusion and asks for those columns.
      if (samples.atlas) {
        lines.push("");
        lines.push("  Sample query (from atlas):");
        lines.push(`    ${samples.atlas}`);
      }
      if (samples.owner) {
        lines.push("");
        lines.push('  Sample owner query (SMITH — replace with target name):');
        lines.push(`    ${samples.owner}`);
      }
      lines.push("");
      // The link opens the LAYER. An owner column that sits on the county's
      // owner table is no column of it, so it is not passed as the hint.
      lines.push(
        `  UrbanKit deep-link: https://urbankitstudio.com/tools/parcel-lookup?endpoint=${encodeURIComponent(ep.url)}${ownerField && !owner.join ? `&fieldHint=${ownerField}` : ""}`
      );
      if (i < countyRecord.endpoints.length - 1) lines.push("\n" + "-".repeat(40));
    });
    const partial = partialCoverageLine(countyRecord);
    if (partial) lines.push("", partial);
    const credit = creditLine(countyRecord);
    if (credit) lines.push("", credit);

    return {
      content: [{ type: "text" as const, text: lines.join("\n") }],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool: build_owner_query
// ---------------------------------------------------------------------------

server.registerTool(
  "build_owner_query",
  {
    title: "Build an owner-name search URL for one county",
    description:
      "The only tool that searches for a named owner. Fills a person or company name into that county's verified owner/taxpayer field as UPPER(field) LIKE UPPER('%NAME%'), a case-insensitive partial match, and returns a URL you can fetch or open in a browser. On a shared statewide or regional layer the county's scope predicate is ANDed in front, as (scope) AND UPPER(field) LIKE …, so only that county's rows come back. Where the layer carries the county's own confidential-owner flag (Texas Tax Code §25.025), flagged rows are excluded in the query, a row with no flag recorded counts as flagged, and the flag column is returned with each row. get_parcel_endpoint returns the endpoint and a generic sample query, not a name search, so come here for the name. This server does not execute the query and returns no parcel records: fetch the returned URL yourself. An endpoint is refused, with the reason, when a reviewed record says the county publishes no owner name or that owner names are withheld, when the layer serves no attribute search (query it by location instead), when its owner column is not searchable by name (use a parcel-id or location query instead), when the county restricts or doesn't publish a column that marks owners who must not be shown, or when the layer's confidential-owner flag is present but incomplete, so no exclusion can be built.",
    inputSchema: toolArgs({
      state: freeText()
        .describe("Two-letter state abbreviation (e.g. 'IL') or full state name"),
      county: freeText()
        .describe("County name (e.g. 'Kane' or 'Kane County')"),
      owner_name: freeText()
        .min(2)
        .describe("Owner/taxpayer name to search for (partial match, case-insensitive)"),
    }),
  },
  ({ state, county, owner_name }) => {
    const stateInput = state.trim();
    const countySlug = countySlugFromName(county.trim());

    let countyRecord: CountyRecord | undefined;

    for (const stateEntry of atlasIndex.states) {
      if (!stateEntry.populated) continue;
      const abbrevMatch =
        stateEntry.abbrev.toLowerCase() === stateInput.toLowerCase();
      const slugMatch = stateEntry.slug === slugify(stateInput);
      const nameMatch =
        stateEntry.name.toLowerCase() === stateInput.toLowerCase();
      if (!abbrevMatch && !slugMatch && !nameMatch) continue;

      const stateFile = atlas.byStateSlug.get(stateEntry.slug);
      if (!stateFile) continue;

      countyRecord = stateFile.counties.find(
        (c) => c.countySlug === countySlug
      );
      if (countyRecord) break;
    }

    if (!countyRecord) {
      return {
        content: [
          {
            type: "text" as const,
            text: coverageText(undefined, { state: refState(stateInput), county: county.trim() }) as string,
          },
        ],
      };
    }

    if (!countyHasEndpoint(countyRecord)) {
      return {
        content: [{ type: "text" as const, text: formatCountySummary(countyRecord) }],
      };
    }

    const results: string[] = [];

    for (const ep of countyRecord.endpoints) {
      const owner = ownerSearchPolicy(countyRecord, ep);
      const ownerField = owner.field;
      if (!ownerField) {
        // Refusing with the reason beats handing back a query that returns zero
        // rows forever, or one that hangs. The caller can then choose a
        // different county or query instead of concluding the owner is absent.
        const place = `${countyRecord.county}, ${countyRecord.stateName}`;
        results.push(`Endpoint: ${ep.url}\n${ownerRefusal(owner, place, ep)}`);
        continue;
      }

      const queryUrl = buildArcgisOwnerQuery(ep, owner, owner_name);
      const where = ownerWhereClause(ownerField, owner.scopeWhere, owner_name, owner.confidential);
      const scope = scopeLine(owner);
      const confidential = confidentialLine(owner);
      const age = dataAgeLine(ep);

      results.push(
        [
          `County:      ${countyRecord.county}, ${countyRecord.stateName}`,
          // "Owner field: <column>", and on an owner table where that column is.
          ownerLine(owner),
          ...(scope ? [scope] : []),
          ...(confidential ? [confidential] : []),
          ...(age ? [age] : []),
          `WHERE clause: ${where}`,
          ``,
          `Query URL:`,
          queryUrl,
          ``,
          `Notes:`,
          `  - ${ownerQueryRowsNote(ep)}`,
          // On an owner table: what the rows are and how to read them. The
          // caller fetches the URL, so the reading rules travel with it.
          ...ownerTableNotes(owner, ep).map((note) => `  - ${note}`),
          // The rows hold the layer's role columns, so the rules that say when to
          // hide a row go with the URL. An owner table has none of them.
          ...ownerAnswerRoleLines(owner, ep).map((line) => `  - ${line}`),
          ...(owner.confidential?.kind === "exclude"
            ? [
                `  - ${excludedOwnersNote(owner.confidential)}`,
              ]
            : []),
          `  - Partial name match (e.g. "SMITH" matches "SMITH JOHN" and "BLACKSMITH LLC")`,
          `  - Case-insensitive`,
          `  - Add &token=<your-token> if the service requires auth (this county is public)`,
        ].join("\n")
      );
    }

    // The URLs fetch the publisher's rows, so its statement goes with them.
    const credit = creditLine(countyRecord);
    if (credit) results.push(credit);

    return {
      content: [{ type: "text" as const, text: results.join("\n\n" + "=".repeat(60) + "\n\n") }],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_city_datasets
// ---------------------------------------------------------------------------

// The twin of the hosted MCP tool of the same name: same inputs and caps, same
// answers. The logic is in ./city-datasets.ts, which reads only the package's
// city exports and never fetches, so this server stays network-free.
server.registerTool(
  "get_city_datasets",
  {
    title: "Find a city's violation, permit and zoning datasets",
    description:
      "Find the public code-violation, building-permit and zoning-case datasets UrbanKit has verified for a U.S. city, and how to query them by street. Give a city slug or name (state optional), optionally a kind ('violations', 'permits' or 'zoning') and a street; omit city to list every covered city. Returns each dataset's endpoint (Socrata, ArcGIS, CKAN or CARTO), the address column it searches, its date field and filter, coverage notes, and a ready query URL you run yourself against the city's server. This server does not execute the query and returns no city records: fetch the returned URL yourself. Returns no owner data: for a parcel's owner use get_parcel_endpoint or build_owner_query.",
    inputSchema: toolArgs({
      city: freeText()
        .max(CITY_REF_MAX_LEN)
        .optional()
        .describe("City slug ('fort-worth') or name ('Fort Worth', 'Fort Worth, TX'). Omit to list covered cities."),
      state: freeText()
        .max(CITY_STATE_MAX_LEN)
        .optional()
        .describe("Optional 2-letter code or state name, for a name used in two states."),
      // zod's own enum error quotes the value it received, and the SDK prints
      // that error in the answer, so a kind carrying a line break would land
      // there raw. This message names the choices and never the input.
      kind: z
        .enum(["violations", "permits", "zoning"], {
          error: "kind must be violations, permits or zoning",
        })
        .optional(),
      street: freeText()
        .max(CITY_STREET_MAX_LEN)
        .optional()
        .describe("Optional street line only, e.g. 'Commerce' or '600 Commerce St'. A street name alone returns the most."),
    }),
  },
  ({ city, state, kind, street }) => {
    const result = getCityDatasets({ city, state, kind, street });
    return {
      content: [{ type: "text" as const, text: result.text }],
      ...(result.isError ? { isError: true } : {}),
    };
  }
);

// ---------------------------------------------------------------------------
// Connect and run
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // MCP protocol runs over stdin/stdout; stderr is safe for diagnostics
  process.stderr.write("mcp-atlas server started (stdio)\n");
}

main().catch((err: unknown) => {
  process.stderr.write(
    `mcp-atlas fatal error: ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
