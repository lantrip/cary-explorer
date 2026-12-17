# Data pipeline

The pipeline turns public sources into the static files the app loads: a content-hashed catalog, relationships, layers and `places/<hash>/` folder in `public/data/`, listed by `public/data/manifest.json`, the only mutable file. It has no database and no server. Design decisions are in `docs/decisions.md` #16.

## Commands

Run from the repo root with Node 22 or later.

| Command | What it does |
|---------|--------------|
| `npm run data:snapshot` | Fetches each enabled source from `pipeline/sources.config.json` (paged ArcGIS and opendatasoft adapters), checks the fetched count against the service count, keeps only allowlisted fields, and writes `pipeline/sources/<dir>/{data.geojson,meta.json}` and `pipeline/.last-run.json`. Use `-- --only <id,...>` to snapshot selected sources. `pipeline/scripts/snapshot-cary.mjs` remains as a thin wrapper that snapshots only the Cary (opendatasoft) sources. |
| `npm run data:build` | Runs `build-catalog.mjs` (`--out <dir>` to choose the output folder). Writes the catalog, layers, `relationships.json` and coverage classes (core, nearby, outside). |
| `npm run data:publish` | Applies `pipeline/overrides.json`, runs the validation gates, then writes hashed artifacts into `public/data`, writes `manifest.json` last and prunes old files (see Publish below). |
| `npm run check:budgets` | Gzips every artifact listed in the manifest (and `dist/assets/*.js` when `dist/` exists), compares with `pipeline/budgets.json` and exits 1 if anything is over. |
| `npm run check:freshness` | Reads `public/data/manifest.json`, prints each source's age and fresh/due/stale status, exits 1 if any source is stale (`--now <date>` and `--manifest <file>` are optional). See `docs/runbook.md`. |
| `npm run data:refresh` | Runs snapshot, build and publish in order. Output goes to `pipeline/.staging/` until publish. |

The same output comes from the same snapshots, so a re-run on unchanged snapshots changes nothing.

## Source registry

`pipeline/sources.config.json` lists every source:

`id`, `publisher`, `title`, `type` (`ods`, `arcgis`, `arcgis-hub` or `sheet-csv`), `url`, `licence`, `licenceStatus` (`open`, `restricted` or `unclear`), `attribution`, `cadence` (`weekly` or `monthly`), `fields` (public field allowlist), `dir`, `enabled`.

An `arcgis-hub` source also needs `hubItemId` (the 32-character item id) and may set `hubLayer` and `where`. An `arcgis` source may also set `bbox` (`[west, south, east, north]`, WGS84, features intersecting it are kept whole), `geometry: false` (attributes only) and `geometryPrecision` (decimal places). It downloads a fresh GeoJSON export from ArcGIS Hub for public items whose own REST host is unreachable (`pipeline/lib/fetch-hub.mjs`). The run fails unless the Hub dataset's `license` equals the registry `licence` and the export count equals the dataset's record count.

Any source may set `bboxOnly: true`, which swaps each record's geometry for its bounding rectangle in the snapshot (used by `cary-residential-boundaries`, whose full polygons are 8 MB and are not needed).

Only `open` sources can be enabled. Sources that are `restricted` or `unclear` stay out of the pipeline until their terms are confirmed.

## Snapshot layout

```
pipeline/sources/<dir>/data.geojson   records after the field allowlist
pipeline/sources/<dir>/meta.json      URL, retrieval time, licence, service count, fetched count
pipeline/.last-run.json               per-source result of the latest run (git-ignored)
```

## Gates

Publish stops if any gate fails:

- Schema and unique ids.
- Coordinate ranges and valid geometry.
- Every greenways layer feature has `status` `"existing"` or `"proposed"`.
- Source coverage, including samples in Wake, Chatham and Durham.
- Fetched count matching the service count. A truncated fetch fails the run.
- Record count changing by more than ±30% against the last release. A large change must be checked and, if real, accepted through the overrides file before it publishes.

## Overrides

`pipeline/overrides.json` holds curated descriptions, corrections and amenity or access evidence. A refresh never rewrites it, so curated text survives re-runs.

## Curated relationships

`pipeline/relationships.curated.json` is a hand-maintained array of `{ "from", "to", "note", "source" }`. To add a link, use two place ids from the catalog, one plain sentence in `note`, and an https `source` (a page or document that supports the link). The build emits it as a `curated` relationship and fails with a message naming the entry if an id is unknown, `from` equals `to`, a pair appears twice (either order), or `source` is missing or not https. The file ships as `[]`; do not add a link without a source. See decision 29.

## Source records

Each `places/<id>.json` has `sourceRecords`: `{ sourceId, recordId }` for every source record behind the place (Cary parcel `realid`, Cary greenway `segmentid`, Wake `OBJECTID`, fire `STATIONID`, watershed `huc12`, stream `id3dhp`). A Wake park is merged into a Cary park only when the names match and the Wake point is inside, or within 50 m of, the Cary polygon. See decision 29.

## Staging and publish

`data:build` writes to `pipeline/.staging/`. `data:publish` validates, then writes into `public/data/`:

1. Each artifact goes to a hashed name (`catalog.<h>.json`, `relationships.<h>.json`, `layers/<name>.<h>.geojson`, `places/<h>/<id>.json`, and `collections.<h>.json` and `neighborhoods.<h>.json` when staged) where `<h>` is the first 12 hex of the SHA-256 of the file text (for places, of all detail files in sorted id order). An artifact that already exists is not rewritten. Files are written to a temp name and renamed; the places folder is written as `places/<h>.tmp-<pid>/` and renamed.
2. `manifest.json` is written last (temp file, rename). This is the switch-over; any failure earlier leaves the old manifest live.
3. Prune: artifacts referenced by neither the new nor the previous manifest are deleted, including legacy unhashed files. The previous release stays so open tabs keep working. A prune failure is a warning.

Code that reads published data resolves paths through `pipeline/lib/release.mjs` (`readRelease(dataDir)`), never fixed names. If a source fails, the run reports which source failed and the last good release stays in place.

## Neighbourhoods (search only)

`cary-residential-boundaries` (Town of Cary open data, CC0) is built by `pipeline/lib/neighborhoods.mjs` into `neighborhoods.<h>.json`, listed as `artifacts.neighborhoods` in the manifest: `{ sourceId, neighborhoods: [{ id, name, bbox, point }] }`. The source appears in the catalog's `sources` list for the credits but adds no places, layers or counts. Rules, in order: keep `type` "Residential"; collapse spaces; "Highlands, The" becomes "The Highlands"; drop trailing phase or section tails ("Ph 2", "Phase III", "Sec 3", "MR-3"); skip placeholders ("UNDEV...", under 3 letters); title-case names that are ALL CAPS; group records with the same slug into one entry (bbox union, point at the centre of the largest record's box); ids are `cary-hood-<slug>`, coordinates have 5 decimals, sorted by name. The gate checks unique ids, non-empty names, bbox inside the study area and point inside its bbox. The artifact is optional, loaded on demand (not part of initial data) and has its own budget.

## Greenways layer status

Every feature in `layers/greenways.<h>.geojson` has `{ placeId, status, outsideCore }`, with `status` either `"existing"` or `"proposed"`. A greenway place gets its existing lines first, then its proposed lines (each split into core and outside-core parts). Proposed segments are included only when their normalized name matches a greenway that already became a place, so proposed-only greenways add no places or features. Place centroid, bbox and visit fields come from existing segments only.

## Town limits layer

`cary/cary-corporate-limits` (source id `cary-town-limits`, Town of Cary open data portal, CC0 1.0) is the one polygon of Cary's corporate limits. `build-catalog.mjs` simplifies it to 10 m (`TOWN_LIMITS_SIMPLIFY_M`), rounds to 5 decimals and writes `layers/town-limits.<h>.geojson`: one MultiPolygon feature with only `{ source }` (no name, area or placeId). It is an outline, not a place: no catalog place, id, search result or town assignment uses it. The source is listed in the catalog sources (so Credits show it) with `recordCount` 0, and `validateRelease` checks the layer holds exactly one polygon feature inside the study area. The ETJ is not included (no licence). Refresh just this source with `npm run data:snapshot -- --only cary-town-limits`.

## Regional trails (Wake greenways)

`wake/greenways` (Wake County, CC BY 4.0) feeds trail places outside Cary. `build-catalog.mjs` leaves out Cary-owned and private segments, groups the rest by `TRAIL_NAME` (else `CORRIDOR_NAME`), keeps groups of at least 0.5 mi that are not connectors, street-side paths or street names, and skips a trail whose name matches an existing place with a vertex within 1 km of it (logged as `dedupe skip: Wake greenway ...`). Kept trails become `wake-greenway-<slug>` places (category `trail`, town by Census place point-in-polygon) and `existing` features in the greenways layer, simplified to 5 m (`WAKE_GREENWAY_SIMPLIFY_M`) to stay inside the layer budget. Park entrances are not turned into places.

## Wake solid waste drop-off sites

`wake/solid-waste` (Wake County GIS, CC BY 4.0) feeds one `drop-off` place per site in the core or nearby area (id `wake-dropoff-<slug of OPERATOR>`, issue #138). Sites whose `OPENTO` is "Businesses only" are skipped and counted in the build log. The description is `<TYPE>. <OPENTO>. Accepts: <MATERIALS>.`; the card shows address and posted hours only; no relationships are built.

## Wake libraries

`wake/libraries` (Wake County GIS, CC BY 4.0) feeds one `library` place per branch in the core or nearby area (id `wake-library-<CODE>`, decision 36). Any feature with a non-empty `STATUS` is skipped and counted in the build log. The card shows address and posted hours only; no relationships are built.

## NC highway historical markers

`nc-highway-markers` (NC DNCR Highway Historical Marker Program, Wake County only) feeds one `history` place per marker in the core or nearby area (id `nc-marker-<MarkerId>`, decision 52), used with the program's permission. Only `MarkerId`, `MarkerTitle` (shown in title case), `Location`, `YearCast` and the point are requested; the plaque text is never fetched. The description is our own sentence, and the card links to the program's search page. The layer has no `objectIdField`, so the fetcher uses the field typed OID.

## Town of Cary historic landmarks

`cary-landmarks` (Town of Cary Historic Preservation, 13 points) feeds one `history` place per landmark in the core or nearby area (id `cary-landmark-<name slug>`, decision 53), used with the Town's permission. Only `OBJECTID`, `PropertyNa` (tags stripped), `FullAddres`, `BuiltDate`, `Designated`, `url` and the point are requested; `Picture`, `Notes` and `SSN` never are. The description is our own sentence, and the card links to the Town's page for the landmark, or its historic preservation page when there is none. A landmark that already exists as a place from another source (within 50 m, and one name's significant words contain the other's) is not added twice.

## Size budgets

`pipeline/budgets.json` holds gzipped byte limits (manifest, catalog, relationships, each layer, each place file, initial data, largest JS bundle). `npm run check:budgets` prints a table and fails when anything is over; CI runs it after the build. See `docs/performance.md`.

## Place detail files

`data:build` also writes `places/<id>.json` for every catalog place: `{ id, fields }` with the 14 visit fields in a fixed order (address, entrances, parking, restrooms, paved surface, steps and slope, wheelchair access, hours, drinking water, dog park, playground, picnic shelter, walking trails, phone). A field is `known` (with `value`, `sourceId` and `verifiedAt`) only when a source states it; "No", empty and null are `unknown`, and wheelchair access is known only from an explicit accessibility flag, never from paving. `data:publish` fails if a place lacks a file, a file lacks a key or evidence, and publishes `places/` as a hashed folder with the rest of the release. See decision 18.

## Manifest

`public/data/manifest.json` records the release version, what it was built from, an `artifacts` block (`catalog`, `relationships`, `layers`, `places` paths relative to `public/data/`), and one `sources` entry per source used in the catalog. Each entry has:

- `id` and `title` (the registry's dataset title)
- `attribution` (the snapshot's credit string) and `licence`
- `licenceStatus` (the configured status from `pipeline/sources.config.json`; every published source is `open`)
- `sourceModified` (the publisher's modified date, when the snapshot has one)
- `retrievedAt`, `lastSuccess` and `ok`
- `coverage` (a short factual line, such as "Town of Cary")
- `recordCount` (the places the source lists or supplies; see decision 34)
- `cadence` and `cadenceDays` (from the registry; 7 weekly, 31 monthly), so staleness is worked out at view time from `lastSuccess`, never at publish. Older manifests without them still load and are never reported stale.

The registry fields and the geometry repair log are explained in `docs/decisions.md` 34.

## Team content sheet

The team can add its own places in a Google Sheet (#132). The **curated places**, **featured**, **stories** and **events** tabs are wired up. Until the link below is set, nothing changes: the snapshot step prints `team-curated-places: no sheet configured, skipped`, and the release is the same as before.

**Columns** (the first row is the header; names are not case sensitive; any other column is ignored):

| Column | Needed | What goes in it |
|--------|--------|-----------------|
| `id` | yes | Stable lowercase slug (a-z, 0-9, single hyphens, up to 60 characters), unique in the sheet. The place id is `team-` plus this (the prefix is not doubled). Never change it once published. |
| `name` | yes | Place name. |
| `category` | yes | A category id: `park`, `history`, `wildlife`, `art`, `community`, `fire-station`, `library`, `drop-off`. `trail`, `creek` and `watershed` are not allowed, because a sheet row is a single point and those need a line or an outline. |
| `lat`, `lon` | yes | Decimal degrees (WGS84), inside the study area. |
| `description` | yes | One or two plain sentences in our own words, up to 280 characters. |
| `website` | no | An `https://` link. |
| `address` | no | Street address, shown as the place's known Address. |
| `publish` | yes | `yes` to publish. Anything else is a draft: left out of the repo and the release, with no warning. |
| `updated` | no | `YYYY-MM-DD`, shown as the date the address was verified. Defaults to the snapshot date. |

**Publish the tab as CSV.** In Google Sheets choose File, Share, Publish to web, pick the curated places tab and the format "Comma-separated values (.csv)", then Publish and copy the link. It must start with `https://docs.google.com/spreadsheets/`; other links are refused.

**Where the link goes.** Not in the repo. In GitHub, open Settings, Secrets and variables, Actions, Variables, and add a repository variable `CONTENT_SHEET_CURATED_CSV` with the link. The data refresh workflow passes it to the snapshot step. For a local run, set the same environment variable (`CONTENT_SHEET_CURATED_CSV=... npm run data:snapshot -- --only team-curated-places`). The link is never printed or stored.

**What the snapshot keeps.** Up to 1 MB is downloaded. Only the columns in the table are kept (names, emails or notes in extra columns never reach the repo) and only rows with `publish` = `yes`. The result is `pipeline/sources/team/curated-places/{data.json,meta.json}`; each row keeps its sheet row number. If the link is unset, an existing snapshot is left alone.

**What the build rejects.** Each published row is checked, and a row with any of these problems is skipped and never published: missing, invalid or duplicate `id`; an id already used by another place; empty `name`; unknown `category`; a line or area category (`trail`, `creek`, `watershed`); `lat` or `lon` not a number or outside the study area; empty or too long `description`; `website` not https; `updated` not a real date; any text cell that looks like an email address or a phone number. Bad rows never fail the release.

**Where problems show up.** The build prints `team-curated-places: N curated rows skipped` with one line per problem (row number, column and reason, never the cell text) and adds `teamContent` (`published`, `skipped`, `problems`) to `pipeline/.last-run.json`. The refresh PR body quotes that file under "Refresh report", so the team sees the problems there.

**How a row becomes a place.** The town comes from the point (Census place boundaries, as for every place); the source is `team-curated-places` (credited "Cary Explorer team"); `website` becomes the place link and the original `id` is kept as its source record. The licence wording is a placeholder to be agreed (#132).

### Featured tab

The featured tab says which place the app features, and on which dates (#134). It makes no places: each row points at a place that already exists. Until its link is set, the snapshot step prints `team-featured: no sheet configured, skipped`, and the release is the same as before.

**Columns** (first row is the header; names are not case sensitive; any other column is ignored):

| Column | Needed | What goes in it |
|--------|--------|-----------------|
| `place_id` | yes | The id of a place in the catalog, for example `cary-park-symphony-lake-park` or a `team-` place from the curated tab. |
| `start` | yes | First day it is featured, `YYYY-MM-DD`. |
| `end` | yes | Last day it is featured (that day counts), `YYYY-MM-DD`. No more than 92 days after `start`. |
| `note` | no | A short plain line shown under the place, up to 140 characters. No email addresses or phone numbers. |
| `publish` | yes | `yes` to publish. Anything else is a draft and is left out with no warning. |

**Publish the tab as CSV** the same way as the curated tab (File, Share, Publish to web, pick the featured tab, CSV). Put the link in the repository variable `CONTENT_SHEET_FEATURED_CSV` (Settings, Secrets and variables, Actions, Variables). The data refresh workflow passes it to the snapshot step; for a local run set the same environment variable (`CONTENT_SHEET_FEATURED_CSV=... npm run data:snapshot -- --only team-featured`). The result is `pipeline/sources/team/featured/{data.json,meta.json}`.

**What the build rejects.** A row is skipped, and never fails the release, when: `place_id` is missing or not a place in the built catalog; `start` or `end` is missing or not a real date; `start` is after `end`; the span is over 92 days; `note` is over 140 characters or looks like an email address or phone number. Rows whose `end` is before the build date (New York time) are dropped without a warning and only counted.

**Where it shows up.** The build prints `team-featured: N entries, M rows skipped, K expired` with one line per problem (row, column, reason, never the cell text) and adds `featured` (`entries`, `skipped`, `expired`, `problems`) to `pipeline/.last-run.json`. When at least one entry is left, the release gets one extra file, `featured.<hash>.json` (`{ "entries": [...] }`), listed as `artifacts.featured` in the manifest. With no entries there is no file and no manifest field.

**When it appears.** A new or changed row shows in the app after the next weekly data refresh is merged. The app does not need a new release for the dates themselves: it picks the entry whose dates include today, in Eastern time, each day. If two entries cover the same day, the one with the later start wins (the lower row in the sheet loses a tie).

### Stories tab

The stories tab lists video, broadcast and article links about a place (#133). It makes no places: each row points at a place that already exists. Until its link is set, the snapshot step prints `team-stories: no sheet configured, skipped`, and the release is the same as before.

**Columns** (first row is the header; names are not case sensitive; any other column is ignored; all are needed):

| Column | What goes in it |
|--------|-----------------|
| `place_id` | The id of a place in the catalog. |
| `title` | The story's title as plain text, up to 120 characters. No email addresses or phone numbers. |
| `type` | `video`, `broadcast` or `article`. |
| `date` | When it came out, `YYYY-MM-DD`, not later than today (New York time). |
| `url` | An `https://` link, up to 500 characters, with no username or password in it. |
| `publish` | `yes` to publish. Anything else is a draft and is left out with no warning. |

**Publish the tab as CSV** the same way as the other tabs (File, Share, Publish to web, pick the stories tab, CSV). Put the link in the repository variable `CONTENT_SHEET_STORIES_CSV` (Settings, Secrets and variables, Actions, Variables). For a local run set the same environment variable (`CONTENT_SHEET_STORIES_CSV=... npm run data:snapshot -- --only team-stories`). The result is `pipeline/sources/team/stories/{data.json,meta.json}`.

**What the build rejects.** A row is skipped, and never fails the release, when: `place_id` is missing or not a place in the built catalog; `title` is missing, over 120 characters, or looks like an email address or phone number; `type` is not one of the three; `date` is missing, not a real date, or after the build date; `url` is missing, not `https://`, has a username or password, or is over 500 characters. If the same place lists the same link twice, the later row is skipped. A place keeps its 10 newest stories; older ones are skipped.

**Where it shows up.** The build prints `team-stories: N stories on M places, K rows skipped` with one line per problem (row, column, reason, never the cell text) and adds `stories` (`stories`, `places`, `skipped`, `problems`) to `pipeline/.last-run.json`. When at least one story is left, the release gets one extra file, `stories.<hash>.json` (`{ "places": { "<placeId>": [...] } }`, newest first), listed as `artifacts.stories` in the manifest. With none there is no file and no manifest field.

**When it appears.** A new or changed row shows on the place card after the next weekly data refresh is merged. The app only links to the story: nothing is loaded from the linked site until someone taps the link.

### Events tab

The events tab lists things happening at a place (#135). It makes no places: each row points at a place that already exists. Until its link is set, the snapshot step prints `team-events: no sheet configured, skipped`, and the release is the same as before.

**Columns** (first row is the header; names are not case sensitive; any other column is ignored; `start_time` and `end_time` may be left out):

| Column | What goes in it |
|--------|-----------------|
| `place_id` | The id of a place in the catalog. |
| `title` | The event's title as plain text, up to 120 characters. No email addresses or phone numbers. |
| `date` | The day, `YYYY-MM-DD`, New York time. Not more than 366 days ahead. |
| `start_time` | Optional, 24-hour `HH:MM` New York time (for example `18:30`). Leave empty for an all-day event. |
| `end_time` | Optional, 24-hour `HH:MM`, after the start time. Needs a start time. |
| `url` | An `https://` link, up to 500 characters, with no username or password in it. |
| `publish` | `yes` to publish. Anything else is a draft and is left out with no warning. |

**Publish the tab as CSV** the same way as the other tabs (File, Share, Publish to web, pick the events tab, CSV). Put the link in the repository variable `CONTENT_SHEET_EVENTS_CSV` (Settings, Secrets and variables, Actions, Variables). For a local run set the same environment variable (`CONTENT_SHEET_EVENTS_CSV=... npm run data:snapshot -- --only team-events`). The result is `pipeline/sources/team/events/{data.json,meta.json}`.

**What the build rejects.** A row is skipped, and never fails the release, when: `place_id` is missing or not a place in the built catalog; `title` is missing, over 120 characters, or looks like an email address or phone number; `date` is missing, not a real date, or more than 366 days ahead; `start_time` or `end_time` is not `HH:MM` (00:00 to 23:59), `end_time` has no `start_time`, or `end_time` is not after `start_time`; `url` is missing, not `https://`, has a username or password, or is over 500 characters. A row with the same place, date, start time and title as an earlier row is skipped. A place keeps its 20 soonest upcoming events; later ones are skipped. Rows dated before today are left out quietly and only counted.

**Where it shows up.** The build prints `team-events: N upcoming events on M places, K rows skipped, P past` with one line per problem (row, column, reason, never the cell text) and adds `events` (`events`, `places`, `skipped`, `past`, `problems`) to `pipeline/.last-run.json`. When at least one upcoming event is left, the release gets one extra file, `events.<hash>.json` (`{ "events": [...] }`, soonest first), listed as `artifacts.events` in the manifest. With none there is no file and no manifest field.

**When it appears.** A new or changed row shows in the app after the next weekly data refresh is merged. Past events hide automatically in the app: an event goes once its end time has passed, or at the end of its day when it has no end time. The app only links to the event: nothing is loaded from the linked site until someone taps the link.

## Weekly workflow

`.github/workflows/data-refresh.yml` runs on Mondays at 09:00 UTC and on manual dispatch. It runs `npm run data:refresh` and `npm test`. If files changed, it pushes a branch `data-refresh/<run_id>` and opens a PR to `dev` with the run report. It never pushes to `dev` or `main`, and it uses no secrets. A failed step fails the job and nothing is pushed.

## Adding a source

1. Add an entry to `pipeline/sources.config.json` with `licenceStatus: "open"`, the licence and attribution text, a `fields` allowlist that contains only the public fields you need, and `enabled: true`.
2. Run `npm run data:snapshot` and check `pipeline/.last-run.json`.
3. Run `npm run data:refresh` and review the diff and the manifest before merging.

## Runbook and alerts

Failed scheduled runs open (or comment on) a GitHub issue titled "Data refresh failed", and a weekly freshness check does the same for stale sources. What to do about either, how to test the alert, and who owns hosting and transfer cost is in [`docs/runbook.md`](../docs/runbook.md).
