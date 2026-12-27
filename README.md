# Halifax Collision Explorer

Where is the harm concentrated in Halifax — and who bears it?

An interactive explorer of fatal and injury collisions in Halifax, Nova
Scotia, built from HRM open data. It replaces the older
`projects/apps/InteractivePlot` app on sagarbhandari.name.np.

**Live (after publish):** https://sagarbhandari.name.np/halifax-collision-explorer/

## What it shows

- **Headline findings** computed from complete years only (partial latest
  year excluded and labelled).
- **High-injury intersections** — collisions snapped to the nearest named
  street intersection within 50 m, ranked by fatal + injury collisions,
  with per-year trend sparklines. Click a row for its profile.
- **High-injury corridors** — streets ranked by fatal + injury collisions
  recorded on them (not length/volume adjusted; labelled as such).
- **Intersection profile** — click a table row, marker, or search result
  to zoom to an intersection; the panel counts every collision inside a
  circle around it (default 100 m, adjustable 50–300 m, counted dots
  white-outlined): harm trend by year, top collision types, and shares
  (injury, pedestrian, cyclist, impaired, distracted, dark) with counts,
  compared with the Halifax-wide baseline. The ranking table instead
  assigns each collision to its nearest intersection within 50 m, so
  nothing is double-counted; both definitions are labelled on the page. Points are classic
  severity circles (cyan property-damage, orange injury, red fatal),
  sized by zoom with harm drawn on top.
- **Map layers** — every filtered collision as a point (fatal/injury never
  sampled out, clickable for details), a severity-weighted harm heat layer,
  and top-60 high-injury intersection markers.
- **Filters + search + shareable URLs** — severity, pedestrian, cyclist,
  impaired, dark/dusk/dawn, year range; local intersection search (no
  external geocoder); state encoded in the URL.
- **Collision types & contributing factors**, including driver actions from
  the Involved Vehicle table.
- **Trends** — fatal + injury collisions per 100,000 residents (Statistics
  Canada July 1 estimates, Halifax census division — HRM's own denominator),
  hour/month patterns, vulnerable-road-user detail.
- **Methodology & limits** on the page: police-reported only, closed files,
  partial year, no serious-injury distinction in the open data, rankings
  not exposure-adjusted, regression to the mean.

"Harm" throughout = fatal + injury collisions (collisions with a fatality
or non-fatal injury). The open data counts collisions, not people, and does
not distinguish serious from minor injury.

## Data sources

- HRM open data (ArcGIS): Traffic Collisions, Traffic Collisions –
  Involved Vehicle, Traffic Collisions – Involved Pedestrian, Street
  Intersections. Open Government Licence – Halifax.
- Statistics Canada table 17-10-0152-01 (population estimates, census
  division). See `docs/population-source.md`.
- Basemap: Esri World Dark Gray (CARTO tiles return "API key required").

Audit, coverage, join quality, and decisions: `docs/data-audit.md`.
Progress log: `docs/progress.md`.

## Run locally

```bash
python3 src/download.py     # raw HRM tables -> data/raw/ (gitignored)
python3 src/build_data.py   # -> data/processed/app-data.json
python3 tests/qa_check.py  # independent recomputation checks
python3 -m http.server 8000 # then open http://localhost:8000
```

Plain Leaflet + vanilla JS, no build step. `preview.html` is a single-file
preview (data inlined) for quick sharing before publish.

## Structure

```
index.html            page shell
css/app.css           styles (shared look with Transit/Emergency explorers)
js/app.js             app logic
vendor/               Leaflet (vendored)
img/                  favicon, og-image
src/download.py       HRM ArcGIS download (paginated, reproducible)
src/build_data.py     cleaning, snapping, aggregation, compact columnar data
data/processed/       app-data.json + manifest.json
docs/                 data audit, population source, QA report, progress log
tests/qa_check.py     independent QA recomputation
```

## Publish checklist (after Sagar approves the preview)

1. Create repo `aarsonmars/halifax-collision-explorer`, push this folder
   (raw data stays out via `.gitignore`), enable GitHub Pages (main/root).
2. Add Netlify proxy so it serves at
   `sagarbhandari.name.np/halifax-collision-explorer/`, matching the
   Intersection/Transit/Emergency explorers.
3. Redirect the old `/projects/apps/interactiveplot/` (and capital
   `InteractivePlot`) URL to the new one; update sitemap; request indexing
   in Search Console (once).
4. Update homepage tile + projects-page card (new screenshot, link).
5. Update CV Projects entry and LinkedIn project (draft text in
   `docs/publish-checklist.md`); keep the old app files until the redirect
   is verified live, then remove.
