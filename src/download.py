"""Download HRM open-data collision tables from the ArcGIS REST API.

Reproducible pipeline step 1: fetch raw records (paginated) into data/raw/.
Source: Halifax Regional Municipality open data (ArcGIS org 11XBiaBYA9Ep0yNJ),
Open Government Licence - Halifax. See docs/data-audit.md.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services"
SERVICES = {
    "collisions": "Traffic_Collisions",
    "involved_vehicle": "Traffic_Collisions_Involved_Vehicle",
    "involved_pedestrian": "Traffic_Collisions_Involved_Pedestrian",
    "street_intersections": "Street_Intersections",
}
RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
PAGE = 2000


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "halifax-collision-explorer/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def download(name, service):
    layer = f"{BASE}/{service}/FeatureServer/0"
    meta = get(f"{layer}?f=json")
    fields = [f["name"] for f in meta.get("fields", [])]
    rows, offset = [], 0
    while True:
        q = urllib.parse.urlencode({
            "where": "1=1", "outFields": "*", "returnGeometry": "true",
            "orderByFields": "OBJECTID ASC", "resultOffset": offset,
            "resultRecordCount": PAGE, "f": "json",
        })
        d = get(f"{layer}/query?{q}")
        feats = d.get("features", [])
        for f in feats:
            row = dict(f["attributes"])
            geom = f.get("geometry") or {}
            if "x" in geom:
                row["_x"], row["_y"] = geom["x"], geom["y"]
            rows.append(row)
        print(f"{name}: {len(rows)} rows", flush=True)
        if len(feats) < PAGE:
            break
        offset += PAGE
        time.sleep(0.1)
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{name}.json"
    out.write_text(json.dumps({"service": service, "fields": fields,
                               "description": meta.get("description", ""),
                               "rows": rows}))
    print(f"  -> {out} ({out.stat().st_size/1e6:.1f} MB), {len(rows)} rows")
    return len(rows)


if __name__ == "__main__":
    for name, svc in SERVICES.items():
        download(name, svc)
