"""Build preview.html: single-file version with CSS/JS/data inlined.

Basemap tiles still load from Esri (needs internet), like the other
explorers' previews. Run after build_data.py: python3 tools/make_preview.py
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def main():
    html = (ROOT / "index.html").read_text()
    leaflet_css = (ROOT / "vendor/leaflet.css").read_text()
    app_css = (ROOT / "css/app.css").read_text()
    leaflet_js = (ROOT / "vendor/leaflet.js").read_text()
    app_js = (ROOT / "js/app.js").read_text()
    data = (ROOT / "data/processed/app-data.json").read_text()
    comm = (ROOT / "data/processed/communities.geojson").read_text()
    html = html.replace('<link rel="stylesheet" href="vendor/leaflet.css">',
                        f"<style>{leaflet_css}</style>")
    html = re.sub(r'<link rel="stylesheet" href="css/app\.css[^"]*">',
                  lambda m: f"<style>{app_css}</style>", html)
    html = html.replace('<script src="vendor/leaflet.js"></script>',
                        f"<script>{leaflet_js}</script>")
    html = re.sub(r'<script src="js/app\.js[^"]*"></script>',
                  lambda m: f"<script>window.__COLLISION_DATA__={data};window.__COMMUNITIES__={comm};</script>\n"
                            f"<script>{app_js}</script>", html)
    out = ROOT / "preview.html"
    out.write_text(html)
    print(f"wrote {out} ({out.stat().st_size/1e6:.2f} MB)")

if __name__ == "__main__":
    main()
