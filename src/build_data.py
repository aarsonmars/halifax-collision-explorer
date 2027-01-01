"""Build compact processed data for the Halifax Collision Explorer.

Pipeline step 2 (after src/download.py). Reads data/raw/*.json (HRM open
data), writes data/processed/app-data.json + manifest.json.

Decisions (see docs/data-audit.md):
- "Harm" = fatal + injury collisions (FATAL_INJURY or NON_FATAL_INJURY = Yes).
  The source has no serious-injury distinction and counts collisions, not
  people, so labels say "collisions with injury/fatality".
- Datetime epoch values are local wall-clock stored as UTC; components are
  read directly (hour distribution peaks 15:00-17:00, confirming this).
- 110 records have zero lat/lon fields but valid Web-Mercator geometry;
  coordinates are recovered from geometry. Records still without usable
  coordinates or datetime are counted in the manifest and excluded.
- Intersections: each collision is snapped to the nearest Street
  Intersection within SNAP_M metres (nearest only, no double counting).
- Population: Statistics Canada July 1 estimates, Halifax census division
  (table 17-10-0152-01, 14 Jan 2026 vintage) - the denominator HRM uses.
"""
import collections
import datetime
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "processed"
SNAP_M = 50
POPULATION = {2018: 429041, 2019: 438479, 2020: 448976, 2021: 456499,
              2022: 472241, 2023: 488872, 2024: 509280, 2025: 517115}

FLAG = {"fatal": 1, "injury": 2, "ped": 4, "bike": 8, "impaired": 16,
        "distracted": 32, "aggressive": 64, "young": 128,
        "intersection": 256, "dark": 512}


def load(name):
    return json.loads((RAW / f"{name}.json").read_text())["rows"]


def merc_to_latlon(x, y):
    lon = x / 6378137 * 180 / math.pi
    lat = (2 * math.atan(math.exp(y / 6378137)) - math.pi / 2) * 180 / math.pi
    return lat, lon


def street_name(s):
    if not s:
        return None
    s = re.sub(r"^\d+[A-Z]?\s+", "", s.strip().upper())
    return s or None


def title_street(s):
    if not s:
        return s
    keep = {"HWY", "RD", "ST", "DR", "AVE", "BLVD", "CRT", "CRES", "ROT", "PKWY", "LN", "PL", "TRL", "BRDG", "NB", "SB", "EB", "WB"}
    out = []
    for w in s.split():
        if w in keep:
            out.append({"HWY": "Hwy", "ROT": "Rotary", "BRDG": "Bridge"}.get(w, w.title()))
        elif w.isdigit():
            out.append(w)
        else:
            out.append(w.capitalize())
    return " ".join(out)


class DictEncoder:
    def __init__(self):
        self.values, self.index = [], {}

    def encode(self, v):
        v = v or "Unknown"
        if v not in self.index:
            self.index[v] = len(self.values)
            self.values.append(v)
        return self.index[v]


def area_details(cleaned, cols):
    """Keep collision counts separate from vehicle and pedestrian row counts."""
    labels = {name: DictEncoder() for name in
              ("surface", "street", "action", "movement", "direction", "crossing")}
    vehicles = collections.defaultdict(list)
    pedestrians = collections.defaultdict(set)
    for v in load("involved_vehicle"):
        actions = set()
        for key in ("DRIVER_ACTION_1", "DRIVER_ACTION_2"):
            value = (v.get(key) or "").strip()
            if value in ("", "None", "Unknown", "Not applicable"):
                continue
            if value.startswith("Failing to y"):
                value = "Failing to yield right-of-way"
            actions.add(labels["action"].encode(value))
        vehicles[v["COLLISION_SK"]].append([
            labels["movement"].encode(v.get("VEHICLE_MANOEUVRE")),
            labels["direction"].encode(v.get("VEHICLE_TRAVEL_DIRECTION")),
            *sorted(actions)])
    for p in load("involved_pedestrian"):
        if p.get("LOCATION") and p["LOCATION"] != "Not applicable":
            pedestrians[p["COLLISION_SK"]].add(labels["crossing"].encode(p["LOCATION"]))
    assert len(set(c["sk"] for c in cleaned)) == len(cleaned)
    for c in cleaned:
        cols["surface"].append(labels["surface"].encode(c["surface"]))
        cols["dow"].append(c["dow"])
        cols["street"].append(labels["street"].encode(c["road1"]))
        cols["units"].append(vehicles.get(c["sk"], []))
        cols["crossing"].append(sorted(pedestrians.get(c["sk"], [])) if c["flags"] & FLAG["ped"] else [])
    return {key: enc.values for key, enc in labels.items()}


def main():
    collisions_raw = load("collisions")
    intersections_raw = load("street_intersections")

    # --- intersections index (grid for nearest-neighbour snapping) ---
    inters = []
    for r in intersections_raw:
        if r.get("_x") is None:
            continue
        lat, lon = merc_to_latlon(r["_x"], r["_y"])
        name = re.sub(r"\s*\[[^\]]*\]", "", (r.get("INTERSECTION_NAME") or "")).strip()
        inters.append({"point_id": int(r["INTERSECT_ID"]), "name": title_street(name.replace(" - ", " / ")) if name else "Unnamed intersection",
                       "lat": round(lat, 6), "lon": round(lon, 6)})
    assert len({p["point_id"] for p in inters}) == len(inters)
    cell = 0.002  # ~200 m
    grid = collections.defaultdict(list)
    for i, p in enumerate(inters):
        grid[(int(p["lat"] / cell), int(p["lon"] / cell))].append(i)

    def nearest_intersection(lat, lon, max_m):
        best, best_d = -1, max_m
        ci, cj = int(lat / cell), int(lon / cell)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for i in grid.get((ci + di, cj + dj), []):
                    p = inters[i]
                    dlat = (p["lat"] - lat) * 111320
                    dlon = (p["lon"] - lon) * 111320 * math.cos(math.radians(lat))
                    d = math.hypot(dlat, dlon)
                    if d < best_d:
                        best, best_d = i, d
        return best

    # --- clean collisions ---
    enc_config, enc_roadcfg, enc_weather, enc_light, enc_road = (DictEncoder() for _ in range(5))
    cols = collections.defaultdict(list)
    manifest = {"raw_collisions": len(collisions_raw), "excluded_no_datetime": 0,
                "excluded_no_coords": 0, "coords_recovered_from_geometry": 0}
    cleaned = []
    for r in collisions_raw:
        if not r.get("ACCIDENT_DATETIME"):
            manifest["excluded_no_datetime"] += 1
            continue
        dt = datetime.datetime.fromtimestamp(r["ACCIDENT_DATETIME"] / 1000, datetime.UTC)
        lat = float(r["WGS84_LAT_COORD"] or 0)
        lon = float(r["WGS84_LON_COORD"] or 0)
        if lat == 0 or lon == 0:
            if r.get("_x"):
                lat, lon = merc_to_latlon(r["_x"], r["_y"])
                manifest["coords_recovered_from_geometry"] += 1
            else:
                manifest["excluded_no_coords"] += 1
                continue
        flags = 0
        if r["FATAL_INJURY"] == "Yes":
            flags |= FLAG["fatal"]
        if r["NON_FATAL_INJURY"] == "Yes":
            flags |= FLAG["injury"]
        if r["PEDESTRIAN_COLLISIONS"] == "Y":
            flags |= FLAG["ped"]
        if r["BICYCLE_COLLISIONS"] == "Y":
            flags |= FLAG["bike"]
        if r["IMPAIRED_DRIVING"] == "Y":
            flags |= FLAG["impaired"]
        if r["DISTRACTED_DRIVING"] == "Y":
            flags |= FLAG["distracted"]
        if r["AGRESSIVE_DRIVING"] == "Y":
            flags |= FLAG["aggressive"]
        if r["YOUNG_DEMOGRAPHIC"] == "Y":
            flags |= FLAG["young"]
        if r["INTERSECTION_RELATED"] == "Y":
            flags |= FLAG["intersection"]
        if r["LIGHT_CONDITION"] in ("Darkness", "Dusk", "Dawn"):
            flags |= FLAG["dark"]
        road1 = street_name(r.get("ROAD_LOCATION_1"))
        cleaned.append({
            "sk": r["COLLISION_SK"], "lat": lat, "lon": lon, "dt": dt,
            "year": dt.year, "month": dt.month, "day": dt.day,
            "hour": dt.hour, "dow": dt.weekday(), "flags": flags,
            "config": r.get("COLLISION_CONFIGURATION") or "Unknown",
            "roadcfg": r.get("ROAD_CONFIGURATION") or "Unknown",
            "weather": r.get("WEATHER_CONDITION") or "Unknown",
            "light": r.get("LIGHT_CONDITION") or "Unknown",
            "surface": r.get("ROAD_SURFACE") or "Unknown",
            "road1": title_street(road1) if road1 else "Unknown",
            "road2": title_street(street_name(r.get("ROAD_LOCATION_2"))) if r.get("ROAD_LOCATION_2") else None,
            "addr": (r.get("ROAD_LOCATION_1") or "").title(),
        })
    cleaned.sort(key=lambda c: c["dt"])
    years = sorted({c["year"] for c in cleaned})
    last_dt = max(c["dt"] for c in cleaned)
    # A year is complete only if data runs to its December.
    complete_years = [y for y in years if y < last_dt.year or last_dt.month == 12]
    partial_year = years[-1] if years[-1] not in complete_years else None

    def harm(c):
        return bool(c["flags"] & (FLAG["fatal"] | FLAG["injury"]))

    # --- snap to intersections, sensitivity at 30/50/75 m ---
    snap_counts = {}
    for radius in (30, 50, 75):
        n = sum(1 for c in cleaned if nearest_intersection(c["lat"], c["lon"], radius) >= 0)
        snap_counts[radius] = n
    for c in cleaned:
        c["inter"] = nearest_intersection(c["lat"], c["lon"], SNAP_M)

    # --- per-intersection aggregates (complete years for ranking) ---
    inter_agg = {}
    for c in cleaned:
        if c["inter"] < 0:
            continue
        a = inter_agg.setdefault(c["inter"], {"total": 0, "harm": 0, "fatal": 0,
                                              "vuln_harm": 0, "by_year_harm": collections.Counter()})
        if c["year"] in complete_years:
            a["total"] += 1
            if harm(c):
                a["harm"] += 1
                a["by_year_harm"][c["year"]] += 1
                if c["flags"] & (FLAG["ped"] | FLAG["bike"]):
                    a["vuln_harm"] += 1
            if c["flags"] & FLAG["fatal"]:
                a["fatal"] += 1
    ranked = sorted(inter_agg.items(), key=lambda kv: (-kv[1]["harm"], -kv[1]["fatal"], -kv[1]["total"]))
    top_intersections = []
    for rank, (idx, a) in enumerate(ranked[:60], 1):
        p = inters[idx]
        top_intersections.append({
            "id": p["point_id"], "rank": rank,
            "name": p["name"], "lat": p["lat"], "lon": p["lon"],
            "total": a["total"], "harm": a["harm"], "fatal": a["fatal"],
            "vulnHarm": a["vuln_harm"],
            "byYearHarm": [a["by_year_harm"].get(y, 0) for y in complete_years],
        })
    # Search index: intersections with any harm + all named intersections is
    # large; ship intersections that have >=1 snapped collision, plus streets.
    rank_of = {idx: r for r, (idx, a) in enumerate(ranked, 1)}
    search_inters = []
    for idx, a in inter_agg.items():
        if a["total"] > 0:
            p = inters[idx]
            search_inters.append({"id": p["point_id"], "rank": rank_of[idx], "name": p["name"],
                                  "lat": p["lat"], "lon": p["lon"],
                                  "total": a["total"], "harm": a["harm"]})
    search_inters.sort(key=lambda x: -x["harm"])

    # --- corridors ---
    corr = collections.defaultdict(lambda: {"total": 0, "harm": 0, "fatal": 0, "lat": 0, "lon": 0, "n": 0})
    for c in cleaned:
        if c["year"] not in complete_years or c["road1"] == "Unknown":
            continue
        a = corr[c["road1"]]
        a["total"] += 1
        a["lat"] += c["lat"]; a["lon"] += c["lon"]; a["n"] += 1
        if harm(c):
            a["harm"] += 1
        if c["flags"] & FLAG["fatal"]:
            a["fatal"] += 1
    corridors = [{"name": k, "total": v["total"], "harm": v["harm"], "fatal": v["fatal"],
                  "lat": round(v["lat"] / v["n"], 5), "lon": round(v["lon"] / v["n"], 5)}
                 for k, v in sorted(corr.items(), key=lambda kv: -kv[1]["harm"])[:15]]

    # --- aggregates for headlines / trends / baselines (complete years) ---
    comp = [c for c in cleaned if c["year"] in complete_years]
    comp_harm = [c for c in comp if harm(c)]
    by_year = {}
    for y in years:
        yr = [c for c in cleaned if c["year"] == y]
        yh = [c for c in yr if harm(c)]
        by_year[y] = {
            "total": len(yr), "harm": len(yh),
            "fatal": sum(1 for c in yr if c["flags"] & FLAG["fatal"]),
            "ped": sum(1 for c in yr if c["flags"] & FLAG["ped"]),
            "bike": sum(1 for c in yr if c["flags"] & FLAG["bike"]),
            "population": POPULATION.get(y),
            "ratePer100k": round(len(yh) / POPULATION[y] * 100000, 1) if y in POPULATION else None,
            "complete": y in complete_years,
        }
    vuln = [c for c in comp if c["flags"] & (FLAG["ped"] | FLAG["bike"])]
    vuln_harm = [c for c in vuln if harm(c)]
    top20_harm = sum(t["harm"] for t in top_intersections[:20])
    snapped_harm = sum(1 for c in comp_harm if c["inter"] >= 0)
    headlines = {
        "completeYears": [complete_years[0], complete_years[-1]],
        "totalCollisions": len(comp), "harmCollisions": len(comp_harm),
        "fatalCollisions": sum(1 for c in comp if c["flags"] & FLAG["fatal"]),
        "intersectionRelatedHarmShare": round(
            sum(1 for c in comp_harm if c["flags"] & FLAG["intersection"]) / len(comp_harm), 4),
        "vulnShareCollisions": round(len(vuln) / len(comp), 4),
        "vulnShareHarm": round(len(vuln_harm) / len(comp_harm), 4),
        "vulnHarmRate": round(len(vuln_harm) / len(vuln), 4) if vuln else None,
        "overallHarmRate": round(len(comp_harm) / len(comp), 4),
        "top20IntersectionHarm": top20_harm,
        "top20ShareOfHarm": round(top20_harm / len(comp_harm), 4),
        "snappedHarmShare": round(snapped_harm / len(comp_harm), 4),
        "darkHarmShare": round(sum(1 for c in comp_harm if c["flags"] & FLAG["dark"]) / len(comp_harm), 4),
    }
    # baselines for profile comparison (complete years, all HRM)
    def share(rows, pred):
        return round(sum(1 for c in rows if pred(c)) / len(rows), 4) if rows else 0
    baselines = {
        "harmShare": share(comp, harm),
        "pedShare": share(comp, lambda c: c["flags"] & FLAG["ped"]),
        "bikeShare": share(comp, lambda c: c["flags"] & FLAG["bike"]),
        "impairedShare": share(comp, lambda c: c["flags"] & FLAG["impaired"]),
        "darkShare": share(comp, lambda c: c["flags"] & FLAG["dark"]),
        "intersectionShare": share(comp, lambda c: c["flags"] & FLAG["intersection"]),
    }
    # collision types + factors (complete years)
    type_agg = collections.defaultdict(lambda: {"total": 0, "harm": 0, "fatal": 0})
    for c in comp:
        a = type_agg[c["config"]]
        a["total"] += 1
        if harm(c):
            a["harm"] += 1
        if c["flags"] & FLAG["fatal"]:
            a["fatal"] += 1
    collision_types = [{"name": k, **v} for k, v in
                       sorted(type_agg.items(), key=lambda kv: -kv[1]["harm"])]
    factor_defs = [("Distracted driving", FLAG["distracted"]), ("Aggressive driving", FLAG["aggressive"]),
                   ("Impaired driving", FLAG["impaired"]), ("Young driver involved", FLAG["young"]),
                   ("Dark / dusk / dawn", FLAG["dark"])]
    factors = []
    for label, bit in factor_defs:
        rows = [c for c in comp if c["flags"] & bit]
        factors.append({"name": label, "total": len(rows),
                        "harm": sum(1 for c in rows if harm(c)),
                        "fatal": sum(1 for c in rows if c["flags"] & FLAG["fatal"])})
    # when: hour / month / dow harm distributions
    when = {
        "byHourHarm": [sum(1 for c in comp_harm if c["hour"] == h) for h in range(24)],
        "byMonthHarm": [sum(1 for c in comp_harm if c["month"] == m) for m in range(1, 13)],
        "byMonthTotal": [sum(1 for c in comp if c["month"] == m) for m in range(1, 13)],
        "byDowHarm": [sum(1 for c in comp_harm if c["dow"] == d) for d in range(7)],
    }
    vuln_detail = {}
    for label, bit in (("pedestrian", FLAG["ped"]), ("cyclist", FLAG["bike"])):
        rows = [c for c in comp if c["flags"] & bit]
        rh = [c for c in rows if harm(c)]
        vuln_detail[label] = {
            "total": len(rows), "harm": len(rh),
            "fatal": sum(1 for c in rows if c["flags"] & FLAG["fatal"]),
            "darkShare": share(rows, lambda c: c["flags"] & FLAG["dark"]),
            "intersectionShare": share(rh, lambda c: c["flags"] & FLAG["intersection"]),
            "byYear": [sum(1 for c in rows if c["year"] == y) for y in complete_years],
            "byYearHarm": [sum(1 for c in rh if c["year"] == y) for y in complete_years],
        }

    # --- vehicle / pedestrian tables (required for area diagnostics) ---
    vehicle_factors = None
    if (RAW / "involved_vehicle.json").exists():
        vehicle_factors = build_vehicle_factors(cleaned, complete_years, harm)
    pedestrian_detail = None
    if (RAW / "involved_pedestrian.json").exists():
        pedestrian_detail = build_pedestrian_detail(cleaned, complete_years)

    # --- columnar collision arrays for the map ---
    for c in cleaned:
        cols["lat"].append(round(c["lat"] * 100000))
        cols["lon"].append(round(c["lon"] * 100000))
        cols["ymd"].append(c["year"] * 10000 + c["month"] * 100 + c["day"])
        cols["hour"].append(c["hour"])
        cols["flags"].append(c["flags"])
        cols["config"].append(enc_config.encode(c["config"]))
        cols["roadcfg"].append(enc_roadcfg.encode(c["roadcfg"]))
        cols["weather"].append(enc_weather.encode(c["weather"]))
        cols["light"].append(enc_light.encode(c["light"]))
        cols["road"].append(enc_road.encode(c["road1"] + (" / " + c["road2"] if c["road2"] else "")))
        cols["inter"].append(inters[c["inter"]]["point_id"] if c["inter"] >= 0 else -1)  # snapped intersection id, -1 = none within 50 m

    area_dicts = area_details(cleaned, cols)
    data = {
        "legacy": json.loads((ROOT / "src/legacy-points.json").read_text()),
        "meta": {
            "generated": datetime.date.today().isoformat(),
            "coverageStart": min(c["dt"] for c in cleaned).date().isoformat(),
            "coverageEnd": last_dt.date().isoformat(),
            "years": years, "completeYears": complete_years, "partialYear": partial_year,
            "totalRecords": len(cleaned), "snapRadiusM": SNAP_M,
            "snapSensitivity": {str(k): v for k, v in snap_counts.items()},
            "populationSource": "Statistics Canada, July 1 estimates, Halifax census division (table 17-10-0152-01)",
        },
        "headlines": headlines, "baselines": baselines, "byYear": by_year,
        "topIntersections": top_intersections, "corridors": corridors,
        "collisionTypes": collision_types, "factors": factors,
        "vehicleFactors": vehicle_factors, "pedestrianDetail": pedestrian_detail,
        "when": when, "vulnerable": vuln_detail,
        "searchIntersections": search_inters,
        "dicts": {**area_dicts, "config": enc_config.values, "roadcfg": enc_roadcfg.values,
                  "weather": enc_weather.values, "light": enc_light.values,
                  "road": enc_road.values},
        "collisions": dict(cols),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    out_path = OUT / "app-data.json"
    out_path.write_text(json.dumps(data, separators=(",", ":")))
    manifest.update({"cleaned": len(cleaned), "complete_years": complete_years,
                     "partial_year": partial_year, "coverage_end": last_dt.date().isoformat(),
                     "app_data_bytes": out_path.stat().st_size,
                     "snap_sensitivity": snap_counts})
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(json.dumps(manifest, indent=2))
    print("headlines:", json.dumps(headlines, indent=2))
    print("top intersections:")
    for t in top_intersections[:20]:
        print(f"  {t['harm']:3d} harm ({t['fatal']} fatal) / {t['total']:4d}  {t['name']}")


def build_vehicle_factors(cleaned, complete_years, harm):
    rows = load("involved_vehicle")
    by_sk = {c["sk"]: c for c in cleaned}
    joined = [r for r in rows if r["COLLISION_SK"] in by_sk]
    comp = [r for r in joined if by_sk[r["COLLISION_SK"]]["year"] in complete_years]
    harm_comp = [r for r in comp if harm(by_sk[r["COLLISION_SK"]])]
    out = {"vehicleUnits": len(rows), "joined": len(joined),
           "joinRate": round(len(joined) / len(rows), 4) if rows else 0,
           "completeYearUnits": len(comp), "harmUnits": len(harm_comp), "fields": {}}
    for field in ("DRIVER_ACTION_1", "DRIVER_DISTRACTION", "VEHICLE_MANOEUVRE",
                  "DRIVER_CONDITION_1", "VEHICLE_TRAFFIC_CONTROL"):
        counts = collections.Counter((r.get(field) or "Unknown") for r in harm_comp)
        totals = collections.Counter((r.get(field) or "Unknown") for r in comp)
        out["fields"][field] = [{"value": k, "harmUnits": v, "totalUnits": totals[k]}
                                for k, v in counts.most_common(10)]
    return out


def build_pedestrian_detail(cleaned, complete_years):
    rows = load("involved_pedestrian")
    by_sk = {c["sk"]: c for c in cleaned}
    joined = [r for r in rows if r["COLLISION_SK"] in by_sk]
    out = {"rows": len(rows), "joined": len(joined),
           "joinRate": round(len(joined) / len(rows), 4) if rows else 0, "fields": {}}
    comp = [r for r in joined if by_sk[r["COLLISION_SK"]]["year"] in complete_years]
    out["completeYearRows"] = len(comp)
    # One row per collision (mostly "Not applicable"); the useful subset is
    # rows joined to pedestrian-flagged collisions.
    ped_rows = [r for r in comp if by_sk[r["COLLISION_SK"]]["flags"] & FLAG["ped"]]
    out["pedestrianCollisionRows"] = len(ped_rows)
    for field in ("LOCATION", "ACTION_CONTRIBUTING_FACTORS", "CONDITION_CONTRIBUTING_FACTOR"):
        counts = collections.Counter((r.get(field) or "Unknown") for r in ped_rows)
        out["fields"][field] = [{"value": k, "count": v} for k, v in counts.most_common(10)]
    return out


if __name__ == "__main__":
    main()