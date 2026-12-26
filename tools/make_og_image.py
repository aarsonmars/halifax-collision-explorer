"""Make img/og-image.jpg (1200x630) from a real screenshot of the map.

The headless test browser has no direct internet, so Esri tiles for the
screenshot view are pre-downloaded with Python (which has proxy access)
and served to Chromium from local files via route interception.
Requires local server on :8765. Run: python3 tools/make_og_image.py
"""
import math
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TILES = Path("/tmp/collision-og-tiles")
CENTER = (44.648, -63.59)
ZOOM = 12

def tile_xy(lat, lon, z):
    x = int((lon + 180) / 360 * 2 ** z)
    y = int((1 - math.log(math.tan(math.radians(lat)) +
             1 / math.cos(math.radians(lat))) / math.pi) / 2 * 2 ** z)
    return x, y

def prefetch():
    cx, cy = tile_xy(*CENTER, ZOOM)
    for layer in ("World_Dark_Gray_Base", "World_Dark_Gray_Reference"):
        for dx in range(-4, 5):
            for dy in range(-3, 4):
                x, y = cx + dx, cy + dy
                dest = TILES / layer / str(ZOOM) / str(y) / f"{x}.png"
                if dest.exists():
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                url = (f"https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/"
                       f"{layer}/MapServer/tile/{ZOOM}/{y}/{x}")
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as r:
                    dest.write_bytes(r.read())
    print("tiles prefetched")

def main():
    prefetch()
    from playwright.sync_api import sync_playwright
    def route_handler(route):
        m = re.search(r"Canvas/(\w+)/MapServer/tile/(\d+)/(\d+)/(\d+)", route.request.url)
        if m:
            f = TILES / m.group(1) / m.group(2) / m.group(3) / f"{m.group(4)}.png"
            if f.exists():
                route.fulfill(status=200, content_type="image/png", body=f.read_bytes())
                return
        route.fulfill(status=404, body=b"")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.route("**server.arcgisonline.com/**", route_handler)
        page.goto(f"http://localhost:8765/index.html?lat={CENTER[0]}&lon={CENTER[1]}&r=1500",
                  wait_until="networkidle")
        page.wait_for_selector("#findings .finding")
        page.evaluate(f"map.setView([{CENTER[0]}, {CENTER[1]}], {ZOOM})")
        page.wait_for_timeout(2500)
        page.locator("#map").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        shots = ROOT / "docs" / "screenshots"
        shots.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(shots / "desktop-map-basemap.png"))
        # og image: crop the map element to 1200x630
        box = page.locator("#map").bounding_box()
        page.screenshot(path=str(ROOT / "img" / "og-image.jpg"), type="jpeg", quality=88,
                        clip={"x": box["x"], "y": box["y"],
                              "width": min(1200, box["width"]), "height": 630})
        browser.close()
    print("wrote img/og-image.jpg and docs/screenshots/desktop-map-basemap.png")

if __name__ == "__main__":
    main()
