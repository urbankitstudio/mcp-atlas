/**
 * Tests for the owner join (src/owner-join.ts and its use in
 * src/search-policy.ts and src/server.ts): a county whose owners sit in a
 * separate TABLE of its parcel service, joined to the parcel layer on a key.
 *
 * The bundled atlas (0.9.1) carries Sussex County DE, the first such record,
 * but the tests run on fixtures shaped like it, built in ./owner-join-fixture.mjs,
 * so every setting they need is under the test's own control. Nothing is fetched: this server builds URLs, and
 * the row-reading rules are exercised on rows written here.
 *
 * Runs against the BUILT modules (dist/), the same bytes that ship, so build
 * first. The last section drives the built server over stdio with the
 * fixtures preloaded into the atlas package (./owner-join-preload.mjs), which
 * is what shows the tool handlers call the policy.
 *
 * Usage:  node --test test/owner-join.test.mjs
 * Or via: npm run test:policy
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { atlas, countyHasEndpoint } from "@urbankitstudio/atlas";
import {
  ownerSearchPolicy,
  ownerWhereClause,
  ownerCoverageLabel,
  buildArcgisOwnerQuery,
  ownerQueryRowsNote,
  ownerTableNotes,
  parcelEndpointSamples,
  ownerRefusal,
  ownerLine,
  fieldRoleLines,
  ownerAnswerRoleLines,
  OWNER_UNSEARCHABLE_REASON,
} from "../dist/search-policy.js";
import {
  usableOwnerJoin,
  ownerJoinOutFields,
  ownerJoinRowCap,
  ownerCellMatches,
  verifyOwnerEcho,
  readOwnerJoinRows,
} from "../dist/owner-join.js";
import {
  LAYER_URL,
  TABLE_URL,
  WIRE_LAYER_URL,
  JOINED_COUNTY_NAME,
  WIRE_COUNTY_NAME,
  ownerTable,
  joinedEndpoint,
  plainEndpoint,
  wireEndpoint,
  roleEndpoint,
  ROLE_COUNTY_NAME,
  ROLE_REFUSED_COUNTY_NAME,
} from "./owner-join-fixture.mjs";

const PIN_ONLY_NOTE =
  "Note: this layer publishes no owner or taxpayer column - PIN-only lookup. Try searching by parcel number instead.";
const OUT_FIELDS = ["PIN", "FULLNAME", "Second_Owner_Name", "MAILINGADDRESS", "CITY", "STATE", "ZIPCODE"];
const SMITH_TABLE_QUERY =
  `${TABLE_URL}/query?where=UPPER(FULLNAME)%20LIKE%20UPPER('%25SMITH%25')` +
  `&outFields=PIN,FULLNAME,Second_Owner_Name,MAILINGADDRESS,CITY,STATE,ZIPCODE` +
  `&orderByFields=OBJECTID_1&returnGeometry=false&f=json&resultRecordCount=25`;

// ---------------------------------------------------------------------------
// The policy: the owner column is found on the table
// ---------------------------------------------------------------------------

test("a joined record is offered an owner query on its table, never the PIN-only refusal", () => {
  const ep = joinedEndpoint();
  const p = ownerSearchPolicy({}, ep);
  assert.deepEqual(p, {
    kind: "offered",
    field: "FULLNAME",
    reason: null,
    scopeWhere: null,
    confidential: null,
    join: ep.ownerJoin,
    roleColumns: [],
  });
  assert.equal(ownerCoverageLabel({ endpoints: [ep] }), "owner+APN");
  assert.notEqual(buildArcgisOwnerQuery(ep, p, "SMITH"), "", "build_owner_query gets a URL");
  assert.ok(!ownerLine(p).includes("NONE"), ownerLine(p));

  // CONTROL: the same layer without its table is the PIN-only layer 0.3.12 saw.
  const plain = plainEndpoint();
  const q = ownerSearchPolicy({}, plain);
  assert.equal(q.kind, "no_owner_column");
  assert.equal(q.join, null);
  assert.equal(ownerRefusal(q, "Somewhere, Delaware", plain), PIN_ONLY_NOTE);
  assert.equal(ownerCoverageLabel({ endpoints: [plain] }), "APN only");
});

test("the layer's own owner column wins: a record that documents one keeps its layer query, join or not", () => {
  const searchFields = [
    { name: "Name", label: "PIN", searchable: true },
    { name: "OWNER", label: "Owner", searchable: true },
  ];
  const ep = joinedEndpoint({ searchFields });
  const p = ownerSearchPolicy({}, ep);
  assert.equal(p.field, "OWNER");
  assert.equal(p.join, null);
  const url = buildArcgisOwnerQuery(ep, p, "SMITH");
  assert.ok(url.startsWith(`${LAYER_URL}/query?`), url);
  assert.ok(!url.includes("orderByFields"), url);
  // An unsearchable owner column on the layer is the layer's refusal, with its own advice.
  const hidden = joinedEndpoint({ searchFields: [searchFields[0], { ...searchFields[1], searchable: false }] });
  const h = ownerSearchPolicy({}, hidden);
  assert.equal(h.kind, "owner_unsearchable");
  assert.equal(h.join, null);
  assert.equal(ownerLine(h), "Owner field: not searchable by name (column exists; use a parcel-id or location query)");
});

test("a table whose owner columns are all unsearchable is refused with the table named, not sent to the layer", () => {
  const fields = ownerTable().fields.map((f) => (/Owner/.test(f.label) ? { ...f, searchable: false } : f));
  const ep = joinedEndpoint({ ownerJoin: ownerTable({ fields }) });
  const p = ownerSearchPolicy({}, ep);
  assert.equal(p.kind, "owner_unsearchable");
  assert.equal(p.field, null);
  assert.equal(p.reason, OWNER_UNSEARCHABLE_REASON);
  assert.equal(p.join, ep.ownerJoin);
  assert.equal(buildArcgisOwnerQuery(ep, p, "SMITH"), "");
  assert.deepEqual(ownerTableNotes(p, ep), []);
  assert.equal(
    ownerRefusal(p, "Somewhere, Delaware", ep),
    `OWNER COLUMN NOT SEARCHABLE BY NAME for Somewhere, Delaware: ${OWNER_UNSEARCHABLE_REASON}\n` +
      `The owner column is in the county's owner table (${TABLE_URL}), not on the parcel layer, so a parcel-id or location query on the layer returns no owner. No owner query is offered here.`,
  );
  assert.equal(
    ownerLine(p),
    "Owner field: not searchable by name (column exists in the county's owner table, not on this layer; a parcel-id or location query here returns no owner)",
  );
  assert.equal(ownerCoverageLabel({ endpoints: [ep] }), "APN only (owner column not searchable)");
});

// ---------------------------------------------------------------------------
// The query: the table, by attribute, in a stable order
// ---------------------------------------------------------------------------

test("the owner query goes to the table URL, never the layer, and carries no geometry parameter", () => {
  const ep = joinedEndpoint();
  const raw = buildArcgisOwnerQuery(ep, ownerSearchPolicy({}, ep), "SMITH");
  assert.equal(raw, SMITH_TABLE_QUERY);
  assert.ok(raw.startsWith(`${TABLE_URL}/query?`), raw);
  assert.ok(!raw.startsWith(LAYER_URL), raw);
  const url = new URL(raw);
  assert.deepEqual(
    [...url.searchParams.keys()],
    ["where", "outFields", "orderByFields", "returnGeometry", "f", "resultRecordCount"],
    "an attribute query and nothing else",
  );
  for (const spatial of ["geometry", "geometryType", "spatialRel", "inSR", "distance", "units"]) {
    assert.equal(url.searchParams.has(spatial), false, spatial);
  }
  assert.equal(url.searchParams.get("returnGeometry"), "false");
  assert.equal(url.searchParams.get("where"), "UPPER(FULLNAME) LIKE UPPER('%SMITH%')");
});

test("the table query is ordered by the join's orderField and pages as every paging layer does", () => {
  const ep = joinedEndpoint({ ownerJoin: ownerTable({ orderField: "ROW_SEQ" }) });
  const url = new URL(buildArcgisOwnerQuery(ep, ownerSearchPolicy({}, ep), "SMITH"));
  assert.equal(url.searchParams.get("orderByFields"), "ROW_SEQ");
  assert.equal(url.searchParams.get("resultRecordCount"), "25");
  assert.equal(url.searchParams.has("resultOffset"), false, "the first page carries no offset");
  assert.equal(ownerQueryRowsNote(ep), "Returns up to 25 records");
});

test("the table query asks for the parcel key and the owner and mailing columns, not the row label", () => {
  const join = ownerTable();
  assert.deepEqual(ownerJoinOutFields(join, "FULLNAME"), OUT_FIELDS);
  // A table column the registry marks unsearchable is not requested, the key always is.
  const fields = join.fields.map((f) => (f.name === "PIN" || f.name === "ZIPCODE" ? { ...f, searchable: false } : f));
  assert.deepEqual(
    ownerJoinOutFields(ownerTable({ fields }), "FULLNAME"),
    OUT_FIELDS.filter((f) => f !== "ZIPCODE"),
  );
});

test("an owner name cannot leave the SQL literal on the table query either", () => {
  const ep = joinedEndpoint();
  const p = ownerSearchPolicy({}, ep);
  const where = new URL(buildArcgisOwnerQuery(ep, p, "O'NEIL') OR 1=1 --")).searchParams.get("where");
  assert.equal(where, "UPPER(FULLNAME) LIKE UPPER('%O''NEIL'') OR 1=1 --%')");
  assert.equal(where, ownerWhereClause(p.field, p.scopeWhere, "O'NEIL') OR 1=1 --", p.confidential));
});

// ---------------------------------------------------------------------------
// Reading the rows: the owner echo, the dedupe, the row cap
// ---------------------------------------------------------------------------

const feature = (attributes) => ({ attributes });
const MAILING = { Second_Owner_Name: null, MAILINGADDRESS: "1 EXAMPLE ST", CITY: "ANYTOWN", STATE: "DE", ZIPCODE: "19900" };
const row = (pin, owner, extra = {}) => feature({ PIN: pin, FULLNAME: owner, ...MAILING, ...extra });
const read = (features, join = ownerTable(), name = "SMITH") => readOwnerJoinRows(join, "FULLNAME", name, features);

test("integrity: one stray row whose owner does not hold the searched name refuses the whole response", () => {
  const honest = [row("1-00", "SMITH EXAMPLE A"), row("2-00", "BLACKSMITH EXAMPLE LLC")];
  // CONTROL: the honest rows alone are read, one key each.
  const ok = read(honest);
  assert.equal(ok.ok, true);
  assert.deepEqual([...ok.byKey.keys()], ["1-00", "2-00"]);
  assert.deepEqual(ok.byKey.get("1-00"), { state: "joined", rows: [honest[0].attributes] });

  const refused = read([...honest, row("3-00", "JONES EXAMPLE B")]);
  assert.deepEqual(refused, { ok: false, reason: "join-integrity" }, "no row of the response is handed back");
});

test("integrity: a table that ignored the where clause is refused wherever the stray row sits", () => {
  const stray = row("9-00", "UNRELATED EXAMPLE OWNER");
  const match = row("1-00", "SMITH EXAMPLE A");
  for (const features of [[stray], [stray, match], [match, stray, match]]) {
    assert.deepEqual(read(features), { ok: false, reason: "join-integrity" });
  }
  assert.equal(verifyOwnerEcho([stray.attributes, match.attributes], "FULLNAME", "SMITH"), false);
  assert.equal(verifyOwnerEcho([match.attributes], "FULLNAME", "SMITH"), true, "CONTROL");
  assert.equal(read([]).ok, true, "CONTROL: no rows is an honest empty answer");
});

test("integrity: a row with no owner cell, a blank owner or no attributes fails the echo", () => {
  const match = row("1-00", "SMITH EXAMPLE A");
  for (const bad of [
    row("2-00", null),
    row("2-00", ""),
    row("2-00", 12345),
    feature({ PIN: "2-00" }),
    feature(null),
    {},
    null,
    "SMITH",
  ]) {
    assert.deepEqual(read([match, bad]), { ok: false, reason: "join-integrity" });
  }
  // The echo reads the column that was searched, not another owner column of the row.
  const second = row("2-00", "JONES EXAMPLE B", { Second_Owner_Name: "SMITH EXAMPLE A" });
  assert.deepEqual(read([match, second]), { ok: false, reason: "join-integrity" });
});

test("the echo is the predicate that was sent: any case, a partial match, LIKE wildcards, accents folded", () => {
  assert.equal(ownerCellMatches("Smith Example A", "SMITH"), true);
  assert.equal(ownerCellMatches("BLACKSMITH EXAMPLE LLC", "smith"), true);
  assert.equal(ownerCellMatches("JONES EXAMPLE B", "SMITH"), false);
  assert.equal(ownerCellMatches("SMITH", "SMITH EXAMPLE"), false, "the cell must hold the whole searched name");
  // % and _ are wildcards on the county's server, so they are wildcards here.
  assert.equal(ownerCellMatches("SMYTH EXAMPLE", "SM_TH"), true);
  assert.equal(ownerCellMatches("SMTH EXAMPLE", "SM_TH"), false);
  assert.equal(ownerCellMatches("SMITH AND EXAMPLE", "SMITH%EXAMPLE"), true);
  assert.equal(ownerCellMatches("EXAMPLE AND SMITH", "SMITH%EXAMPLE"), false);
  assert.equal(ownerCellMatches("A.B (C) [D] * E", "(C) [D] *"), true, "other punctuation is literal");
  assert.equal(ownerCellMatches("JOSÉ EXAMPLE", "jose"), true);
  assert.equal(ownerCellMatches("JOSE EXAMPLE", "JOSÉ"), true);
  for (const notText of [null, undefined, 7, {}, ["SMITH"]]) assert.equal(ownerCellMatches(notText, "SMITH"), false);
});

test("dedupe: rows of one key that serve the same owner and mailing values are one row, whatever their row label", () => {
  const features = [
    row("1-00", "SMITH EXAMPLE A", { PINWASSEMENTUNIT: "1-00-1", OBJECTID_1: 11, a_account: "A1" }),
    row("1-00", "SMITH EXAMPLE A", { PINWASSEMENTUNIT: "1-00-2", OBJECTID_1: 12, a_account: "A2" }),
    row("1-00", "smith example a ", { PINWASSEMENTUNIT: "1-00-3", MAILINGADDRESS: " 1 example st" }),
    row("1-00", "SMITH EXAMPLE A", { PINWASSEMENTUNIT: "1-00-4", Second_Owner_Name: "" }),
    row("1-00", "SMITH EXAMPLE A", { MAILINGADDRESS: "9 OTHER RD" }),
    row("2-00", "SMITH EXAMPLE A"),
  ];
  const result = read(features);
  assert.equal(result.ok, true);
  const one = result.byKey.get("1-00");
  assert.equal(one.state, "joined");
  // Five rows, two served records: the first four differ only in what is not
  // served (the row label, the object id, an account), in case or in padding.
  assert.deepEqual(one.rows.map((r) => r.MAILINGADDRESS), ["1 EXAMPLE ST", "9 OTHER RD"]);
  assert.deepEqual(Object.keys(one.rows[0]), OUT_FIELDS, "a column that was not asked for is dropped from the row");
  // The same content under another key is that key's own row.
  assert.deepEqual(result.byKey.get("2-00"), { state: "joined", rows: [features[5].attributes] });
});

// The de-duplication is UrbanKit Studio's dedupeJoinRows: cells compare as
// visibleText(String(cell).normalize("NFKC")).toUpperCase(), and a row whose
// values another kept row of the key carries is dropped.
const bare = (pin, owner, mailing) => feature({ PIN: pin, FULLNAME: owner, MAILINGADDRESS: mailing });
const keyRows = (features, name = "SMITH", join = ownerTable(), pin = "1-00") => {
  const result = read(features, join, name);
  assert.equal(result.ok, true);
  return result.byKey.get(pin);
};
const ownerNames = (state) => state.rows.map((r) => r.FULLNAME);

test("dedupe: precomposed and decomposed accents are one row, kept as the county wrote it", () => {
  const precomposed = "PE\u00d1A EXAMPLE";
  const decomposed = "PEN\u0303A EXAMPLE";
  assert.notEqual(precomposed, decomposed, "fixture: two spellings of one name");
  assert.equal(precomposed.normalize("NFKC"), decomposed.normalize("NFKC"));
  for (const order of [[precomposed, decomposed], [decomposed, precomposed]]) {
    const one = keyRows(order.map((owner) => bare("1-00", owner, "1 EXAMPLE ST")), "PE");
    assert.equal(one.state, "joined");
    assert.deepEqual(ownerNames(one), [order[0]], "first occurrence, as written");
  }
});

test("dedupe: a zero-width space or a doubled inner space does not make a second row", () => {
  const one = keyRows([
    bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST"),
    bare("1-00", "SMITH  EXAMPLE", "1 EXAMPLE ST"),
    bare("1-00", "SMITH\u200b EXAMPLE", "1 EXAMPLE ST"),
    bare("1-00", "SMITH EXAMPLE\u200b", "1  EXAMPLE ST"),
  ]);
  assert.equal(one.state, "joined");
  assert.deepEqual(ownerNames(one), ["SMITH EXAMPLE"]);
  // CONTROL: a real difference of text is still a second row.
  const two = keyRows([bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLES", "1 EXAMPLE ST")]);
  assert.equal(two.rows.length, 2);
});

test("dedupe: a format character that is not default-ignorable is invisible too (U+0600)", () => {
  const one = keyRows([bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE\u0600", "1 EXAMPLE ST")]);
  assert.equal(one.state, "joined");
  assert.deepEqual(ownerNames(one), ["SMITH EXAMPLE"]);
});

test("dedupe: the owner echo is accent-insensitive, the de-duplication is not: two spellings, two rows", () => {
  const one = keyRows([bare("1-00", "PE\u00d1A EXAMPLE", "1 EXAMPLE ST"), bare("1-00", "PENA EXAMPLE", "1 EXAMPLE ST")], "PENA");
  assert.equal(one.state, "joined", "both rows pass the echo of PENA");
  assert.deepEqual(ownerNames(one), ["PE\u00d1A EXAMPLE", "PENA EXAMPLE"]);
});

test("dedupe: the same owner with and without the mailing line is one row, in either order", () => {
  const withLine = bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST");
  for (const without of [bare("1-00", "SMITH EXAMPLE", null), bare("1-00", "smith example", ""), bare("1-00", "SMITH EXAMPLE", "\u200b "), feature({ PIN: "1-00", FULLNAME: "SMITH EXAMPLE" })]) {
    for (const order of [[withLine, without], [without, withLine]]) {
      const one = keyRows(order);
      assert.equal(one.state, "joined");
      assert.deepEqual(one.rows, [withLine.attributes], "the row that carries the mailing line is the one kept");
    }
  }
});

test("dedupe: two named owners sharing a mailing address are two rows", () => {
  const one = keyRows([bare("1-00", "SMITH EXAMPLE A", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE B", "1 EXAMPLE ST")]);
  assert.deepEqual(ownerNames(one), ["SMITH EXAMPLE A", "SMITH EXAMPLE B"]);
});

test("dedupe: one owner at two mailing addresses is two rows", () => {
  const one = keyRows([bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE", "9 OTHER RD")]);
  assert.deepEqual(one.rows.map((r) => r.MAILINGADDRESS), ["1 EXAMPLE ST", "9 OTHER RD"]);
});

test("dedupe: an all-empty row beside a real one is dropped, and a key whose only row is empty keeps it", () => {
  // A blank owner cell passes the echo only for a search that is itself a wildcard.
  const empty = feature({ PIN: "1-00", FULLNAME: "", MAILINGADDRESS: null });
  const blank = feature({ PIN: "1-00", FULLNAME: "\u200b ", MAILINGADDRESS: "\u2800" });
  const real = bare("1-00", "SMITH EXAMPLE", "1 EXAMPLE ST");
  for (const order of [[empty, real], [real, empty], [blank, real, empty], [real, blank]]) {
    const one = keyRows(order, "%");
    assert.equal(one.state, "joined");
    assert.deepEqual(one.rows, [real.attributes]);
  }
  // CONTROL: the empty row is read as a row of its own when nothing else is there.
  const alone = keyRows([empty], "%");
  assert.deepEqual(alone, { state: "joined", rows: [empty.attributes] });
  const twoEmpty = keyRows([empty, blank], "%");
  assert.deepEqual(twoEmpty, { state: "joined", rows: [empty.attributes] }, "two empty rows are one empty row");
});

test("cap: the ceiling counts the rows left after subsumption", () => {
  const join = ownerTable();
  assert.equal(ownerJoinRowCap(join), 3, "fixture: the cap");
  const three = [bare("1-00", "SMITH EXAMPLE A", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE B", "2 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE C", "3 EXAMPLE ST")];
  // Three records plus a copy of one without its mailing line and an empty row: five rows, three records.
  const padded = [...three, bare("1-00", "SMITH EXAMPLE A", null), feature({ PIN: "1-00", FULLNAME: "", MAILINGADDRESS: null })];
  const left = keyRows(padded, "%", join);
  assert.equal(left.state, "joined");
  assert.deepEqual(ownerNames(left), ["SMITH EXAMPLE A", "SMITH EXAMPLE B", "SMITH EXAMPLE C"]);
  // CONTROL: a fourth record that nothing subsumes is over the ceiling.
  assert.deepEqual(keyRows([...padded, bare("1-00", "SMITH EXAMPLE D", "4 EXAMPLE ST")], "%", join), { state: "ambiguous", count: 4 });
  // With a ceiling of one, one owner once with and once without a mailing line is still one record.
  const single = ownerTable({ multiple: undefined, maxRowsPerKey: undefined });
  const pair = keyRows([bare("1-00", "SMITH EXAMPLE A", null), bare("1-00", "SMITH EXAMPLE A", "1 EXAMPLE ST")], "SMITH", single);
  assert.equal(pair.state, "joined");
  assert.equal(pair.rows.length, 1);
  assert.deepEqual(keyRows([bare("1-00", "SMITH EXAMPLE A", "1 EXAMPLE ST"), bare("1-00", "SMITH EXAMPLE B", "1 EXAMPLE ST")], "SMITH", single), { state: "ambiguous", count: 2 });
});

test("cap: a key with more different rows than maxRowsPerKey is withheld, and the other keys are still read", () => {
  const owners = (pin, n) => Array.from({ length: n }, (_, i) => row(pin, `SMITH EXAMPLE ${i + 1}`));
  const join = ownerTable();
  assert.equal(ownerJoinRowCap(join), 3, "fixture: the cap");
  const result = read([...owners("1-00", 3), ...owners("2-00", 4), ...owners("3-00", 1)], join);
  assert.equal(result.ok, true);
  assert.equal(result.byKey.get("1-00").state, "joined", "CONTROL: exactly the cap is served");
  assert.equal(result.byKey.get("1-00").rows.length, 3);
  assert.deepEqual(result.byKey.get("2-00"), { state: "ambiguous", count: 4 }, "over the cap: none of its rows");
  assert.equal(result.byKey.get("3-00").rows.length, 1);
  // The cap counts what is left after the dedupe: four rows, three records.
  const repeated = read([...owners("4-00", 3), row("4-00", "SMITH EXAMPLE 1")], join);
  assert.equal(repeated.byKey.get("4-00").state, "joined");
  assert.equal(repeated.byKey.get("4-00").rows.length, 3);
});

test("cap: without multiple rows a key with two different owners has no single owner", () => {
  const single = ownerTable({ multiple: undefined, maxRowsPerKey: undefined });
  assert.equal(ownerJoinRowCap(single), 1);
  const result = read(
    [row("1-00", "SMITH EXAMPLE A"), row("1-00", "SMITH EXAMPLE B"), row("2-00", "SMITH EXAMPLE A"), row("2-00", "SMITH EXAMPLE A")],
    single,
  );
  assert.deepEqual(result.byKey.get("1-00"), { state: "ambiguous", count: 2 });
  assert.equal(result.byKey.get("2-00").state, "joined", "two rows, one record");
  // A ceiling that is not a positive integer, or one without multiple, is 1.
  for (const overrides of [{ maxRowsPerKey: 0 }, { maxRowsPerKey: 2.5 }, { maxRowsPerKey: "3" }, { multiple: undefined }]) {
    assert.equal(ownerJoinRowCap(ownerTable(overrides)), 1, JSON.stringify(overrides));
  }
});

test("a matching row with no usable key is tied to no parcel: counted, not served", () => {
  const result = read([
    row("1-00", "SMITH EXAMPLE A"),
    row("  ", "SMITH EXAMPLE B"),
    row(null, "SMITH EXAMPLE C"),
    row(2 ** 53, "SMITH EXAMPLE D"),
    row(" 2-00 ", "SMITH EXAMPLE E"),
    row(300, "SMITH EXAMPLE F"),
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.unkeyed, 3);
  assert.deepEqual([...result.byKey.keys()], ["1-00", "2-00", "300"], "a key is trimmed, nothing else");
});

test("a key of only invisible characters is blank, as the UrbanKit Studio engine reads it: counted, not served", () => {
  const result = read([
    row("1-00", "SMITH EXAMPLE A"),
    row("\u200b", "SMITH EXAMPLE B"),
    row("\u0000", "SMITH EXAMPLE C"),
    row("\u00ad", "SMITH EXAMPLE D"),
    row("\u2800", "SMITH EXAMPLE E"),
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.unkeyed, 4);
  assert.deepEqual([...result.byKey.keys()], ["1-00"]);
});

// ---------------------------------------------------------------------------
// When a join may not be used: the validator's J8, held again at run time
// ---------------------------------------------------------------------------

const restricted = (field) => ({
  capabilityOverrides: { [field]: { status: "restricted", basis: { type: "county_policy", note: "The county withholds it." } } },
});
const withWireName = (fields, name) => fields.map((f) => (f.name === name ? { ...f, wireName: `SDE.t.${name}` } : f));
const COMPANIONS = [
  ["the county restricts the owner mailing address", restricted("owner_mailing_address"), {}],
  ["the county restricts the owner name", restricted("owner_name"), {}],
  ["scopeWhere", {}, { scopeWhere: "CNTY=5" }],
  ["sharedService", {}, { sharedService: true }],
  ["confidentialFlag", {}, { confidentialFlag: { field: "CONF", values: ["Y"], safeValues: ["N"] } }],
  ["supportsPagination false", {}, { supportsPagination: false, maxRecordCount: 1000 }],
  ["attributeSearch unsupported", {}, { attributeSearch: "unsupported" }],
  ["a wireName on the layer", {}, { searchFields: withWireName(joinedEndpoint().searchFields, "Name") }],
  ["a wireName on the table", {}, { ownerJoin: ownerTable({ fields: withWireName(ownerTable().fields, "FULLNAME") }) }],
];

test("CONTROL: the fixture with none of the J8 companions is a usable join", () => {
  const ep = joinedEndpoint();
  assert.equal(usableOwnerJoin({}, ep), ep.ownerJoin);
  assert.equal(ownerSearchPolicy({}, ep).join, ep.ownerJoin);
});

for (const [label, county, overrides] of COMPANIONS) {
  test(`J8 companion (${label}): the join is not used and the record is served as its plain layer`, () => {
    const ep = joinedEndpoint(overrides);
    const plain = plainEndpoint(overrides);
    assert.ok(ep.ownerJoin, "fixture: the record carries a join");
    assert.equal(plain.ownerJoin, undefined, "fixture: the plain twin carries none");
    assert.equal(usableOwnerJoin(county, ep), null);
    const p = ownerSearchPolicy(county, ep);
    const q = ownerSearchPolicy(county, plain);
    assert.equal(p.join, null);
    assert.equal(p.field, null, "the layer documents no owner column, so none is offered");
    assert.deepEqual(p, q, "the policy of the same record without its ownerJoin");
    assert.equal(buildArcgisOwnerQuery(ep, p, "SMITH"), "", "no query, so the table is never asked");
    assert.deepEqual(ownerTableNotes(p, ep), []);
    const text = [ownerLine(p), ownerRefusal(p, "Somewhere, Delaware", ep)].join("\n");
    assert.equal(text, [ownerLine(q), ownerRefusal(q, "Somewhere, Delaware", plain)].join("\n"));
    assert.ok(!text.includes(TABLE_URL), "the table is not named");
    assert.equal(ownerCoverageLabel({ ...county, endpoints: [ep] }), ownerCoverageLabel({ ...county, endpoints: [plain] }));
  });
}

for (const [label, ownerJoin] of [
  ["no orderField", ownerTable({ orderField: undefined })],
  ["a blank url", ownerTable({ url: " " })],
  ["fields that are not a list", ownerTable({ fields: "PIN,FULLNAME" })],
  ["a field with no name", ownerTable({ fields: [...ownerTable().fields, { label: "Owner", searchable: true }] })],
  ["a key that is not one of its fields", ownerTable({ key: "PARCELNO" })],
  ["null", null],
]) {
  test(`a join record no query can be built from (${label}) is not used`, () => {
    const ep = joinedEndpoint({ ownerJoin });
    assert.equal(usableOwnerJoin({}, ep), null);
    const p = ownerSearchPolicy({}, ep);
    assert.equal(p.kind, "no_owner_column");
    assert.equal(p.join, null);
    assert.equal(buildArcgisOwnerQuery(ep, p, "SMITH"), "");
  });
}

// ---------------------------------------------------------------------------
// What an agent reads
// ---------------------------------------------------------------------------

test("the Owner line names the table and how its key ties to the layer", () => {
  const ep = joinedEndpoint();
  assert.equal(
    ownerLine(ownerSearchPolicy({}, ep)),
    `Owner field: FULLNAME (in the county's owner table ${TABLE_URL}, not on this layer; the table's PIN is this layer's Name)`,
  );
});

test("the notes under a table query give the reading rules readOwnerJoinRows holds, with the record's own names", () => {
  const ep = joinedEndpoint();
  const p = ownerSearchPolicy({}, ep);
  assert.deepEqual(ownerTableNotes(p, ep), [
    `The rows come from the county's owner table, not the parcel layer: each is one ownership record with no geometry, and its PIN is the parcel's Name on the parcel layer ${LAYER_URL}`,
    "Check every row before using any: each must hold the searched name in FULLNAME. If one does not, the table did not apply the where clause, so discard the whole response and show none of its owners",
    "One PIN can hold several rows: de-duplicate them by the values you read, compared without regard to letter case, invisible characters or runs of whitespace (never by a row label, which is not unique), and drop a row whose values another row of the PIN already carries (the same owner once with and once without a mailing line is one record). A PIN left with more than 3 different rows has no owner you can state: show none of its rows",
    "A row whose PIN is blank, or holds only invisible characters, belongs to no parcel: show none of it",
    "For more rows add &resultOffset=25 (then 50, and so on) and keep orderByFields=OBJECTID_1, which holds the pages in one order",
  ]);
  // The numbers and names in the notes are the query's and the reader's own.
  const url = new URL(buildArcgisOwnerQuery(ep, p, "SMITH"));
  const notes = ownerTableNotes(p, ep).join("\n");
  assert.ok(notes.includes(`&resultOffset=${url.searchParams.get("resultRecordCount")} `));
  assert.ok(notes.includes(`orderByFields=${url.searchParams.get("orderByFields")},`));
  assert.ok(notes.includes(`more than ${ownerJoinRowCap(ep.ownerJoin)} different rows`));
  // Without multiple rows the cap is one, and the note says so.
  const single = joinedEndpoint({ ownerJoin: ownerTable({ multiple: undefined, maxRowsPerKey: undefined }) });
  assert.equal(
    ownerTableNotes(ownerSearchPolicy({}, single), single)[2],
    "One PIN can hold several rows: de-duplicate them by the values you read, compared without regard to letter case, invisible characters or runs of whitespace (never by a row label, which is not unique), and drop a row whose values another row of the PIN already carries (the same owner once with and once without a mailing line is one record). A PIN left with more than one different row has no single owner: show none of its rows",
  );
});

test("get_parcel_endpoint's sample owner query on a joined record is the table query", () => {
  const ep = joinedEndpoint();
  const samples = parcelEndpointSamples(ep, ownerSearchPolicy({}, ep));
  assert.equal(samples.owner, SMITH_TABLE_QUERY);
  assert.equal(samples.atlas, ep.sampleQuery, "the atlas's own sample, a parcel-id query on the layer, stays");
});

// ---------------------------------------------------------------------------
// A record with no join behaves exactly as before
// ---------------------------------------------------------------------------

test("a join-less record's policy, request and texts are byte-identical to 0.3.12's", () => {
  const ep = {
    url: "https://gis.example.gov/arcgis/rest/services/P/MapServer/0",
    searchFields: [
      { name: "PARCEL_ID", label: "Parcel", searchable: true },
      { name: "OWNER_NAME", label: "Owner", searchable: true },
      { name: "MAIL_ADDR", label: "Mailing Address", searchable: true },
      { name: "LEGAL", label: "Legal Description", searchable: false },
    ],
  };
  const p = ownerSearchPolicy({}, ep);
  assert.deepEqual(p, { kind: "offered", field: "OWNER_NAME", reason: null, scopeWhere: null, confidential: null, join: null, roleColumns: [] });
  assert.equal(
    buildArcgisOwnerQuery(ep, p, "SMITH"),
    "https://gis.example.gov/arcgis/rest/services/P/MapServer/0/query?where=UPPER(OWNER_NAME)%20LIKE%20UPPER('%25SMITH%25')&outFields=PARCEL_ID,OWNER_NAME,MAIL_ADDR&returnGeometry=false&f=json&resultRecordCount=25",
  );
  assert.equal(ownerLine(p), "Owner field: OWNER_NAME");
  assert.deepEqual(ownerTableNotes(p, ep), []);
});

test("every join-less endpoint of the installed atlas keeps the 0.3.12 request shape with its role columns added, and every joined one is asked at its table", () => {
  let plain = 0;
  let offered = 0;
  for (const stateFile of atlas.byStateSlug.values()) {
    for (const c of stateFile.counties) {
      for (const ep of c.endpoints) {
        const p = ownerSearchPolicy(c, ep);
        const url = buildArcgisOwnerQuery(ep, p, "SMITH");
        if (ep.ownerJoin !== undefined) {
          // A real joined record (Sussex DE, since atlas 0.9.1): never the layer.
          if (p.join) assert.ok(url.startsWith(`${p.join.url}/query?`) && url.includes("&orderByFields="), `${c.id}: ${url}`);
          continue;
        }
        plain++;
        assert.equal(p.join, null, c.id);
        assert.deepEqual(ownerTableNotes(p, ep), [], c.id);
        if (!p.field) {
          assert.equal(url, "", c.id);
          continue;
        }
        offered++;
        // The 0.3.12 request, re-derived here and never read back from the builder.
        // Since atlas 0.9.23 a field may declare a wireName (Montgomery OH answers only to
        // qualified names), and the request names that field by its wire name.
        // Since 0.6.1 every column with a role comes back, also those that cannot be searched: a notice in one hides the row.
        const fields = ep.searchFields.filter((sf) => sf.searchable || sf.role).map((sf) => sf.wireName ?? sf.name);
        if (p.confidential?.kind === "exclude" && !fields.includes(p.confidential.field)) fields.push(p.confidential.field);
        const where = encodeURIComponent(ownerWhereClause(p.field, p.scopeWhere, "SMITH", p.confidential));
        const expected =
          `${ep.url}/query?where=${where}&outFields=${fields.join(",")}&returnGeometry=false&f=json` +
          (ep.supportsPagination === false ? "" : "&resultRecordCount=25");
        assert.equal(url, expected, c.id);
        assert.equal(ownerLine(p), `Owner field: ${p.field}`, c.id);
      }
    }
  }
  // CONTROL: the loop did read the registry.
  assert.ok(plain >= 500, `join-less endpoints read: ${plain}`);
  assert.ok(offered >= 350, `owner queries compared: ${offered}`);
});

// ---------------------------------------------------------------------------
// wireName: the column to send (forward-compatible; no record carries one yet)
// ---------------------------------------------------------------------------

test("a field with a wireName is sent by it, in the where clause and in outFields", () => {
  const ep = wireEndpoint();
  const p = ownerSearchPolicy({}, ep);
  assert.equal(p.field, "SDE.WEB_CAMA.OWNER_NAME1");
  assert.equal(ownerLine(p), "Owner field: SDE.WEB_CAMA.OWNER_NAME1");
  const url = new URL(buildArcgisOwnerQuery(ep, p, "SMITH"));
  assert.equal(url.searchParams.get("where"), "UPPER(SDE.WEB_CAMA.OWNER_NAME1) LIKE UPPER('%SMITH%')");
  assert.equal(url.searchParams.get("outFields"), "SDE.mc_parcel_polygon.TAXPINNO,SDE.WEB_CAMA.OWNER_NAME1");
  assert.ok(url.href.startsWith(`${WIRE_LAYER_URL}/query?`));
});

// ---------------------------------------------------------------------------
// The built server's tool handlers, over stdio, with the fixtures preloaded
// ---------------------------------------------------------------------------

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(HERE, "../dist/server.js");
const PRELOAD = pathToFileURL(resolve(HERE, "owner-join-preload.mjs")).href;

/** Start the built server with the fixture counties preloaded, and hand `run` a tool caller. */
async function withServer(run, nodeArgs = ["--import", PRELOAD]) {
  const proc = spawn(process.execPath, [...nodeArgs, SERVER], { stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  let buffer = "";
  let stderr = "";
  proc.stderr.on("data", (d) => {
    stderr += d;
  });
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    for (let nl = buffer.indexOf("\n"); nl !== -1; nl = buffer.indexOf("\n")) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      if (!line.trim()) continue;
      const message = JSON.parse(line);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });
  let nextId = 1;
  const request = (method, params) =>
    new Promise((done, fail) => {
      const id = nextId++;
      // Generous on purpose: a cold start on a busy machine has taken 7 s.
      const timer = setTimeout(() => fail(new Error(`no answer to ${method} within 30 s; server stderr: ${stderr}`)), 30_000);
      waiting.set(id, (message) => {
        clearTimeout(timer);
        done(message);
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  try {
    await request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "owner-join-test", version: "0.0.0" },
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    return await run(async (name, args) => (await request("tools/call", { name, arguments: args })).result?.content?.[0]?.text ?? "");
  } finally {
    proc.kill();
  }
}

const newCastle = () => {
  const c = atlas.byStateSlug.get("delaware")?.counties.find((x) => x.id === "de-new-castle");
  assert.ok(c, "registry fixture de-new-castle exists in the installed atlas");
  const p = ownerSearchPolicy(c, c.endpoints[0]);
  assert.ok(p.field && p.join === null, "CONTROL fixture: New Castle offers an owner query on its own layer");
  return { county: c, policy: p };
};

test("stdio server: build_owner_query on a joined county returns the table query and its reading notes", async () => {
  const ep = joinedEndpoint();
  const p = ownerSearchPolicy({}, ep);
  const notes = ownerTableNotes(p, ep);
  assert.equal(notes.length, 5, "fixture: the notes exist");
  await withServer(async (call) => {
    const text = await call("build_owner_query", { state: "DE", county: JOINED_COUNTY_NAME, owner_name: "SMITH" });
    const lines = text.split("\n");
    assert.ok(!text.includes("PIN-only"), text);
    assert.ok(lines.includes(`County:      ${JOINED_COUNTY_NAME}, Delaware`), text);
    assert.ok(lines.includes(ownerLine(p)), text);
    assert.ok(lines.includes("WHERE clause: UPPER(FULLNAME) LIKE UPPER('%SMITH%')"), text);
    assert.equal(lines[lines.indexOf("Query URL:") + 1], SMITH_TABLE_QUERY);
    assert.ok(!text.includes(`${LAYER_URL}/query`), "no query against the layer is printed");
    const first = lines.indexOf("  - Returns up to 25 records");
    assert.ok(first > 0, text);
    assert.deepEqual(lines.slice(first + 1, first + 1 + notes.length), notes.map((n) => `  - ${n}`));

    // CONTROL, same server: a join-less Delaware county keeps its plain answer.
    const { county, policy } = newCastle();
    const plain = await call("build_owner_query", { state: "DE", county: county.county, owner_name: "SMITH" });
    assert.ok(plain.split("\n").includes(`Owner field: ${policy.field}`), plain);
    assert.ok(plain.includes(buildArcgisOwnerQuery(county.endpoints[0], policy, "SMITH")), plain);
    assert.ok(!plain.includes("owner table") && !plain.includes("orderByFields") && !plain.includes("resultOffset"), plain);
  });
});

test("stdio server: get_parcel_endpoint, find_county and list_counties read a joined county as owner-searchable", async () => {
  const ep = joinedEndpoint();
  const p = ownerSearchPolicy({}, ep);
  await withServer(async (call) => {
    const record = await call("get_parcel_endpoint", { state: "DE", county: JOINED_COUNTY_NAME });
    const lines = record.split("\n");
    assert.ok(lines.includes(`  ${ownerLine(p)}`), record);
    assert.ok(lines.includes(`    ${SMITH_TABLE_QUERY}`), record);
    assert.ok(lines.includes(`    ${ep.sampleQuery}`), record);
    // The deep link opens the layer, which has no FULLNAME column to hint at.
    assert.equal(
      lines.find((l) => l.includes("UrbanKit deep-link:")),
      `  UrbanKit deep-link: https://urbankitstudio.com/tools/parcel-lookup?endpoint=${encodeURIComponent(LAYER_URL)}`,
    );

    const found = await call("find_county", { query: `${JOINED_COUNTY_NAME} DE` });
    assert.ok(found.split("\n").includes(`  ${ownerLine(p)}`), found);
    assert.ok(!found.includes("NONE - this layer publishes no owner column"), found);

    const listed = await call("list_counties", { state: "DE" });
    assert.match(listed, /\| Sussex Fixture\s+\| sussex-fixture-county\s+\| owner\+APN\n/);

    // CONTROL, same server: a join-less county keeps its field hint.
    const { county, policy } = newCastle();
    const plain = await call("get_parcel_endpoint", { state: "DE", county: county.county });
    assert.ok(plain.includes(`&fieldHint=${policy.field}`), plain);
    assert.ok(plain.split("\n").includes(`  Owner field: ${policy.field}`), plain);
  });
});

test("stdio server: the field lists print the name to send (a wireName where a record carries one)", async () => {
  await withServer(async (call) => {
    const record = await call("get_parcel_endpoint", { state: "DE", county: WIRE_COUNTY_NAME });
    const lines = record.split("\n");
    assert.ok(lines.includes("    SDE.mc_parcel_polygon.TAXPINNO – Parcel ID"), record);
    assert.ok(lines.includes("    SDE.WEB_CAMA.OWNER_NAME1 – Owner Name"), record);
    assert.ok(lines.includes("  Owner field: SDE.WEB_CAMA.OWNER_NAME1"), record);
    const found = await call("find_county", { query: `${WIRE_COUNTY_NAME} DE` });
    assert.ok(
      found.split("\n").includes("  Searchable fields: SDE.mc_parcel_polygon.TAXPINNO (Parcel ID), SDE.WEB_CAMA.OWNER_NAME1 (Owner Name)"),
      found,
    );
    // CONTROL, same server: a record with no wireName prints its names as before.
    const { county } = newCastle();
    const plain = await call("find_county", { query: `${county.county} DE` });
    const names = county.endpoints[0].searchFields.filter((sf) => sf.searchable).map((sf) => `${sf.name} (${sf.label})`);
    assert.ok(plain.split("\n").includes(`  Searchable fields: ${names.join(", ")}`), plain);
  });
});

// ---------------------------------------------------------------------------
// Field roles (atlas 0.9.7, SearchField.role): find_county and get_parcel_endpoint
// ---------------------------------------------------------------------------

// Literal on purpose: these are the words an agent reads, so a reworded line must fail here.
const DIRECTIONAL_LINE =
  "Field role: stdirect (Street Direction) is the situs-directional: the directional of the site address, kept in its own column apart from the house-number and street-name columns. Compose the site address as house number, directional, street name, using the value only when it is a direction (N, S, E, W, NE, NW, SE, SW or spelled out). A redaction marker in it withholds the whole row";
const FALLBACK_LINE =
  'Field role: address1 (Owner Mailing Line 1 (c/o or street)) is the mailing-fallback: a second owner-mailing line. Read it only when the endpoint\'s primary mailing column is blank or a placeholder such as "N/A", never when that column is masked or withheld, and only when its value is a mailing line (a whole house number then a word, a P O Box or Drawer with its number, or a rural route box) with no owner-entity, share, c/o or attention word and no word that says it is withheld (such as CONFIDENTIAL). A redaction marker in it withholds the whole row';

const PIMA_LINES = [
  "Field role: MAIL1 (Mailing Name) is the mailing-name: the first line of the owner's mailing block (this column, the mailing-line columns and the mailing-zip column). It nearly always holds a name, so never show it as an address. Never show, store or pass on a row if the owner column, the site address or any column of the block wasn't returned, or if any of these columns holds a notice such as CONFIDENTIAL, REDACTED or PRIVATE OWNER, even if it is split over two lines (NOT, then DISCLOSED). The same goes for PRIVATE, SEALED or UNLISTED in any of these columns, unless the word is clearly part of a business or street name, such as SEALED JOINT ROOFING LLC or PRIVATE DRIVE. Give a mailing address only if the owner column isn't blank and says the same as this column, the next line holds only a street with its house number or only a PO BOX with its number, and the line after that holds only a city and a state that both fit the ZIP, with nothing below it. The mailing address is then those two lines and the ZIP. On any other row that you may show, give the owner column as it is, leave out the mailing lines and say that you can't be sure which of them are the address",
  "Field role: MAIL2 (Mailing Address Line 2) is the mailing-line: one line of the owner's mailing address, in the order the columns are listed. On most rows the first of these lines is the street or PO box and the next one is the city and state, but some rows also have names, a care-of line or a unit there. Never show a row where one of these lines holds a notice such as CONFIDENTIAL. The mailing-name column's rule says when you can give these lines as an address and which other notices mean you can't show the row",
  "Field role: MAIL3 (Mailing Address Line 3) is the mailing-line: one line of the owner's mailing address, in the order the columns are listed. On most rows the first of these lines is the street or PO box and the next one is the city and state, but some rows also have names, a care-of line or a unit there. Never show a row where one of these lines holds a notice such as CONFIDENTIAL. The mailing-name column's rule says when you can give these lines as an address and which other notices mean you can't show the row",
  "Field role: MAIL4 (Mailing Address Line 4) is the mailing-line: one line of the owner's mailing address, in the order the columns are listed. On most rows the first of these lines is the street or PO box and the next one is the city and state, but some rows also have names, a care-of line or a unit there. Never show a row where one of these lines holds a notice such as CONFIDENTIAL. The mailing-name column's rule says when you can give these lines as an address and which other notices mean you can't show the row",
  "Field role: MAIL5 (Mailing Address Line 5) is the mailing-line: one line of the owner's mailing address, in the order the columns are listed. On most rows the first of these lines is the street or PO box and the next one is the city and state, but some rows also have names, a care-of line or a unit there. Never show a row where one of these lines holds a notice such as CONFIDENTIAL. The mailing-name column's rule says when you can give these lines as an address and which other notices mean you can't show the row",
  "Field role: ZIP (Mailing ZIP) is the mailing-zip: the ZIP of the owner-mailing block. Show it only with the street and city of the same row. A redaction marker in it withholds the whole row",
];

test("field roles: a record with both roles gets one line per role field, in field order; one with none gets none", () => {
  assert.deepEqual(fieldRoleLines(roleEndpoint()), [DIRECTIONAL_LINE, FALLBACK_LINE]);
  assert.deepEqual(fieldRoleLines(plainEndpoint()), []);
  assert.deepEqual(fieldRoleLines(joinedEndpoint()), []);
  assert.deepEqual(fieldRoleLines(wireEndpoint()), []);
});

test("field roles: Pima's mailing block says which column is a name and how to find the street", () => {
  const pima = [...atlas.byStateSlug.values()].flatMap((f) => f.counties).find((c) => c.id === "az-pima");
  assert.deepEqual(fieldRoleLines(pima.endpoints[0]), PIMA_LINES);
});

test("owner search: Pima is searched by ADDRESSEE, and a plain address column is still no owner", () => {
  const pima = [...atlas.byStateSlug.values()].flatMap((f) => f.counties).find((c) => c.id === "az-pima");
  const policy = ownerSearchPolicy(pima, pima.endpoints[0]);
  assert.equal(policy.kind, "offered");
  assert.equal(policy.field, "ADDRESSEE");
  const asked = new URL(buildArcgisOwnerQuery(pima.endpoints[0], policy, "SMITH")).searchParams.get("outFields").split(",");
  assert.deepEqual(asked, ["PARCEL", "ADDRESSEE", "SITE_ADDRESS", "MAIL1", "MAIL2", "MAIL3", "MAIL4", "MAIL5", "ZIP"], "every mailing line comes back, so a notice in any of them is seen");
  // OWNER_ADDRESS and OWNER_ADDRESSEE_ADDR catch a lookahead that is too wide, which OWNER_ADDR alone doesn't.
  for (const [name, label] of [["OWNER_ADDR", "Owner Address"], ["OWNER_ADDRESS", "Owner Address"], ["OWNADD1", "Owner Address Line 1"], ["OWNER_ADDRESSEE_ADDR", "Owner Addressee Address"]]) {
    const address = plainEndpoint({ searchFields: [{ name, label, searchable: true }] });
    assert.equal(ownerSearchPolicy({}, address).kind, "no_owner_column", name);
  }
});

test("owner query: none is offered where the county restricts a column that can hold a notice", () => {
  const ep = { ...roleEndpoint(), sampleQuery: "https://gis.example.gov/x/query?where=1%3D1" };
  assert.equal(ownerSearchPolicy({}, ep).kind, "offered", "CONTROL: nothing is restricted");
  for (const field of ["owner_mailing_address", "situs_address"]) {
    const county = { capabilityOverrides: { [field]: { status: "restricted", basis: { type: "county_policy", note: "n" } } } };
    const p = ownerSearchPolicy(county, ep);
    assert.equal(p.kind, "role_column_restricted", field);
    assert.equal(buildArcgisOwnerQuery(ep, p, "SMITH"), "", field);
    assert.deepEqual(parcelEndpointSamples(ep, p), { atlas: null, owner: null }, field);
    assert.equal(ownerCoverageLabel({ ...county, endpoints: [ep] }), "APN only (restricted column)", field);
    assert.ok(ownerRefusal(p, "X", ep).startsWith("OWNER SEARCH REFUSED for X: the county restricts or doesn't publish a column"), field);
    assert.deepEqual(ownerAnswerRoleLines(p, ep), [], `${field}: the refusal says not to read owner fields, so nothing says how`);
    assert.ok(ownerLine(p).startsWith("Owner field: NOT AVAILABLE"), field);
    assert.equal(ownerSearchPolicy(county, plainEndpoint()).kind, ownerSearchPolicy({}, plainEndpoint()).kind, "CONTROL: a layer without roles is unchanged");
  }
});

test("owner query: the restriction comes before the refusals that point to another read of the owner", () => {
  const ep = roleEndpoint();
  const county = { capabilityOverrides: { owner_mailing_address: { status: "restricted", basis: { type: "county_policy", note: "n" } } } };
  const shapes = {
    owner_unsearchable: { ...ep, searchFields: ep.searchFields.map((sf) => (sf.name === "lastname" ? { ...sf, searchable: false } : sf)) },
    attribute_search_unsupported: { ...ep, attributeSearch: "unsupported" },
    confidential_flag_incomplete: { ...ep, confidentialFlag: { field: "CONF", values: [] } },
  };
  for (const [kind, e] of Object.entries(shapes)) {
    assert.equal(ownerSearchPolicy({}, e).kind, kind, "CONTROL: nothing is restricted");
    const p = ownerSearchPolicy(county, e);
    assert.equal(p.kind, "role_column_restricted", kind);
    assert.ok(!/location|either returns/.test(ownerRefusal(p, "X", e)), `${kind}: no other way to read the owner is offered`);
  }
  const noOwner = { ...ep, searchFields: ep.searchFields.filter((sf) => sf.name !== "lastname") };
  assert.equal(ownerSearchPolicy(county, noOwner).kind, "no_owner_column", "CONTROL: without an owner column there is nothing to refuse");
});

test("field roles: every role's own line says when the row must not be shown", () => {
  for (const role of ["mailing-fallback", "situs-directional", "mailing-name", "mailing-line", "mailing-zip"]) {
    const [line] = fieldRoleLines({ searchFields: [{ name: "C", label: "C", type: "string", role }] });
    assert.match(line, /withholds the whole row|Never show/, role);
  }
});

test("owner answers: the role lines go with every query and refusal on the layer, and not with an owner table", () => {
  const ep = roleEndpoint();
  const lines = (e, county = {}) => ownerAnswerRoleLines(ownerSearchPolicy(county, e), e);
  const both = [DIRECTIONAL_LINE, FALLBACK_LINE];
  assert.deepEqual(lines(ep), both);
  const unsearchable = { ...ep, searchFields: ep.searchFields.map((sf) => (sf.name === "lastname" ? { ...sf, searchable: false } : sf)) };
  assert.equal(ownerSearchPolicy({}, unsearchable).kind, "owner_unsearchable", "CONTROL");
  assert.deepEqual(lines(unsearchable), both);
  const noSearch = { ...ep, attributeSearch: "unsupported" };
  assert.deepEqual(lines(noSearch), both);
  for (const e of [unsearchable, noSearch]) {
    assert.deepEqual(ownerRefusal(ownerSearchPolicy({}, e), "X", e).split("\n").slice(-2), both, "the refusal ends with them");
  }
  const noOwner = { ...ep, searchFields: ep.searchFields.filter((sf) => sf.name !== "lastname") };
  assert.equal(ownerSearchPolicy({}, noOwner).kind, "no_owner_column", "CONTROL");
  assert.equal(ownerRefusal(ownerSearchPolicy({}, noOwner), "X", noOwner), PIN_ONLY_NOTE, "no owner column, so nothing to add");
  const joined = joinedEndpoint();
  joined.searchFields = [...joined.searchFields, ...ep.searchFields.filter((sf) => sf.role)];
  const p = ownerSearchPolicy({}, joined);
  assert.ok(p.join && p.roleColumns.length === 2, "CONTROL: a joined layer with role columns");
  assert.deepEqual(ownerAnswerRoleLines(p, joined), []);
});

test("stdio server: a refused owner search on a layer with role columns ends with their lines", async () => {
  await withServer(async (call) => {
    const text = await call("build_owner_query", { state: "DE", county: ROLE_REFUSED_COUNTY_NAME, owner_name: "SMITH" });
    assert.ok(text.includes("OWNER SEARCH NOT OFFERED"), text);
    assert.deepEqual(text.trimEnd().split("\n").slice(-2), [DIRECTIONAL_LINE, FALLBACK_LINE], text);
  });
});

test("samples: the atlas's own sample gives way to the owner query on a layer with role columns", () => {
  const sampleQuery = "https://gis.example.gov/x/query?where=1%3D1";
  const samples = (ep) => parcelEndpointSamples(ep, ownerSearchPolicy({}, ep));
  const withRoles = samples({ ...roleEndpoint(), sampleQuery });
  assert.equal(withRoles.atlas, null);
  assert.ok(withRoles.owner.includes("address1"));
  assert.equal(samples(plainEndpoint({ sampleQuery })).atlas, sampleQuery, "CONTROL: a layer without roles keeps it");
  const noOwner = { ...roleEndpoint(), sampleQuery };
  noOwner.searchFields = noOwner.searchFields.filter((sf) => sf.name !== "lastname");
  assert.deepEqual(samples(noOwner), { atlas: sampleQuery, owner: null }, "no owner column, so the sample stays");
  const unsearchable = { ...roleEndpoint(), sampleQuery };
  unsearchable.searchFields = unsearchable.searchFields.map((sf) => (sf.name === "lastname" ? { ...sf, searchable: false } : sf));
  assert.deepEqual(samples(unsearchable), { atlas: null, owner: null }, "the sample could still return the owner");
});

test("field roles: a role this server has no wording for prints nothing, never a guess", () => {
  const ep = plainEndpoint({
    searchFields: [{ name: "x", label: "X", searchable: false, role: "constructor" }, { name: "y", label: "Y", searchable: true, role: "toString" }],
  });
  assert.deepEqual(fieldRoleLines(ep), []);
});

test("stdio server: both outputs print both role lines after the searchable fields, and the role columns stay out of the searchable list", async () => {
  await withServer(async (call) => {
    const record = (await call("get_parcel_endpoint", { state: "DE", county: ROLE_COUNTY_NAME })).split("\n");
    const lastSearchable = record.indexOf(`    address2             ${String.fromCharCode(8211)} Owner Mailing Address`);
    assert.ok(lastSearchable > 0, record.join("\n"));
    assert.equal(record[lastSearchable + 1], `  ${DIRECTIONAL_LINE}`);
    assert.equal(record[lastSearchable + 2], `  ${FALLBACK_LINE}`);
    assert.equal(record[lastSearchable + 3], "");
    assert.ok(record[lastSearchable + 4].startsWith("  Owner field:"), record.join("\n"));
    assert.ok(!record.some((l) => l.startsWith("    stdirect") || l.startsWith("    address1")), "a role column is not searchable");

    const found = (await call("find_county", { query: `${ROLE_COUNTY_NAME} DE` })).split("\n");
    const at = found.indexOf(
      "  Searchable fields: Parcel_No (Parcel ID), lastname (Owner Name), house_no (House Number), street_nam (Street Name), address2 (Owner Mailing Address)",
    );
    assert.ok(at > 0, found.join("\n"));
    assert.equal(found[at + 1], `  ${DIRECTIONAL_LINE}`);
    assert.equal(found[at + 2], `  ${FALLBACK_LINE}`);
    assert.ok(found[at + 3].startsWith("  Owner field:"), found.join("\n"));
  });
});

test("stdio server: a record with no role field prints no role line in either output", async () => {
  await withServer(async (call) => {
    const { county } = newCastle();
    for (const [name, state, county_] of [
      ["wire fixture", "DE", WIRE_COUNTY_NAME],
      ["joined fixture", "DE", JOINED_COUNTY_NAME],
      ["New Castle", "DE", county.county],
    ]) {
      const record = await call("get_parcel_endpoint", { state, county: county_ });
      const found = await call("find_county", { query: `${county_} ${state}` });
      assert.ok(record.includes("Searchable fields:"), `CONTROL ${name}: the endpoint output is the real one`);
      assert.ok(found.includes("Searchable fields:"), `CONTROL ${name}: the summary is the real one`);
      assert.ok(!record.includes("Field role"), `${name}: get_parcel_endpoint prints no role line`);
      assert.ok(!found.includes("Field role"), `${name}: find_county prints no role line`);
    }
  });
});

test("the installed atlas declares thirty-three role fields in twenty-three counties, and every output carries exactly those", async () => {
  const declared = [];
  for (const file of atlas.byStateSlug.values()) {
    for (const c of file.counties) {
      for (const ep of c.endpoints ?? []) {
        for (const sf of ep.searchFields) if (sf.role) declared.push(`${c.id}:${sf.name}:${sf.role}`);
      }
    }
  }
  assert.deepEqual(declared.sort(), [
    "ak-kodiak-island:PACS_Data_Street_Direction:situs-directional",
    "az-pima:MAIL1:mailing-name",
    "az-pima:MAIL2:mailing-line",
    "az-pima:MAIL3:mailing-line",
    "az-pima:MAIL4:mailing-line",
    "az-pima:MAIL5:mailing-line",
    "az-pima:ZIP:mailing-zip",
    "ga-atkinson:ADDRESS1:mailing-fallback",
    "ga-ben-hill:STDIRECT:situs-directional",
    "ga-clay:address1:mailing-fallback",
    "ga-clay:stdirect:situs-directional",
    "ga-cook:stdirect:situs-directional",
    "ga-dooly:address1:mailing-fallback",
    "ga-dooly:stdirect:situs-directional",
    "ga-dougherty:MailAddress1:mailing-fallback",
    "ga-echols:ADDRESS1:mailing-fallback",
    "ga-echols:STDIRECT:situs-directional",
    "ga-effingham:address2:mailing-fallback",
    "ga-irwin:ADDRESS1:mailing-fallback",
    "ga-irwin:STDIRECT:situs-directional",
    "ga-turner:address1:mailing-fallback",
    "ga-turner:stdirect:situs-directional",
    "ia-johnson:PreDirection:situs-directional",
    "md-anne-arundel:ASST_STREET_DIR:situs-directional",
    "mn-meeker:DIRECTION:situs-directional",
    "ne-douglas:ADDRESS1:mailing-fallback",
    "or-malheur:ADD1:mailing-fallback",
    "tx-bexar:AddrLn1:mailing-fallback",
    "tx-collin:GIS_DBO_AD_Entity_addr_line1:mailing-fallback",
    "tx-dallas:TAXPAADD1:mailing-fallback",
    "tx-denton:ADDR_LINE1:mailing-fallback",
    "tx-harris:site_str_pfx:situs-directional",
    "va-shenandoah:MDIRCT:situs-directional",
  ]);

  // A server with NO preload, so the fixture counties are not in it: the whole installed atlas.
  const roleLines = { get_parcel_endpoint: [], find_county: [] };
  const besideTheQuery = [];
  const linesOf = (text) => text.split("\n").filter((l) => l.includes("Field role")).map((l) => l.slice(l.indexOf("Field role")));
  let counties = 0;
  await withServer(async (call) => {
    for (const file of atlas.byStateSlug.values()) {
      for (const c of file.counties) {
        if (!countyHasEndpoint(c)) continue;
        counties++;
        const outputs = {
          get_parcel_endpoint: await call("get_parcel_endpoint", { state: c.state, county: c.county }),
          find_county: await call("find_county", { query: `${c.county} ${c.state}` }),
        };
        for (const [tool, text] of Object.entries(outputs)) {
          assert.ok(text.includes("URL:"), `CONTROL ${c.id} ${tool}: an endpoint answer, not a refusal`);
          for (const l of text.split("\n")) if (l.includes("Field role")) roleLines[tool].push(`${c.id}|${l}`);
        }
        // The query fetches the rows, so whoever has it needs the same lines, and every column they speak of.
        const built = await call("build_owner_query", { state: c.state, county: c.county, owner_name: "SMITH" });
        const rules = linesOf(outputs.get_parcel_endpoint);
        assert.deepEqual(linesOf(built), rules, `${c.id}: build_owner_query says how to read the role columns`);
        if (rules.length > 0) {
          besideTheQuery.push(c.id);
          const asked = new URL(built.split("\n").find((l) => l.startsWith("http"))).searchParams.get("outFields").split(",");
          for (const sf of c.endpoints[0].searchFields) if (sf.role) assert.ok(asked.includes(sf.wireName ?? sf.name), `${c.id}: ${sf.name}`);
        }
      }
    }
  }, []);
  assert.ok(counties >= 490, `counties compared: ${counties}`);
  assert.equal(besideTheQuery.length, 23, besideTheQuery.join(" "));
  for (const tool of Object.keys(roleLines)) {
    assert.deepEqual(
      roleLines[tool],
      [
        `ak-kodiak-island|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "PACS_Data_Street_Direction (Street Direction)")}`,
        ...PIMA_LINES.map((l) => `az-pima|  ${l}`),
        `ga-dougherty|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "MailAddress1 (Owner Mailing Address, First Line)")}`,
        `ga-effingham|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "address2 (Owner Mailing Line 2)")}`,
        `ga-dooly|  ${DIRECTIONAL_LINE}`,
        `ga-dooly|  ${FALLBACK_LINE}`,
        `ga-ben-hill|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "STDIRECT (Street Direction)")}`,
        `ga-echols|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "STDIRECT (Street Direction)")}`,
        `ga-echols|  ${FALLBACK_LINE.replace("address1 (", "ADDRESS1 (")}`,
        `ga-cook|  ${DIRECTIONAL_LINE}`,
        `ga-atkinson|  ${FALLBACK_LINE.replace("address1 (", "ADDRESS1 (")}`,
        `ga-clay|  ${DIRECTIONAL_LINE}`,
        `ga-clay|  ${FALLBACK_LINE}`,
        `ga-irwin|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "STDIRECT (Street Direction)")}`,
        `ga-irwin|  ${FALLBACK_LINE.replace("address1 (", "ADDRESS1 (")}`,
        `ga-turner|  ${DIRECTIONAL_LINE}`,
        `ga-turner|  ${FALLBACK_LINE}`,
        `ia-johnson|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "PreDirection (Street Direction)")}`,
        `md-anne-arundel|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "ASST_STREET_DIR (Street Direction)")}`,
        `mn-meeker|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "DIRECTION (Street Direction)")}`,
        `ne-douglas|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "ADDRESS1 (Owner Mailing Address, First Line)")}`,
        `or-malheur|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "ADD1 (Owner Mailing Address, First Line)")}`,
        `tx-harris|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "site_str_pfx (Site Street Direction)")}`,
        `tx-dallas|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "TAXPAADD1 (Taxpayer Mailing Address, First Line)")}`,
        `tx-bexar|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "AddrLn1 (Owner Mailing Address, First Line)")}`,
        `tx-collin|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "GIS_DBO_AD_Entity_addr_line1 (Owner Mailing Address, First Line)")}`,
        `tx-denton|  ${FALLBACK_LINE.replace("address1 (Owner Mailing Line 1 (c/o or street))", "ADDR_LINE1 (Owner Mailing Address, First Line)")}`,
        `va-shenandoah|  ${DIRECTIONAL_LINE.replace("stdirect (Street Direction)", "MDIRCT (Street Direction)")}`,
      ],
      `${tool}: exactly these role lines in the whole atlas`,
    );
  }
});

// ---------------------------------------------------------------------------
// Partial coverage (atlas 0.9.11, CountyRecord.partialCoverage)
// ---------------------------------------------------------------------------

// Literal on purpose: these are the words an agent reads, so a reworded line must fail here.
const PROVIDENCE_LINE =
  "Partial coverage: covers Providence only; not covered: Burrillville, Central Falls, Cranston, Cumberland, East Providence, Foster, Glocester, Johnston, Lincoln, North Providence, North Smithfield, Pawtucket, Scituate, Smithfield, Woonsocket (checked 2026-11-22). The parcel layer returns no owners in the places not covered; the notes say whether their owners can be searched another way.";
const FIXTURE_LINE =
  "Partial coverage: covers Fixtureville only; not covered: Alpha Township, Beta Borough (checked 2026-11-23). The parcel layer returns no owners in the places not covered; the notes say whether their owners can be searched another way.";
const PARTIAL_PRELOAD = pathToFileURL(resolve(HERE, "partial-coverage-preload.mjs")).href;

const partialRecords = () => {
  const found = [];
  for (const file of atlas.byStateSlug.values()) for (const c of file.counties) if (c.partialCoverage) found.push(c);
  return found;
};

test("partial coverage: Providence RI prints the structured line in find_county and get_parcel_endpoint", async () => {
  const providence = partialRecords().find((c) => c.id === "ri-providence");
  assert.ok(providence && countyHasEndpoint(providence), "CONTROL: Providence RI is a partial record with an endpoint in the installed atlas");
  await withServer(async (call) => {
    const found = await call("find_county", { query: "Providence RI" });
    const record = await call("get_parcel_endpoint", { state: "RI", county: "Providence" });
    for (const [tool, text] of [["find_county", found], ["get_parcel_endpoint", record]]) {
      assert.ok(text.includes("URL:"), `CONTROL ${tool}: an endpoint answer, not a refusal`);
      assert.equal(text.split("\n").filter((l) => l === PROVIDENCE_LINE).length, 1, `${tool}: the Providence line, once`);
    }
  }, []);
});

test("partial coverage: the line is built from the field, so every partial record in the installed atlas prints its own", async () => {
  const partial = partialRecords();
  assert.deepEqual(partial.map((c) => c.id).sort(), ["md-anne-arundel", "me-cumberland", "me-kennebec", "me-york", "mi-midland", "nh-hillsborough", "ri-kent", "ri-providence", "ri-washington", "sd-minnehaha", "tx-dallas", "va-prince-edward", "va-westmoreland", "wy-laramie"]);
  await withServer(async (call) => {
    for (const c of partial) {
      const p = c.partialCoverage;
      const line = `Partial coverage: covers ${p.covers.join(", ")} only; not covered: ${p.notCovered.join(", ")} (checked ${p.checked}). The parcel layer returns no owners in the places not covered; the notes say whether their owners can be searched another way.`;
      const found = await call("find_county", { query: `${c.county} ${c.state}` });
      const record = await call("get_parcel_endpoint", { state: c.state, county: c.county });
      assert.ok(found.split("\n").includes(line), `find_county prints ${c.id}'s line`);
      assert.ok(record.split("\n").includes(line), `get_parcel_endpoint prints ${c.id}'s line`);
    }
  }, []);
});

test("partial coverage: a record that covers its whole county prints no such line", async () => {
  const { county } = newCastle();
  const gordon = atlas.byStateSlug.get("georgia")?.counties.find((c) => c.id === "ga-gordon");
  assert.ok(gordon && !countyHasEndpoint(gordon) && !gordon.partialCoverage, "CONTROL fixture: Gordon GA is a no-endpoint record with no partialCoverage");
  await withServer(async (call) => {
    const answers = [
      ["find_county New Castle", await call("find_county", { query: `${county.county} DE` }), "URL:"],
      ["get_parcel_endpoint New Castle", await call("get_parcel_endpoint", { state: "DE", county: county.county }), "URL:"],
      ["find_county Gordon", await call("find_county", { query: "Gordon GA" }), "Notes:"],
      ["get_parcel_endpoint Gordon", await call("get_parcel_endpoint", { state: "GA", county: "Gordon" }), "Notes:"],
    ];
    for (const [name, text, shape] of answers) {
      assert.ok(text.includes(shape), `CONTROL ${name}: the real answer, not a refusal`);
      assert.ok(!text.includes("Partial coverage"), `${name}: no partial-coverage line`);
    }
  });
});

test("partial coverage: a record with no endpoint prints the line too", async () => {
  await withServer(async (call) => {
    for (const [tool, args] of [
      ["find_county", { query: "Partial Fixture DE" }],
      ["get_parcel_endpoint", { state: "DE", county: "Partial Fixture" }],
    ]) {
      const lines = (await call(tool, args)).split("\n");
      assert.ok(lines.includes("FIPS: 10994"), `CONTROL ${tool}: the fixture record answered`);
      assert.ok(!lines.some((l) => l.startsWith("URL:") || l.startsWith("  URL:")), `CONTROL ${tool}: the fixture has no endpoint`);
      assert.equal(lines.filter((l) => l === FIXTURE_LINE).length, 1, `${tool}: the fixture line, once`);
    }
  }, ["--import", PARTIAL_PRELOAD]);
});
