"""Independent QA for the Halifax Collision Explorer processed data.

Recomputes headline numbers, rankings, and filter counts directly from the
raw HRM downloads (data/raw/) using separate code paths from
src/build_data.py, and asserts they match data/processed/app-data.json.
Run: python3 tests/qa_check.py
"""
import collections
import datetime
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
raw = json.loads((ROOT / "data/raw/collisions.json").read_text())["rows"]
inters_raw = json.loads((ROOT / "data/raw/street_intersections.json").read_text())["rows"]
app = json.loads((ROOT / "data/processed/app-data.json").read_text())

passed, failed = 0, []
def check(name, cond, detail=""):
    global passed
    if cond:
        passed += 1
        print(f"  PASS {name}")
    else:
        failed.append(name)
        print(f"  FAIL {name} {detail}")

def dt(r):
    return datetime.datetime.fromtimestamp(r["ACCIDENT_DATETIME"] / 1000, datetime.UTC) \
        if r.get("ACCIDENT_DATETIME") else None

def harm(r):
    return r["FATAL_INJURY"] == "Yes" or r["NON_FATAL_INJURY"] == "Yes"

def latlon(r):
    lat, lon = float(r["WGS84_LAT_COORD"] or 0), float(r["WGS84_LON_COORD"] or 0)
    if lat == 0 and r.get("_x"):
        lon = r["_x"] / 6378137 * 180 / math.pi
        lat = (2 * math.atan(math.exp(r["_y"] / 6378137)) - math.pi / 2) * 180 / math.pi
    return lat, lon

clean = [r for r in raw if dt(r) and latlon(r)[0] != 0]
cy = app["meta"]["completeYears"]
comp = [r for r in clean if dt(r).year in cy]
comp_harm = [r for r in comp if harm(r)]
h = app["headlines"]

print("== totals ==")
check("cleaned total matches meta", len(clean) == app["meta"]["totalRecords"],
      f"{len(clean)} vs {app['meta']['totalRecords']}")
check("columnar arrays length", len(app["collisions"]["lat"]) == len(clean))
check("complete-year collisions", len(comp) == h["totalCollisions"])
check("harm collisions", len(comp_harm) == h["harmCollisions"])
check("fatal collisions",
      sum(r["FATAL_INJURY"] == "Yes" for r in comp) == h["fatalCollisions"])
check("partial year is last year, incomplete",
      app["meta"]["partialYear"] == max(dt(r).year for r in clean))
for y in cy:
    yr = [r for r in clean if dt(r).year == y]
    check(f"byYear {y} total/harm",
          app["byYear"][str(y)]["total"] == len(yr) and
          app["byYear"][str(y)]["harm"] == sum(harm(r) for r in yr))
    rate = round(sum(harm(r) for r in yr) / app["byYear"][str(y)]["population"] * 100000, 1)
    check(f"byYear {y} rate", app["byYear"][str(y)]["ratePer100k"] == rate)
check("partial year has no rate",
      app["byYear"][str(app["meta"]["partialYear"])]["ratePer100k"] is None)

print("== headlines ==")
vuln = [r for r in comp if r["PEDESTRIAN_COLLISIONS"] == "Y" or r["BICYCLE_COLLISIONS"] == "Y"]
check("vuln share collisions",
      abs(len(vuln) / len(comp) - h["vulnShareCollisions"]) < 0.0002)
check("vuln share harm",
      abs(sum(harm(r) for r in vuln) / len(comp_harm) - h["vulnShareHarm"]) < 0.0002)
check("intersection-related harm share",
      abs(sum(r["INTERSECTION_RELATED"] == "Y" for r in comp_harm) / len(comp_harm)
          - h["intersectionRelatedHarmShare"]) < 0.0002)
check("dark harm share",
      abs(sum(r["LIGHT_CONDITION"] in ("Darkness", "Dusk", "Dawn") for r in comp_harm)
          / len(comp_harm) - h["darkHarmShare"]) < 0.0002)

print("== intersection snapping (brute-force sample + full recount) ==")
pts = []
for r in inters_raw:
    if r.get("_x") is None:
        continue
    lon = r["_x"] / 6378137 * 180 / math.pi
    lat = (2 * math.atan(math.exp(r["_y"] / 6378137)) - math.pi / 2) * 180 / math.pi
    pts.append((lat, lon, (r.get("INTERSECTION_NAME") or "").strip()))
# grid recount, independently coded
grid = collections.defaultdict(list)
for i, (la, lo, _) in enumerate(pts):
    grid[(round(la, 2), round(lo, 2))].append(i)
def nearest(lat, lon, max_m=50):
    best, bd = None, max_m
    for dla in (-0.01, 0, 0.01):
        for dlo in (-0.01, 0, 0.01):
            for i in grid.get((round(lat + dla, 2), round(lon + dlo, 2)), []):
                pla, plo, _ = pts[i]
                d = math.hypot((pla - lat) * 111320,
                               (plo - lon) * 111320 * math.cos(math.radians(lat)))
                if d < bd:
                    best, bd = i, d
    return best
agg = collections.defaultdict(lambda: [0, 0, 0])
snapped_harm = 0
for r in comp:
    la, lo = latlon(r)
    i = nearest(la, lo)
    if i is None:
        continue
    agg[i][0] += 1
    if harm(r):
        agg[i][1] += 1
        snapped_harm += 1
    if r["FATAL_INJURY"] == "Yes":
        agg[i][2] += 1
ranked = sorted(agg.items(), key=lambda kv: (-kv[1][1], -kv[1][2], -kv[1][0]))
check("snapped harm share",
      abs(snapped_harm / len(comp_harm) - h["snappedHarmShare"]) < 0.001,
      f"{snapped_harm}/{len(comp_harm)} vs {h['snappedHarmShare']}")
check("top-20 harm sum", sum(v[1] for _, v in ranked[:20]) == h["top20IntersectionHarm"],
      f"{sum(v[1] for _, v in ranked[:20])} vs {h['top20IntersectionHarm']}")
for rank in (0, 1, 2, 9, 19):
    i, (total, harm_n, fatal_n) = ranked[rank]
    t = app["topIntersections"][rank]
    check(f"rank {rank+1} counts", t["harm"] == harm_n and t["fatal"] == fatal_n
          and t["total"] == total, f"app {t} vs raw {(total, harm_n, fatal_n)} {pts[i][2]}")
check("top intersections sorted by harm desc",
      all(app["topIntersections"][i]["harm"] >= app["topIntersections"][i + 1]["harm"]
          for i in range(19)))
check("sparkline years sum to harm",
      all(sum(t["byYearHarm"]) == t["harm"] for t in app["topIntersections"][:20]))

print("== corridors ==")
def street(s):
    if not s:
        return None
    return re.sub(r"^\d+[A-Z]?\s+", "", s.strip().upper()) or None
corr = collections.Counter()
for r in comp:
    if harm(r) and street(r["ROAD_LOCATION_1"]):
        corr[street(r["ROAD_LOCATION_1"])] += 1
check("top corridor harm", corr.most_common(1)[0][1] == app["corridors"][0]["harm"],
      f"{corr.most_common(3)} vs {app['corridors'][0]}")

print("== columnar filters (what the page will show) ==")
C = app["collisions"]
def count_filtered(y0, y1, mask=0):
    return sum(1 for i in range(len(C["lat"]))
               if y0 <= C["ymd"][i] // 10000 <= y1 and (C["flags"][i] & mask) == mask)
check("all complete years", count_filtered(cy[0], cy[-1]) == len(comp))
check("pedestrian filter", count_filtered(cy[0], cy[-1], 4) ==
      sum(r["PEDESTRIAN_COLLISIONS"] == "Y" for r in comp))
check("fatal filter (never sampled out)", count_filtered(cy[0], cy[-1], 1) ==
      h["fatalCollisions"])
check("impaired+dark filter", count_filtered(cy[0], cy[-1], 16 | 512) ==
      sum(r["IMPAIRED_DRIVING"] == "Y" and
          r["LIGHT_CONDITION"] in ("Darkness", "Dusk", "Dawn") for r in comp))
check("coordinates within HRM bounds",
      all(44.2 < la / 100000 < 45.4 for la in C["lat"]) and
      all(-64.3 < lo / 100000 < -62.0 for lo in C["lon"]))

print("== intersection profile data ==")
check("inter array length", len(C["inter"]) == len(C["lat"]))
top1 = app["topIntersections"][0]
idx1 = [i for i in range(len(C["lat"])) if C["inter"][i] == top1["id"]
        and cy[0] <= C["ymd"][i] // 10000 <= cy[-1]]
check("profile #1 total matches ranking", len(idx1) == top1["total"],
      f"{len(idx1)} vs {top1['total']}")
check("profile #1 harm matches ranking",
      sum(1 for i in idx1 if C["flags"][i] & 3) == top1["harm"])
check("search intersections have id/rank/total",
      all("id" in s and "rank" in s and "total" in s for s in app["searchIntersections"]))
check("snapped count matches sensitivity",
      sum(1 for v in C["inter"] if v >= 0) == app["meta"]["snapSensitivity"]["50"])

print("== vehicle / pedestrian joins ==")
if app.get("vehicleFactors"):
    veh = json.loads((ROOT / "data/raw/involved_vehicle.json").read_text())["rows"]
    sks = {r["COLLISION_SK"] for r in clean}
    joined = sum(r["COLLISION_SK"] in sks for r in veh)
    check("vehicle join count", joined == app["vehicleFactors"]["joined"],
          f"{joined} vs {app['vehicleFactors']['joined']}")
if app.get("pedestrianDetail"):
    ped = json.loads((ROOT / "data/raw/involved_pedestrian.json").read_text())["rows"]
    sks = {r["COLLISION_SK"] for r in clean}
    joined = sum(r["COLLISION_SK"] in sks for r in ped)
    check("pedestrian join count", joined == app["pedestrianDetail"]["joined"])

print("== area investigation ==")
ordered = sorted(clean, key=dt)
lookups = app["dicts"]
check("stable point IDs", {v for v in C["inter"] if v >= 0} <=
      {int(r["INTERSECT_ID"]) for r in inters_raw})
check("legacy Armdale URL", app["legacy"]["3664"] == 4133)
check("unique collision keys", len(ordered) == len(sks))
check("weekday alignment", C["dow"] == [dt(r).weekday() for r in ordered])
check("surface alignment", [lookups["surface"][v] for v in C["surface"]] ==
      [r.get("ROAD_SURFACE") or "Unknown" for r in ordered])
check("intersection flag", all(bool(f & 256) == (r["INTERSECTION_RELATED"] == "Y")
                              for f, r in zip(C["flags"], ordered)))
units = collections.defaultdict(list)
for vehicle in veh:
    actions = {vehicle.get(k) for k in ("DRIVER_ACTION_1", "DRIVER_ACTION_2")}
    actions -= {"None", "Unknown", "Not applicable", "", None}
    actions = {"Failing to yield right-of-way" if a.startswith("Failing to y") else a
               for a in actions}
    units[vehicle["COLLISION_SK"]].append((
        vehicle["VEHICLE_MANOEUVRE"] or "Unknown",
        vehicle["VEHICLE_TRAVEL_DIRECTION"] or "Unknown", actions))
check("unit pairing and both action fields", all(
    [(lookups["movement"][m], lookups["direction"][d], {lookups["action"][v] for v in entries})
     for m, d, *entries in group] == units[r["COLLISION_SK"]]
    for group, r in zip(C["units"], ordered)))
locations = collections.defaultdict(set)
for record in ped:
    if record["LOCATION"] not in (None, "", "Not applicable"):
        locations[record["COLLISION_SK"]].add(record["LOCATION"])
check("pedestrian locations", all(
    {lookups["crossing"][v] for v in codes} ==
    (locations[r["COLLISION_SK"]] if r["PEDESTRIAN_COLLISIONS"] == "Y" else set())
    for codes, r in zip(C["crossing"], ordered)))

print(f"\n{passed} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)