# Halifax population denominator for collision rates per 100,000 residents

Researched 26 December 2026. Purpose: a defensible annual population series,
2018–2026, for fatal + injury (and fatal + serious injury) collision rates in
the Halifax Collision Explorer, comparable to the rate HRM itself publishes
under its Road Safety Strategy.

## Recommendation in one paragraph

Use Statistics Canada's July 1 population estimates for the **Halifax census
division (Halifax County, SGC 1209), table 17-10-0152-01**, 2018–2025. This is
the denominator HRM itself uses in its 2026 Road Safety Annual Report
(Table 1 population estimates 472,241 / 488,872 / 509,280 / 517,115 for
2022–2025 match this series exactly), so rates computed from it will
reproduce HRM's published per-100,000 figures. Geographically the census
division is HRM plus four small Mi'kmaq reserve census subdivisions
(Cole Harbour 30, Beaver Lake 17, Sheet Harbour 36, Wallace Hills 14A);
it exceeds the HRM census-subdivision population by only 258–293 people
(about 0.06%), which moves a rate of ~30 per 100,000 by less than 0.02.
**There is no official July 1, 2026 estimate yet** (see §4): do not publish a
2026 per-100,000 rate until the January 2027 subprovincial release, or label
it provisional against the 2025 denominator.

## 1. Recommended series

July 1 estimates, 2021 boundaries, Statistics Canada table 17-10-0152-01
(census division), released 14 January 2026. The HRM census-subdivision
series (table 17-10-0155-01, SGC 1209034) is shown alongside for transparency;
either is defensible, but pick one and label it — do not mix.

| Year (July 1) | Halifax census division (county) — **recommended** | Halifax Regional Municipality (census subdivision) | Difference |
|---:|---:|---:|---:|
| 2018 | 429,041 | 428,781 | +260 |
| 2019 | 438,479 | 438,220 | +259 |
| 2020 | 448,976 | 448,718 | +258 |
| 2021 | 456,499 | 456,241 | +258 |
| 2022 | 472,241 | 471,974 | +267 |
| 2023 | 488,872 | 488,595 | +277 |
| 2024 | 509,280 | 508,991 | +289 |
| 2025 | 517,115 | 516,822 | +293 |
| 2026 | *not yet released* | *not yet released* | — |

Estimate status (per Statistics Canada's subprovincial release notes for this
vintage): final intercensal up to 2020, final postcensal for 2021, updated
postcensal for 2022–2024, **preliminary postcensal for 2025**. The 2025 figure
and, to a lesser extent, 2022–2024 will be revised in later vintages; pin the
vintage (14 January 2026 release) in the explorer's methods note and refresh
the whole series at once when updating, never one year at a time.

Suggested on-page wording:

> Rates per 100,000 residents use Statistics Canada July 1 population
> estimates for Halifax County (census division), table 17-10-0152-01
> (14 January 2026 release) — the same denominator HRM uses in its Road
> Safety Annual Report. Halifax County is HRM plus four small reserve
> communities (~0.06% of the population). 2025 is a preliminary estimate;
> no official 2026 estimate is available yet.

## 2. Why this geography — HRM vs Halifax County vs Halifax CMA

Three different "Halifaxes" appear in population sources; they are not
interchangeable.

- **Halifax Regional Municipality (census subdivision, 1209034)** — the
  municipal boundary, i.e. the geography the collision numerator covers.
  2021 Census count 439,819 (2016: 403,131, +9.1%).
- **Halifax census division / Halifax County (1209)** — HRM plus the reserve
  census subdivisions inside the county (Cole Harbour 30, Beaver Lake 17,
  Sheet Harbour 36, Wallace Hills 14A; combined 2021 Census count 253, so
  county total 440,072). This is what HRM and the Province of Nova Scotia
  routinely quote as "Halifax's population" (e.g. HRM's 2026 State of the
  Municipality backgrounder cites the census-division table for its
  517,115 figure for 2025; Nova Scotia Finance's 14 January 2026 release
  reports "Halifax county's population has risen to 517,115").
- **Halifax census metropolitan area (CMA, 205)** — materially larger. On
  2021 boundaries the CMA is all of Halifax County **plus the Municipality
  of East Hants and Indian Brook 14**, which were added for the 2021 Census
  (2016 CMA boundaries were essentially HRM + reserves only). 2021 Census:
  CMA 465,703 = HRM 439,819 + East Hants 22,892 + Indian Brook 14 2,739 +
  in-county reserves 253. July 1, 2025 estimate: CMA 544,834, i.e. 5.4%
  above the county figure. Using the CMA as the denominator for collisions
  that occurred inside HRM would understate the rate by about 5% and break
  comparability with HRM's published rate. **Do not use the CMA series**
  (table 17-10-0148-01) for this explorer, despite it being the series most
  often headlined as "Halifax population" (e.g. Halifax Partnership /
  Halifax Index benchmark comparisons use the CMA deliberately, for
  cross-city comparability — a different purpose).

Note on table numbers, correcting a common mix-up: table **17-10-0135-01**
(CMA/CA, 2016 boundaries) and table **17-10-0142-01** (census subdivision,
2016 boundaries) are **inactive**, replaced on 2021 boundaries by
**17-10-0148-01** (CMA/CA), **17-10-0152-01** (census division) and
**17-10-0155-01** (census subdivision). So 17-10-0148-01 is the CMA table,
not the municipality table. All three current tables were released
14 January 2026 with July 1, 2025 as the latest reference date, and are
publicly accessible (URLs in §6); the table viewer requires interactive
customisation to display Halifax rows, so the values above were read from
secondary republications of the same tables and cross-checked against
HRM's and Nova Scotia Finance's published figures (exact matches for
2022–2025 county values; citypopulation.de's county/municipality split
matches both series).

## 3. What denominator HRM uses for its per-100,000 rate

- The Road Safety Strategy (approved by Regional Council July 2024) sets a
  Vision Zero vision (zero fatalities and serious injuries by 2038) and a
  goal to maintain a downward trend in the rate of **fatal and serious
  injury (FSI) collisions per 100,000 residents**. Note the numerator
  change: the earlier Strategic Road Safety Framework (2018–2023) tracked
  fatal + **all** injury collisions per 100,000 (baseline average of
  2018/2019); the current Strategy tracks fatal + **serious** injury only,
  with validated severity data from 2022. If the explorer shows a
  fatal + all-injury rate for continuity back to 2018, label it as such and
  do not present it as the Strategy's KPI.
- HRM's 2026 Road Safety Annual Report (Transportation Standing Committee,
  24 September 2026; 2025 collision year) Table 1 lists "Population
  Estimates" of 472,241 (2022), 488,872 (2023), 509,280 (2024) and
  517,115 (2025) — exactly the Statistics Canada census-division series
  above — giving FSI rates of 26.0, 28.6, 29.8 and 29.6 per 100,000. The
  report does not name the source table in the excerpted table, but the
  values identify it unambiguously, and HRM's 2026 State of the
  Municipality backgrounder explicitly sources 517,115 to "Statistics
  Canada, Population estimates, July 1, by census division, 2021
  boundaries."
- Earlier HRM publications used older vintages of the same concept, so
  their denominators differ slightly from the current series (e.g. the
  February 2024 Public Works budget document footnotes Statistics Canada
  population, with a Canmac base-case estimate for 2023: 2018: 429,895;
  2019: 439,529; 2020: 448,544; 2021: 460,274; 2022: 480,582; 2023:
  496,622). Those pre-revision values are up to ~1.8% above the current
  vintage for 2022. Consequence: HRM rates published before 2026 will not
  exactly reproduce from the recommended series, and vice versa. Use one
  vintage throughout the explorer and say which.

## 4. 2026: no official estimate yet

As of 26 December 2026 the latest subprovincial release is the
14 January 2026 release (July 1, 2025, preliminary). Statistics Canada
releases subprovincial July 1 estimates each January, so a July 1, 2026
estimate is expected in January 2027 (pattern-based expectation, not a
confirmed date). Options for a 2026 collision year in the meantime, in
order of preference:

1. Show 2026 collision counts with no rate, marked "population estimate
   not yet released."
2. Show a clearly-labelled provisional rate using the July 1, 2025
   denominator (517,115). If population grew through 2026 this overstates
   the rate; recent growth was +1.5% (2024–2025) after +4.1% (2023–2024),
   so the bias could be roughly 1–4%.

Do **not** use commercial "2026 population" figures (e.g. World Population
Review's 532,856 for Halifax) — those are the site's own projections
extrapolated from table 17-10-0155-01, not Statistics Canada estimates,
and the assumed +3.1% growth is well above the latest observed +1.5%.

## 5. Caveats

- **Estimates, not census counts.** July 1 estimates start from the census
  count adjusted for net undercoverage (and incompletely enumerated
  reserves) plus estimated growth since census day (11 May 2021). That is
  why July 1, 2021 (456,499 county / 456,241 HRM) is well above the 2021
  Census count (440,072 / 439,819). Never splice census counts and July 1
  estimates into one series.
- **Mid-year denominator for a calendar-year numerator** is the standard
  convention (and HRM's); July 1 approximates the average population
  exposed during the year.
- **Revisions.** Postcensal estimates are revised annually and re-based
  after each census (next: 2026 Census, first results scheduled
  February 2027). Expect the 2022–2025 values to move somewhat; rates
  should be recomputed for all years when the series is refreshed.
- **Residents, not road users.** A per-resident rate does not account for
  commuting into HRM (notably from East Hants), visitors, or exposure
  (vehicle-km). Fine for tracking HRM's own goal; say so if comparing
  with other cities, whose municipal boundaries capture different shares
  of their travel sheds.
- Census anchors for reference only: HRM 403,131 (2016) and 439,819
  (2021); Halifax County 403,390 (2016, on 2021 boundaries) and 440,072
  (2021); Halifax CMA 426,932 (2016, on 2021 boundaries) and 465,703
  (2021).

## 6. Alternatives considered and rejected

- **Halifax CMA, table 17-10-0148-01** (2018: 453,010; 2019: 462,737;
  2020: 473,565; 2021: 482,144; 2022: 498,222; 2023: 515,453; 2024:
  536,372; 2025: 544,834). Rejected: includes East Hants and Indian
  Brook 14, whose collisions are outside the HRM numerator; understates
  the rate ~5% and does not match HRM's published denominator.
- **HRM census subdivision, table 17-10-0155-01** (series in §1, right
  column). Geographically the purest match to the numerator and a
  perfectly defensible choice; not recommended as primary only because
  HRM's own published rates use the county series, and the difference
  (≤0.06%) is immaterial. If Sagar prefers boundary purity over exact
  reproduction of HRM's KPI, switch the whole series to this column and
  adjust the methods note.
- **Census counts with interpolation** (2016/2021, extrapolating after
  2021). Rejected: intercensal July 1 estimates already exist on
  consistent boundaries; interpolation would miss the sharp 2022–2024
  growth (+3.5% to +4.2% per year in the county series) and the undercoverage adjustment.
- **Older HRM-published denominators** (e.g. February 2024 budget /
  Canmac 2023 estimate, §3). Rejected: superseded vintage, mixes a
  modelled 2023 value with Statistics Canada values, and is up to ~1.8%
  off the current series.
- **Commercial projections for 2026** (World Population Review etc.).
  Rejected: not official estimates; see §4.

## 7. Sources (exact URLs)

Statistics Canada (primary):

- Table 17-10-0152-01, Population estimates, July 1, by census division,
  2021 boundaries (release date 2026-01-14):
  https://www150.statcan.gc.ca/t1/tbl1/en/cv.action?pid=1710015201
- Table 17-10-0155-01, Population estimates, July 1, by census
  subdivision, 2021 boundaries (release date 2026-01-14):
  https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710015501
- Table 17-10-0148-01, Population estimates, July 1, by census
  metropolitan area and census agglomeration, 2021 boundaries
  (release date 2026-01-14; Halifax CMA 2021–2025 shown in search extract):
  https://www150.statcan.gc.ca/t1/tbl1/en/cv.action?pid=1710014801
- The Daily, 14 January 2026, "Canada's population estimates:
  Subprovincial areas, 2025" (preliminary July 1, 2025; revised
  2021–2024; tables 17-10-0148-01 to 17-10-0155-01):
  https://www150.statcan.gc.ca/n1/daily-quotidien/260114/dq260114a-eng.pdf
  and tables page:
  https://www150.statcan.gc.ca/n1/daily-quotidien/260114/dq260114a-cansim-eng.htm
- 2021 Census, Focus on Geography: Halifax, Regional municipality
  (439,819 in 2021; 403,131 in 2016):
  https://www12.statcan.gc.ca/census-recensement/2021/as-sa/fogs-spg/Page.cfm?lang=E&topic=1&dguid=2021A00051209034
- Preliminary 2021 CMA delineation, Table A8 — Halifax (East Hants and
  Indian Brook 14 added; component census subdivisions):
  https://www150.statcan.gc.ca/n1/pub/92f0138m/2019002/tbl-mc/tbla8-eng.htm

HRM / Nova Scotia (denominator actually used):

- HRM, 2026 Road Safety Annual Report, Transportation Standing Committee,
  24 September 2026 (Table 1 population estimates and FSI rates):
  https://www.halifax.ca/sites/default/files/documents/city-hall/standing-committees/260924tsc1311.pdf?ref=visionzerohfx.ghost.io
- HRM, 2026 State of the Municipality backgrounder (517,115 in 2025,
  sourced to census-division table):
  https://www.halifax.ca/sites/default/files/documents/city-hall/mayor/backgrounder-sources-and-supporting-information.pdf
- Nova Scotia Department of Finance, "Nova Scotia population estimates by
  county and census subdivision — July 1, 2025", 14 January 2026
  (Halifax county 517,115; CMA boundary note; source tables listed):
  https://novascotia.ca/finance/statistics/news.asp?id=21657
- HRM, Road Safety Strategy adoption report, 19 June 2024 (Vision Zero
  goal; fatal + injury rate history):
  https://cdn.halifax.ca/sites/default/files/documents/city-hall/standing-committees/240619tsc81i.pdf
- HRM, 2024/25 Public Works budget, 9 February 2024 (older-vintage
  denominators, Canmac 2023 estimate):
  https://cdn.halifax.ca/sites/default/files/documents/city-hall/regional-council/240209bc71.pdf

Secondary republications used to read exact table values (cross-checked
against the HRM/Nova Scotia figures above):

- Halifax County (census division) July 1 series 2001–2025:
  https://www.globalstatsx.com/canada-provinces/nova-scotia/halifax
- HRM (census subdivision) July 1 series 2001–2025, citing table
  17-10-0155-01: https://govhandbook.com/ca/ns/halifax/statistics/
- Halifax CMA July 1 series 2001–2025, citing table 17-10-0148-01, with
  estimate-status notes: https://canadacommunityfacts.com/halifax/
- County vs municipality split (reserves itemised):
  https://www.citypopulation.de/en/canada/novascotia/admin/1209__halifax/
