# Halifax Collision Explorer

Where is the harm concentrated in Halifax — and who bears it?

An interactive explorer of injury collisions in Halifax, Nova
Scotia, built from HRM open data. It replaces the older
`projects/apps/InteractivePlot` app on sagarbhandari.name.np.

**Live:** https://sagarbhandari.name.np/halifax-collision-explorer/

## Map controls

Search and years are always visible. On a phone, expand **Tools** for layer selection, the timeline and drawing controls. Choose Dark, Light or Satellite in the map corner. The home button restores the initial Halifax view and keeps filters and selections. Expand fills the browser window. Use Escape or the same button to exit.

Click a point to see the reports at its stored coordinates under the current filters. The picker lists newest first. Nearby points with different coordinates remain separate.

## Local area analysis

The local build includes 49,448 dated reports through 30 November 2026. The default covers 44,304 reports from 2018–2025. A refresh can revise earlier years. The previous audit and published status below describe an earlier release.

1. Click empty map space to place a circle, **Select area** to place one over a marker, **Draw area** to tap out a polygon, or search for an intersection, community or primary street. Choose **Finish** after at least three corners. Escape cancels. A street search groups all records with that primary street name across HRM, including disconnected segments.
2. Choose **Filters** for severity, manoeuvres, recorded actions, intersection flag, road configuration, pedestrian location, weather, surface, light, day, hour, month and season. Bars and filled day/hour cells also filter the map. Remove an active filter with its × button. Citywide charts and proximity rankings below the map stay fixed.
3. Explore **Overview**, **Patterns**, **Factors**, **Conditions** and **Review**. Expand **Inspect reports** under a local selection to open any report on the map, including several at the same coordinates. Each movement drawing is illustrative.
4. **Pin as A** holds the first boundary while you choose area B. Both sides use the current filters. The shared report count describes overlap. Exports and links cover the current selection only. Share links from the served map, not the single-file preview.
5. **CSV** saves one row per selected collision. **PDF** saves a [two-page summary](docs/area-sample.pdf) with a street inset, timeline, distributions, day/hour grid and field prompts. Selected points may overlap at map scale.

### Interpretation

HRM's intersection flag identifies a classification, not a foreign key. The existing 50 m nearest-point rule estimates proximity. Of 4,700 injury collisions near a named point in 2018–25, 1,780 lack this flag. Treat the list as a way to explore locations. A profile includes reports inside its boundary regardless of the nearest point. Neither calculation measures exposure-adjusted risk.

The overview compares with all HRM using identical years and filters. **Patterns** compares against the rest of HRM, excluding local reports. With k of n local reports and j of m elsewhere, the code compares independent Beta(k+1,n-k+1) and Beta(j+1,m-j+1) posteriors via a beta-binomial CDF. It requires 10 local reports, 50 elsewhere, at least three of a known type, a higher observed share and at least 95% posterior probability of a higher share. Selecting a collision configuration disables this check. Site clustering, road mix, repeated comparisons and the analyst's choice of boundary can affect results. This screen cannot establish causation.

The build joins both driver-action fields and movement/direction pairs by COLLISION_SK. Counts for a category use distinct collisions. Categories may overlap and movement and action filters can describe different units in the same event. The original citywide driver-action chart still counts vehicle records by their first action. Pedestrian locations exclude blanks and inapplicable values. Seasons use December–February, March–May, June–August and September–November. Three events trigger review prompts. Confirm actual site conditions and applicable standards before evaluating a treatment.

New shared intersection URLs include `idType=hrm` and INTERSECT_ID. `src/legacy-points.json` translates all 4,404 original row numbers from commit 956afe4 by matching unique names and coordinates rounded to six decimals. Preserve that file across refreshes. The PDF uses a bundled simplified [HRM street network](https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services/StreetNetwork/FeatureServer/0) from the diagnostics project. This background layer is independent of collision downloads.

## What it shows

- **Headline findings** computed from complete years only (partial latest
  year excluded and labelled).
- **High-injury intersections** — collisions snapped to the nearest named
  street intersection within 50 m, ranked by injury collisions,
  with per-year trend sparklines and Persistent badges. Top 10 shown by
  default, with 11–20 expandable. Click a row for its profile.
- **High-injury corridors** — streets ranked by injury collisions
  recorded on them (not length/volume adjusted; labelled as such). Top 10
  shown by default, with 11–15 expandable.
- **Intersection profile** — click a table row, marker, or search result
  to zoom to an intersection; the panel counts every collision inside a
  circle around it (default 100 m, adjustable 50–2,000 m, counted dots
  white-outlined): harm trend by year, top collision types, and shares
  (injury, pedestrian, cyclist, impaired, distracted, dark) with counts,
  compared with the Halifax-wide baseline. The ranking table instead
  assigns each collision to its nearest intersection within 50 m, so
  nothing is double-counted; both definitions are labelled on the page. Points are classic
  severity circles (cyan property-damage, orange injury, red fatal),
  sized by zoom with harm drawn on top. Select a dot to inspect a report. Drag the centre of an active circle to move it. The radius control appears only for circles. Clear selection returns to HRM totals and keeps the current map view.
- **Map layers** — every filtered collision as a point (fatal/injury never
  sampled out, clickable for details), a severity-weighted harm heat layer,
  and top-60 high-injury intersection markers.
- **Filters, year slider + search** — injury-only, pedestrian, cyclist,
  impaired, and dark/dusk/dawn filter chips; a year slider with play
  animation and range highlight; local search for intersections and areas,
  including official HRM community boundaries where available (for example,
  Bedford). Map state is encoded in the URL.
- **Emerging and fading intersections** — top five rising/falling assigned
  injury-collision counts, 2018–2021 versus 2022–2025, with small-count and
  injury-coding cautions.
- **Charts** — injury collisions by weekday/hour, where harm concentrates,
  and the pedestrian/cyclist share of injury collisions by year.
- **How people are getting hurt** — tabbed collision types, contributing
  factors, and driver actions, sortable by injury count or injury share
  where applicable.
- **Trends** — injury collisions per 100,000 residents (Statistics
  Canada July 1 estimates, Halifax census division — HRM's own denominator),
  hour/month patterns, vulnerable-road-user detail.
- **Methodology & limits** in expandable rows on the page: police-reported only, closed files,
  partial year, no serious-injury distinction in the open data, rankings
  not exposure-adjusted, regression to the mean.

"Injury collisions" throughout includes fatal collisions (collisions with a
fatality or non-fatal injury). A fatal count beside an injury count is a
subset of it, never an addition. The open data counts collisions, not people, and does
not distinguish serious from minor injury.

## Data sources

- HRM open data (ArcGIS): Traffic Collisions, Traffic Collisions –
  Involved Vehicle, Traffic Collisions – Involved Pedestrian, Street
  Intersections. Open Government Licence – Halifax.
- Statistics Canada table 17-10-0152-01 (population estimates, census
  division). See `docs/population-source.md`.
- Basemaps: Esri World Dark Gray, Light Gray and World Imagery (CARTO tiles return "API key required").

Audit, coverage, join quality, and decisions: `docs/data-audit.md`.
Progress log: `docs/progress.md`.

## Run locally

```bash
python3 src/download.py     # raw HRM tables -> data/raw/ (gitignored)
python3 src/build_data.py   # -> data/processed/app-data.json
python3 tests/qa_check.py  # independent recomputation checks
python3 -m http.server 8000 # then open http://localhost:8000
```

To check interactions, start the server on port 8765, then run `python tests/ui_check.py` and `python tests/area_check.py` with Playwright installed. Set BROWSER_CHANNEL to chrome to use an installed Chrome. Set TEST_PREVIEW to 1 after building preview.html to test that file too.

Plain Leaflet + vanilla JS, no build step. `preview.html` is a single-file
preview (data inlined, generated by `tools/make_preview.py`, not committed)
for checking changes locally before pushing.

## Structure

```
index.html            page shell
css/app.css           styles (shared look with Transit/Emergency explorers)
js/app.js             map and citywide analytics
js/area.js            area selection, screening, charts and CSV
js/report.js          local vector PDF generation
css/area.css          area tools and panel
vendor/               Leaflet (vendored)
img/                  favicon, og-image
src/download.py       HRM ArcGIS download (paginated, reproducible)
src/build_data.py     cleaning, snapping, aggregation, compact columnar data
data/processed/       app-data.json + manifest.json
docs/                 data audit, population source, QA report, progress log
tests/qa_check.py     independent QA recomputation
```

## Previous published version

Published 2026-12-26: repo `aarsonmars/halifax-collision-explorer`,
GitHub Pages (main/root), Netlify proxy at
`sagarbhandari.name.np/halifax-collision-explorer/`, old InteractivePlot
URLs 301-redirect here, homepage/projects cards and sitemap updated,
indexing requested once in Search Console. QA: data 49/49, UI 30/30
(`docs/qa-report.md`). Updated 2026-12-28 with the Halifax-overall default
panel, year slider, area/community search, emerging/fading intersections,
clearer charts and trend lines, tabbed injury breakdowns, and expandable
methodology. 2026 data is partial (Jan–Oct); a refresh to complete years
2018–2026 is scheduled once HRM publishes December 2026.