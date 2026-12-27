# Halifax Collision Explorer rebuild — progress log

Local build only in `~/workspace/projects/halifax-collision-explorer/`. Nothing is pushed or published until Sagar previews and approves.

## 2026-12-26 19:29 AST — Started
- Sagar approved doing all three: data audit, quick fixes, full high-injury-network rebuild.
- Created project folder matching Transit/Emergency explorers (index/css/js/src/data/docs/tests/vendor/img). Copied vendored Leaflet + S favicon from those projects.

## 2026-12-26 19:30 AST — Data sources found (HRM ArcGIS open data, org 11XBiaBYA9Ep0yNJ)
- `Traffic_Collisions`: 48,638 point records, Aug 2016–present. Rich fields the old app didn't use: road location 1/2, collision configuration, intersection-related flag, distracted/aggressive/young-driver flags, road surface/condition, school-related.
- `Traffic_Collisions_Involved_Vehicle`: 132,118 vehicle units (driver action/distraction/manoeuvre, join key COLLISION_SK).
- `Traffic_Collisions_Involved_Pedestrian`: 70,940 rows (needs inspection — more rows than collisions).
- `Street_Intersections`: 10,255 named intersections for high-injury snapping.
- No "serious injury" field in the main table — only non-fatal injury / fatal injury flags. Severity labelling must reflect that.

## 2026-12-26 19:30 AST — Population source decided (docs/population-source.md)
- Use Statistics Canada July 1 estimates, Halifax census division (table 17-10-0152-01), 2018–2025: 429,041 → 517,115. This matches the denominator HRM itself uses in its Road Safety Annual Report, so our per-100k rates will match HRM's KPI method.
- Halifax CMA rejected (~5% larger than HRM; would understate rates). No official 2026 estimate yet (expected Jan 2027) — 2026 will show counts without a rate, or a labelled provisional rate.

## 2026-12-26 19:31 AST — Downloading raw data
- `src/download.py` written (paginated ArcGIS REST, reproducible); raw files go to `data/raw/` (gitignored). Download in progress.

## 2026-12-26 19:34 AST — Collision table downloaded and first audit numbers
- 48,638 collisions, 2018-01-01 to 2026-10-31 (2026 = Jan–Oct partial; monthly updates with lag). Complete years 2018–2025: 44,302 collisions.
- Fatal+injury collisions 2018–2025: 7,182 (109 fatal). 49.5% intersection-related — matches HRM's "half at intersections".
- Vulnerable users: pedestrian/cyclist collisions are 4.3% of collisions but 19.6% of fatal+injury collisions; 74% of them cause injury/fatality vs 16% overall. Strong headline candidate.
- Data quirks found: 39 records missing datetime; 110 with zero lat/lon fields but valid map geometry (recoverable); COLLISION_SK is the unique key (case file number is not); injury counts jump in 2022/2024 — trend will be shown with rolling averages and a coding-change caution, not as a clean story.
- Decision: replace the old unexplained Severity Index with fatal+injury counts/shares and per-100k rates (population series above). Labels will say "collisions with injury/fatality", not "injuries/fatalities", unless the person table supports people counts.
- Still downloading: involved-vehicle (132k), involved-pedestrian (71k), street intersections (10k).

## 2026-12-26 19:36 AST — Downloads complete; audit findings
- All four tables downloaded (collisions 48,638; involved vehicle 132,118; involved pedestrian 70,940; street intersections 10,255).
- Vehicle table joins to the collision table at 68.5% (it covers a wider period than the 2018+ main table); complete-year units 82,347 (1.86 vehicles/collision). Driver-action fields are usable: failing to yield, following too close, improper turning, too fast for conditions lead in harm collisions.
- Pedestrian table is one row per collision, mostly "Not applicable"; the pedestrian-collision subset gives location (marked crosswalk etc.).
- No serious-injury or person-count field exists in the open data — labels corrected to "collisions with injury/fatality" and harm = fatal + injury collisions.

## 2026-12-26 19:40 AST — Processed data built; headline findings chosen
- `src/build_data.py` produces 2.86 MB app-data.json (old app: 7.39 MB), columnar/quantized, 48,599 cleaned records, 2018–2025 complete + 2026 partial (to Oct 31).
- Headlines (2018–2025): 7,182 fatal + injury collisions (109 fatal) of 44,302; 50% intersection-related; pedestrian/cyclist 4.3% of collisions but 20% of harm, 74% of their collisions injure/kill vs 16% overall; 29% of harm in dark/dusk/dawn.
- High-injury intersections: snapped within 50 m (65% of harm matched; 30 m→56% of all collisions, 75 m→77%). #1 Armdale Rotary / Chebucto / Quinpool (42 harm, 487 total); top 20 = 336 harm (4.7% of all harm). Corridors: Highway 102 (237 harm), Highway 7 (197), Bedford Hwy (179) — counts, not risk.
- Independent QA recomputation (`tests/qa_check.py`): 44/44 passed (totals, rates, headlines, snapping recount, top-20, corridors, filters, joins).
- Page built: hero + findings, map (points / harm heat / high-injury intersections), circle vs HRM baseline panel, filters, local search, shareable URL, top-20 table with sparklines, corridors, collision types + factors + driver actions, per-100k trends, vulnerable users, methodology/attribution. Esri dark gray basemap (tile URLs verified 200).

## 2026-12-26 19:45 AST — Build complete, QA passed, ready for preview
- Page finished: findings, map layers (points/harm heat/high-injury intersections), circle vs baseline, filters/search/shareable URL, top-20 intersections, corridors, collision types + factors + driver actions, per-100k trends, vulnerable users, methodology + HRM licence/basemap attribution. Old defects fixed: fresh data to Oct 2026, correct labels, no Severity Index, fatal/injury never sampled out, legend, clickable points, severity-weighted heat, baseline comparison, search, og tags/image, phone layout.
- QA: data recomputation 44/44, UI checks 16/16 (search, filters, layers, partial-year toggle, URL reload, phone overflow, console errors). Basemap tiles verified (Esri service 200; screenshot with real tiles in docs/screenshots/desktop-map-basemap.png; test browser itself has no direct internet, same as Transit/Emergency QA).
- Heat layer tuned down twice after screenshot inspection (was blown out white).
- Single-file preview.html (3.06 MB) verified loading standalone; og-image.jpg made from a real map screenshot.
- Publish checklist + CV/LinkedIn draft text ready in docs/publish-checklist.md. Nothing pushed/published; waiting for Sagar's preview approval.
- 26 Dec 2026 evening (local, not pushed): findings tiles moved below map; circle replaced by intersection profile panel (default #1 Armdale, table/marker/search/map-click selection, rank, trend bars, top collision types, counts beside shares vs HRM baseline, small-numbers warning <30, 50 m snap dashed circle; URL state ?inter=<id>); data build now ships snapped intersection id per collision so profile matches ranking (app-data 3.2 MB); points redesigned minimalist (faint slate PDO, amber injury, red fatal, diamond = pedestrian/cyclist, zoom-adaptive sizes/alpha). QA: data 49/49, UI 26/26. 2026 stays partial (HRM data to 31 Oct 2026); refresh scheduled 8 Feb 2027.
- Hybrid profile: ranking stays nearest-intersection assignment within 50 m; profile panel counts every collision inside a circle around the selected intersection (default 100 m, slider 50-300 m, counted dots white-outlined and others dimmed when zoomed in, both definitions labelled). Armdale profile 641 total / 57 harm within 100 m vs 487/42 assigned. Points: 3D teal classic, smaller dots. QA UI 27/27, data 49/49. Still local, push pending.
- Tap modes + slider above map + circle fades in Collision mode; QA UI 29/29. Pushed live 26 Dec 2026 evening (commits bc61490 code, 2edac14 data), verified on domain. README/QA docs updated to published status.
