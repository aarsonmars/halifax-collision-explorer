"""UI QA: load the explorer in headless Chromium, screenshot desktop/phone,
exercise search/filters/layers/popup/URL state, fail on console errors.
Requires a local server: python3 -m http.server 8765 (project root).
Run: python3 tests/ui_check.py
"""
import os, sys, urllib.request
from urllib.parse import urlparse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("EXPLORER_SHOTS",ROOT / "docs" / "screenshots"))
SHOTS.mkdir(parents=True, exist_ok=True)
BASE = "http://localhost:8765/index.html"
errors, results = [], []

def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f" {detail}" if detail and not cond else ""))

with sync_playwright() as p:
    proxy_url = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
    proxy = None
    if proxy_url:
        u = urlparse(proxy_url)
        proxy = {"server": f"{u.scheme}://{u.hostname}:{u.port}",
                 "username": u.username or "", "password": u.password or "",
                 "bypass": "localhost,127.0.0.1"}
    browser = p.chromium.launch(proxy=proxy, channel=os.getenv("BROWSER_CHANNEL"))
    page = browser.new_page(viewport={"width": 1440, "height": 1000})

    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector("#findings .finding")
    page.wait_for_timeout(2500)  # tiles + canvas

    check("findings render", page.locator("#findings .finding").count() == 4)
    check("feed card shows coverage", "49,448" in page.locator("#feed-card").inner_text())
    check("filter note counts", "44,304 collisions shown" in page.locator("#filter-note").inner_text(),
          page.locator("#filter-note").inner_text())
    check("top-20 table rows", page.locator("#intersections-table tbody tr").count() == 20)
    check("panel stats render", "injury collisions" in page.locator("#panel").inner_text()
          and "of which fatal" in page.locator("#panel").inner_text())
    check("findings below map", page.evaluate("document.querySelector('#findings').getBoundingClientRect().top + scrollY > document.querySelector('main.layout').getBoundingClientRect().bottom + scrollY - 5"))
    check("panel defaults to Halifax overall", page.locator("#panel-title").inner_text() == "Halifax overall"
          and "44,304" in page.locator("#panel-stats").inner_text(), page.locator("#panel-title").inner_text())
    page.goto(BASE + "?inter=3664", wait_until="networkidle")
    page.wait_for_selector("#findings .finding"); page.wait_for_timeout(1200)
    check("profile via URL is #1 Armdale", "Armdale" in page.locator("#panel-title").inner_text()
          and "Ranked #1" in page.locator("#panel-sub").inner_text(), page.locator("#panel-title").inner_text())
    check("profile counts 100m circle", "641" in page.locator("#panel-stats").inner_text()
          and "57" in page.locator("#panel-stats").inner_text(), page.locator("#panel-stats").inner_text())
    check("radius default 100m", page.locator("#radius").input_value() == "100")
    check("panel explains two definitions", "nearest intersection" in page.locator("#panel-sub").inner_text()
          and "Within 100 m" in page.locator("#panel-sub").inner_text(), page.locator("#panel-sub").inner_text()[:200])
    check("counts beside percentages", "(" in page.locator("#panel-compare").inner_text() and ") vs" in page.locator("#panel-compare").inner_text(), page.locator("#panel-compare").inner_text()[:200])
    check("profile trend bars", page.locator("#panel-trend .trend-col").count() == 8)
    check("profile top types", page.locator("#panel-types li").count() == 4,
          page.locator("#panel-types").inner_text()[:200])
    check("legend severity colours", "Property damage only" in page.locator("#legend").inner_text())
    page.goto(BASE + "?inter=4244&r=50", wait_until="networkidle")
    page.wait_for_selector("#findings .finding"); page.wait_for_timeout(1200)
    check("small-numbers warning", "Small numbers" in page.locator("#panel-note").inner_text(), page.locator("#panel-note").inner_text())
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector("#findings .finding"); page.wait_for_timeout(1500)
    tile_url = ("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/"
                "World_Dark_Gray_Base/MapServer/tile/13/3015/2418")
    req = urllib.request.Request(tile_url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        tile_ok = r.status == 200 and r.headers.get_content_type().startswith("image/")
    check("basemap tile service reachable (test browser itself has no direct internet)", tile_ok)
    page.screenshot(path=str(SHOTS / "desktop-top.png"))
    page.locator("#intersections-card").scroll_into_view_if_needed()
    page.wait_for_timeout(600)
    page.screenshot(path=str(SHOTS / "desktop-intersections.png"))

    # Table row click selects profile
    page.evaluate("window.scrollTo(0,0)")
    page.locator("#intersections-table tbody tr").nth(1).click()
    page.wait_for_timeout(900)
    check("table row selects profile", "Ranked #2" in page.locator("#panel-sub").inner_text(),
          page.locator("#panel-sub").inner_text()[:160])
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector("#findings .finding"); page.wait_for_timeout(1200)

    # Layer switching
    page.evaluate("window.scrollTo(0,0)")
    page.click("button[data-layer='heat']")
    page.wait_for_timeout(800)
    check("heat legend", "Harm density" in page.locator("#legend").inner_text())
    page.screenshot(path=str(SHOTS / "desktop-heat.png"))
    page.click("button[data-layer='intersections']")
    page.wait_for_timeout(800)
    check("intersection markers", page.locator(".leaflet-interactive").count() > 20)
    page.screenshot(path=str(SHOTS / "desktop-intersections-layer.png"))
    page.click("button[data-layer='points']")

    # Filter: pedestrian only
    page.click("#advanced")
    page.locator("label.chip:has(#f-ped)").click()
    page.click('[value="apply"]')
    page.wait_for_timeout(500)
    note = page.locator("#filter-note").inner_text()
    check("pedestrian filter count", "1,337 collisions shown" in note, note)
    page.click("#advanced")
    page.locator("label.chip:has(#f-ped)").click()
    page.click('[value="apply"]')

    # Year range: include partial
    page.select_option("#year-range", index=3)
    page.wait_for_timeout(500)
    note = page.locator("#filter-note").inner_text()
    check("partial year included", "49,448 collisions shown" in note, note)
    page.select_option("#year-range", index=0)

    # Search
    page.fill("#search", "armdale")
    page.wait_for_timeout(600)
    check("search results", page.locator("#search-results button").count() > 0)
    page.locator("#search-results button[data-i]").first.click()
    page.wait_for_timeout(800)
    check("search selects profile / URL", "inter=" in page.url
          and "Armdale" in page.locator("#panel-title").inner_text(), page.url)

    # URL state reload
    url = page.url
    page.goto(url, wait_until="networkidle")
    page.wait_for_selector("#findings .finding")
    check("URL state reload keeps profile", "Armdale" in page.locator("#panel-title").inner_text(), page.url)

    # Map click popup or nearest-intersection select (click centre of map)
    box = page.locator("#map").bounding_box()
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.wait_for_timeout(600)
    check("map click no crash", True)
    def map_checks(tab, touch=False):
        if tab.is_visible("#tools-toggle"): tab.click("#tools-toggle")
        tab.click("#reset-area")
        tab.click('[data-layer="points"]')
        tab.locator("#map").scroll_into_view_if_needed()
        tab.wait_for_timeout(400)
        check("radius hidden without selection", not tab.is_visible("#radius"))
        box = tab.locator("#map").bounding_box()
        def hit(x,y):
            (tab.touchscreen.tap if touch else tab.mouse.click)(box["x"]+x,box["y"]+y)
        xy=tab.evaluate("""() => {
          const pts=state.filtered.map(i=>map.latLngToContainerPoint(pointOf(i)));
          const {x:w,y:h}=map.getSize();
          const dot=pts.find(p=>p.x>65&&p.x<w-60&&p.y>75&&p.y<h-100);
          for(let x=60;x<w-50;x+=20)for(let y=80;y<h-90;y+=20)
            if(!pts.some(p=>p.distanceTo([x,y])<20))return [dot.x,dot.y,x,y];
        }""")
        centre=tab.evaluate("map.getCenter()")
        hit(*xy[:2])
        tab.wait_for_selector(".leaflet-popup")
        check("dot opens report only",tab.evaluate("!state.selected"))
        tab.evaluate("c=>{map.closePopup();map.stop();map.setView(c,map.getZoom(),{animate:false})}",centre)
        tab.wait_for_timeout(350)
        hit(*xy[2:])
        tab.wait_for_timeout(350)
        check("empty tap places circle",tab.is_visible("#radius"))
        tab.click("#reset-area")
        tab.click("#place")
        tab.locator("#map").scroll_into_view_if_needed()
        box=tab.locator("#map").bounding_box()
        hit(*xy[:2])
        tab.wait_for_timeout(350)
        check("one-time placement over dot",tab.evaluate("p=>!!state.selected && !state.placing && map.latLngToContainerPoint([state.selected.lat,state.selected.lon]).distanceTo(p)<3",xy[:2]))
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#tabs button")
    map_checks(page)
    page.click("#expand-map")
    check("fullscreen",page.evaluate("document.body.classList.contains('map-full')"))
    for base in ["light","satellite","dark"]:
        page.select_option("#base-map",base)
        page.evaluate("map.setView([44.64558,-63.5762],19,{animate:false});void 0")
        page.wait_for_timeout(700)
        check(base+" zoom 19",page.evaluate("map.getZoom()===19 && tiles.getLayers()[0]._tileZoom===(document.querySelector('#map').dataset.base==='satellite'?19:16)"))
        check("metric scale",page.inner_text(".leaflet-control-scale-line").endswith(" m"))
        page.screenshot(path=str(SHOTS / ("detail-"+base+".png")))
        page.wait_for_function("tiles.getLayers()[0].getContainer().querySelector('.leaflet-tile-loaded')",timeout=15000)
        check(base+" tiles",page.evaluate("document.querySelector('#map').dataset.base")==base)
    page.click("#home-view")
    page.keyboard.press("Escape")
    check("exit fullscreen",not page.evaluate("document.body.classList.contains('map-full')"))
    page.evaluate("""() => {
      const seen = new Set();
      for(const i of state.filtered){
        const key=pointOf(i).join();
        if(seen.has(key)){map.setView(pointOf(i),16,{animate:false});openReports(i);break}
        seen.add(key);
      }
    }""")
    page.wait_for_selector(".report-picker")
    page.select_option(".report-picker",index=1)
    check("report picker",page.evaluate("document.querySelector('.report-picker').selectedIndex===1"))
    # Phone
    phone = browser.new_page(viewport={"width": 390, "height": 844},has_touch=True)
    phone.on("pageerror", lambda e: errors.append("phone: " + str(e)))
    phone.goto(BASE, wait_until="networkidle")
    phone.wait_for_selector("#findings .finding")
    phone.wait_for_timeout(2000)
    overflow = phone.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("phone no horizontal overflow", overflow <= 1, f"overflow {overflow}px")
    phone.screenshot(path=str(SHOTS / "phone-top.png"))
    phone.locator("#map").scroll_into_view_if_needed()
    phone.wait_for_timeout(800)
    phone.screenshot(path=str(SHOTS / "phone-map.png"))
    map_checks(phone,True)
    browser.close()

real_errors = [e for e in errors if "ERR_TUNNEL_CONNECTION_FAILED" not in e]
check("no console/page errors (excluding basemap tile tunnel failures in test browser)",
      not real_errors, "; ".join(real_errors[:5]))
failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)