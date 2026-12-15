# OpenStreetMap licence review (#142)

Checked on 2026-12-15. This is research for the team, not legal advice. Nothing from OpenStreetMap ships until the team confirms a decision.

## Summary

- Using OpenStreetMap (OSM) places is feasible, but only if they live in their own file and layer, are never merged into non-OSM place records, and are credited visibly.
- The real risk is mixing. If OSM places and our own places of the same type (for example restaurants) are combined, our own data of that type may also have to be offered under the ODbL.
- A county-wide pull of a few hundred points is not "insubstantial", so assume share-alike applies to the OSM file.
- The basemap already credits OpenStreetMap on the map. A places layer needs its own credit and a credits page entry.

## What the licence asks

- **Attribution:** credit "OpenStreetMap", say the data is under the ODbL, and link to openstreetmap.org/copyright. "© OpenStreetMap contributors" is fine.
  - On a map or app, the credit must be visible without clicking, near the map. It may fade, but must stay reachable.
  - For a data download, put the credit, licence name and link in a readme next to the file.
  - A credits page helps, but does not replace the on-map credit.
- **Share-alike:** if we publicly use an adapted OSM database, we must offer that adapted database under the ODbL.
- **Produced work:** a rendered map meant to be viewed, not mined for data, may carry our own licence. It still needs the credit.
- **Collective or derivative:** independent datasets form a collective database, and share-alike covers only the OSM part. Independent means that, in one area, each feature type is wholly OSM or wholly non-OSM, and nothing refers across. Merging OSM into our own list and removing duplicates is the guidance's own example of a possible derivative.
- **Horizontal layers:** share-alike is judged per feature type. An unrelated layer (trails, flood zones) over an OSM base needs no sharing. If OSM and our data cover the same type, our data may need sharing even in a separate layer.
- **Substantial extract:** under about 100 features, one-off, is generally insubstantial. An "all restaurants in the county" pull is systematic, and repeat extracts count together.
- **Geocoding:** single geocoded results can sit beside other data. This does not cover bulk place imports.

## Options

1. **No.** No OSM data. No licence risk, but #143 and #141 must use other sources or wait.
2. **Yes, with conditions.** Separate `osm-*.json` files under the ODbL. Everything else stays CC0 or CC BY.
3. **Yes, merge freely.** Not recommended. It could pull our own data under the ODbL and breaks our CC0 and CC BY promise.

## Proposed decision for the team to confirm

Option 2, with these conditions:

1. Publish OSM places only as separate files (`osm-places.json`, `osm-cameras.json`), each with a licence header or readme.
2. Offer those files under the ODbL. Keep the rest of the release CC0 or CC BY, and say so in the release notes and credits page.
3. Never copy OSM fields into non-OSM records, or the reverse. Avoid cross-references by id.
4. Where a non-OSM record exists, keep it and hide the OSM one. Do not enrich or correct our data from OSM.
5. Avoid a feature type that is half OSM and half non-OSM in the same area. For restaurants (#143), use OSM only, or exclude OSM where we have our own. If we do both, treat our restaurant data as possibly needing the ODbL.
6. Show the credit on the map without interaction, plus a credits page entry.
7. Take bulk data from a downloaded extract (for example Geofabrik), record the extract date, and keep the processing script open. Do not call live Overpass from the app.
8. Ask a lawyer about #141 and #143 before shipping if types are mixed.

**Overpass and Nominatim:** the public Overpass and Nominatim services are for light use only. Use them for a few manual exploration queries, and get bulk data from a downloaded extract.

## Sources

- https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
- https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline
- https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline
- https://osmfoundation.org/wiki/Licence/Community_Guidelines/Horizontal_Map_Layers_-_Guideline
- https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline
- https://osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline
- https://www.openstreetmap.org/copyright
- https://opendatacommons.org/licenses/odbl/summary/
- https://wiki.openstreetmap.org/wiki/Overpass_API
