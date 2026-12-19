# Decisions

This file records where the build deliberately differs from the reference material (`cary-explorer-reference/`) and why. Read it before undoing one of these choices. Each entry names the file or setting it covers. When a decision changes, update its entry in the same pull request.

## 1. Five themes over many categories

**Context:** Places need a small set of colours and theme filters, but the data needs finer labels such as `park`, `trail` and `history`.

**Decision:** Users see five themes. Each category maps to one theme through `CATEGORY_THEME`. The `theme` field is derived when the catalog loads, not stored in the JSON.

**Reference's position:** The reference's frontend notes do not describe a theme layer; they work with place categories directly.

**Consequence:** Adding a category means adding it to the tree (decision 37) and to the `CategoryId` type; `npm run typecheck` fails until both agree, and the parser rejects a category the tree does not hold.

**Applies to:** `src/features/themes/taxonomy.ts` (`TAXONOMY`), `src/features/themes/themes.ts` (`THEMES`, `CATEGORY_THEME`), `src/features/places/catalog.ts` (`parsePlace`), `src/types/place.ts` (`CategoryId`).

## 2. Zustand store for shared UI state

**Context:** Selection, theme filters, search text and view mode are read by the map, the panel, the search box and the list at the same time.

**Decision:** One Zustand store holds `selectedPlaceId`, `activeThemes`, `searchQuery`, `view` and `sheetState`. The map camera stays inside OpenLayers, not in the store. The selected place, themes, view, search text and camera are mirrored to the URL (see decision 15, #35); `sheetState` and `panelCollapsed` are layout only and stay out of it.

**Reference's position:** The reference says to keep state small, store shareable state in the URL, and add a store only when several unrelated components need it. Its list of state (selected ID, search text, filters, view, camera) matches here, except that the camera stays in OpenLayers and `sheetState` is added.

**Consequence:** Components read state without prop chains. Any shareable field added later must also be mirrored to the URL, or deep links will break.

**Applies to:** `src/store/useAppStore.ts`.

## 3. Full ARIA combobox for search

**Context:** Search results must be usable by keyboard and by screen readers, and the map may be unavailable.

**Decision:** The search input is a combobox. It uses `aria-expanded`, `aria-controls`, `aria-activedescendant` and a `listbox` of options. Arrow keys move the active option, Enter selects it, and Escape closes the list (or clears the query when the list is closed). A `role="status"` region announces the result count.

**Reference's position:** The reference uses a labelled input and a list of buttons. It says this avoids a partly built combobox, and that a richer autocomplete must implement the full keyboard and screen-reader behaviour.

**Consequence:** Keyboard behaviour is more complex and needs testing with real screen readers. The test suite has no combobox test yet, so this behaviour is checked by hand only.

**Applies to:** `src/features/search/SearchBox.tsx`, `src/features/search/searchIndex.ts`.

## 4. Three-state mobile sheet, not modal

**Context:** On phones the place details sit in a bottom sheet over the map. The map must stay usable.

**Decision:** The sheet has three heights: `peek` (112 px plus the safe-area inset), `half` (50% of the viewport) and `full` (90%). An explicit handle button cycles through them and sets `aria-expanded`. The sheet is a plain `section`, not a dialog, so it does not trap focus. Drag gestures and snap points are not built.

**Reference's position:** The reference's layout is non-modal and has explicit expand and collapse controls. Its example has no drag gestures and no three snap positions, and it says a modal sheet would need a dialog with focus management.

**Consequence:** Users can reach the map while the sheet is open. Adding drag later is a new feature, not a fix. Making the sheet modal would require the dialog pattern the reference describes.

**Applies to:** `src/features/places/MobilePanel.tsx`, `SheetState` in `src/store/useAppStore.ts`.

## 5. Catalog file shape `{sources, places}`

**Context:** Places cite one or more sources, and the browser must reject bad data before it reaches the map or search.

**Decision:** `catalog.json` is an object with a `sources` array and a `places` array. Each place lists `sourceIds`, and every id must match a source. The parser builds new objects from an allowlist of fields, rejects unknown categories, and checks coordinates and URLs. `loadCatalog` caps decoded bytes at 2 MB by default.

**Reference's position:** The reference's `architecture.md` describes a `catalog.json` with places and separate `places/<id>.json` detail files. Its example `Place` type combines catalog and basic detail fields in one record.

**Consequence:** Source details are stored once and shared. Extra upstream fields are dropped on purpose, so a new field must be added to the parser before it is used.

**Applies to:** `src/features/places/catalog.ts`, `public/data/catalog.json`, `src/types/place.ts`.

## 6. Newer tooling versions than the reference pins

**Context:** The reference pins versions that were current when it was written. The app was started later.

**Decision:** The app uses newer versions. Installed versions match the ranges in `package.json`:
- React 19.3.1 (reference 19.2.8)
- OpenLayers 10.11.0 (reference 10.9.0)
- Fuse.js 7.5.0 (reference 7.1.0)
- TypeScript 7.0.2 (reference 5.9.3)
- Vitest 5.0.5 (reference 3.2.7)
- Vite 8.3.5 and oxlint 1.90.0 (not in the reference)

The seven test files (76 tests) pass on these versions.

**Reference's position:** Its `development.md` says the pins describe the checked environment, and that the tree should be reviewed and locked before adoption.

**Consequence:** Upgrades are deliberate. Re-run `npx vitest run` and `npm run typecheck` after any bump.

**Applies to:** `package.json`, lock file.

## 7. Libraries not adopted yet

**Context:** Several libraries from the planned stack are not needed yet.

**Decision:** Base UI, TanStack Router, TanStack Query and Turf are not installed. Each will be added when a task needs it, not before.

**Reference's position:** Base UI is an optional design-system choice in `frontend.md`. The reference says a data-fetching library can be added later for caching and retries.

**Consequence:** Routing and data fetching use plain code for now (for example `loadCatalog`). URL state (#35) used a small History API layer instead of TanStack Router (see decision 15). Revisit TanStack Router when geometry work starts or the URL needs many more fields.

**Applies to:** `package.json` (`dependencies`, `devDependencies`).

## 8. Desktop panel overlays the map

**Context:** On desktop, the place panel sits on the left and the map fills the rest of the screen.

**Decision:** The panel is an absolute overlay, 400 px wide, on top of a full-screen map. When a place is selected, the camera is padded so the place lands in the visible part of the map.

**Reference's position:** `frontend.md` prefers a desktop panel that resizes the map, rather than one that hides selected features.

**Consequence:** The map stays full-bleed. The panel width and the camera padding in `MapView` both come from `DESKTOP_PANEL_WIDTH` in `src/lib/layout.ts`, so they cannot drift apart. The map notes offset uses the same constant. See #34.

**Applies to:** `src/features/places/DesktopPanel.tsx` (inline `width`), `src/features/map/MapView.tsx` (`selectionPadding`), `src/features/map/MapNotes.tsx`, `src/features/map/map.css` (scale line, 416 px = 400 + 16).

## 9. The brief's source of truth

**Context:** The project brief first lived in a Google Doc (dated Nov 1). A newer copy was written later.

**Decision:** The newer `brief.md` (dated Nov 2) in the shared reference zip supersedes the Google Doc. The brief's text is deliberately not copied into this repo. `docs/README.md` links to the Google Doc and to this file.

**Reference's position:** The reference's `development.md` refers to the product brief as the source for the acceptance checklist.

**Consequence:** Contributors who need the brief should use the zip, which wins over the Google Doc. Copying its text here would create a second copy that drifts.

**Applies to:** `docs/README.md`; the shared reference zip `brief.md` (not in the repo).

## 10. Map engine: OpenLayers only

**Context:** Two map libraries are common: OpenLayers and MapLibre GL JS.

**Decision:** The app uses OpenLayers. MapLibre GL JS is added only if custom vector cartography becomes a priority. That is a product and team choice. Use one engine, never both.

**Reference's position:** `frontend.md` names OpenLayers for maps.

**Consequence:** Map code is written against OpenLayers APIs. Switching later means rewriting `MapView` and the pin styles.

**Applies to:** `package.json` (`ol`), `src/features/map/MapView.tsx`.

## 11. List view stays in the panel

**Context:** Users can switch between a map and a list of the same places.

**Decision:** The list renders inside the desktop panel (400 px) and inside the full-height sheet on phones. The map stays mounted behind it, so the camera survives a toggle. Switching to the list on a phone opens the sheet at `full` and hides the zoom buttons.

**Reference's position:** `frontend.md` says list mode gives the panel the whole page.

**Consequence:** The list is narrower on desktop, but the map state is kept without extra work. Keep the map mounted when changing the layout.

**Applies to:** `src/features/places/PanelBody.tsx`, `src/features/places/ListView.tsx`, `src/features/places/ViewToggle.tsx`, `setView` in `src/store/useAppStore.ts`, `src/app/App.tsx`.

## 12. Basemap created inside `MapView`

**Context:** The map needs a background layer. The source must be swappable once a provider is chosen (#3).

**Decision:** `MapView` calls `createBasemapLayer()` itself, passing a tile-status callback. The current source is public OpenStreetMap tiles, for development only. The production provider is tracked in #3.

**Reference's position:** `frontend.md` says the application passes a configured basemap layer into the map. `development.md` says to memoise configured basemap layers.

**Consequence:** Changing the provider means editing `basemap.ts`, not passing a prop. Move the call to a prop when #3 lands, or sooner if a second map needs a different basemap.

**Applies to:** `src/features/map/basemap.ts`, `src/features/map/MapView.tsx`.

## 13. Launch shape and deployment

**Context:** The brief describes three architecture levels: a static viewer, a static viewer plus a small cached service, and a database-backed app.

**Decision:** Build for level 2: a static site plus versioned data files. Add a small cached service only for keyed or on-demand data (eBird, geocoder; see #16). No database, accounts or server runtime for now. Hosting and deployment, including the existing dev server, belong to another team. This repo produces the static build (`npm run build` → `dist/`) and the data artifacts. Updated by decision 54: a small community server is being added in `server/`.

**Reference's position:** The brief recommends level 2 as the launch shape and defers a database until it is needed.

**Consequence:** Keep provider-specific code small. Do not add deploy config or hosting choices in this repo; the one server here is the community server in `server/` (decision 54). Hand the built `dist/` and data files to the deploy team.

**Applies to:** `package.json` build script, `dist/`, #16, #3 (basemap only), #43 (closed: owned by another team).

## 14. Real catalog from Cary data

**Context:** Cary's parks dataset is land parcels, not park outlines: 867 records, of which 668 are greenway-corridor parcels and 46 are future parks. A park can be several parcels. Greenways come as segments. There is no county field and no stable id.

**Decision:** Parks are parcels with use level Existing Park, Natural Area or Community Use Facility, grouped by normalized name into one place. Community Use Facility maps to the community category. Street-side trails are excluded from greenway places by the name rule (for example Davis Dr Street-Side Trail, 3.9 mi); they can come back as a separate category later. Greenways are Existing segments grouped by name, and kept when they are at least 0.5 mi long and are not a connector, street-side, sidewalk or side-path. Ids are `cary-park-<slug>` and `cary-greenway-<slug>`, recorded once in `pipeline/ids.json` and never changed. A place's county comes from a point-in-polygon test of its point against Census county polygons. The official page link is joined from Cary's park points. Descriptions are one generated factual line until curated text arrives (#68). Sample places are removed. A Wake County park is skipped as a duplicate only when a Cary place has the same normalized name (or alias) and its centroid is within 1 km; every skip is logged and the Wake id stays in `ids.json`.

**Reference's position:** The brief asks for stable ids that do not depend on display names, canonical places linked to their source records, and no merging of records by proximity alone.

**Consequence:** Renaming a park in Cary's data creates a new id unless `ids.json` is updated by hand. The History, Water and Art themes have no real places until their own issues land (#22, #24, #26). Map pins are representative points; park and greenway shapes are drawn later (#38).

**Applies to:** `pipeline/scripts/build-catalog.mjs`, `pipeline/ids.json`, `pipeline/aliases.json`, `public/data/catalog.json`, `public/data/layers/`.

## 15. Shareable links with a small History API layer (updated by 48)

**Context:** A selected place, view, filters, search text and map camera should survive a reload and be shareable. Sheet state and panel collapse are layout only.

**Decision:** The URL query string holds `place`, `themes` (omitted when all themes are on), `view`, `q` and `map=<zoom>/<lat>/<lon>`. Default values are omitted. Sheet state and panel collapse stay out of the URL. Selecting a place, changing the view and changing filters push a history entry. Camera moves and search typing replace the current entry, and typing is debounced. Values are validated on load. A place that is not in the current data shows a "not in the current data" note. There is no router library.

**Reference's position:** The brief's stack names TanStack Router and says shareable state belongs in the URL. `frontend.md` says to keep state small.

**Consequence:** The URL carries only a few fields, so no router is needed. Adding routes or many more URL fields later is the point to revisit TanStack Router. Since decision 48 the map lives at `/map`, so the query sits on `/map?…` and old `/?…` links forward there. That path needs the server to answer with `index.html`; the app's own `nginx.conf` already does this for every path (`try_files … /index.html`), so the deploy team needs no extra rule as long as all paths reach the container.

**Applies to:** `src/lib/urlState.ts`, `src/app/useUrlSync.ts`, `src/store/useAppStore.ts`, `src/features/map/MapView.tsx`, `src/features/places/PlaceCard.tsx`.

## 16. Data pipeline: adapters, release gates and refresh runner

**Context:** The brief's data preparation steps (snapshot, normalize, canonical places, overrides, relationships, publish) need a repeatable runner and must not take the site down when one source fails. The app has no database and no server runtime (#13). Sources differ in licence terms, and most are ArcGIS or opendatasoft feeds that cap responses per request.

**Decision:** Run the pipeline on a GitHub Actions weekly schedule (Mondays 09:00 UTC) plus manual dispatch. The job never pushes to `dev` or `main`; it opens a review PR from `data-refresh/<run_id>` when data changed, and it fails without pushing when any step fails. Use no secrets: only open, keyless sources are enabled. Write one Node adapter per source (ArcGIS and opendatasoft paging, count checks, field allowlists). Use Python only for one-off geometry preparation such as `pipeline/tools/make-scope-polygons.py`, and commit its output rather than running it in the job. Keep a source registry, `pipeline/sources.config.json`, with a licence and `licenceStatus` for each source. Only `open` sources can be enabled. Validation gates run before publish: schema, unique ids, coordinate ranges, geometry validity, coverage, feature counts, and samples in Wake, Chatham and Durham. A record-count change of more than ±30% against the last release blocks publish. Publish atomically from `pipeline/.staging/` into `public/data/` and keep the last good release for any source that fails. Manual corrections live in `pipeline/overrides.json`, which a refresh never rewrites. Classify features as core, nearby or outside (#4). Relationships are `contained`, `nearby` (within 400 m) or `curated`, and are never merged into places. `nearby` links carry `distanceM` (rounded metres of closest approach) and `basis` (`within-400m`), and a place with no link at all gets one `nearby` link with `basis: 'nearest'` to its closest place within 2,000 m (never farther). eBird stays out of the published pipeline: its output is local only until its API terms are confirmed (#5).

**Reference's position:** The brief lists steps 1 to 6 and asks for validation before publish, versioned output and a source registry with licence status. `architecture.md` asks for a publication job that validates before it writes. The brief leaves the runner open, and #13 asks for the choice to be made and recorded.

**Consequence:** Weekly data changes arrive as reviewable PRs, not as silent pushes. A Workers cron would need secrets and a server-side runtime, so it is deferred until keyed or on-demand data needs one (#16). A large real change in a source's count needs a human to check and override it before the release can publish. Adding a source means adding a registry entry, which keeps its licence visible.

**Applies to:** `pipeline/`, `pipeline/sources.config.json`, `pipeline/overrides.json`, `pipeline/tools/`, `.github/workflows/data-refresh.yml`, `src/types/data-model.ts`, #13, #16, #4, #5.

## 17. Town membership from Census boundaries

Municipality is decided by point-in-polygon of a place's centroid against US Census TIGERweb incorporated places (public domain; registry source `census-places`, snapshot in `pipeline/sources/census/places/`, restricted to the 12 study towns by a `where` clause). A centroid in none of them is "Unincorporated Wake County" when it is inside Wake, otherwise "<County> County". `county` comes from the Census county polygons and is now required by the catalog parser. ZIP and other postal fields are never used, because they do not follow municipal limits.

The full Wake County parks layer (`wake-parks`, CC BY 4.0) replaces the earlier sample. Per docs/source-matrix.md section 4, a Wake park whose point is inside Cary's corporate limits is skipped because Cary's CC0 data wins there; every other Wake park becomes a point-only `park` place. The layer's `JURISDICTION` field is shown in the description but does not decide municipality; disagreements with the polygons are reported by the build. Town portions outside Wake County follow source-matrix section 6. Because this raises the `wake-parks` place count from 1 to 243, the refresh used `PIPELINE_ALLOW_COUNT_CHANGE=wake-parks` once.

## 18. Visit information: known vs unknown

**Context:** Place cards must say what is verified about visiting and say "unknown" otherwise (#41). The brief says never to infer wheelchair access from paving. The sources are inventories: a "No" or an empty value there does not prove an amenity is absent.

**Decision:** Every catalog place gets `public/data/places/<id>.json` with exactly 14 fields in a fixed order: address, entrances, parking, restrooms, pavedSurface, stepsSlope, wheelchair, hours, water, dogPark, playground, picnicShelter, walkingTrails, phone. A field is `known` only when a source affirmatively states it (a "Yes"-like flag, a non-empty address or phone, a recorded surface type). `No`, `N`, empty and null all become `unknown`, so the app never shows "no". A known field carries `sourceId` and `verifiedAt` (the snapshot's `sourceModified` date, else `retrievedAt`). `hours`, `water` and `stepsSlope` have no source yet and are always unknown.

Observed raw values (snapshots of 2026-11-07): Wake parks flags (RESTROOMS, PLAYGROUND, PICNICSHELTER, WALKINGTRAILS, DOGPARK) are `"Yes"`, `"No"` or null; FISHING also has `"Yes Bank fishing only"` (not used). Entrance flags (VEHICLEENTRANCE, PEDESTRIANENTRANCE, GREENWAYENTRANCE, PARKINGLOT, PARKINGSTREET) are `"Yes"`, `"No"` or null. Cary park points (restroom, playground, dogpark, naturetrail) are `"Yes"` or `"No"`. Greenway `surftype` is Asphalt, Concrete, Aggregate, Decking, Limestone, Other or null; `ada` is null for 1,080 of 1,098 segments and `"Y"`, `"Yes"` or `"y"` for 18.

Sources by field: Wake parks layer for `wake-park-*` places (flags, ADDRESS plus Address2, PHONE); Cary park feature points inside the park's parcels for `cary-park-*` places; Wake park entrances for entrances, parking, and as a fallback for flags, address and phone (an entrance-level flag means "at an entrance", not for the whole park). Entrances join by park name within 5 km of the place, or by falling inside a Cary park's parcels unless they are named for a different catalog place (adjacent parks). A Cary park's address or phone comes from joined entrances only when they agree. Parking is "Parking lot" if any joined entrance has PARKINGLOT yes, else "Street parking" if PARKINGSTREET yes. Trails take `pavedSurface` from existing segments' `surftype` (asphalt and concrete count as paved; unrecorded segments are mentioned, not assumed).

`wheelchair` is known only from an explicit `ada` flag on Cary greenway segments ("Accessible (per Town of Cary greenway data)", or "on some segments" when only some are flagged). It is never derived from a paved surface. Release validation rejects a known `wheelchair` value from any other source, a missing or extra field, a wrong order, a known field without `sourceId` or `verifiedAt`, and any place without a detail file or any detail file without a place. The `places/` files are copied atomically with the release and are part of the manifest version hash. `wake-park-entrances` and `cary-park-features` are added to the catalog's sources because details cite them.

**Reference's position:** The brief asks to separate known paved surface, steps, slope and restroom information from unknown fields and not to infer wheelchair access from paving.

**Consequence:** Most fields are unknown today, wheelchair is known for one trail, and filters on amenities may rely on known fields only. Field-level corrections go through `pipeline/overrides.json` (#13).

**Applies to:** `pipeline/lib/visit.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/lib/validate.mjs`, `pipeline/scripts/publish.mjs`, `public/data/places/`, #41.

## 19. Release artifacts: hashed files, manifest last

**Context:** Overwriting `catalog.json` and friends in place forces short cache lifetimes and can serve a mix of old and new files mid-deploy (#37).

**Decision:** Every published file is content-hashed and immutable: `catalog.<h>.json`, `relationships.<h>.json`, `layers/<name>.<h>.geojson`, and a `places/<h>/` folder, where `<h>` is the first 12 hex of a SHA-256 (of the file text; for places, of every detail file in sorted id order). `manifest.json` is the only mutable file and lists the artifact paths, so hosting can cache hashed files forever and serve the manifest with `no-cache`. Publish writes missing artifacts first and `manifest.json` last (temp file, then rename); a failure before that leaves the old release live. The previous release stays on disk so open tabs keep working, and everything referenced by neither the new nor the previous manifest is pruned, including legacy unhashed files. The catalog/detail split is already in place (slim `catalog` vs `places/<id>.json`). Size limits live in `pipeline/budgets.json` and are enforced in CI (#20, `docs/performance.md`). The manifest's `sources` array doubles as the source registry (decision 34).

**Applies to:** `pipeline/scripts/publish.mjs`, `pipeline/lib/release.mjs`, `pipeline/scripts/check-budgets.mjs`, `public/data/`, #37, #20.

## 20. Trail lines and selected geometry

**Context:** Places had points only; trails and parks needed outlines linked to places, with the selected one clearly on top (#38).

**Decision:** Layers stack basemap < park areas < trail lines < point clusters < selected geometry < selected pin. Areas use a 25% theme fill with a 1 px stroke and show from zoom 13; existing trails are 3 px solid in the theme colour; proposed trails are 2 px dashed `[6, 6]` at 60% opacity, and a missing `status` counts as existing. Only places that pass the theme and town filters are drawn, plus the selected place, whose lines get a 7 px white casing under a 4 px line (a proposed part dashed inside the casing) and whose areas get a stronger fill and 2 px stroke on their own top layer. Clicks keep `singleclick` and the 8 px tolerance, test only pins, lines and areas, and prefer pin, then line, then area. A selection fits the union extent of its geometry, else its `bbox`, else centres on the point, using the panel and sheet padding with maxZoom 17; it re-frames when the sheet or desktop panel changes, and refits once if the layers arrive after a bbox or point frame, unless the user has moved the map. A selection restored from a shared link that also has `map=` is never framed: the shared camera wins. A failed layer fetch shows a small retry note and leaves points, filters and selection working.

**Applies to:** `src/features/map/` (`layers.ts`, `geometryStyles.ts`, `picking.ts`, `framing.ts`, `MapView.tsx`), `PlaceCard.tsx`, #38.

## 21. Theme defaults and layer switches

**Context:** Every theme switch toggled everything in its theme, and there were no finer switches (#58).

**Decision:** A layer is one category, or one of two geometry layers: `proposed-trails` (dashed greenway segments) and `park-outlines` (park polygons). `THEME_DEFAULTS` (`src/features/themes/layerSelection.ts`, derived from each layer's `defaultOn` in the tree, decision 37) lists the layers on per theme: every category is on except `proposed-trails` (not built, so not walkable) and `fire-station` (off by default to keep the first view focused; it is shown with the "Community services" switch inside the open Art & community theme, and a fire-station search turns it on); park outlines are on. Turning a theme on or off resets that theme's layers to its defaults. Each theme with categories opens to one switch per layer (decision 38); the app never needs them. The store keeps only overrides on top of the defaults, and `useFilteredPlaces` is the one selector for pins, geometry, list and search (the selected place keeps its own outline). Search applies the same selection and does not look into switched-off layers, except that a category search ("fire stations", "firehouse", "fire station in Cary") is an intent that switches the category's layer and theme on (the same way "parks in Apex" does), so it shows the stations; when that leaves nothing, the empty state names the layers that hold matches, with a "Show all layers" button. The URL stores the deviation as `layers=-id,id` (`-` off, bare id on, unknown ids and inactive themes dropped); a link with only `themes=` uses the defaults, and a change is a pushState.

**Applies to:** `src/features/themes/`, `useFilteredPlaces.ts`, `src/features/search/useLayerSearch.ts`, `src/lib/urlState.ts`, `src/app/useUrlSync.ts`, #58.

## 22. Privacy statement and licence gate

**Context:** The brief asks for attribution and reuse terms for every source, but says nothing about a privacy statement or about enforcing licences in the pipeline (#19). Both are project decisions.

**Decision:** The credits dialog (`?about=1`) carries a privacy statement that describes only what the code does today: no accounts, cookies or analytics, and browser storage only for saved place ids (decision 26); device location only when the visitor presses "Near me", kept in memory in the browser and never sent, stored or put in the link (#42); the app's own data files plus basemap tiles (the tile host sees the visitor's IP), and what the page address holds. It must be re-checked whenever logging (#16), a production basemap (#3) lands, or when location is used for anything beyond sorting and distance. The pipeline refuses to publish a source without a licence: the registry only allows enabled sources with `licenceStatus: "open"`, and `validateRelease` fails on a missing or blank `license`. The credits list is generated from the manifest and catalog, never hand-typed. When sign-in is built in (decision 55), a second version of the text covers accounts, the sign-in kept in session storage, and requests sent to the server (decision 56); with it off, the text stays as described here.

**Applies to:** `src/features/about/`, `pipeline/lib/snapshot-core.mjs`, `pipeline/lib/validate.mjs`, #19.

## 23. Size budgets checked in CI

**Context:** The brief asks to measure startup and search speed on real data and lower-powered phones (#20). Device measurements need a person; file sizes can be checked on every change.

**Decision:** `pipeline/budgets.json` sets gzipped limits (initial data 256 KB, catalog 200 KB, each layer 150 KB, each place file 4 KB, manifest 4 KB, largest JS chunk about 1.25× its size when set). `npm run check:budgets` resolves files through the manifest and runs in CI after the build; going over fails the build. Budgets are raised only on purpose, with a note in `docs/performance.md`; dense geometry that misses its budget is simplified or moved to PMTiles rather than given a bigger budget. Phone measurements stay a human test in #20.

**Applies to:** `pipeline/budgets.json`, `pipeline/scripts/check-budgets.mjs`, `.github/workflows/ci.yml`, `docs/performance.md`, #20.

## 24. Regional trails from Wake County greenways

**Context:** Town trail layers have unclear licences, Chatham and Durham terms are pending, and `maps.wake.gov` times out from our build network (#67).

**Decision:** Trails outside Cary come only from Wake County's "Greenways in Wake County" (CC BY 4.0), fetched through the `arcgis-hub` source type: it downloads the public ArcGIS Hub export, refuses to run unless the Hub licence equals the registry licence, and fails unless the export count equals the live record count (a fresh export is requested, because the cached download is stale). Cary-owned and private segments are dropped (Cary's own data wins inside Cary), segments are grouped into places by trail name, unnamed segments and named trails under 0.5 mi are not shown, and a trail with the same name as an existing place within 1 km is skipped. Lines are `status: "existing"` and simplified to 5 m to stay inside the greenways layer budget. Regional trail places get `pavedSurface` from `TRAIL_SURFACE` (paved values give "Paved (...)", natural ones "Unpaved (natural surface)", a mix "Paved on some segments"; blank and "Other" stay unknown) and `wheelchair` only when `ACCESSIBILITY_STATUS` says "Accessible" (all segments, or "on some segments"), never from the surface; "Not accessible", "Not evaluated" and blanks stay unknown. A known unpaved surface shows on the card but does not count as the "Paved" amenity.

**Applies to:** `pipeline/lib/fetch-hub.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/sources.config.json`, `docs/source-matrix.md`, #67.

## 25. Amenity filters on verified fields

**Context:** People want to find places with restrooms, parking and similar, but the visit fields are mostly unknown (#84, decision 18).

**Decision:** An "Amenities" disclosure beside the town picker (inside the Filters card on phones) offers one `aria-pressed` switch per amenity that some loaded place has. Several selected amenities combine with AND, and the filter runs inside `useFilteredPlaces` and the search selection, so pins, geometry, list and search agree. Unknown is never "no": a place without the key is simply not shown while the filter is on, and the UI says so. The URL stores `amenities=restrooms,parking` in fixed order (unknown values dropped, a change is a pushState). The data is the catalog's optional `amenities` list, derived by the pipeline from the same known visit fields (decision 18); the app never reads the per-place files to filter. Partial values ("on some segments", "Mostly paved") show on the card but do not match a filter; only fully confirmed values do.

**Applies to:** `src/features/places/amenities.ts`, `AmenityFilters.tsx`, `useFilteredPlaces.ts`, `src/lib/urlState.ts`, #84.

## 26. Search by simple intent

**Context:** People type "parks in Apex" or "trails near Bond Park" and expect a filter, not a fuzzy name match (#59).

**Decision:** `parseIntent` (`src/features/search/intent.ts`) accepts only `<category> in <town>` and `<category> near [this|the] [park|trail|greenway] <place>`, ignoring case and punctuation. Categories are singular or plural (greenways are trails); amenities such as playgrounds are not categories. A town is a known label or slug ("unincorporated" counts); a place needs an exact name or alias match from the search index and must be unique, so near-misses and duplicates give null. A match appears as the first suggestion row; anything else falls through to plain name search unchanged. "In town" sets the town, makes the requested categories' themes the only active themes and switches the other category layers in them off, all through the existing setters (so the filter and URL show it) and shows "Showing parks in Apex" with Undo. "Near" lists precomputed relationships of that category (contained, nearby, nearest) with their labels and the note "Near = within 400 m in a straight line, or the closest place within 2 km"; no geometry is computed in the browser, and an empty result says so. No AI and no guessing from proximity alone.

**Applies to:** `src/features/search/`, #59.

## 27. Favorites and collections

**Context:** The brief asks for device-local favorites and a few curated collections (#45), and decision 22 said the app stores nothing in the browser.

**Decision:** Favorites are place ids only, in localStorage under `cary-explorer:favorites:v1`; every storage call is wrapped, and when storage is blocked the list stays in memory with a visible note. Ids missing from the catalog are skipped when shown and pruned on the next save. Collections are an optional release artifact `collections.<hash>.json` (`{ collections: [{ id, title, summary, placeIds, curation }] }`, 8 KB gz budget) built by `pipeline/lib/collections.mjs` from rules over existing data, each stating its rule in `curation`; the release gate rejects unknown place ids, duplicate or empty ids and missing titles. Shipped: "A short visit with a restroom nearby" (parks with restrooms and entrances both known, core first, max 12) and "Paved trails". History, creek, public art and birding collections stay pending (`docs/collections.md`); none is built around sensitive wildlife locations. While a collection is open (`collection=<id>`, pushState, unknown id ignored) the map and list show only its places; missing places are dropped. The privacy text now says saved ids stay in this browser.

**Applies to:** `src/features/favorites/`, `src/features/collections/`, `pipeline/lib/collections.mjs`, `src/lib/urlState.ts`, `PrivacyNotice.tsx`, #45.

## 28. Watersheds from USGS WBD

**Context:** "Which watershed am I in?" (#22) needs open watershed polygons for Wake County and the buffer.

**Decision:** The USGS Watershed Boundary Dataset HUC-12 layer (`hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6`, snapshot `pipeline/sources/usgs/wbd-huc12/`, with HUC-8 and HUC-6 name tables) supplies the units. The service says "None. All data are open and non-proprietary", and we credit USGS as it asks. WBD is no longer maintained and 3DHP is its successor. WBD supplies the HUC-12 watershed units because it has a ready HUC-12 layer on a REST service we could snapshot with a count check. 3DHP, evaluated in decision 31, supplies the creek lines; whether 3DHP can replace the WBD units is to be re-checked at a refresh. Each HUC-12 that touches the nearby area and has ground in Wake, Chatham or Durham becomes a `water` place ("<name> watershed", pin inside the counties so it keeps a county and town), drawn from `layers/water` (25 m simplified, shown with the Watersheds switch since decision 40, not park outlines). Each park and trail gets a `contained` relationship with `basis: 'watershed'` from its centroid; a park whose sample points put at least 10% in a second watershed lists both and the card says it sits on a divide. Copy states membership only: no flow, downstream, drinking-water or utility claims (#28).

**Basin line and checks (#22):** Each watershed's description names its river basin from the HUC-6 name table ("Part of the Neuse River Basin (HUC-8 Upper Neuse)."). A park or trail card reads "In the Upper Crabtree Creek watershed · Neuse basin" ("Passes through the ..." for a trail that crosses several; the divide note stays); a park or trail with no watershed link says "Watershed not determined" (none today: all 309 parks and 119 trails have one). Cary's parks and trails link to watersheds in both basins (Neuse: 78 links in 4 watersheds; Cape Fear: 34 links in 3), so the 7 watersheds those links point to also say "Cary lies in two river basins, Neuse and Cape Fear."; the build adds that line only when the data shows exactly two basins. Wording is membership only ("is in", "part of"). `tests/watershedCopy.test.ts` spot-checks 16 places across all three counties (Wake parks and greenways; Chatham: one park and three creeks; Durham: three creeks, since the data holds no Durham park or trail) against the committed HUC-12 snapshot: a park's linked watershed holds its centroid, and every watershed a trail or creek links to holds part of its line (a long trail's pin can sit outside every watershed it links to, as the American Tobacco Trail's does, because links follow length shares, so the line is the right test). It also asserts no watershed or creek copy contains flow, drain, downstream, upstream, drinking water, supply or utility.

**Cary citations (#22):** The same 7 watersheds that carry the Cary two-basin line also get two "Learn more" links in their detail files (`references`: `{ title, url, publisher }`, https only, validated at build, not in the catalog): the Town of Cary stormwater education page, which states that Cary lies in the Neuse and Cape Fear basins, and the Town of Cary riparian and urban transition buffer factsheet (PDF). Both were checked by hand in a browser on 2026-11-13 (carync.gov blocks automated requests); we link them with our own titles and copy none of their text. The links are set from `CARY_BASIN_REFERENCES` in `pipeline/lib/watersheds.mjs` using the same watershed ids the line is added to, and the place card lists them under a "Learn more" heading after the Visit block, opening in a new tab. They are references, not data sources, so they are not in the credits dialog.

**Applies to:** `pipeline/lib/watersheds.mjs`, `pipeline/scripts/build-catalog.mjs`, `src/features/places/relationships.ts`, `src/features/map/layers.ts`, #22.

## 29. Data accuracy rules (audit)

**Decision:** A trail "runs through" a park (`contained`) only when at least 100 m of its length lies inside the park polygon (segments with both ends inside, plus the inside part of a segment that crosses the edge); below that the pair stays `nearby`. A trail links every watershed holding at least 15% of its length, or a single one when it holds 80% or more; trails with several carry `share` on each link and the card says "Passes through the X watershed" (parks are unchanged). Collections are titled by their data rule: "Parks with restrooms and mapped entrances" and "Paved trails" state the top 12 of N, and paved trails rank by the build's trail length, longest first. The unused Natural Surface Trails snapshot and the regional samples were removed.

**Merge evidence (#80):** Two source records become one place only with evidence: a shared id, a name match PLUS containment, or a curated link. Proximity alone never merges. The Wake County park point and the Cary park are the same park when the normalized name (or a Cary alias) matches AND the Wake point lies inside, or within 50 m of, the Cary park's polygon(s) (`pipeline/lib/twins.mjs`). This replaced "same name within 1 km of the Cary centroid"; on the committed snapshots both rules merge the same single pair (New Hope Church Road Trailhead Park, Wake OBJECTID 584), so no pair changed. Wake greenways still merge into an existing trail by name plus a vertex within 1 km of its centroid (`findTrailTwin`); that rule has not been moved to the evidence rule yet.

**Source records (#80):** Each place's detail file (`places/<id>.json`) carries `sourceRecords`, a list of `{ sourceId, recordId }` for every record that contributed, in source then id order (types: `PlaceSourceRecord`, `PlaceDetails.sourceRecords`; the app parses it tolerant of absence). It lives in the detail files, not the catalog, to protect the catalog budget. `recordId` is the publisher's id as the snapshot holds it, because the snapshots keep only allowlisted fields and none carries a GlobalID: Cary parks use `realid` (one per parcel), Cary greenways `segmentid`, Wake parks, Wake greenways and Wake park entrances `OBJECTID`, fire stations `STATIONID` (the key the place is built on), watersheds `huc12`, creeks the 3DHP `id3dhp` of each segment. A Wake park merged into a Cary park, and Wake parks folded together by identical name, are listed on the surviving place; a park's joined Wake park entrances are listed too. Cary park-feature points carry no id and are not listed. Ids that are only OBJECTIDs can change when the publisher rebuilds a layer; a refresh re-reads them.

**Curated links (#80):** `pipeline/relationships.curated.json` holds hand-made `{ from, to, note, source }` links, emitted as `kind: 'curated'` relationships ("Connected (curated)" on both cards). The build fails if an id is not in the catalog, from equals to, a pair repeats (either order), or `source` is missing or not https. It ships empty until a link has a supporting source.

**Applies to:** `pipeline/lib/relationships.mjs`, `pipeline/lib/twins.mjs`, `pipeline/lib/curated.mjs`, `pipeline/lib/watersheds.mjs`, `pipeline/lib/collections.mjs`, `pipeline/scripts/build-catalog.mjs`, `src/features/places/relationships.ts`, `src/features/places/placeDetails.ts`, `docs/collections.md`.

## 30. Coordinate search

**Context:** People paste coordinates from a map or a sign (#17). Address search needs a geocoder, and the provider choice waits on the owner and hosting (#17, #16, #3), so it is not built and no provider is called.

**Decision:** `parseCoordinates` (`src/features/search/coordinates.ts`) reads lat, lon locally: decimals (`35.79, -78.78`), hemisphere letters before or after (`35.79N 78.78W`), degrees-minutes-seconds and degrees-decimal-minutes. It returns null when unsure: out-of-range values, a sign next to a letter, bare integers without a comma, and anything with extra words. It swaps order only when the first number cannot be a latitude (over 90) and the second can. A match is the first suggestion row, "Go to 35.79000, -78.78000"; choosing it moves the map there at zoom 16 through `cameraRequest` and drops a temporary pin (`droppedPin` in the store, its own non-pickable layer, never a place), cleared by Clear, Escape on an empty search, or selecting a place. A line shows "Showing a point at …", the 3 nearest catalog places by straight line, and, outside roughly lat 35.4–36.2, lon −79.2 to −78.2, "This point is outside the area this guide covers." No network request is made, and the coordinates get no URL parameter: the camera `map=` parameter already records the position.

**Applies to:** `src/features/search/`, `src/features/map/MapView.tsx`, #17.

## 31. Creeks from USGS hydrography

**Context:** Creek cards, "trails near <creek>" and the creek-to-watershed link (#22, #59) need named creek places.

**Decision:** Named stream channels (`featuretypelabel = 'Channel Line'`, GNIS name present) from the USGS 3DHP flowline service (`3DHP_all/MapServer/50`; it holds the same 31,797 flowlines and 6,051 named ones in our box as the legacy NHD layer 6, and is the maintained successor; its text says "Use Constraints: None. All data are open and non-proprietary") are snapshotted to `pipeline/sources/usgs/3dhp-streams/` (4,231 channels). Segments are clipped to the nearby area, grouped by GNIS id and name, and chained when end points are within 200 m, so far-apart streams of one name stay separate (a lake or long gap also splits one stream into two places of the same name). Clusters under about one mile in the area are dropped; the rest become `water` places ("Stream, about N miles in this area (USGS hydrography)": length only, no flow or quality claim), pinned at the middle of the longest piece, with 12 m simplified lines in `layers/water`. Links: creek to watershed uses the 15% / 80% length rule (decision 29); a trail "follows" a creek (`nearby`, basis `along`, `alongM`) when at least 300 m of it lies within 50 m of the creek line; a creek is `contained` in a park when at least 100 m lies inside. The place card shows at most one watershed line plus "and N more watersheds", so nearby places keep the other slots.

**Creek card copy (#22):** A creek's description is built from the data: length, the watershed(s) and basin it is in (membership, from the creek-to-watershed links), and the greenways that follow it (the same links as "Follows <creek>", up to three names then "and N more"), for example "Stream, about 2.4 miles in this area (USGS hydrography). In the Smith Creek watershed, part of the Neuse River Basin. Greenways that follow it: ...". The source and vintage stay in the card's source line. No habitat claim is made (no source), and the forbidden-word test in decision 28 covers creek copy.

**Applies to:** `pipeline/lib/creeks.mjs`, `pipeline/scripts/build-catalog.mjs`, `src/features/places/relationships.ts`, `ConnectedPlaces.tsx`, #22.

## 32. Fire stations from Wake County GIS

**Context:** Fire stations are a Community services layer (#27). Cary's own fire layer has no licence; Wake County's "FireStations" item (`e4a6be505f644561865753e7f7caa112`) states CC BY 4.0 in `licenseInfo`.

**Decision:** The 89 Wake stations in core or nearby become `fire-station` places (source `wake-fire-stations`, monthly, "Wake County GIS (CC BY 4.0)"), one per `STATIONID` (`ID` has duplicates), id `wake-fire-<stationid>`, town by Census point-in-polygon. The name comes from `LABEL`: "Cary #1" becomes "Cary Fire Station 1" (and stationNumber 1), "RFD #5" becomes "Raleigh Fire Station 5", a label with no number gets " Fire Station" added ("Hopkins Fire Station") and is never numbered. `department` is set only from AGENCY `CF` ("Cary Fire Department") and `RF` ("Raleigh Fire Department"); `FD` stays without one. The card says operator and address; the address is the only known visit field (its "last verified" date is the snapshot date, shown like other sources), and no service area or response time is claimed (#51). `website` (the place `url`, shown as "Website") is set for Raleigh stations only: `https://raleighnc.gov/fire` answered HTTP 200 on 2026-11-10. `carync.gov` answered HTTP 403 to every plain request that day, so no Cary page was confirmed and Cary stations have no website. No official "which station serves my address" page from the Town of Cary or Wake County was found (only parcel records and a GIS insurance-district layer), so no locator link is shown and no card says what area a station serves. Every fire-station card shows "Not for emergencies. In an emergency, call 911." Stations are not relationship items for the park/trail rules. Instead each park (Cary and Wake) gets ONE `nearby` link, basis `nearest`, to its closest station within 2,000 m, with an integer straight-line `distanceM` (closest park vertex to the station point, 0 if inside); the park card reads "Nearest fire station · N mi straight-line" in its own Connected slot, and the station card lists such parks back as "Nearby park · N mi straight-line". It is distance only, never "serves", "covers" or response time. They stay off by default (decision 21) and show with the "Community services" switch (decision 38). The Wake fire-station layer has no status field (checked 2026-11-13; fields are OBJECTID, ID, LABEL, LOCATION, CITY, AGENCY, STATIONID, RECNO), so every station in the layer is treated as operating, and a person must spot-check stations against the official department directories before launch (#21).

**Audit (2026-11-16):** The snapshot has 89 records with no blank value in any allowlisted field and no duplicate or case-different `STATIONID`, so grouping drops nothing and all 89 are published (86 core, 3 nearby; none outside the area, no bad or zero coordinates). Eight labels have no `#N` (for example "Hopkins", "RDU CFR", "Durham Fire 17"); `fireStationName` handles them as designed, and every `LOCATION` starts with a street number. AGENCY is FD 52, RF 28, CF 9, so 52 stations have no department. The live layer matched the snapshot exactly: same 89 ids, no changed label or address, no point moved over 25 m, and its last edit date is still 2026-10-15. The item's `licenseInfo` links CC BY 4.0 with a liability disclaimer (no warranty on accuracy; not a legal document), and `accessInformation` is "Wake County GIS", which is the attribution we show. The layer answers cross-origin requests (`access-control-allow-origin: *`), so a browser fetch would work as a fallback, though we publish a static copy. No public, openly licensed dataset of Safe Place sites for Wake or Cary turned up (only city pages that say their fire stations are Safe Place sites), so no Safe Place badge is built.

**Applies to:** `pipeline/scripts/build-catalog.mjs`, `pipeline/lib/visit.mjs`, `pipeline/sources.config.json`, `docs/source-matrix.md`, #27.

## 33. "Which watershed am I in?" is a local point-in-polygon

**Context:** Issue #22 asks which watershed a point is in. The published HUC-12 polygons (decision 28) are already in the browser for the map.

**Decision:** `watershedAt` (`src/features/watersheds/watershedAt.ts`) tests a point against the water layer's Polygon and MultiPolygon features (holes respected) and returns the watershed `placeId`, or null. It runs in the browser on the layer the map already loads at startup with the other layers (`useGeometryLayers`, bounded fetch); nothing extra is downloaded, and if the layers did not load, no line is shown rather than a wrong "not in a watershed". The answer is one line, "In the <name> watershed" (a link that opens that watershed's card) or "Not in a mapped watershed", with the source name. It appears in the coordinate panel (decision 30), under Near me when the location is on, and after the search phrases "which watershed am I in", "what watershed am I in" or "what watershed is this point in" (case and punctuation ignored), offered as the suggestion "Find my watershed (uses your location)", which starts the same Near me permission prompt. The same line answers for any spot on the map: a long-press (about 500 ms, pointer moved no more than 6 px; touch or mouse) or a right-click on the map where no place is under the pointer sets the temporary point (`showPoint`, the same state as a typed coordinate, without moving the camera) and opens the coordinate panel with a marker. A tap or click keeps its meaning (select a pin), drag, pinch and double-tap zoom cancel the press, and the browser context menu is suppressed only when the map handles the right-click. The gesture logic is `src/features/map/longPress.ts`. A picked point is not the user's location but, like a typed one, stays in memory only: no URL, storage or request carries it. Keyboard users have the coordinate search. The location stays in memory (decision 22): no URL, storage or request carries it. The line states membership only; it says nothing about where water goes.

**Applies to:** `src/features/watersheds/`, `src/features/search/`, `src/features/map/longPress.ts`, `src/features/location/NearMeBar.tsx`, #22.

## 34. Geometry repair and the source registry in the release

**Context:** Published layers should not carry broken rings, and the release should say who each source is, what it covers and when its publisher last changed it, so credits and freshness can be generated rather than typed (#80, #19).

**Decision:** Every geometry that reaches a published layer goes through `repairGeometry` (`pipeline/lib/repair.mjs`) after rounding, so rounding collapses are caught too. It closes unclosed rings, removes consecutive duplicate vertices, and drops degenerate rings (fewer than 4 positions or all on one line) and lines (fewer than 2); a polygon whose outer ring is dropped goes with its holes, and a feature with nothing left is dropped from the layer. It never changes meaning beyond that: self-intersecting rings are only detected and listed by place id and source in the build log, and ring winding is only counted (nothing in the app depends on winding; OpenLayers and our point-in-polygon ignore it, and rewriting it would change published output for no benefit). The build log prints one line per source with the repair counts. On the committed snapshots it removes 56 duplicate vertices (3 Cary greenways, 6 Cary parks, 47 Wake greenways), drops 47 zero-length Wake greenway lines (stray two-point lines with the same position twice) and one degenerate Cary park ring, and reports one self-intersection: `cary-park-thomas-e-brooks-park` has a sliver parcel (about 0.0002 m²) whose spike crosses itself once rounded to 6 decimals. It is left as published and listed in every build log. Cary park rings (162) are not in RFC 7946 winding; they are reported, not rewritten. A self-intersection is a source or rounding artefact to review, not something the build hides.

`catalog.sources` entries gain `attribution` (the snapshot's credit string), `sourceModified` (the snapshot's publisher-modified date; left out when the snapshot has none), `coverage` (`pipeline/lib/source-registry.mjs`, taken from the source matrix and registry; the build fails for a source without attribution or a coverage line) and `licenceStatus` (the configured status from `pipeline/sources.config.json`, looked up through the same registry id mapping as the title; the build fails for a source with none). Publish copies them with `title` into the `sources` entries of `manifest.json`, next to the existing `recordCount`, `retrievedAt`, `licence`, `licenceStatus`, `lastSuccess`, `ok` and cadence fields, so there is one entry per source used in the catalog. `recordCount` is the number of places a source is listed in (`sourceIds`) or cited for (a detail field or source record), counted once per place, so `cary-park-features` reported 0 before this change because it is never a place's primary source, although its 36 feature-map points (which have no id or name and are joined to parks by point-in-polygon) supply restroom, playground and other visit fields to 23 parks, and it now reports 23 (`wake-park-entrances` likewise went from 0 to 285). The manifest stays the only mutable file and is still written last (decision 19), and its 4 KB budget still applies (decision 23). The app parses the new fields (`ManifestSource`) and ignores them for now.

**Applies to:** `pipeline/lib/repair.mjs`, `pipeline/lib/source-registry.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/scripts/publish.mjs`, `src/features/places/release.ts`, #80, #19.

## 35. Discover on the place card

**Context:** The card's "Connected" list showed the three strongest links, so a park could show three nearby trails and no creek or watershed (#46).

**Decision:** The section is now "Discover": up to three discoveries, at most one per theme, picked in this order where data exists: (a) "Meet this creek" (a creek the place contains, or a creek a trail follows), (b) "Your watershed" (today's wording with basin; the divide and "and N more watersheds" notes stay), (c) a trail or park ("Walk on", "Nearby trail", "Nearby park", "Park it runs through", "A park on the way"): contained first, then within 400 m, closest first, (d) a curated link, which only fills a free slot. Each shows a heading, the linked place, one sentence built from the relationship, and its kind in decision 29's three words: "Inside", "Nearby · 0.3 mi straight-line" (a trail along a creek reads "Nearby · alongside the creek"), "Curated". Creek and watershed discoveries add the source vintage ("USGS, retrieved Nov 2026") only when the loaded catalog source has a retrieval date. Weak links are not padded; a place with no discovery, no fire-station line and no note renders no section. The nearest fire station (decision 32) is no longer a discovery: park cards show one line under the list, "Nearest fire station: <name> · 0.9 mi straight-line", linked; copy stays distance only. Choosing a discovery is an ordinary selection, so it pushes a history entry and Back returns to the previous place and camera (decision on URL state). Birds (#8) and nearby history (#24) are not built; they add a theme to `discoverFor` (`src/features/places/discover.ts`) when their data exists. `connectionsFor` stays for its tests and the label wording it defines.

**Applies to:** `src/features/places/discover.ts`, `src/features/places/ConnectedPlaces.tsx`, `tests/discover.test.ts`, #46.

## 36. Libraries (#125)

**Context:** Wake County Public Libraries are places people visit, and the Wake County GIS Libraries layer (`wake-libraries`, item licence CC BY 4.0, confirmed 2026-11-16) lists each branch with its address and posted hours.

**Decision:** Each of the 23 branches in the core or nearby area becomes a `library` place with id `wake-library-<CODE>` (for example `wake-library-cry`, Cary Regional Library), alias "<LABEL> library" ("Cary library"), town by Census point-in-polygon, and description "<TYPE> branch of Wake County Public Libraries." Any feature with a non-empty `STATUS` is skipped and counted in the build log (none today). The card shows the address and the hours as posted in the layer (Mon–Thu, Fri, Sat, Sun). Both are known fields with source `wake-libraries`, and the date shown is the layer's last edit date, not the retrieval date, the same rule as fire stations (decision 32). No relationships are built. In the app, `library` is a category under Art & community with a "Libraries" layer switch, on by default because there are only 23 pins. Searches for "library", "libraries" and "public library" turn it on.

**Consequence:** Hours come from the layer and may lag the library's own site, so a person should check them against each branch's page before launch. A branch whose status is set disappears from the map until the layer clears it.

**Applies to:** `pipeline/lib/libraries.mjs`, `pipeline/scripts/build-catalog.mjs`, `docs/sources.md`, `docs/source-matrix.md`, #125.

## 37. One category tree (#127)

**Context:** Adding a theme or category meant editing several lists that had to agree: `THEMES`, `CATEGORY_THEME` and `categoryLabel` in `themes.ts`, five constants in `layerSelection.ts`, `ALL_THEME_IDS` in `urlState.ts`, and two in `towns/coverage.ts`.

**Decision:** `TAXONOMY` in `src/features/themes/taxonomy.ts` is one ordered tree: each theme holds its colour, tint and layers; each layer holds its switch label and whether it is on by default. A category layer also holds its singular place label; a geometry layer (`park-outlines`, `proposed-trails`) is marked `geometry: true`. The old constants keep their names and values and are now derived from the tree. A type-level check makes `npm run typecheck` fail if a `ThemeId` or `LayerId` is missing from the tree. This changes nothing the visitor sees.

**Consequence:** The reason a layer is off by default (proposed trails, fire stations) sits next to that layer in the tree. `tests/taxonomy.test.ts` pins the derived values, so a visible change needs a deliberate test edit.

**Applies to:** `src/features/themes/taxonomy.ts`, `themes.ts`, `layerSelection.ts`, `src/lib/urlState.ts`, `src/features/towns/coverage.ts`, #127.

## 38. Nested category filter (#128)

**Context:** The "Layers" panel was a second place to look for categories, apart from the theme filter (#128). The theme chips then wrapped to three rows on desktop, and up to ten themes are coming, so a row of chips does not scale.

**Decision:** One bordered list, "Show on the map", shared by desktop and phone. Each theme is a row: colour dot, name, a small arrow if it has two or more things to choose between (categories with data, and geometry layers), its count, and a switch. The name opens that theme's categories under its row, one theme at a time; it is a button with `aria-expanded` and `aria-controls`, and plain text when there is nothing to open. A category row is one `role="switch"` button over the whole row, with its count (none for park outlines and proposed trails). The category switches sit in this main list, where the project brief had them as a secondary control; that is on purpose, so one list is the only place to look.
- The theme switch turns the theme off, or on with its defaults. A switch has no "mixed" state, so a theme with only some categories on is checked, and its count reads "31 of 120"; an off or fully on theme shows only the total. Names read "Art & community, 31 of 120 places" and "Water, 229 places".
- Turning off the last category of a theme turns the theme off. Switching a category on in an off theme turns the theme on with only that category. Proposed trails stay off until chosen, and they never decide whether a theme counts as on, because they are not built.
- Counts follow the chosen town and the amenity filters, not the theme switches, and show only once the catalog has loaded.
- "Reset" (in the header line, shown only when a theme is off or a layer differs from its default) puts every theme and default back in one store update and moves focus to the first theme's switch. It leaves town and amenities alone.
- Which theme is open is React state and is not in the URL. The URL limits for `layers=` and `themes=` are 1000 and 400 characters, to leave room for more categories.
- Sizes: on desktop the town picker, Amenities button and its options, and Map/List buttons are about 32 px with 13 px text, theme rows 32 px and category rows 28 px, so the panel is short. These are for a mouse. A touch screen at desktop width (`pointer-coarse:`) and every phone target are at least 44 px.
- Phones: the chip row is gone. Under the search box one line holds the town picker and a "Filters" button (44 px) with a dot and "(changed)" for screen readers when Reset would show or an amenity filter is on. It opens the same list, plus Amenities, in a card over the map. The card scrolls inside itself and stays above the sheet at its peek height; opening it lowers a half-height sheet to peek, and it closes on the button, Escape, a tap outside, or when the sheet grows. On short screens (under 500 px high, such as a phone held sideways) the open card instead overlays the sheet and runs to 8 px above the bottom of the screen; the sheet returns when Filters closes (`filtersCardMaxPx` and related helpers in `src/lib/layout.ts`, lantrip/cary-explorer#27).

**Applies to:** `src/features/themes/ThemeList.tsx`, `ThemeFilter.tsx`, `filterText.ts`, `layerSelection.ts`, `src/features/places/PhoneFilters.tsx`, `src/store/useAppStore.ts`, `src/lib/urlState.ts`, #128.

## 39. Compact side panel on desktop

**Context:** After the filter became compact (decision 38), the cards and list below it looked too big beside it.

**Decision:** From the `md` width up, the whole panel uses one small set of sizes: place name 20 px, card titles 15 px, text and names 13 px, details 12 px, section labels and source lines 11 px (the smallest allowed). Buttons are 32 px high and list rows 46 px. The shared sizes are constants in `src/lib/styles.ts`. Phones keep their larger sizes, and a touch screen at desktop width gets 44 px buttons (`md:pointer-coarse:`). The 32 px buttons are a deliberate exception to the roughly 44 px target rule, for a mouse only. On the place card, Save place, Website and Copy link come right after the description at every width, so nobody has to scroll past the visit details to reach them.

**Applies to:** `src/lib/styles.ts`, `src/features/places/`, `src/features/collections/`, `src/features/favorites/`, `NearMeBar.tsx`, `CreditsButton.tsx`.

## 40. Water splits into creeks and watersheds (#131)

**Context:** The Water theme had one switch for creeks and watersheds together, so a visitor could not show one without the other.

**Decision:** Inside the Water theme there are two switches, Creeks (172 in the committed catalog) and Watersheds (57), both on by default. The released data still says `water`. When the catalog loads, the app sets a `water` place to `watershed` if its id starts with `watershed-`, and to `creek` otherwise. So no new data release was needed, and place ids stay the same. The app also accepts `creek` and `watershed` directly, so a later release can use them. Old links with `layers=-water` still work: both switches off, which turns the Water theme off. Search understands creeks, streams and watersheds, and "water" means both.

**Applies to:** `src/features/places/catalog.ts`, `src/features/themes/taxonomy.ts`, `src/features/themes/layerSelection.ts`, `src/features/search/intent.ts`, #131.

## 41. Waste drop-off sites (#138)

**Context:** Residents need to know where they can take household garbage, recycling and hazardous waste. Wake County GIS publishes the Solid Waste Facilities layer (`wake-solid-waste`, item licence CC BY 4.0, checked 2026-12-15). It lists 21 sites with their address, posted hours, who may use them and the materials each one takes.

**Decision:** Each site whose `OPENTO` is not "Businesses only" becomes a `drop-off` place with id `wake-dropoff-<slug of OPERATOR>` (for example `wake-dropoff-convenience-center-2`), name OPERATOR, and town by Census point-in-polygon. Twenty sites are imported. The one businesses-only site is skipped and counted in the build log. None lies outside the coverage area. The description is "<TYPE>. <OPENTO>. Accepts: <MATERIALS>." The card shows the address and hours as posted in the layer, with source `wake-solid-waste` and the layer's last edit date. No relationships are built. In the app, `drop-off` is a category under Art & community ("Drop-off sites"), off by default like fire stations. Search words such as drop-off, recycling, convenience center, landfill and dump map to it.

**Consequence:** Hours come from the layer and may lag each site's own page, so a person should check them before launch. The 12 convenience centers are for Wake residents only, and the description says so. Placement under Art & community is temporary; the category moves to Civic when #129 lands.

**Applies to:** `pipeline/lib/dropoffs.mjs`, `pipeline/scripts/build-catalog.mjs`, `src/features/themes/taxonomy.ts`, `src/features/search/intent.ts`, `docs/sources.md`, #138.

## 42. Cary town limits outline (#137)

**Context:** Visitors need to see where Cary's edge is. Cary publishes its corporate limits on the open data portal (`cary-corporate-limits`, CC0 1.0, portal modified 2026-12-12). The extraterritorial jurisdiction (ETJ) layer has no licence, so it is not used.

**Decision:** The snapshot `cary-town-limits` (`pipeline/sources/cary/cary-corporate-limits/`) is published as a layer artifact, `layers/town-limits.<hash>.geojson`, with one feature. It is simplified at 10 m with 5 decimals: about 2,700 vertices, about 56 KB (15 KB gzipped). The release validator accepts it with no `placeId`, because it has exactly one polygon feature. The app shows it as a geometry layer `town-limits`, "Cary town limits", under Art & community (it moves to Civic with #129), off by default. It loads only when switched on. If the file is missing, the app works as before. It is drawn as a 2.25 px dashed dark-grey line with no fill, just above the basemap and under everything else, and it is never clickable. It adds no places and no search results, and it changes no place's town. When it is on, a map note says it is an approximate Town of Cary outline, not a legal boundary, with the publisher's change date (the source's `sourceModified`, else `retrievedAt`). Catalog source entries may now carry an optional `sourceModified`.

**Consequence:** The outline is for display only. Town membership still comes from decision 17. The ETJ stays out until Cary states its terms (`docs/source-matrix.md`, section 12). Moving the layer to Civic happens with #129.

**Applies to:** `pipeline/scripts/build-catalog.mjs`, `pipeline/lib/validate.mjs`, `src/features/map/townLimits.ts`, `src/features/map/geometryStyles.ts`, `src/features/themes/taxonomy.ts`, #137.

## 43. Neighbourhood search (#144)

**Context:** Residents search by their subdivision name ("Preston", "Lochmere"). The Town of Cary publishes residential boundaries as open data (`residential-boundaries`, CC0 1.0). Each record is a subdivision or complex, not an HOA. The dataset also has parcel and owner names, which can contain a person's name.

**Decision:** The build keeps only records with type Residential (797 of 1,419). It cleans each name, drops phase, section and zoning tails, and drops a trailing town code. It skips placeholders and parcel or owner names, and merges records that share a name. The snapshot keeps only each record's bounding box (`bboxOnly`), not the shapes. The result is 781 neighbourhoods, each with a name, a bounding box and a centre point. The file is `neighborhoods.<hash>.json`, about 28 KB gzipped against a 40 KB budget, and it is listed in the manifest. In the app, neighbourhoods are a search group under place results (up to 3), labelled "Neighbourhood · Cary". Choosing one fits the map to its box, with zoom capped at 15, and says "Boundaries are approximate." There are no outlines, pins, cards, counts or filters. Category and town searches still win. If the file is missing, the app works as before, and it loads on first typing.

**Consequence:** Names come from the publisher and may not match local usage. Boxes are approximate. Whether outlines show on the map is still a team decision. The release check requires unique ids and names, boxes inside the study area and points inside their box.

**Applies to:** `pipeline/lib/neighborhoods.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/lib/validate.mjs`, `src/features/neighborhoods/neighborhoods.ts`, `src/features/search/SearchBox.tsx`, #144.

## 44. Team content sheet: curated places (#132)

**Context:** The team keeps curated places in a Google Sheet. This change imports only the curated places tab. The stories, featured place and events tabs come with #133 to #135.

**Decision:** The build downloads the tab as CSV from a "Publish to web" link. The link comes from the repository variable `CONTENT_SHEET_CURATED_CSV`, set by the lantrip team, and is never stored in the repo. Only `https://docs.google.com/spreadsheets/` links are used. With no link, the step is skipped and the release is unchanged. Any column other than the ten listed is dropped at download, so names or emails in extra columns never reach the repo. The columns are id, name, category, lat, lon, description (280 characters or fewer), website (https), address, publish and updated (YYYY-MM-DD). Only `yes` in publish publishes a row. Other values are drafts and never reach the repo. Valid rows become normal places with ids prefixed `team-`, town and county from the point, and source "Cary Explorer team". See [Team content sheet](../pipeline/README.md#team-content-sheet) for the full steps.

Rows are rejected and reported by row, column and reason. The cell text is never reported. Rejected rows are not published, and they never break the release. Rejections cover a bad or duplicate id, an id that clashes with an existing place, an empty name, an unknown category, a trail, creek or watershed (these need a line or outline, and a row is a point), lat or lon that is not a number or is outside the study area, an empty or long description, a non-https website, a bad date, and any text that looks like an email address or phone number. Problems print in the build log and go into the refresh report that the data-refresh PR quotes.

**Consequence:** The licence text is a placeholder: "Cary Explorer team content (licence wording to be agreed, #132)". The team still decides the licence wording and who can edit the sheet.

**Applies to:** `pipeline/lib/team-content.mjs`, `pipeline/lib/fetch-sheet.mjs`, `pipeline/scripts/build-catalog.mjs`, `.github/workflows/data-refresh.yml`, #132.

## 45. Featured place (#134)

**Context:** The team wants one place featured on the start panel on chosen dates, without a new app release. The team has not yet answered #145 question 6 (what to do when dates overlap and which clock to use).

**Decision:** Featured place: dates checked in the app, Eastern time, newest start wins on overlap (default until the team answers #145 question 6). The team keeps a featured tab in the same Google Sheet (columns place_id, start, end, note, publish). The link comes from the repository variable `CONTENT_SHEET_FEATURED_CSV` and is never stored in the repo. The build keeps rows that name a place in the catalog, have real dates with start on or before end and at most 92 days between them, and have a note of 140 characters or fewer with no email address or phone number. Other rows are skipped and reported by row, column and reason, never by cell text. Rows that ended before the build date are dropped without a warning. When at least one entry is left, the release gets a hashed `featured.<hash>.json` listed in the manifest; with none, nothing is published and the release is unchanged. The app picks the entry whose start and end days include today in Eastern time; if two overlap, the later start wins, and a tie goes to the higher sheet row. See [Featured tab](../pipeline/README.md#featured-tab).

**Consequence:** A new row shows after the next weekly data refresh is merged. Until the team answers #145 question 6, the overlap rule and the Eastern clock are defaults and may change.

**Applies to:** `pipeline/lib/featured.mjs`, `pipeline/lib/fetch-sheet.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/scripts/publish.mjs`, `pipeline/scripts/check-budgets.mjs`, `.github/workflows/data-refresh.yml`, #134.

## 46. Stories on the place card (#133)

**Context:** The team wants to show its own stories (videos, broadcasts, articles) about a place on that place's card, without a new app release. The word "coverage" already means core or nearby area in the catalog, so it is not used here.

**Decision:** The section is named "Stories". The team keeps a stories tab in the same Google Sheet (columns place_id, title, type, date, url, publish). The link comes from the repository variable `CONTENT_SHEET_STORIES_CSV` and is never stored in the repo. Stories are links only: no embeds, thumbnails, previews or other third-party loads; nothing is fetched from the linked site until someone taps. The build keeps rows that name a place in the catalog, have a title of 120 characters or fewer with no email address or phone number, a type of video, broadcast or article, a real date that is not after the build date (Eastern time), and an `https://` link with no username or password. Other rows are skipped and reported by row, column and reason, never by cell text. A repeated link for the same place is skipped. A place shows at most 10 stories, newest first. When at least one story is left, the release gets a hashed `stories.<hash>.json` listed in the manifest as `artifacts.stories`; with none, nothing is published and the release is unchanged. The app loads the stories file only when a place card first opens. See [Stories tab](../pipeline/README.md#stories-tab).

**Consequence:** A new row shows after the next weekly data refresh is merged. The stories file has a size budget of 32 KiB gzipped.

**Applies to:** `pipeline/lib/stories.mjs`, `pipeline/lib/fetch-sheet.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/scripts/publish.mjs`, `pipeline/scripts/check-budgets.mjs`, `.github/workflows/data-refresh.yml`, #133.

## 47. Events from the team sheet (#135)

**Context:** The team wants to show upcoming events at a place, in the app, without a new app release. Same approach as stories (decision 46) and the featured place (decision 45).

**Decision:** The team keeps an events tab in the same Google Sheet (columns place_id, title, date, start_time, end_time, url, publish; the two time columns are optional). The link comes from the repository variable `CONTENT_SHEET_EVENTS_CSV` and is never stored in the repo. Dates and times are Eastern (America/New_York), written as `YYYY-MM-DD` and 24-hour `HH:MM`. The build drops rows dated before the build date (counted, not reported as problems) and skips rows with an unknown place, a title over 120 characters or with an email address or phone number, a bad date or time, an end time with no start time or not after the start time, a date more than 366 days ahead, a repeat of the same place, date, start time and title, or a link that is not a plain `https://` link with no username or password. Events are links only: nothing is loaded from the linked site until someone taps. A place keeps its 20 soonest upcoming events. When at least one event is left, the release gets a hashed `events.<hash>.json` (`{ "events": [...] }`) listed in the manifest as `artifacts.events`; with none, nothing is published and the release is unchanged. The app hides an event once its end time has passed, or at the end of its day when it has no end time, so an event disappears without waiting for the next refresh. The app shows one list of upcoming events in the start panel, plus an "Events" section on the place card. The app loads the events file only when the start panel or a place card first mounts. See [Events tab](../pipeline/README.md#events-tab).

**Consequence:** A new row shows after the next weekly data refresh is merged. The events file has a size budget of 64 KiB gzipped.

**Applies to:** `pipeline/lib/events.mjs`, `pipeline/lib/fetch-sheet.mjs`, `pipeline/scripts/build-catalog.mjs`, `pipeline/scripts/publish.mjs`, `pipeline/scripts/check-budgets.mjs`, `.github/workflows/data-refresh.yml`, #135.

## 48. Welcome page

**Context:** The app opened straight into the map with a small panel, so a first-time visitor could not see at a glance what it covers.

**Decision:** The welcome page has its own address: `/` is the welcome page and `/map` is the map app. An old shared link that carries any app state on `/` (a place, search, map position, themes, layers, amenities, town, collection, view or credits param; see `shouldShowHome` in `src/lib/urlState.ts`) is forwarded to `/map` with the same query and hash, replacing the entry so Back does not bounce. `/map`, with or without a query, always shows the map. `/` with no app state shows the welcome page; unknown or invalid params such as `utm_source` do not count and are left in place. Any other path (for example `/foo`) is replaced by `/` and shows the welcome page; requests for files under `/data/`, `/assets/` and `/__local/` are not touched. The rules live in `resolveRoute` in `src/lib/route.ts`. The page offers search, "Open the map", "Browse the list", a card per theme, this week's featured place and events, the collections and a short "How it works". Leaving it (opening the map or list, a theme card, a search result, a featured place, event or collection) pushes one history entry at `/map?...` carrying what the action set. The "Home" button pushes `/`, clears the selected place, collection and events list, and drops the app params from the address. While on `/` the app writes no app params. Back and Forward re-read the route and the query. Every link the app shares ("Copy link") points at `/map?...`. It uses no new storage, no new requests and no outside fonts or images; everything on it comes from data the app already loads.

**Consequence:** A reload keeps you where you are: `/` shows the welcome page and `/map?...` the map. The production server must answer `/map` with `index.html`; the container's nginx already falls back to it for any unknown path, and the container smoke test checks `/map` and `/map?...`.

**Applies to:** `src/features/home/`, `src/lib/route.ts`, `src/lib/urlState.ts`, `src/store/useAppStore.ts`, `src/app/App.tsx`, `src/app/useUrlSync.ts`.

## 49. Team-run forms

**Context:** The team wants visitors to suggest missing places, and places and businesses to ask for a review or apply to sponsor, without the app collecting anything.

**Decision:** Three new Google Forms (Add a spot, Request a review, Apply to be a sponsor) join the existing feature form. The lantrip team runs all of them. Each is a link constant in `src/features/about/forms.ts` that ships empty, and the link is hidden until the constant holds a valid https Google Forms or `forms.gle` link; the welcome page's "Help build Cary Explorer" area is hidden entirely when none of its three links is set. Links open in a new tab. The app stores and sends no personal data: what people type goes to Google and the team. The team reviews Add a spot entries and adds approved ones to the curated-places tab (decision 44). Any future sponsored item in the app must carry a clear "Sponsored" label. See [forms.md](forms.md).

**Consequence:** Turning a form on is a one-line change. Only the two place forms (feature, review) can prefill the place name.

**Applies to:** `src/features/about/`, `src/features/places/PlaceCard.tsx`, `src/features/home/HomePage.tsx`, `docs/forms.md`.

## 50. Event this week on the map

**Context:** Visitors could only find out about team events by opening the events list or a place card, so nothing on the map showed where something was happening soon.

**Decision:** A place with at least one upcoming event from today through today + 6 (seven calendar days, New York time) gets a small magenta dot with a white ring on the top right of its map pin, and the map shows a one-line key, "Event this week", under the zoom buttons while at least one pin on the map has it. Seven days is "this week" for someone planning a visit; events further out are not marked, and an event that has already ended today is not marked either (the same rule that hides it from the events list). The colour is `#D6246E` (`EVENT_MARK_COLOR` in `src/features/map/pinStyles.ts`); no theme, category, "you are here" dot or dropped pin uses magenta, and it stands out on the basemap's greens, blues and greys. The dot is only a pointer: the details stay in text on the place card's Events section and in the events list, so meaning never depends on colour alone. The mark reads only the existing events tab (`artifacts.events`), through the same single lazy load the events list already uses: it starts after the first render, adds no request when the release has no events artifact, and any failure just means no marks. The events list also gets a "Show on map" button that closes the list and fits the map to the places with an event this week (or to every listed place when none is this week). Pin styles stay cached; the marked variant is one extra cached style per pin. Clusters carry no mark; zoom in to see it on a pin.

**Consequence:** Pin clicks and keyboard behaviour are unchanged.

**Applies to:** `src/features/events/`, `src/features/map/pinStyles.ts`, `src/features/map/MapKey.tsx`, `src/features/map/MapView.tsx`.

## 52. NC Highway Historical Markers as history places

**Context:** The NC Highway Historical Marker Program publishes a public map layer of every marker. The service states no licence, but the lantrip team has the program's permission to use it (confirmed 18 December 2026; the team holds the written record).

**Decision:** The source `nc-highway-markers` is on (`licenceStatus: "open"`, with the permission recorded in its `licence` text); the licence gate is unchanged. Wake County markers inside the study area become `history` places (id `nc-marker-<MarkerId>`) with a readable title, our own one-line description (marker number, year cast, location) and a link to the program's search page. The plaque text, sketch, requestor and notes fields are never requested, stored or shown; showing plaque text would need a new decision. Credit wording: "NC Department of Natural and Cultural Resources, Highway Historical Marker Program".

**Consequence:** The snapshot is committed under `pipeline/sources/nc-markers/` and refreshed monthly. Dropping the permission means setting the source back to `unclear` and `enabled: false`.

**Applies to:** `pipeline/sources.config.json`, `pipeline/lib/markers.mjs`, `pipeline/scripts/build-catalog.mjs`, `docs/sources.md`.

## 53. Town of Cary historic landmarks as history places

**Context:** The Town of Cary publishes a public layer of its 13 designated historic landmarks. The item states no licence, but the lantrip team has the Town's permission to use it (confirmed on 18 December 2026; the team holds the record).

**Decision:** The source `cary-landmarks` is on (`licenceStatus: "open"`, with the permission recorded in its `licence` text); the licence gate is unchanged. Landmarks inside the study area become `history` places (id `cary-landmark-<name slug>`), with our own one-line description (designation year, build date), the street address and a link to the Town's page for the landmark, or its historic preservation page when there is none. Photos, notes and SSN fields are never requested and no photos are copied. A landmark that already exists as a place from another source (within 50 m, and one name's significant words contain the other's) is not added twice. Wake County landmarks have no data layer yet: ask Wake GIS and Capital Area Preservation. The Wake County Historical Society is linked from the welcome page, not imported.

**Consequence:** The snapshot is committed under `pipeline/sources/cary-landmarks/` and refreshed monthly. Four landmarks (Cary Arts Center, Hillcrest Cemetery, Page-Walker Hotel, White Plains Cemetery) already exist as park or arts places and are skipped; their ids stay reserved in `pipeline/ids.json`. Dropping the permission means setting the source back to `unclear` and `enabled: false`.

**Applies to:** `pipeline/sources.config.json`, `pipeline/lib/landmarks.mjs`, `pipeline/scripts/build-catalog.mjs`, `src/features/home/HomePage.tsx`, `docs/sources.md`.

## 54. Small community server in Django

**Context:** The lantrip team asked for a small server so visitors can send in places, businesses and events, and the team can approve them (18 December 2026). Sign-in is prepared in Keycloak ([auth.md](auth.md)), which leaves the server language open.

**Decision:** Build the server in Python with Django and Django REST Framework, in `server/` in this repository. Django brings database migrations, form checks and an admin toolkit, which are most of what an approval flow needs. The database is PostgreSQL; SQLite is used only for local development. The server has no login of its own: it checks the Keycloak access token on every request and takes the `admin` role from it. The map stays a static site and must keep working when the server is down. This changes decision 13 (no database, accounts or server runtime).

**Still open with the lantrip team (#151):** who hosts and backs up the database, whether people must sign in to submit, how long contact details are kept, and whether these forms replace the Google Forms (decision 49).

**Consequence:** The repository now has two toolchains: Node for the app and Python for the server, each with its own CI job. The privacy statement (decision 22) must be updated before the server stores anything about people. Deployment stays with the lantrip team (#162).

**Applies to:** `server/`, `scripts/server-check.sh`, `.github/workflows/ci.yml`, #49, #151, #152.

## 55. Sign-in from the app

**Context:** People who review submissions must be known to the server, and people who send them may have to be (#151). Keycloak already has a public client for the app ([auth.md](auth.md)).

**Decision:** The app signs in with `oidc-client-ts` (authorization code with PKCE), loaded only when someone signs in, so the map stays as light as before. Sign-in is off unless the build sets `VITE_API_URL`, so nothing changes for visitors until the server is online. The sign-in is kept in session storage for one tab. The address from Keycloak is cleaned before anything else loads, so `code` and `state` never reach a shared link. Who is an admin comes from the server (`GET /api/me`), never from the app reading the token. The map works without an account.

**Consequence:** A new tab starts signed out; pressing "Sign in" there usually returns at once, because Keycloak remembers the person. The privacy text has a second version that shows only when sign-in is on (updates decision 22).

**Applies to:** `src/features/auth/`, `src/main.tsx`, `src/features/about/PrivacyNotice.tsx`, `vite.config.ts`, `Dockerfile`, #153.

## 56. Request inclusion form

**Context:** The lantrip team wants people and private businesses to be able to ask to be included before launch (18 December 2026, #155). The Google "Add a spot" form (decision 49) has the same purpose.

**Decision:** A form in the app sends a place or a private business to the community server, where it waits as pending until an admin approves it. Nothing appears on the map before that. The form exists only when sign-in is built in, and it then replaces the "Add a spot" link; the other Google Forms stay until the team decides (#151). It asks for an address or a point on a small map, warns when a similar name is already on the map, and never blocks sending because of that. Whether people must sign in first is a build setting, on by default.

**Consequence:** The form loads only when opened, so the map stays light. What someone typed is kept in session storage only while they go to sign in, and deleted when they return. Business categories are suggestions for the team until business layers exist (#143).

**Applies to:** `src/features/request/`, `src/features/about/privacyText.ts`, `server/submissions/`, #147, #151, #155.

## Spike outcomes

Each spike issue adds its outcome here when it closes.

- #1 Confirm scope and priorities with the author: pending, add when the issue closes.
- #2 Review Wander Wake County and define what we do differently: pending, add when the issue closes.
- #3 Choose a production basemap and hosting: pending, add when the issue closes.
- #4 Define geographic scope rules: done. Core = Wake ∪ full Cary limits; 5 mi buffer (cap 10 mi) in EPSG:32119; crossing features kept up to 5 km past the buffer; town filters default to the full limit with coverage labels. See [scope.md](scope.md).
- #5 Check eBird API terms, limits and place matching: done, with open owner questions (API key holder, non-commercial use, public snapshot). Prototype snapshot is minimal (id, name, location, link). See [ebird.md](ebird.md).
- #6 Snapshot and inspect the first data sources: done. Cary parks and greenways are CC0 and snapshotted; parcels must be dissolved into parks; Wake has an entrances layer; Chatham data stays out of git until its terms are confirmed. See [sources.md](sources.md).
