# @urbankitstudio/mcp-atlas Changelog

This package did not previously carry a changelog. 0.1.0 through 0.1.5 below
are reconstructed from `npm view @urbankitstudio/mcp-atlas@<version>` metadata
and tarball diffs (`npm pack` + `diff`) during the 2026-07-20 repo
reconciliation, since none of those publishes had a corresponding commit in
the earlier repository to draw from.

## 0.6.1 (2026-12-30)

Please update if your agent searches by owner. In 23 counties, the atlas marks columns where the county may write a
notice such as `CONFIDENTIAL`, and a row with such a notice must not be shown. `build_owner_query` now asks for all of
those columns and prints this rule beside the query. Before, it didn't mention the rule, and in 13 of these counties its
query left out at least one of the columns.

You can also search by owner name in Pima County, Arizona now. `build_owner_query` used to say that the county had no
owner column, because the column is called `ADDRESSEE` and we took it for an address. Pima writes the owner's mailing
address in six columns, which the atlas has marked since 0.9.47. The server tells your agent how to read them, so that a
name isn't shown as an address. No other county gains or loses its owner search.

In all 23 counties, `get_parcel_endpoint` now shows only the sample query that we build. The one in the atlas can leave
some of the marked columns out, so this tool no longer shows it in the 14 counties where it still did.

## 0.6.0 (2026-12-30)

The server now tells you how old a county's data is. `find_county` and `get_parcel_endpoint` return a line about it for
every endpoint, and `build_owner_query` returns it with every query it builds. For Smith County, Tennessee, it says:

```
Data age: When we looked on December 26, 2026, this data had last been edited on September 30, 2024. That's more than 18 months ago, so treat this data as outdated. Check with the county before you rely on an owner or an address.
```

Please show that line next to the owners and addresses you read from the endpoint, because a property may have been sold
since then. If a county gives no date, the line says that we don't know how old its data is.

How to update:

- If you start the server with `npx -y @urbankitstudio/mcp-atlas`, restart your client, and npm will fetch 0.6.0. An
  older npm may keep using the copy it already has. To be sure, write the package name in your settings as
  `@urbankitstudio/mcp-atlas@latest`.
- If you installed the package with `npm install`, or your settings name an older version, change it to 0.6.0.

This version needs `@urbankitstudio/atlas` 0.9.46 or a later 0.9 release. Version 0.5.2 of the server accepted 0.9.42 and
anything newer in 0.9, so you may have some of the changes below already, depending on when you installed it.

**If you saved data or a query**

- **Chicago's building violations**: the old filter stops at January 1, 2027, so it returns no violation dated after that.
  Ask `get_city_datasets` for the query again.
- **Overton, Tennessee**: the server doesn't offer an owner query for this county anymore. The data is from 2018, so it
  can't show who has asked the assessor since 2023 to be listed without a name. If you saved owners from Overton, check
  them with the county before you show them.
- **Echols, Georgia**: our record named the wrong column for the owner's mailing address. It's in `ADDRESS2`, or in
  `ADDRESS1` where `ADDRESS2` is empty. If you saved mailing addresses from Echols, load them again.
- **Thirteen counties that were in the package before** now use another layer or filter. If you saved rows from one of
  them, delete those rows after the update and load the county again.
  - El Paso, Texas and Erie, New York: the column we listed as the property address held the owner's mailing address.
  - Dallas, Texas and Chittenden, Vermont: the layer also covers parcels outside the county, and our record didn't say so.
    The new filter leaves them out.
  - Santa Clara CA, Franklin KY, Wayne MI, Northampton NC, Coos OR, Washington TN and Pulaski VA: the new layer has newer
    data.
  - Howard and St. Mary's MD: the new layer has the shape of each parcel, where the old one only had a point.

**What else is new**

- **More counties**: you can look up parcels in 1263 counties, 279 more than with atlas 0.9.42. The data of some new
  counties is more than 18 months old, and the new line says so.
- **Marked owners**: eight of the new counties have a column that marks owners who shouldn't be shown. They are Atkinson,
  Candler, Clay, Cook, Irwin and Turner in Georgia, Newton in Missouri and Crawford in Pennsylvania. The queries from
  `build_owner_query` leave those rows out.
- **Same name in two states**: some new counties have a name that we already had in another state, such as Kane, Clinton
  and Houston. `find_county` then returns every match, so add the state to get only one.

The tools, their names and their arguments are the same as in 0.5.2.

## 0.5.2 (2026-12-26)

Please update to this version. It requires version 0.9.42 of `@urbankitstudio/atlas`, which leaves out two owners in
Echols County, Georgia who should not be shown.

The county marks those two parcels in its column `NO_RELEASE`, and atlas 0.9.37 to 0.9.41 did not tell the server about
it. If you installed the server while one of those versions was current, `build_owner_query` for Echols can still return
the two owners. In 0.5.2 the query ends with `NO_RELEASE IN (0)`, which keeps all the other parcels.

How to update:

- If you start the server with `npx -y @urbankitstudio/mcp-atlas`, restart your client, and npm will fetch 0.5.2. An
  older npm may keep using the copy it already has. To be sure, write the package name in your settings as
  `@urbankitstudio/mcp-atlas@latest`.
- If you installed the package with `npm install`, or your settings name an older version, change it to 0.5.2.

If you saved owners from Echols County, delete all of the county's rows after you have updated, and load them again.

This version also has the county data we have added since atlas 0.9.37:

- You can look up parcels in 21 more counties. The changelog of `@urbankitstudio/atlas` names them under 0.9.40.
- West Virginia uses the state's 2025 parcel layer. Until now its data was from 2023.
- Dooly County, Georgia has the same `NO_RELEASE` column as Echols, so its owner query gets the same condition. No
  parcel is marked there today.

The tools, their names and their arguments are the same as in 0.5.1.

## 0.5.1 (2026-12-26)

The server now understands `nullIsSafe`, a new field in the county data that West Virginia needs. Please update if you
search West Virginia, because version 0.5.0 won't offer an owner query for any county in the state once it runs with
version 0.9.41 of `@urbankitstudio/atlas`.

Some county layers have a column that marks protected owners. In most of them an empty cell doesn't tell you whether the
owner is protected, so the server leaves those rows out. West Virginia's new state layer is different: it has `Y` on a
protected parcel and leaves the column empty on every other one. Atlas 0.9.41 marks the state's 55 counties with
`nullIsSafe: true`, and `build_owner_query` then ends their queries with `Sensitive IS NULL`. That keeps the unmarked
owners and leaves out the protected ones. Queries for all other counties are the same as before.

A new install takes the newest atlas 0.9 version by itself. If you installed the server earlier, reinstall it after atlas
0.9.41 is out to get the new West Virginia data.

## 0.5.0 (2026-12-24)
The server now uses `@modelcontextprotocol/server` 2.6.0 in place of `@modelcontextprotocol/sdk` 1.x. A new install
brings 6 packages where 0.4.21 brought 97, because the HTTP, OAuth and client packages are no longer included.

**Node.js 20 or later is now required.** 0.4.21 accepted Node 18, and the new SDK does not.

Tool names, titles, descriptions, arguments and required arguments are the same as in 0.4.21. This release also
brings new county data, described below. Apart from that data, only the following changes for your client:
- The text of an argument error is worded differently. For example, "MCP error -32602: Input validation error: Invalid
  arguments for tool find_county: Required at query" is now "Input validation error: Invalid arguments for tool
  find_county: query: Invalid input: expected string, received undefined". It is still a tool result with `isError`. If
  your client matches on the old text, update it.
- Calling a tool that doesn't exist returns a JSON-RPC error with code -32602. It used to return a tool result with
  `isError`.
- A malformed `initialize`, `tools/list` or `tools/call` request gets error code -32602, which used to be -32603.
- When the client closes the server's stdout, the server exits with code 0. 0.4.21 crashed with an EPIPE error.
- A `tools/call` request that uses MCP's tasks feature now runs as an ordinary call. It used to be refused.
- In `tools/list`, input schemas name JSON Schema 2020-12 in `$schema` (it was draft-07), and the
  `execution.taskSupport` field is gone.
- A `find_county` query or an owner name that is just one emoji, such as a house, is now refused as too short, because
  it counts as one character. It used to count as two. Emoji made of several characters, such as flags, still pass.

The county data comes from `@urbankitstudio/atlas` ^0.9.37, which adds 53 counties in 19 states. The atlas now has
1,078 counties and 1,062 endpoints. You can query 963 of the counties (was 910) and search by owner in 802 of those (was
749). A few things to know about the new data:
- Six of the new counties mark some owners as private or protected: Posey IN, Belmont OH, Roanoke VA, and Coffee,
  Jefferson and Washington TN. The query URLs from `build_owner_query` skip those owners. Palm Beach FL, which was
  already in the atlas, now works the same way. We removed its second endpoint, the statewide Florida layer, because
  that layer doesn't show which owners are protected.
- The layer for Anne Arundel MD has no parcels in Annapolis, and the one for Midland MI has none in the City of Midland.
  The tools say so in their answers.
- Humphreys and Marshall TN write the street first and the house number last, as in "MAIN ST 101", so an address search
  has to use that order.

SECURITY-NOTES.md is rewritten for the new dependencies.

## 0.4.21 (2026-12-24)

This release moves to `@urbankitstudio/atlas` ^0.9.36, so you can query 99 more counties: 50 in Minnesota, 21 in
Colorado, 19 in New York, three in Washington, two in Alaska, and one each in Arizona, Missouri, Pennsylvania and
Virginia. Another 29 counties are recorded without an endpoint, with the reason and the county office to contact.

That brings the atlas to 1,025 counties and 1,010 endpoints. You can query 910 of the counties (was 811) and search by
owner in 749 of those (was 673).

Limits in the new counties:

- 23 of them have no owner search. In 21 Minnesota counties the owner name is empty on most or all parcels, and the
  state layer we use for Okanogan and Stevens, Washington, has no owners.
- In 26 of them, under half the parcels have a house number, so many address searches will find nothing. The `notes` of
  each record say how many parcels have an address.
- In the 50 Minnesota counties, the house number, street name, street type and direction are in separate columns, so
  compare all four when you match an address.
- Cowlitz County, Washington, also keeps the house number and the street name in separate columns, and the record lists
  only the street name. Search there by owner or parcel id.

Two of the new sources ask for credit, so show the text in the `credit` field with your results:

- Colorado allows commercial use of its state parcel layer if you credit the State, but you can't resell the data.
- Navajo County, Arizona, licenses its layer under CC BY 4.0.

No existing county record changed, and no tool name, tool description or input schema changed.

## 0.4.20 (2026-12-24)
Atlas ^0.9.35. Three counties whose parcel layer had stopped answering point at layers that answer:
- Pinellas County, Florida, on the layer the county publishes on ArcGIS Online, with owners and mailing addresses.
- Washington County, Minnesota, on the Metropolitan Council's regional layer, with owners. Its site address is split into
  house number, street name, street type and direction.
- Stafford County, Virginia, on the county's public layer, which has no owner or mailing address. The county's own server,
  which has them, has been down since 2026-12-13.

The lockfile moves hono from 4.13.21 to 4.13.28, which includes a low severity security fix.

Coverage is unchanged at 897 counties, 892 endpoints and 811 counties with an endpoint. No tool name, tool description
or input schema changed.

## 0.4.19 (2026-12-23)
Atlas ^0.9.34. Carries three atlas releases:
- 0.9.32: Washington and Saunders counties, Nebraska, refused our request to use their parcel data and lose their
  endpoint. The coverage answer for a county that said no leaves out the line that suggests asking its office. The
  five Montana records credit the Montana State Library.
- 0.9.33: the other 64 Arkansas counties are added on the statewide layer, so all 75 have an endpoint.
- 0.9.34: ten records describe their site address columns correctly, among them Jefferson AL, Santa Clara CA,
  Milwaukee WI and Snohomish WA.

Coverage moves from 833 counties, 830 endpoints and 749 counties with an endpoint to 897, 892 and 811. No tool name,
tool description or input schema changed.

## 0.4.18 (2026-12-21)
Atlas ^0.9.31. Carries atlas 0.9.31, which fixes two records: Harris County, Texas is marked as not supporting
paged queries (its server refuses them although its metadata says otherwise), and Pottawattamie County, Iowa no
longer lists DEEDDATE, a field its live layer dropped. Coverage is unchanged at 833 counties, 830 endpoints and
749 counties with an endpoint. No tool name, tool description, input schema or answer format changed.

## 0.4.17 (2026-12-20)
Atlas ^0.9.30. Carries atlas 0.9.30, which adds 202 counties on statewide parcel layers, each scoped to its
county: West Virginia (49), Wyoming (22), Wisconsin (65, plus Kenosha recorded with no owner names), North
Dakota (52, parcel layer plus owner table) and Vermont (13). Coverage moves from 631 counties, 577 endpoints and
548 counties with an endpoint to 833, 830 and 749. No tool name, tool description, input schema or answer format
changed.

## 0.4.16 (2026-12-20)
Atlas ^0.9.29. The coverage answer for a county without an endpoint now names the county office with its phone
where the atlas has one, and adds one sentence after the office line: you can ask this office to publish a
public parcel map service or to let UrbanKit Studio use its parcel data. Atlas 0.9.29 also records five
researched counties with their office: Johnson County, IL, Lawrence County, SD, Benton County, WA, Washington
County, PA and Strafford County, NH. Coverage moves from 626 counties, 577 endpoints and 548 counties with an
endpoint to 631, 577 and 548. No tool name, tool description or input schema changed.

## 0.4.15 (2026-12-20)
Atlas ^0.9.28. Carries atlas 0.9.28, which adds Anoka County, MN (the Metropolitan Council regional parcel layer)
and Washington County, MN (the county's own layer), and records Champaign County, IL (the county sells its owner
data) and Saguache County, CO (the statewide layer has owners but no site addresses) as researched counties with
no endpoint. Coverage moves from 622 counties, 575 endpoints and 546 counties with an endpoint to 626, 577 and 548.
No tool name, tool description, input schema or answer format changed.

## 0.4.14 (2026-12-19)

Atlas ^0.9.27. Carries atlas 0.9.27, a correction to the eight Nebraska counties added on the statewide layer in
0.4.13 (Saunders, Dodge, Seward, Platte, Otoe, Lincoln, Washington, Richardson). Their owner-name and owner
mailing-address basis notes had been copied from Phelps County and still named Phelps. Each note now names its own
county and says what the field list shows: the statewide `StatewideParcelsExternal` layer carries that county's
parcels and has no owner-name or owner mailing-address column. The notes no longer claim that layer is the only public
REST source for the county, and no longer repeat a sentence about a gWorks vendor server that was observed on Phelps
only. Phelps is unchanged. Coverage stays at 622 counties, 575 endpoints and 546 counties with an endpoint. No tool
name, tool description, input schema or answer format changed.

## 0.4.13 (2026-12-19)

Atlas ^0.9.26. Carries atlas 0.9.26: eleven counties are added with an endpoint and eight are recorded without one.
Cass County NE (FIPS 31025), Yakima County WA (53077) and Winnebago County WI (55139) answer with owner names; Yakima
splits the owner across `LAST_NAME` (people) and `ORG_NAME` (organizations), so an organization search uses
`ORG_NAME`. Eight Nebraska counties (Saunders 31155, Dodge 31053, Seward 31159, Platte 31141, Otoe 31131, Lincoln
31111, Washington 31177, Richardson 31147) are added on the statewide layer with no owner name and no owner mailing
address, like Phelps. Audubon IA, Harrison IA, Brown KS, Sumner KS, Jefferson TX, Lawrence IN, Yavapai AZ and
Saginaw MI are recorded without an endpoint. Coverage moves from 603 to 622 counties, 564 to 575 endpoints and 535 to
546 counties with an endpoint (76 recorded as unserved, up from 68). No tool name, tool description, input schema or
answer format changed.

## 0.4.12 (2026-12-15)

Atlas ^0.9.25. Carries atlas 0.9.25: Charleston County SC (FIPS 45019), Lexington County SC (45063) and Thurston
County WA (53067) are marked `coverage.requestable: false`. Their answers name the county office and offer no county
request, the same as Coweta GA. No tool name, tool description, input schema or answer format changed.

## 0.4.11 (2026-12-15)

Atlas ^0.9.24. Carries atlas 0.9.24: Coweta County GA (FIPS 13077) is recorded as licence-restricted with no
endpoint, and its answer names the county GIS office and offers no request. No tool name, tool description, input
schema or answer format changed. Coverage moves from 602 to 603 counties (68 recorded as unserved, up from 67); the
564 endpoints and 535 counties with an endpoint do not move.

- **TypeScript 7.** The build and typecheck move from TypeScript 5.9.3 to 7.0.2 (`typescript ^7.0.2` in
  devDependencies). Every file in `dist/`, the JS and the `.d.ts` alike, is byte-identical to the 5.9.3 build.
  The tsconfig needs no change: target, module, moduleResolution, strict, `types` and rootDir were already set
  explicitly, so none of TypeScript 7's new defaults applies.
- **Lockfile.** `@modelcontextprotocol/sdk` 1.32.1 to 1.32.2 within the declared ^1.32.1 (explicit `| undefined`
  on the Transport optional properties, and registering after `connect()` when the capability was declared).
  A fresh install already resolves it.

## 0.4.10 (2026-11-24)

Atlas ^0.9.15. A data-only release. No tool name, tool description, input schema or answer format changed, and the
coverage counts do not move (568 counties, 539 endpoints, 510 counties with an endpoint).

- **Maine owner joins run per town** in atlas 0.9.15 (Cumberland, York and Kennebec). This server reads none of the
  new `places` fields and still refuses a join on an endpoint with a `scopeWhere`, which every Maine join has, so
  its Maine answers do not change. The hosted MCP serves the per-town joins.
- **St. Mary's MD** no longer lists `DESCLU` among its search fields.
- **Lockfile.** The repository's lockfile is refreshed within the declared ranges, clearing the 6 advisories
  `npm audit` reported in transitive dependencies (2 high, 4 moderate: body-parser, zod, hono, @hono/node-server,
  qs and fast-uri). The published package's dependency ranges do not change, so a fresh install already resolves
  the patched versions.

## 0.4.9 (2026-11-23)

Atlas ^0.9.14. A data-only release. No tool name, tool description, input schema or answer format changed. The
README, package.json and server.json coverage counts move to the new totals (scripts/sync-coverage.mjs).

- **Lake County IN gets an endpoint,** with owner names and mailing addresses. Its record carries the
  Surveyor's Office credit and a `restricted` licence, because the county's permission is UrbanKit's; for
  anyone else the layer's own licence applies. The layer's deduction columns, whose values name veteran
  deductions, are not in the record's search fields, so this server never requests them.
- **Lexington County SC is recorded with no endpoint,** reason `licence-restricted`. The county publishes a
  public parcel layer but told us it cannot give permission for our use of that service, and the notes say so.
- **Fairfax County VA keeps its endpoint,** and its licence moves from `public` to `restricted`. The county
  will not authorize commercial use of its data, and the notes quote its disclaimer. The notes' property
  search link now points to the county's current Property Search.
- **Kent County MI** notes add the Bureau of Equalization's 2026 per-record price for parcel exports, and the
  coverage summary names it. The notes also record the county's new public parcel view, which has no owner
  columns and is not indexed yet. The reason stays `login-required`.
- Coverage: 568 counties, 539 endpoints, 510 counties with an endpoint (was 566, 538 and 509).

The lockfile moves only the atlas entry and this package's own version.

typecheck, build, smoke, test:policy (187 passed), test:currency (11 passed) and sync-coverage --check pass
against the installed atlas 0.9.14.

## 0.4.8 (2026-11-23)

Atlas ^0.9.13. No tool name, tool description or input schema changes. Coverage totals do not move (566
counties, 538 endpoints, 509 counties with an endpoint).

- **The partial coverage line says what "not covered" now means.** In atlas 0.9.13 a place the record
  lists as not covered is one where the parcel layer returns no owners; another endpoint of the record
  may still find owners there by name (Maine's assessor table, layer 9, does). The line now ends `The
  parcel layer returns no owners in the places not covered; the notes say whether their owners can be
  searched another way.` where it said `Owners in the places not covered are not in this record.`
- **Maine's owner joins are not used by this server yet.** Atlas 0.9.13 joins Maine's parcel polygons
  (layer 10) to the statewide assessor table (layer 9) on `STATE_ID`, with two new fields a table query
  must honour: `tableWhere` (the covered towns' GEOCODEs, ANDed into every table request) and `layerScope`
  (only polygons whose TOWN is a covered town get an owner). This server sends neither yet, so it keeps
  refusing a join beside `scopeWhere` and serves Cumberland, York and Kennebec as their plain layers:
  `build_owner_query` searches owner names on layer 9, as before. The record notes now give the safe join
  key (`STATE_ID`, or `GEOCODE` plus `MAP_BK_LOT`; `MAP_BK_LOT` alone matches other towns' parcels).
- Maine's `partialCoverage` lists move: Freeport and South Portland (Cumberland) and Kennebunk and Acton
  (York) are now not covered, because no parcel joins their owner rows.

## 0.4.7 (2026-11-23)

Atlas ^0.9.12. No tool name, tool description or input schema changes. The README, package.json and
server.json coverage counts move to the new totals (scripts/sync-coverage.mjs).

- **A partly covered county says so.** Atlas 0.9.11 adds `partialCoverage` (`covers`, `notCovered`,
  `checked`) to the four records that answer for only part of their county: Providence RI (the City of
  Providence), and Cumberland, York and Kennebec ME. `find_county` and `get_parcel_endpoint` now end
  such a county's answer with one line built from that field, never from the notes text, for example
  `Partial coverage: covers Providence only; not covered: Burrillville, Central Falls, ... (checked
  2026-11-22). Owners in the places not covered are not in this record.` `find_county` and
  `get_parcel_endpoint` print the same line for a record with no endpoint. A county covered whole prints
  no such line.
- **Three counties.** Rutherford TN and Providence RI (0.9.9; Providence answers for the City of
  Providence), and Yolo CA, whose endpoint carries no owner data (0.9.10).
- Atlas 0.9.12 changes no data; it documents the hosted radius response field and the enrich
  source-incomplete change, which this server does not serve.
- Coverage: 566 counties, 538 endpoints, 509 counties with an endpoint (was 565, 535 and 506).

## 0.4.6 (2026-11-22)

Atlas ^0.9.8. A data-only release: no tool, tool description or answer format changes. The README,
package.json and server.json coverage counts move to the new totals (scripts/sync-coverage.mjs).

- **Twelve counties get an endpoint,** all requested by users: Madison IL, Madison VA, Kennebec ME
  (part of the county; the towns it does not cover are listed), Indiana PA, Hays TX, Curry NM,
  Carroll AR, Limestone AL, Union NJ, Middlesex NJ, Carter TN and Sedgwick KS.
- **Seven are recorded with no endpoint,** each with the reason: Gordon GA, Genesee MI, Norfolk MA,
  Washington RI, Warren MO, Bates MO and Deschutes OR.
- **DuPage IL is open data** under the Open Geo-Spatial Data License - DuPage County 1.0, and its
  record carries the county's attribution statement as its credit.
- **Licence notes:** Carter TN's endpoint is the City of Johnson City service, whose terms bar resale
  and reproduction without written permission. Kansas law (K.S.A. 45-230) bars selling lists of names
  and addresses from public records, which the Sedgwick and Shawnee records name.
- Coverage: 565 counties, 535 endpoints, 506 counties with an endpoint (was 546, 522 and 494).

## 0.4.5 (2026-11-15)

Atlas ^0.9.7. The endpoint output (`find_county` and `get_parcel_endpoint`) gains a `Field role:`
line, one per column, where a record declares a role for it; a record that declares none prints
exactly what it printed before. No tool name, tool description or input schema changed. The README
coverage line now reads atlas 0.9.7; the counts are unchanged (546 counties, 522 endpoints, 494
counties with an endpoint).

- **Dooly County, GA declares two roles**, the only record that does. `address1` ("Owner Mailing
  Line 1 (c/o or street)") is the `mailing-fallback` for the county's primary mailing column: read
  it only when that column is blank or a placeholder, and only when its value is a mailing line.
  `stdirect` ("Street Direction") is the `situs-directional`: compose the site address as house
  number, directional, street name. Both columns are not searchable, so before this release neither
  showed in the field lists.
- Each role line is worded by this server from the atlas package's reading rules, and the
  tests pin the whole installed atlas to exactly these two lines.

## 0.4.4 (2026-11-15)

Atlas ^0.9.6. A data-only release: no tool, tool description or answer format changes. The README,
package.json and server.json coverage counts move to the new totals (scripts/sync-coverage.mjs).

- **Dooly County, GA gets an endpoint.** It is the county's own WinGAP parcel layer on ArcGIS
  Online, with the owner name, the parcel id, the site address (house number plus street name) and
  the owner's mailing address. A visitor asked for it.
- **Known limits, from the record's notes:** the parcel id is space-padded, so an id typed with
  single spaces matches nothing (the notes give the exact query); the mailing address reads blank on
  about 18% of parcels whose street sits only in the first address line; and a geocoded address with
  a directional declines on the 686 parcels that keep it in its own column. A decline never returns
  a wrong owner.
- Coverage: 546 counties, 522 endpoints, 494 counties with an endpoint (was 545, 521 and 493).

## 0.4.3 (2026-11-15)

Atlas ^0.9.5. A data-only release: no tool, tool description or answer format changes. The README,
package.json and server.json coverage counts move to the new totals (scripts/sync-coverage.mjs).

- **St. Mary's County, MD gets an endpoint.** It is Maryland's statewide MD iMAP Parcel Points
  layer, scoped to the county with `JURSCODE = 'STMA'`. The state layer publishes the owner's
  mailing address and the site address but no owner name, so `owner_name` reads `not_published`.
- **Plymouth County, MA and Kent County, RI are recorded without an endpoint**, and each record's
  notes give the reason.
- **Providence County, RI:** its notes now describe the RIGIS Tax_Parcels layer, which answers but
  carries no owner fields.
- Coverage: 545 counties, 521 endpoints, 493 counties with an endpoint (was 542, 520 and 492).

## 0.4.2 (2026-11-14)

Atlas ^0.9.4. A data-only release: no tool, description or answer format changes.

- **Nine New York records answer again.** New York State retired its legacy GIS host on
  2026-11-13. The statewide tax parcel layer now lives at
  `nysgeohub.ny.gov/arcgis/rest/services/Parcels/NYS_Tax_Parcels_Public/MapServer/1`, with the same
  fields. Atlas 0.9.4 points Bronx, Kings, New York, Queens, Richmond, Onondaga, Suffolk,
  Westchester and Cayuga at it, so `get_parcel_endpoint` and the owner-search URLs for those
  counties use the new host. 0.4.1 handed out the retired one.
- Coverage is unchanged: 542 counties, 520 endpoints, 492 counties with an endpoint.

## 0.4.1 (2026-11-14)

Atlas ^0.9.3. A data-only release: no tool, description or answer format changes.

- **Pinal County AZ (FIPS 04021) answers again.** Its record now points at the county's own
  layer, `gis.pinal.gov/mapping/rest/services/TaxParcels/FeatureServer/3`, with owner name and
  owner mailing address. The City of Casa Grande host the record used before was retired and
  redirects to the city homepage, so 0.4.0 handed out a dead URL for it.
- **Kent County MI (26081) and Montgomery County TN (47125) have no endpoint.** Kent moved its
  parcel services behind a token (coverage reason `login-required`). Montgomery's server refuses
  hosted servers (reason `technical`). Both follow the existing no-endpoint convention, so
  `find_county` and `get_parcel_endpoint` give the atlas coverage answer for them instead of a
  URL that fails.
- **Atlas 0.9.2 records reach this server too**, since 0.4.0 shipped on 0.9.1: Johnston OK (40069) and
  Vigo IN (18167) with coverage reason `no-public-service`, and Matanuska-Susitna Borough AK (02170) with
  `licence-restricted`. All three are records with no endpoint, so they get the coverage answer.
- The atlas index now lists 542 counties, 520 endpoints and 492 counties with an endpoint (0.4.0's
  README and package description said 539, 522 and 494).

## 0.4.0 (2026-11-11)

Owner search on counties whose owners live in a joined table, and atlas ^0.9.1. Under 0.x
semver `^0.8` never accepts 0.9.x, so the range had to be raised for this server to receive
the release.

- **Owner search reaches a county's owner table.** Some counties publish their parcel polygons
  on one layer and keep the owners in a separate table of the same service, joined to the
  parcels on a key. Atlas 0.9.0 records that as `ownerJoin` on the endpoint. The parcel layer
  of such a record documents no owner column, so 0.3.12 would answer "PIN-only lookup" and
  refuse an owner search although the owners are one table away. 0.4.0 finds the owner column
  on the table: `list_counties` reads the county as `owner+APN`, `find_county` and
  `get_parcel_endpoint` print the owner field with the table it sits in, and
  `build_owner_query` returns a query against the table. Sussex County DE (FIPS 10005) is the
  first such county, in atlas 0.9.1: its parcel layer 0 holds the PIN, and table 1
  `OwnershipInformation` holds the owners, keyed by PIN, with `multiple: "rows"`,
  `maxRowsPerKey` 1000 and `orderField` OBJECTID_1. Its owner column is FULLNAME. The
  record marks only PIN and FULLNAME searchable and the table query asks for the searchable
  columns, so on Sussex its `outFields` are PIN and FULLNAME: MAILINGADDRESS and the other
  mailing columns are documented in the record but not requested, and the de-duplication below
  compares the columns a query asks for. No other record in atlas 0.9.1 carries a join, so no other county's
  answer changes.
- **The table query.** It is an attribute query and nothing else: the usual
  `UPPER(field) LIKE UPPER('%NAME%')` on the table's owner column, the parcel key and the
  table's searchable owner and mailing columns in `outFields`, `orderByFields` set to the record's order
  column so that pages read with `resultOffset` come in one order, and 25 rows a page. It never
  carries a geometry parameter: a table has no geometry and ignores one.
- **The reading rules travel with the URL.** This server builds the URL and does not fetch it,
  so the `build_owner_query` notes say how to read the rows. Every row must hold the searched
  name in the owner column; if one does not, the table did not apply the where clause, and the
  whole response is discarded. The rows of one parcel key are de-duplicated by the owner and
  mailing values, never by the row label, which is not unique. Cells compare after NFKC
  normalisation, with each run of whitespace one space and the characters that render as
  nothing (a zero-width space, a control character, a combining mark alone) removed, in upper
  case, so "SMITH JOHN", the same with two inner spaces and the same with a trailing
  zero-width space are one row, and so are one name's precomposed and decomposed accents,
  while "PEÑA" and "PENA" stay two (the owner echo is accent-insensitive on purpose;
  the de-duplication is not). A blank cell serves nothing. A row whose values another row of
  the key already carries is then dropped, so the same owner once with and once without a
  mailing line is one record and an all-empty row beside a real one is dropped, while two
  named owners sharing a mailing address, and one owner at two mailing addresses, are two
  rows. The row kept is returned as the county wrote it. A key left with more different rows
  than the record's `maxRowsPerKey` (more than one, when the record does not declare several
  rows per key) has no owner you can state; the ceiling counts the rows left after the
  de-duplication. A row whose key is blank, or holds only invisible characters, belongs to
  no parcel and is not served. This is the rule of the UrbanKit Studio engine
  (`dedupeJoinRows`), with two differences: the engine reads cells through the endpoint's
  roles and treats a placeholder owner such as "UNKNOWN" as no owner, while this compares
  the raw content columns (every row here has passed the owner echo); and a cell that NFKC
  turns into nothing visible, such as a lone spacing accent, is null here and an empty
  value there. `readOwnerJoinRows` in
  `dist/owner-join.js` holds the same rules in code, for a caller that reads the rows with
  this package.
- **A join is used only where the atlas's validator accepts it.** The validator refuses an
  `ownerJoin` beside a county that withholds owner or mailing columns, `scopeWhere`,
  `sharedService`, a `confidentialFlag`, `supportsPagination: false`,
  `attributeSearch: "unsupported"` or any `wireName`. The server holds the same rule at run
  time: such a record is served as its plain layer, and its table is never named or asked.
- **Field names go out through the atlas's `queryFieldName`** (`wireName` where a record
  carries one, else `name`): the owner column in the where clause, `outFields`, and the field
  lists `find_county` and `get_parcel_endpoint` print. No record carries a `wireName` yet, so
  every name printed today is unchanged.
- **No tool description changed**, and a record with no join gets the request and the answer
  text 0.3.12 gave it. On a joined record the `UrbanKit deep-link` carries no `fieldHint`: the
  link opens the layer, which has no owner column.
- The range also takes in atlas 0.8.1: Sullivan IN is recorded with no endpoint and gets the
  coverage answer, and the notes of 45 older records no longer quote an owner from a sample
  row, which `find_county` prints as the `Notes:` line.
- Totals: 539 counties, 522 endpoints (all live), 494 counties with an endpoint and 45 without.
  `node scripts/sync-coverage.mjs` wrote them into README.md, the package.json description and
  the server.json description.
- Tests: `test/owner-join.test.mjs`, on fixture records shaped like Sussex (so every setting
  is under the test's control). It covers the policy, the table request, the owner echo, the
  de-duplication (accent forms, invisible characters, subsumption) and the row cap, every refused combination served as its plain layer, and the join-less
  request shape across the installed atlas. It also drives the built server over stdio with
  the fixtures preloaded, so the tool handlers themselves are exercised on a joined record.

## 0.3.12 (2026-11-10)

Atlas ^0.8.0, a dependency bump. The server's behaviour is unchanged. Under 0.x semver `^0.7`
never accepts 0.8.x, so the range had to be raised for this server to receive the release.

- **Twenty-two county records join the atlas.** Eight serve owner names: Baltimore City MD,
  Effingham GA, Hubbard MN, Fairbanks North Star AK, Randolph AR, Creek OK, Jasper MO and
  Muskegon MI. Five serve parcels with no owner name: Passaic NJ, Sussex NJ, Napa CA, Placer CA
  and Tuolumne CA. Nine are recorded with no endpoint and a dated reason, and get the 0.3.8
  coverage answer: DeKalb IN, White IN, Delaware IN, St. Joseph IN, Spalding GA, Shiawassee MI,
  Lehigh PA, Butler PA and Lancaster SC. `find_county`, `get_parcel_endpoint` and
  `build_owner_query` serve them with no change here.
- **York SC owner names are served.** The county answered on 2026-11-03 that its parcel data is
  open data for public use, so `build_owner_query` builds an owner query for York where 0.3.11
  refused one. The county's `Data credit:` line now ends with the S.C. Code 30-2-50 notice
  (no commercial solicitation directed to anyone in South Carolina), so the notice comes with
  every `find_county`, `get_parcel_endpoint` and `build_owner_query` answer for York.
- **Gwinnett GA is retired.** The county portal's licence limits its GIS data to internal use
  by the recipient, so the atlas removed the endpoint. The three tools answer Gwinnett through
  the coverage answer, which carries that reason.
- **Licence credits are carried through.** Muskegon MI is served under the county's GIS Data
  Download / Use Agreement, and its `Data credit:` line is the agreement's clause 8 notice word
  for word. Baltimore City MD (CC BY 3.0), Creek OK (the county Assessor and INCOG, with INCOG's
  disclaimer), Jasper MO (the City of Joplin's licence text) and Tuolumne CA (ODbL) print their
  credits the same way.
- **Brown WI moves to the county's new server and carries a confidential flag.** The layer flags
  its confidential rows in `Confidential` (`1`, safe value `0`), and the 0.3.11 exclusion applies
  to it with no change: the owner query ends with
  `UPPER(CAST(Confidential AS VARCHAR(255))) NOT LIKE '%1%' AND Confidential IN (0)` and requests
  the column. Brown is the first flagged layer outside Texas.
- **Hamilton TN and Mobile AL repoint.** Hamilton TN moves to the county's Parcels MapServer on
  gis.hamiltontn.gov, and Mobile AL to layer 1 of MCRC_Public_Parcels. Both have new field
  names, and the owner queries follow them.
- Totals: 537 counties, 521 endpoints (all live), 493 counties with an endpoint and 44 without.
  `node scripts/sync-coverage.mjs` wrote them into README.md, the package.json description and
  the server.json description.
- Tests: the policy test's table of flagged endpoints and the smoke run both pin Brown WI's
  whole clause, and the smoke run checks the Muskegon MI and York SC credits against the
  installed atlas.

## 0.3.11 — 2026-10-25

Atlas ^0.7.2, the confidential-owner exclusion, the publisher's data credit, and a publish step
that tells an unreachable MCP Registry from an unlisted version. The atlas range moves past
0.6.44 (flag-excluding sample queries), 0.6.45 (Stafford VA and Carroll OH join), 0.6.46
(`confidentialFlag.safeValues`, which the exclusion below requires) and 0.6.48 to 0.7.2 (twelve
more counties join: 515 counties, 509 endpoints). Under 0.x semver `^0.6` never
accepts 0.7.x, so the range had to be raised for this server to receive them.

- **Confidential owners are excluded from every owner query.** Atlas 0.6.43's `confidentialFlag`
  names the column where a county flags an owner whose record must not be shown (Texas Tax Code
  §25.025): Harris (`confidential_flag`, `Y`) and Collin (`GIS_DBO_AD_Entity_confidential_`, `T`),
  plus Ector (`conf_flg`, `1`, a forward guess). `build_owner_query` and `get_parcel_endpoint`'s
  sample owner query AND the exclusion in after the owner match and request the flag column. Every
  value is a contains test (Harris packs one flag per ownership slot, `YNNNNNNNNN`), a value longer
  than one character included. That deliberately excludes more than the atlas's trimmed-equality
  rule for a longer value (for `SEALED`, ` SEALED` and `UNSEALED` drop out too), which is the
  fail-closed direction and needs no trim. A NULL cell counts as flagged and drops out: measured live, 5,235
  Harris rows and 15,003 Collin rows. The cell is cast to text and uppercased, and so is each
  value: `UPPER(CAST(field AS VARCHAR(255))) NOT LIKE '%V%'`. The cast is there because Ector's
  flag is an integer column and its server rejects the bare `NOT LIKE` with an ArcGIS error
  (code 400, inside an HTTP 200 response). The UPPER is there because the atlas compares after
  uppercasing, and a backend whose LIKE compares case would otherwise keep a lowercase flag. SQL
  UPPER matches JavaScript's on ASCII only, so each of the 17 non-ASCII characters whose
  JavaScript uppercase holds an ASCII letter (`ß`, a dotless i, the `ﬁ` ligatures, `ẙ` and the
  like) that shares a letter with a value gets its own `CAST(field AS VARCHAR(255)) NOT LIKE '%c%'`
  on the raw cell (`UPPER_TO_ASCII`; a test recomputes the list over every code point, and another
  applies the real clauses in SQLite with case-sensitive LIKE). Those clauses still lean on the
  backend (an UPPER that maps a-z to A-Z, a LIKE that reads past an embedded NUL, no truncation
  at the cast, one encoding), so the query ends with `field IN (...)` over atlas 0.6.46's
  `confidentialFlag.safeValues`, the exact raw cells a layer holds for an unflagged owner
  (Harris's blank and N runs, each padded to 10 characters; Collin `F`; Ector `0`): a row stays
  only when its cell is one of them, so a NUL, a cut-off cell or an unreviewed value drops out. A
  flag without safe values, or with a safe value that holds a marker, is incomplete. Measured live
  on 2026-10-26, the IN clause keeps exactly the rows the contains clauses keep (Harris
  1,541,671, Collin 435,783, Ector 77,042), and the lists are each layer's complete distinct
  values. Measured live on 2026-10-25, Harris and Collin already compare case-insensitively, and the
  UPPER form keeps the same rows as the bare form (Harris 1,541,671, Collin 435,783); Ector
  answers it with 77,042. The atlas's own changelog writes Collin's clause as `<> 'T'`, but its
  README rule for a one-character value is the contains test, which this follows; both select the
  same 435,783 rows live. The cell is not trimmed, because `TRIM(...)` gets the same ArcGIS error
  on all three layers. A flag that is present but malformed (its field not a bare column name, no
  values, or a value that is not ASCII letters and digits only, such as `ß`, `ı`, ` Y` or `[`) is
  never read as no flag: `build_owner_query` refuses an owner query on that layer,
  `get_parcel_endpoint` prints neither sample query, `list_counties` reads
  `APN only (confidential flag incomplete)`, and every tool reports the flag as present but
  incomplete. Every `build_owner_query` refusal that points to a location, parcel-id or address
  read also prints the layer's `Confidential flag:` line, and its advice follows the flag: with a
  well-formed flag the read must request the flag column and keep a row only when its flag cell is
  exactly one of the safe values and contains no flag value, dropping every other row, a missing or
  NULL cell included (a layer with no attribute search takes no where clause, so that
  filtering is the reader's, and its `Confidential flag:` line gives that row rule in place of
  "AND this into every query"), and with an incomplete flag it advises no read of owner fields at
  all. `find_county` and `get_parcel_endpoint` carry the same advice in their `Confidential flag:`
  line, and their Owner line says why no owner query is offered. `find_county` and
  `get_parcel_endpoint` print a `Confidential flag:` line, as they do the Scope line.
  `get_parcel_endpoint` leaves out the atlas's `sampleQuery` on a flagged layer and prints the
  sample owner query built with this server's exclusion instead, so the one sample shown carries
  the clauses described above. Counties without a
  confidential flag get the same owner queries as in 0.3.10, and credited counties also print the
  new Data credit line.
- **Free-text arguments refuse control characters.** Every free-text argument of every tool
  (`owner_name`, `state`, `county`, `query`, `city`, `street`) now refuses the ASCII control
  characters U+0000 to U+001F and U+007F, which take in CR, LF and TAB, the C1 controls U+0080 to
  U+009F (NEL and CSI among them), the line and paragraph separators U+2028 and U+2029, and the
  whole Bidi_Control set (U+061C, U+200E, U+200F, U+202A to U+202E and U+2066 to U+2069), with a
  clear error. Other invisible characters (U+200B, U+FEFF, the soft hyphen) still pass. An
  argument is echoed into the answer, and a line break in `owner_name` could print a fake
  `Query URL:` line carrying an unfiltered URL there. This predates 0.3.11. `find_county` accepted
  a tab between words since 0.3.8 and now refuses it; a space or a comma still works. A bad
  `get_city_datasets` `kind` now gets "kind must be violations, permits or zoning" instead of
  zod's error, which quoted the value it refused.
- **Data credit.** `find_county`, `get_parcel_endpoint` and `build_owner_query` print a credited
  county's `Data credit:` statement verbatim (atlas 0.6.41: the ten Colorado counties on the State's
  layer, Greene MO's Springfield disclaimer, San Francisco). `list_counties` carries none.
- **Atlas ^0.6.43, then ^0.6.46, then ^0.7.2 (see the opening of this entry).** San Francisco CA joins (parcels, no owner name: state law bars the Assessor
  from posting ownership online). Laurel KY is recorded with no public service. Thurston WA and
  Charleston SC lose their endpoint (licence-restricted), so they get the coverage answer. Totals:
  501 counties, 496 endpoints (all live), 469 counties with an endpoint and 32 without at 0.6.43;
  at 0.6.46, 503, 498, 471 and 32; at 0.7.2, 515, 509, 481 and 34. These numbers in README.md, the package.json description and the server.json description are now
  written by `node scripts/sync-coverage.mjs` from the installed atlas, and
  `test/coverage-claims.test.mjs` fails in `test:policy` when one is stale.
- **What atlas 0.7.x changes for this server.** Hamilton County IN is restricted under the county's
  cited statute (Ind. Code 5-14-3-3(e)): `owner_name` and `owner_mailing_address` are withheld, so
  `build_owner_query` refuses an owner query there and `find_county` and `build_owner_query` print the
  county's own wording. Nevada County CA's owner mailing address is now served by the atlas (this
  server builds owner-name queries only, so its answers for Nevada are unchanged), and its
  `Data credit:` line is the county's full 782-character statement, printed in full (the atlas
  raised its cap on `credit` from 600 to 900 characters); the owner name stays unpublished.
  Atlas 0.7.0 widened `CapabilityBasisType` with
  `permission_pending`, which always comes with `status: "restricted"`. This server reads only the
  status and the basis note, never the basis type, so a county withheld while the county is asked
  (York SC, Boone IN) is refused the same way and prints the atlas's note. Atlas 0.6.48 moved
  Columbia PA's recheck date; the smoke test now reads it from the installed atlas.
- **`list_counties` tells a withheld owner name apart from an unpublished one.** A county whose
  reviewed owner name is `restricted` reads `APN only (owner name withheld)`; one that is
  `not_published` keeps `APN only (county publishes no owner name)`.
- **publish.yml: Confirm on the MCP Registry.** Run 39183889390 failed this step on eight 20 s
  timeouts with 0 bytes received while 0.3.10 had landed. The step (now
  `scripts/confirm-registry.mjs`) passes when the version is listed on any page of the listing, FAILS
  when the registry answers and no page lists it, and ends as a warning, after a 30..120 s backoff,
  when the registry cannot be reached. It prints the length of a repeated cursor, never the
  cursor, and every line it logs is escaped first: a control character or line separator, the
  first `:` of any `::` and the first `#` of any `##[` are written as visible `\uXXXX` escapes,
  so no logged line carries a line break, a `::` or a `##[` it did not write itself. Its tests
  run in `test:policy`, name each hostile fixture by a label rather than its text, and
  `test/log-hygiene.test.mjs` fails `test:policy` when any test title could form a workflow
  command; smoke withholds and fails such an assertion label. The read-back is its own `confirm-registry` job (`needs: publish`,
  `contents: read`, no environment), so its wait of up to 14 minutes holds no npm publish
  identity, and the publish job's timeout goes from 27 to 25 minutes. The job's gate is
  `!cancelled()` rather than success, so after a publish-job failure that follows the registry
  publish it is still eligible to run; whether it reads the entry back then rests on the failed
  job's output reaching it, which GitHub's docs do not state outright. A dry run or an earlier
  failure leaves nothing to read back, and it skips.
- UrbanKit Studio LLC is named as the license holder and package author.

## 0.3.10 — 2026-10-18

Atlas ^0.6.40, a dependency bump only. The server code is unchanged.

- Five counties join the atlas: Rock Island IL, Hoke NC, Swain NC, Licking OH and Madison OH.
  `find_county`, `get_parcel_endpoint` and `build_owner_query` serve them with no change here.
- Fulton GA repoints.
- Greenville SC (owner data sold) and Montgomery KY (login required) retire with their reasons.
  The three tools answer them through the 0.3.8 coverage answer, which now carries those reasons.
- Totals: 499 counties, 497 endpoints (all live), 470 counties with an endpoint and 29 without.
- 0.6.40 also puts `countyDownMessage()` and `coverageOverridesPause()` in the atlas core. They are
  not wired in: this server has no county-unavailable or paused-county surface to attach them to.
  Which counties are paused is live data on the hosted API, and this server is offline and answers
  from the bundled record (see 0.3.9). Wiring them would add a new answer path, not fix an existing one.

## 0.3.9 — 2026-10-18

Atlas ^0.6.39, and a fix this server found: "Prince George's" (MD) was answered not-in-atlas.

- Fix: atlas 0.6.39's `countySlugFromName` drops apostrophes, so "Prince George's" resolves to
  `prince-georges-county`. Before, `get_parcel_endpoint` and `build_owner_query` with county
  "Prince George's" missed and returned the not-in-atlas answer for a county the atlas serves.
  `find_county` reads both the straight and the curly apostrophe. The smoke test covers all three
  tools and both forms.
- No pause handling. 0.6.39 exports the paused-county shapes (`ACCESS_FLAGS`, `pausedAnswer` and the
  rest), but which counties are paused is live data on the hosted API, and `free_discovery` governs
  hosted answers only. This server is offline, so it serves the bundled record as before.

## 0.3.8 — 2026-10-18

Atlas ^0.6.38, and the coverage answer. A county this server cannot serve now gets the
answer the hosted MCP server, the REST API and the `uks` CLI give, from the atlas
package's `coverageAnswer()`, instead of "No county matched" or "no REST endpoint mapped".

- `find_county`, `get_parcel_endpoint` and `build_owner_query`, for a county the atlas has
  no record of: "This county is not in the UrbanKit atlas", a prompt to check the spelling,
  and a request. The request is a ready body (by FIPS code, or by state and county slug) when
  the state is known; free text or a state that names no state ("Nowhere County ZZ", "Ill.")
  gets the FIPS-code template instead, and is never sent as the request's `state_slug`.
- The same three tools, for a county the atlas records without a public endpoint (27 of
  them, Shelby TN among them): the reason in one sentence, the date we last checked, the next
  planned check when one is set, the county's own office and paid product where it has them,
  and the same request body. `find_county` still prints the record's notes after it.
- Fix: `find_county` reads the state suffix of a query properly. The last two words count as
  the state when they name one ("Kings New York", "Kanawha West Virginia"), else the last word
  does, and only when it names a state (an abbreviation, a name or a slug). Before, any last
  word of two or more than three letters counted, so "Kane County", "Orleans Parish" and
  "Los Angeles" matched nothing, "Kanawha West Virginia" read as the state Virginia, and the
  not-in-atlas answer would have told an agent to request counties the atlas serves. A comma
  or a tab between words is a space ("Cook County, IL", "Kane<tab>IL"). A query shorter than
  two characters once trimmed gets a one-line error instead of every record.
- Served counties print exactly what they printed before. `list_counties` still lists served
  counties only; "served" is now the package's `countyHasEndpoint()`, which agrees with the
  old endpoint-count test on all 494 records.
- `build_owner_query` for a county with no endpoint used to say "has no REST endpoints in the
  atlas yet"; it now gives the coverage answer, and that dead branch is gone.
- Coverage: 494 counties and 494 endpoints, 493 of them live; 467 counties have an endpoint
  (was 479 counties, same endpoints). Fifteen counties are newly recorded with their reason.

No tool name, schema or description change.

## 0.3.7 — 2026-10-17

Data update: atlas ^0.6.37.

- North Carolina: 83 counties added from the statewide parcel set, plus Union County, Ohio.
- Endpoints that served another county's parcels are fixed. Fayette KY (Lexington) now
  uses LFUCG's own layer and Summit OH its correct layer. Jackson MO and Montgomery OH list
  no endpoint until a correct one is verified.
- Shelby County, Tennessee no longer lists an endpoint: it is withheld pending written
  consent from Shelby County ReGIS. `find_county` still returns the record, with the
  reason in its notes; `get_parcel_endpoint` and `build_owner_query` return no URL for it.
- The ten Colorado county records served from the State of Colorado Public Parcels
  service carry the State's attribution line (Denver, on its own service, does not need it).
- Coverage: 479 counties and 494 endpoints, 493 of them live (was 395, 413 and 412).

No tool, schema or API change.

## 0.3.6 — 2026-10-17

Fix: the request hint on a county miss (find_county, get_parcel_endpoint, build_owner_query) told agents to POST {"state", "county"} to /api/atlas/request. That endpoint keeps only county_fips, or state_slug + county_slug, so the advertised body failed with 400 county-required. The hint now names state_slug and county_slug, and the smoke test asserts the keys, not only the URL. Found by the UKS coverage build reading this repo.

## 0.3.5 — 2026-10-14

Data update: atlas ^0.6.36.

- `get_city_datasets` reads a typed address with a house number the same way across
  city datasets, through atlas's `buildCityQuery`. On the three datasets that keep the
  number and the street in separate columns (Los Angeles violations, Fort Worth permits,
  Scottsdale violations), `2600 South Blvd` now searches the street `South`, `1700 E Q St`
  searches `Q`, and `100 N Court` searches `Court`, where before they searched the
  street type or the direction. An input with no street left to search (`100 %`) is
  searched as typed and finds no rows, instead of unrelated rows at that number.
- Coverage is unchanged: 395 counties and 413 endpoints, 412 of them live.

No tool, schema or API change.

## 0.3.4 — 2026-10-14

Data update: atlas ^0.6.35.

- `get_city_datasets` builds a more tolerant street match, through atlas's
  `buildCityQuery`: it now finds records in the five city datasets where an exact
  street string missed, for example Orlando's double-spaced addresses.
- One new county, Montgomery TN (47125), with parcel id and situs address only.
  Its public parcel layer has no owner fields, so owner lookups return nothing there.
- Coverage is now 395 counties and 413 endpoints, 412 of them live.

No tool, schema or API change.

## 0.3.3 — 2026-10-14

Data update: atlas ^0.6.34, which covers Mississippi statewide (all 82 counties).
Coverage is now 394 counties and 412 endpoints, 411 of them live, up from 314
counties and 331 endpoints. No tool, schema or API change.

## 0.3.2 — 2026-10-14

Data update: atlas ^0.6.33, which carries city data only. `get_city_datasets` now
answers for 30 cities with code-violation or building-permit datasets (up from
20) and 19 with zoning-case dockets (up from 17), Los Angeles among the new ones.
Every new dataset carries `latestRecordDate`. County coverage is unchanged:
314 counties and 331 endpoints, 330 of them live. No tool, schema or API change.

## 0.3.1 — 2026-10-14

Data update: atlas ^0.6.32, 314 counties and 331 endpoints, 330 of them live.
Eight new counties, all ones that callers had asked for and the atlas did not
carry. Berks PA, Bedford PA, Salem city VA, Nueces TX, Hidalgo TX, Brazos TX
and Ector TX each come with a verified endpoint. Webb TX is a researched stub
with no public REST. No tool, schema or API change; the five tools answer
exactly as in 0.3.0, over more counties.

## 0.3.0 — 2026-10-13
New tool: `get_city_datasets`, a fifth tool beside the four county tools. Given a
city (slug or name, state optional), an optional kind (`violations`, `permits`
or `zoning`) and an optional street, it returns the verified city
code-violation, building-permit and zoning-case datasets: provider, endpoint,
address and date columns, scope filter, coverage and freshness notes, and a
ready `query_url` for the street. With no city it lists every covered city. It
is the stdio twin of the hosted UrbanKit MCP tool of the same name: the same
inputs and caps (city 80, state 40, street 120 characters; the same kind enum),
the same street handling (cut at the first comma, trimmed), and the same
snake_case response keys for the list, found, ambiguous and not-found answers.
One difference: the stdio server validates arguments against the advertised
schema before the tool runs, so `kind` must be one of the three lower-case
values and an over-length or non-string argument is refused with an input
error; the hosted tool is more lenient (it lower-cases `kind` and trims).
Dependency: atlas ^0.6.31, which adds the city exports (`listCities`,
`findCity`, `cityDatasets`, `buildCityQuery` and others). The atlas county data
is unchanged (306 counties, 324 endpoints, 323 of them live). Like the county
tools it fetches nothing: it answers from the bundled registry and returns URLs
for the caller to run. The four existing tool descriptions and schemas are
unchanged byte for byte; the server `instructions` text now mentions the new
tool. `npm run test:policy` also runs the new `test/city-datasets.test.mjs`.

## 0.2.27 — 2026-10-13
Dependency update: atlas ^0.6.30. The atlas data is unchanged (306 counties,
324 endpoints, 323 of them live). The package adds an optional record field,
`supportsPagination: false`, for a layer that refuses `resultRecordCount` and
`resultOffset`, and an `offersPagination` reader for it; no bundled record
carries the flag yet. Behaviour: `get_parcel_endpoint` and `build_owner_query`
now leave `resultRecordCount=25` off the query URL of a layer flagged
`supportsPagination: false` (it would answer HTTP 200 with a 400 error body),
and `build_owner_query` says that the layer does not paginate and names its
`maxRecordCount`. Paginating layers are unchanged byte for byte. No tool
description or schema change.

## 0.2.26 — 2026-10-12
Data update: atlas ^0.6.29, 306 counties and 324 endpoints, 323 of them
live. New counties: Racine WI and Westmoreland PA, each with a live
endpoint. Casey KY is recorded as having no public REST service, so it is
listed without an endpoint. No tool or API change.

## 0.2.25 — 2026-10-12
Security: dependency advisories cleared. `@modelcontextprotocol/sdk` moves to
^1.32.1 (GHSA-6qxp-vccf-f47h, OAuth client credentials), and the lockfile
resolves proxy-addr 2.0.8 (GHSA-jqcg-44mw-7w3h), fast-uri 3.1.8, hono,
ip-address and qs to patched releases; `npm audit` reports 0 vulnerabilities.
This server is stdio-only, so none of the affected code paths were reachable.
No tool or API change.

## 0.2.24 — 2026-10-11
Data update: atlas ^0.6.28. Notes only: county notes now record that rows
carrying a RESTRICTED owner marker are withheld. Still 303 counties and 322
endpoints, 321 of them live. No tool or API change.

## 0.2.23 — 2026-10-11
Data update: atlas ^0.6.27, 303 counties and 322 endpoints, 321 of them
live. New counties: Adams, Arapahoe, Boulder, Douglas, Larimer, Mesa, Park
and Weld CO; Gallatin MT; Brunswick, Iredell, Johnston, New Hanover, Onslow
and Union NC; Berkeley and Wood WV. New York State's own query service has
hung since 2026-10-09; Onondaga, Suffolk and Westchester now try the
official NYSGIS mirror first, and the NYC boroughs try it third. No tool or
API change.

## 0.2.22 — 2026-10-10
Data update: atlas ^0.6.25, 286 counties and 297 endpoints, 296 of them
live. New counties are Clay, Craighead, Faulkner, Garland, Saline and
Sebastian AR. No tool or API change.

## 0.2.21 — 2026-10-10
Registry only. The MCP Registry name moves from `io.github.LEOyrh/mcp-atlas`
to `io.github.urbankitstudio/mcp-atlas` (`mcpName` and `server.json`), and
the publish workflow now updates the registry on every release over GitHub
OIDC instead of by hand. The registry entry had stopped at 0.2.3. No tool,
API or data change.

## 0.2.20 — 2026-10-10
Data update: atlas ^0.6.24, 280 counties and 291 endpoints, 290 of them
live. New counties are Chester PA, Gaston NC and Clark WA. No tool or API
change.

## 0.2.19 — 2026-10-10
Data update: atlas ^0.6.23, 277 counties and 288 endpoints, 287 of them
live. New counties are Greene MO, Georgetown SC, Hill TX and James City
County VA. No tool or API change.

## 0.2.18 — 2026-10-10
Data update: atlas ^0.6.22, 273 counties and 284 endpoints, 283 of them
live. Sixteen Kentucky counties are new: Boone, Clark, Daviess, Franklin,
Henderson, Henry, Jefferson, Madison, McCracken, Meade, Montgomery, Oldham,
Shelby, Simpson, Warren and Webster. No tool or API change.

## 0.2.17 — 2026-10-10

Data update: atlas ^0.6.21, 257 counties and 268 endpoints, 267 of them
live. New counties are Lyon NV, Humboldt CA and Fresno CA (Fresno serves
parcels with owner data withheld). No tool or API change.

The README coverage line now counts live endpoints. 0.2.16 said "247 of
them verified", but 247 was the number of counties with a live endpoint,
not a count of endpoints, and every endpoint carries a verification date.

## 0.2.16 — 2026-10-08

Data update: atlas ^0.6.20, 254 counties and 265 endpoints (247 with a
verified endpoint). New counties are Chesterfield VA, Newport News VA,
Bradford PA and Montgomery NC, and Dutchess NY is listed with no public
REST endpoint. No tool or API change.

## 0.2.15 — 2026-10-06

No data change (atlas stays ^0.6.19, 249 counties, 261 endpoints). The not-found
hint now tells the agent what to do with the request path, not only where it is:
offer to request the county for the person it is helping; if they say yes, POST
the body or call the hosted `request_county` tool, adding their email if they
want to be told when it ships. Requesting is free. Same wording as the hosted
MCP's not-indexed answer.

## 0.2.14 — 2026-10-06

No data change (atlas stays ^0.6.19, 249 counties, 261 endpoints). Every
"county not found" answer from `find_county`, `get_parcel_endpoint` and
`build_owner_query` now ends with how to request the county, free:

- `POST {"county_fips": "<5 digits>"}` (or `{"state": "<state-slug>",
  "county": "<county-slug>"}`, optional `requester_email`, `note`, `source_url`)
  to `https://urbankitstudio.com/api/atlas/request`, or the hosted MCP tool
  `request_county` at `https://urbankitstudio.com/api/mcp`.
- Slugs are strict (lowercase, single hyphens). A repeat of the same county
  from the same requester within 24 h returns the first request's id.
- This stdio server carries no network tool of its own, so it points at the
  hosted path instead of taking the request itself.

## 0.2.13 — 2026-10-06

Dependency bump to atlas ^0.6.19 (249 counties, 261 endpoints, 243 with a
verified endpoint). 0.6.19 adds one county, no API change, no breaking change:

- New county: Polk OR (41053), on the County's own ArcGIS web adaptor
  (CORS open). Indexed from a request; the record carries the County's
  outreach note.

## 0.2.12 — 2026-10-06

Dependency bump to atlas ^0.6.18 (248 counties, 260 endpoints, 242 with a
verified endpoint). 0.6.18 adds one county, no API change, no breaking change:

- New county: Mendocino CA (06045), the County's own ArcGIS Online layer
  (`Parcels_Public_`, 62,051 parcels, data last edited 2026-06-08, CORS open).
  APN, the 10-character APNFULL and the situs address are searchable. The
  public layer publishes no owner name and no owner mailing address, so the
  record carries an `ownerFieldNote` and `not_published` capability overrides
  for both; an owner search returns nothing for this county.

## 0.2.11 — 2026-10-05

Dependency bump to atlas ^0.6.17 (247 counties, 259 endpoints, 241 with a
verified endpoint). 0.6.17 adds one county and one optional field, no breaking
change:

- New county: Schenectady NY (36093), a vendor-hosted Spatial Data Logic layer
  with owner names published, print key, situs and owner mailing address; a
  `dataVintage` advisory because the layer's last edit date is 2023-09-28.
- New field: `CountyRecord.addedAt?: string | null`, the ISO day a county
  entered the atlas. It never moves once stamped; Schenectady is the first.
  This server passes records through, so the field is visible to clients and
  nothing here reads it.
- Re-checked, still no public REST: Iron MI (26071), Garfield OK (40047).

## 0.2.10 — 2026-10-04

Dependency catch-up to atlas ^0.6.16 (246 counties, 258 endpoints). 0.6.16 is
a data refresh with no API change and no new counties. Five New Jersey county
records (Bergen, Essex, Ocean, Camden, Morris) on the two NJOGIS statewide
services now state what those services serve: owner-name availability, the
mailing-address columns and the PAMS_PIN label. All 67 Florida registrations
on the FDOR statewide cadastral replace a `sampleQuery` the layer rejects with
one scoped to the county. No code changes. The totals in `README.md`,
`package.json` and `server.json` are unchanged at 246 / 258.

## 0.2.9 — 2026-10-04

Dependency catch-up to atlas ^0.6.15 (246 counties, 258 endpoints). Orleans
Parish LA was added in 0.6.13; 0.6.15 makes `attributeSearch` honoured by the
capability readers `offersAttributeSearch` and `countyOffersAttributeSearch`
and exports `canonicalLayerUrl`. No code changes. The counts in `README.md`,
`package.json` and `server.json` were already 246 / 258.

## 0.2.8 — 2026-10-04

Dependency catch-up to atlas 0.6.14 (239 → 246 counties, 251 → 258
endpoints): Mille Lacs County MN (owner search on TAXPAYER_NAME) and St. Louis
city MO (an independent city, distinct from St. Louis County; the first atlas
record with `corsEnabled: false`, so it is server-side only, which this server
is) from 0.6.12. Atlas 0.6.13 (Orleans Parish LA, location queries only,
attribute search unsupported) and 0.6.14 (Essex NJ, Clackamas OR, Phelps NE,
Tulare CA, Sullivan TN; Garfield OK on record without an endpoint) are both
included. No code changes. `README.md`, `package.json`'s `description` and
`server.json`'s `description` carry the new counts.

## 0.2.7 — 2026-10-04

Search policy follows the atlas's own capability data, and the dependency
moves to atlas 0.6.11 (235 → 239 counties, 247 → 251 endpoints: Dougherty GA,
Mobile AL, Malheur OR and Island WA added in 0.6.10; 0.6.11 repairs Monmouth
NJ, Prince George's MD and Pinal AZ, fixes Arkansas's zero-row scopes and
Washoe NV's field order). `README.md`, `package.json`'s `description` and
`server.json`'s `description` carry the new counts.

- Owner queries on shared layers now lead with `(scopeWhere) AND`, in both the
  URL and the printed WHERE clause; a `Scope:` line appears in `find_county`,
  `get_parcel_endpoint` and `build_owner_query`. The whole WHERE is
  %-encoded (before, only the name was).
- The 67 Florida FDOR layers are refused for attribute search with a
  location-query hint; 56 FL counties now read "location queries only" in
  `list_counties`.
- Owner columns a county marks `searchable: false` are refused: Orleans Parish
  LA loses its owner query and reads "APN only (owner column not searchable)";
  the Owner line says "not searchable by name (column exists; use a parcel-id
  or location query)".
- The owner-column test is now the UKS site classifier on field name + label
  with the address/locale exclude: 26 counties gain an owner query (al-shelby,
  de-new-castle, fl-sarasota, fl-lee, fl-pasco, il-dupage, in-hamilton,
  ks-shawnee, mi-lenawee, ms-hinds, nv-washoe, nc-forsyth, nc-guilford,
  nc-cumberland, nd-cass, oh-hamilton, oh-mahoning, ok-oklahoma, or-multnomah,
  or-umatilla, pa-montgomery and others), none lose one; ia-johnson and
  tx-williamson move to the column the site already picks.
- `list_counties` has two new coverage labels: "location queries only" and
  "APN only (owner column not searchable)"; the README has the label table.
- Tool descriptions for `build_owner_query` and `get_parcel_endpoint` describe
  the scope prefix and the three refusal kinds.
- New `test:policy` suite (12) and CI step; `prepublishOnly` runs smoke +
  policy.

## 0.2.6 — 2026-09-26

Catch-up to atlas 0.6.9: 227 → 235 counties, 241 → 247 endpoints, across a
`totals.states` count that moves from 50 to 51 because 0.6.9 adds the
District of Columbia as its own entry (1 county, 1 endpoint) in atlas's
`states` array. `README.md`, `package.json`'s `description` and
`server.json`'s `description` are rewritten to these numbers, phrased as
"51 US states (50 states plus DC)" so the digit `verify-package.mjs` reads
immediately before "US states" is 51 — the raw `totals.states` value —
without the text itself claiming DC is a 51st state rather than the 51st
entry.

- **`dependencies["@urbankitstudio/atlas"]` raised from `^0.6.5` to `^0.6.9`.**
  Unlike the 0.2.4 catch-up, atlas 0.6.9 was already on npm at publish time,
  so there is no ordering hazard in raising the floor to match it directly.
- **Coverage wording moved from "layers" to "endpoints"** in both manifest
  descriptions and the README's intro line, to match the field name atlas's
  own `data/index.json` uses (`totals.endpoints`) and the wording atlas's own
  README and npm description already use ("247 verified endpoints"). The
  README's Coverage line already said "endpoints"; only the intro line and
  the two manifest descriptions said "layers". `verify-package.mjs`'s regex
  accepts either word, so this is a consistency choice, not a compliance fix.
- **What atlas 0.6.6 through 0.6.9 actually changed**, reconstructed from
  `npm view @urbankitstudio/atlas@<version> description` for each version in
  turn, since the published atlas package carries no `CHANGELOG.md` of its
  own:
  - 0.6.6 — no change in the advertised counts (227 counties / 241
    endpoints); nothing here shows what changed.
  - 0.6.7 — 227 → 233 counties, 241 → 245 endpoints.
  - 0.6.8 — 233 → 234 counties, 245 → 246 endpoints.
  - 0.6.9 — 234 → 235 counties, 246 → 247 endpoints, and the description
    text itself changes from "all 50 US states" to "all 50 US states and
    DC" — this is the DC release.
- **Why this release exists**: a `npx -y @urbankitstudio/mcp-atlas` stdio
  user's tooling keeps reusing its cached install, atlas included, for as
  long as this package's own published version does not change — regardless
  of how far `@urbankitstudio/atlas` itself has moved on npm in the meantime.
  `npm run test:currency` (`scripts/check-atlas-currency.mjs`) is the one
  gate that looks outward at npm rather than at this repo, and it was red
  going into this release: package-lock.json pinned atlas 0.6.5 while npm
  already served 0.6.9. This version bump, dependency bump and lockfile
  update are what turn it green again.

## 0.2.5 — 2026-09-21

No code change. `server.ts` and the four tool schemas are byte-identical to
0.2.4; this release exists to exercise two publishing changes that cannot be
verified any other way.

- **Publishing is now bound to a GitHub Environment.** The npm Trusted Publisher
  entry names the environment `npm-publish`, which is restricted to `main`. npm
  checks the OIDC token for an `environment` claim carrying that name, and
  GitHub only mints that claim when the job itself declares the environment —
  so `publish.yml` now does. The two halves have to land together: npm was
  configured to expect the claim before the workflow emitted it, which left
  publishing broken in between. This release proves the pair works.
- **README**: the Socket score badge moved above the title and onto its own
  line. npm only refreshes a package's README on publish, so a README-only
  change is invisible on npmjs.com until a version ships.

0.2.4 was the first release published from this repository rather than the
earlier private repository, over OIDC and with provenance. 0.2.5 is the first published
under the environment restriction as well.

## 0.2.4 — 2026-09-20

No code change; `server.ts` and the four tool schemas are unchanged. This
package bundles no data of its own — it calls into `@urbankitstudio/atlas` at
runtime — so there is nothing here for Florida's county growth to touch
directly.

- **Catch-up to atlas 0.6.5**: 171 → 227 counties across all 50 states, 174 →
  241 verified endpoints. Florida alone grew from 11 to 67 counties. The
  `description` and `README.md` county counts were already updated to
  227/241 on `main` as part of the data change that added Florida;
  this release is the version bump and republish that
  actually ships that text and the atlas dependency's now-current data to
  installs, since editing a manifest on `main` doesn't reach anyone who
  already `npm install`ed. README's `(atlas 0.6.2)` freshness note is
  corrected to `(atlas 0.6.5)` — those 227/241 numbers were never true of the
  real atlas 0.6.2 (which shipped 171/174; see the atlas package's CHANGELOG).
- **`dependencies["@urbankitstudio/atlas"]` floor deliberately left at
  `^0.6.2`, not raised to `^0.6.5`.** Every prior "catch-up" release raised
  the floor to the atlas version it was verified against, but each of those
  atlas versions was already on npm at publish time. This release is prepared
  in the same change as the atlas 0.6.5 bump, before it is published — so a
  floor of `^0.6.5` would make `npm install` in this package unresolvable
  (no matching version) until atlas 0.6.5 actually lands on the registry, in
  whichever order the two publishes happen. `^0.6.2` already resolves to the
  newest published 0.6.x for a fresh install, atlas 0.6.4 today and 0.6.5 once
  it ships, with no further mcp-atlas release required — the same "reaches
  everyone already installed" property the atlas package's own README
  documents for its patch releases.

## 0.2.3 — 2026-09-20

No code change. The package manifest gains the `mcpName` field
(`io.github.LEOyrh/mcp-atlas`) that the official MCP registry reads from the
published npm package to prove the publisher owns it. 0.1.5 carried it, the
earlier repository's manifest never did, and every publish since (0.1.6 through 0.2.2)
went out without it, so the registry refused to list any of them: it still
served 0.1.5 with the old repository URL until this release. The publish
workflow now refuses a manifest without the field, and CI pins it to
`server.json`'s name.

## 0.2.2 — 2026-09-18

Tool descriptions rewritten, plus one security fix. The same four tools take the
same parameters and return the same shape of payload.

- **An owner name can no longer escape the SQL string literal.**
  `build_owner_query` put the caller's text into an ArcGIS `where` clause behind
  nothing but `encodeURIComponent`, which is not an escape here: `'` and `)` are
  both in its unreserved set, so `A') OR 1=1 --` passed through intact and
  arrived at a county's server as a well-formed predicate with the tail
  commented out. The same payload was rendered unencoded in the `WHERE clause:`
  line users are invited to copy. Single quotes are now doubled, the
  SQL-standard escape, in both outputs. Nothing in this package was at risk: it
  executes no query, stores no data and holds no credentials. The endpoints the
  query names are third-party government servers, and the realistic route was
  indirect prompt injection steering a client into making the call.

- **Each tool description now says when to use it and which tool to use
  instead.** Glama's tool-definition scan scored disambiguation 2 out of 5:
  "find_county and get_parcel_endpoint overlap heavily: both return endpoint
  URLs, searchable fields, owner fields, and sample query URLs. list_counties
  and find_county also both identify counties, so the tool boundaries are not
  clearly distinct." That reading was correct. The two do return the same
  per-county record, and nothing in either description told an agent how to
  choose. What actually separates them is how precisely the caller can already
  name the county, and none of the four descriptions said so.
- `find_county` is now described by what only it does: resolve an uncertain,
  misspelled or FIPS-coded reference, and name every county it matched rather
  than guess one. `get_parcel_endpoint` is the exact-pair lookup and says to
  call `find_county` first when the name is uncertain. `list_counties` says it
  deliberately returns no URLs. `build_owner_query` says it is the only tool
  that searches for a named owner, and that this server never executes a query.
- README gains a four-row table for choosing a tool, and states the overlap
  outright instead of leaving a reader to find it.

## 0.2.1 — 2026-09-03

Metadata only. No behaviour change. The package author, the license holder
and the README credit now name UrbanKit Studio instead of an individual.

## 0.2.0 — 2026-09-02

- **Owner lookups say so before the request when a county publishes no owner
  name**. `ownerFieldFrom()` decided a county had owners by matching
  the column name alone, so for the fourteen counties whose owner column
  exists and is empty, `list_counties` said "owner+APN", `find_county` and
  `get_parcel_endpoint` printed the field as usable, and `build_owner_query`
  returned a query that finds zero rows. Every one of those paths now asks
  the reviewed capability record first and prints, for Oakland County MI for
  example, "OWNER NAME NOT AVAILABLE … NAME1 and NAME2 … carry no value in
  any record sampled". The smoke fixture moves from Wake County NC to
  Oakland: Wake's advisory came from an audit predicate that compared
  against NULL and was reverted before atlas 0.6.1 (Wake publishes owner
  names on 437,715 rows).
- **Catch-up to atlas 0.6.2**: 171 counties across all 50 states, 174
  verified endpoints. Oregon's Multnomah entry no longer points at Umatilla
  County's tax lots (that layer now has its own Umatilla County entry), and
  Lane's entry records its 2026-09-01 outage.
- `@urbankitstudio/atlas` dependency `^0.5.1` → `^0.6.2`. A caret on a 0.x
  version pins the minor, so every 0.1.6 install kept resolving atlas 0.5.x
  (155 counties) however far the atlas moved; this is the release that moves
  the MCP server with it.
- `description` and `README.md` county counts 155 → 171.

## 0.1.6 — 2026-08-06

Published from the earlier private repository (npm
`gitHead` aab7346). Dependencies at publish: `@modelcontextprotocol/sdk@^1.30.0`,
`@urbankitstudio/atlas@^0.5.1`. The two changes below had been sitting under
"Unreleased" since the 2026-07-20 reconciliation and shipped with it.

- `list_counties` tool description now interpolates `atlas.totals.counties`
  instead of a hardcoded count string, so it can't silently go stale again
  the next time the atlas grows past 155 counties.
- `dependencies["@urbankitstudio/atlas"]` floor raised to `^0.5.1` to make
  explicit that this copy is verified against the King County / Will County
  data patch (was `^0.5.0` in the last publish, itself already stale at
  `^0.4.0` in the earlier repository's pre-reconciliation `package.json`).

## 0.1.5 — 2026-07-03

Published from the standalone `github.com/LEOyrh/mcp-atlas` repo (see the
0.1.2 entry below — the earlier private copy was not the source
for this or any of the 0.1.2–0.1.5 publishes).

- Catch-up to the atlas 0.5.0 resync (128 → 155 counties, all 50 states
  populated): `description` and `README.md` reworded, county-count mentions
  137 → 155, `@urbankitstudio/atlas` dependency `^0.4.0` → `^0.5.0`.

## 0.1.4 — 2026-06-21

- `mcpName` casing fix: `io.github.leoyrh/mcp-atlas` →
  `io.github.LEOyrh/mcp-atlas`. MCP registry namespace verification is
  case-sensitive against the GitHub account name; the 0.1.3 value would not
  have verified.

## 0.1.3 — 2026-06-21

- Added `mcpName: "io.github.leoyrh/mcp-atlas"` for MCP registry namespace
  ownership verification (corrected the next day — see 0.1.4).

## 0.1.2 — 2026-06-20

- `repository` field repointed from a private repository to the standalone
  `LEOyrh/mcp-atlas` repo.
  All publishes from this point through 0.1.5 shipped from that standalone
  repo, not the private copy — the reason the private copy fell
  behind (see the 2026-07-20 reconciliation note below).

## 0.1.1 — 2026-06-20

- `bin.mcp-atlas` path fixed: `./dist/server.js` → `dist/server.js` (dropped
  the leading `./`, which some `npx`/global-bin resolution paths mishandled).

## 0.1.0 — 2026-06-20

- Initial public release. Four tools: `list_counties`, `find_county`,
  `get_parcel_endpoint`, `build_owner_query`.

---

## Repo reconciliation — 2026-07-20

The private copy's `package.json` had been stuck at 0.1.1
(the last version actually published from here) while npm's `latest` had
moved to 0.1.5, published from the standalone repo described in the 0.1.2
entry above. Reconciled this copy to match what is live:

- `version`: `0.1.1` → `0.1.5`.
- `description` / `README.md`: "137 verified... " / "128+ counties across 39
  US states" → "155 verified..." / "155 counties across all 50 US states",
  matching what 0.1.5 already shipped.
- `dependencies["@urbankitstudio/atlas"]`: `^0.4.0` → `^0.5.1` (0.1.5 shipped
  with `^0.5.0`; this floor is raised further to the atlas patch published
  alongside this reconciliation — see the atlas package's CHANGELOG, 0.5.1).

No new npm publish is required for this reconciliation by itself. Publish a
new `mcp-atlas` version only if the `Unreleased` section above (the dynamic
county-count string) is worth shipping on its own, or if a future change
needs one.
