# Publish checklist — Halifax Collision Explorer

DONE 2026-12-26: published and verified live (see README Status). Kept as the record of the publish plan and CV/LinkedIn draft text.

## Recommendation: new repo + Netlify proxy (like the other explorers)

Create `aarsonmars/halifax-collision-explorer`, GitHub Pages main/root,
Netlify proxy to `sagarbhandari.name.np/halifax-collision-explorer/`.
Reasoning: matches Intersection/Transit/Emergency pattern, clean URL,
independent data-refresh pushes without touching the website repo, and the
old InteractivePlot path can redirect to it. Replacing InteractivePlot in
the website repo would keep the ugly URL and mix a data pipeline into the
site repo.

## Steps

1. Sagar approves preview (desktop + phone screenshots / preview.html).
2. Create repo, grant Muse GitHub app access to it, push (raw data excluded
   by .gitignore; processed app-data.json included).
3. Enable GitHub Pages; verify github.io URL loads, data loads, tiles load.
4. Add Netlify proxy rule for `/halifax-collision-explorer/*`; verify domain
   URL, og tags, canonical.
5. Redirect old paths `/projects/apps/interactiveplot/*` and
   `/projects/apps/InteractivePlot/*` → `/halifax-collision-explorer/`
   (301). Verify both.
6. Update main sitemap (replace InteractivePlot entry), submit in Search
   Console, request indexing once for the new URL.
7. Homepage tile + projects-page card: new screenshot thumbnail, title
   "Halifax Collision Explorer", link to new URL. Keep tile order unless
   Sagar says otherwise (currently Intersection, Transit, Collision;
   Emergency is projects-page only).
8. CV Projects entry + LinkedIn project update (drafts below — numbers to
   confirm against final QA before use). LinkedIn currently lists
   "Halifax Traffic Collision Explorer - Interactive Data Visualization";
   rename to match, use github.io media link for a real thumbnail (domain
   URL thumbnail caching bit us on Transit), specific skills only
   (e.g. Road Safety, GIS, Spatial Analysis, Data Visualization,
   Transportation Planning).
9. After redirect verified live for a few days, remove old InteractivePlot
   files from the website repo.

## Draft CV entry (confirm numbers after QA)

**Halifax Collision Explorer** — live link / GitHub
- Interactive road-safety explorer of 44,302 police-reported collisions
  (2018–2025) from HRM open data; 7,182 fatal + injury collisions analysed
  by high-injury intersections/corridors (GIS snapping to 10,255 named
  intersections), vulnerable road users, collision types, and rate per
  100,000 residents.
- Python pipeline (ArcGIS REST download, cleaning, spatial join,
  aggregation) to compact columnar JSON; Leaflet canvas rendering of all
  points with filters, baseline-compared circle analysis, and shareable
  URL state. Methodology documents exposure/regression-to-the-mean limits.

## Draft LinkedIn project description

Where is the harm concentrated in Halifax — and who bears it? Rebuilt my
collision explorer around that question: high-injury intersections and
corridors, pedestrian/cyclist harm (4.3% of collisions, 19.6% of fatal +
injury collisions), collision types and driver actions, and trends per
100,000 residents, from HRM open data (2018–2025 complete years).
