# Data audit — Halifax Collision Explorer rebuild

Date: 2026-12-26. Sources are HRM open data on ArcGIS
(`services2.arcgis.com/11XBiaBYA9Ep0yNJ`), downloaded with `src/download.py`
(paginated REST queries, raw files in `data/raw/`, gitignored).

## Tables found

| Table | Records | Notes |
|---|---:|---|
| Traffic Collisions | 48,638 | Point layer, Aug 2016–present per description; actual records 2018-01-01 to 2026-10-31 |
| Traffic Collisions – Involved Vehicle | 132,118 | Vehicle units, join key `COLLISION_SK` |
| Traffic Collisions – Involved Pedestrian | 70,940 | Join key `COLLISION_SK`; see below |
| Street Intersections | 10,255 | Named junctions, e.g. "MYRA RD - FERNLEAF LANE" |
| Road Safety Countermeasures Tracking | 54 | Aggregate counts only; not used |

## Main collision table

Fields used: `ACCIDENT_DATETIME`, lat/lon (+ geometry), `ROAD_LOCATION_1/2`,
`ROAD_CONFIGURATION`, `COLLISION_CONFIGURATION`, `NON_FATAL_INJURY`,
`FATAL_INJURY`, `PEDESTRIAN_COLLISIONS`, `BICYCLE_COLLISIONS`,
`IMPAIRED_DRIVING`, `DISTRACTED_DRIVING`, `AGRESSIVE_DRIVING` (sic),
`YOUNG_DEMOGRAPHIC`, `INTERSECTION_RELATED`, `LIGHT_CONDITION`,
`WEATHER_CONDITION`, `ROAD_SURFACE`, `SCHOOL_PURPOSE_RELATED`.

Coverage and quality (verified by direct inspection):

- 48,638 records; 2018-01-01 to 2026-10-31. Complete years 2018–2025
  (44,302 collisions); 2026 is Jan–Oct partial. HRM's Road Safety Dashboard
  updates monthly with a one-month lag, so the tail is always incomplete.
- Datetime epoch values are local wall-clock stored as UTC (hour distribution
  peaks 15:00–17:00 when read directly). Components are read as local time.
- 39 records missing datetime (excluded). 110 records have zero lat/lon
  fields but valid Web-Mercator geometry (coordinates recovered; geometry
  matches the lat/lon fields to <2×10⁻⁵° where both exist).
- `COLLISION_SK` is unique; `CASE_FILE_NUMBER` is not (reused). No duplicate
  collision keys.
- Severity: only `NON_FATAL_INJURY` / `FATAL_INJURY` yes/no flags. **No
  serious-injury distinction and no person counts** in the open table, so
  the app says "collisions with injury/fatality", never "injuries/fatalities",
  and "harm" = fatal + injury collisions. HRM's Strategy KPI (fatal +
  *serious* injury per 100k) uses validated severity not published here.
- Injury counts jump in 2022 (1,089 non-fatal vs 736 in 2021) and 2024
  (1,170) without matching total-collision jumps — likely coding/reporting
  changes (validated severity began 2022 per HRM reporting). Trends are
  shown with this caution; do not read single-year moves as pure safety change.
- Missingness: collision configuration missing ~4.6% (2018–2025), weather
  ~3.2%, light ~1.4%. Shown as "Unknown", never silently dropped from totals.
- 2018–2025: 7,182 fatal + injury collisions (109 with a fatality);
  49.5% intersection-related (matches HRM's "half at intersections");
  pedestrian/cyclist collisions 4.3% of collisions but 19.6% of harm;
  74% of pedestrian/cyclist collisions cause injury/death vs 16% overall.

## Population denominator

Statistics Canada July 1 estimates, Halifax **census division**
(table 17-10-0152-01, 14 Jan 2026 vintage): 2018 429,041 → 2025 517,115.
This is the denominator HRM itself uses in its Road Safety Annual Report.
Halifax CMA rejected (~5% larger than HRM; would understate rates). No
official 2026 estimate exists yet (expected Jan 2027), so 2026 shows counts
without a rate. Full reasoning: `docs/population-source.md`.

## Decisions

- Replace the old Severity Index (PDO×1 + Injury×3 + Fatal×12, unsourced and
  not comparable across areas) with fatal + injury counts, shares, and
  per-100k rates. Heat layer keeps a disclosed visualization weight only.
- Headlines/rankings use complete years only; the partial year is selectable
  in the map but labelled and excluded from trend math.
- Intersections: nearest named intersection within 50 m (sensitivity at
  30/50/75 m computed in the build manifest). Nearest only — no double
  counting. Rankings have no traffic-volume denominator and are subject to
  regression to the mean; the page says so.
- Corridors: group by recorded street name (civic number stripped). Counts
  are not length- or volume-adjusted; labelled as where harm happens, not
  risk per trip.

## Context sources

- HRM Road Safety Strategy 2024: Vision Zero by 2038; goal is a downward
  trend in fatal + serious injury rate per 100,000 residents; half of fatal
  and injury collisions at intersections, ~70% for vulnerable road users;
  top-10 fatal + injury intersections (2018–2022) given action plans.
- HRM Road Safety Dashboard: monthly updates, one-month lag, closed police
  files (Halifax Regional Police / RCMP), private-property collisions excluded.

## Involved Vehicle table

132,118 vehicle units; 90,455 join to the main table (68.5%) — the table
covers a wider period than the main table's 2018+ records. Complete years
2018–2025: 82,347 units (1.86 per collision), 12,618 units in fatal +
injury collisions. `DRIVER_ACTION_1` is meaningful after excluding
None/Unknown/Not applicable: failing to yield right-of-way (927 harm units),
following too close (571), improper turning (477), driving too fast for
conditions (371). Denominators on the page are vehicle units, stated
explicitly. `DRIVER_DISTRACTION` is mostly None/Unknown; "Inattentive"
1,091 harm units.

## Involved Pedestrian table

70,940 rows, 48,653 join (68.6%). It is effectively one row per collision,
mostly "Not applicable". The useful subset is the 1,349 rows joined to
pedestrian-flagged collisions (2018–2025): location is dominated by
"Intersection marked crosswalk" (1,436 rows across all joined complete-year
records). It does not provide person-level injury counts, so no people
counts are claimed anywhere.

## Snapping sensitivity

Collisions matched to a named intersection: 30 m → 27,251 (56% of cleaned
records), 50 m → 32,466 (67%), 75 m → 37,343 (77%). 50 m chosen as the
balance: 30 m misses collisions geocoded to approach legs, 75 m starts
pulling in mid-block collisions on dense downtown grids. 65.4% of fatal +
injury collisions (2018–2025) snap within 50 m.
