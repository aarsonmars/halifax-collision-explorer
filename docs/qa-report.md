# QA report — Halifax Collision Explorer

Date: 2026-12-26 (updated after the evening profile/tap-mode revision).
Published live at sagarbhandari.name.np/halifax-collision-explorer/.

## Data QA (`tests/qa_check.py`) — 49/49 passed

Independent recomputation from raw HRM downloads (separate code paths from
`src/build_data.py`):

- Totals: 48,599 cleaned records; 44,302 collisions in complete years
  2018–2025; 7,182 fatal + injury; 109 fatal. Columnar arrays match.
- Per-year totals, harm, and per-100k rates recomputed for 2018–2025;
  partial year 2026 has no rate.
- Headline shares recomputed: vulnerable-user share of collisions/harm,
  intersection-related harm share, dark/dusk/dawn harm share.
- Intersection snapping fully recounted with an independently coded grid:
  snapped harm share, top-20 harm sum (336), ranks 1/2/3/10/20 counts,
  sort order, sparkline sums.
- Top corridor harm recount; filter counts as the page computes them
  (all years, pedestrian, fatal, impaired+dark); coordinate bounds
  (eastern HRM to lon −62.2 is legitimate).
- Vehicle/pedestrian join counts match (90,455 / 48,653).
- Snapped-intersection ids shipped per collision; profile #1 (Armdale)
  assigned total/harm match the ranking table (487 / 42); snapped count
  matches the 50 m sensitivity count.

## UI QA (`tests/ui_check.py`) — 29/29 passed

Headless Chromium against a local server:

- Findings (4 cards, below the map), coverage card, filter count
  (44,302 shown), top-20 table rows, intersection profile panel render
  (Armdale default, 100 m circle: 641 total / 57 harm), radius slider,
  Tap map toggle (Intersection/Collision modes), small-numbers warning.
- Layer switching (points / harm heat / high-injury intersections with
  markers), pedestrian filter count (1,337), partial-year inclusion
  (48,599), local search ("armdale" → selects intersection, URL updated),
  URL-state reload, map click, phone viewport (390px, no horizontal
  overflow), no console/page errors.
- Basemap: the headless test browser has no direct internet (tile requests
  fail with ERR_TUNNEL_CONNECTION_FAILED — same limitation as the Transit/
  Emergency QA). The Esri dark-gray tile service itself was verified
  separately (HTTP 200, image/jpeg + image/png for base/reference), and
  `tools/make_og_image.py` screenshots the map with real pre-downloaded
  tiles served locally, confirming tiles + points + circle render together.
  CARTO tiles are not used.
- `preview.html` (single file, ~3.4 MB) loads standalone via file:// with
  findings and counts correct, no page errors. Basemap tiles still need
  internet in the preview.

## Screenshots (`docs/screenshots/`)

- `desktop-top.png` — hero, controls, points map, profile panel, findings
  (basemap absent in test browser, see above).
- `desktop-map-basemap.png` — map with real Esri basemap tiles.
- `desktop-intersections.png` — top-20 table with sparklines.
- `desktop-heat.png`, `desktop-intersections-layer.png` — layer views.
- `phone-top.png`, `phone-map.png` — phone layout.
- `img/og-image.jpg` — 1200×630 crop of the real map screenshot.

## Known limitations (stated on the page)

- Police-reported, closed files only; recent months incomplete; 2026
  partial (Jan–Oct) excluded from headlines/rankings/trend rates.
- No serious-injury distinction or person counts in HRM open data; harm =
  fatal + injury collisions. Rates are fatal + all injury per 100k, not
  HRM's fatal + serious KPI.
- Injury coding jumps in 2022/2024 — trend caution shown on the page.
- Intersection/corridor rankings not exposure-adjusted; regression to the  mean applies. Profile-circle counts not volume/population adjusted;
  nearby circles overlap (ranking table assigns each collision once).
- Vehicle table joins at 68.5% (wider period than main table); driver-action
  denominators are vehicle units, labelled.
