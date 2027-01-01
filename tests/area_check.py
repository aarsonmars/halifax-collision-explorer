"""Area tools regression checks against the local preview on port 8765."""
import csv
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

base="http://127.0.0.1:8765/index.html"
out=Path(tempfile.gettempdir())
with sync_playwright() as p:
    browser=p.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
    page=browser.new_page(viewport={"width":1366,"height":810},reduced_motion="reduce")
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    click=page.click
    js=page.evaluate
    page.goto(base+"?area=44.64558,-63.5762&r=100",wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    print(page.inner_text("#feed-card"),errors,flush=True)
    page.wait_for_selector("#tabs button")
    assert js("areaMembers.size>0 && areaMembers.size<state.filtered.length")
    assert js("Math.abs(abovePeers(1,1,0,1)-5/6)<1e-9")
    click('[data-tab="1"]')
    page.screenshot(path=out/"hxPatterns.png")
    click('[data-tab="2"]')
    click('[data-key="action"]')
    assert js("criteria.has('action') && [...areaMembers].every(i=>codes(i,'action').includes(criteria.get('action')))")
    click('[data-drop="action"]')
    click('[data-tab="3"]')
    assert page.locator(".area-grid button").count()==168
    click('.area-grid button:enabled')
    assert js("criteria.has('dow') && criteria.has('hour')")
    click('#advanced')
    click('#clear-criteria')
    click('[data-tab="4"]')
    with page.expect_download() as pdf:
        click("#pdf")
    pdf.value.save_as(out/"hx-export.pdf")
    assert (out/"hx-export.pdf").read_bytes().startswith(b"%PDF")
    click("#pin")
    click("#draw")
    for x,y in [(0.26,0.38),(0.7,0.38),(0.7,0.73),(0.26,0.73)]:
        m=page.locator("#map").bounding_box()
        page.mouse.click(m["x"]+m["width"]*x,m["y"]+m["height"]*y)
    assert js("drawing.length===4 && validRing(drawing) && !validRing([[0,0],[1,1],[1,0],[0,1]])")
    click("#finish")
    assert js("state.community.custom && areaMembers.size>0 && pinned.radius===100")
    assert 'Shared reports' in page.inner_text("#comparison")
    click("#pin")
    click("#advanced")
    page.select_option('[data-field="related"]',label="Yes")
    click('button[value="apply"]')
    assert js("state.filtered.every(i=>flagged(i,'intersection'))")
    count=js("areaMembers.size")
    page.wait_for_timeout(500)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#tabs button")
    assert js("state.community.custom && criteria.has('related') && areaMembers.size")==count
    with page.expect_download() as download:
        click("#csv")
    with open(download.value.path(),encoding="utf-8-sig",newline="") as f:
        rows=list(csv.DictReader(f))
        assert len(rows)==count and all(r["HRM intersection"]=="Yes" for r in rows)
    click("#reset-area")
    page.fill("#search","Brunswick")
    click('[data-street]')
    assert js("state.community.street!==undefined && areaMembers.size>0")
    click("[data-drop]")
    page.fill("#search","Bedford")
    click("[data-place]")
    assert js("state.community.geometry.type.includes('Polygon')")
    page.set_viewport_size({"width":390,"height":844})
    for i in range(5):
        click(f'[data-tab="{i}"]')
        assert js("document.documentElement.scrollWidth<=innerWidth")
    page.goto(base+"?inter=3664",wait_until="domcontentloaded")
    page.wait_for_selector("#tabs button")
    page.wait_for_timeout(550)
    assert js("state.selectedId===4133") and "idType=hrm" in page.url
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#tabs button")
    assert js("state.selectedId===4133")
    page.goto((Path(__file__).resolve().parents[1]/"preview.html").as_uri(),wait_until="domcontentloaded") if os.getenv("TEST_PREVIEW") else None
    page.wait_for_selector("#tabs button")
    assert not errors,errors
    print("Area QA passed",flush=True)
    browser.close()