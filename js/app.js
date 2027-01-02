"use strict";
/* Halifax Collision Explorer — where is the harm concentrated, and who bears it?
   Data: HRM Traffic Collisions open data (see Methodology). "Injury collisions"
   includes fatal collisions; a fatal count is a subset, never an addition. */
const fmt = new Intl.NumberFormat("en-CA");
const $ = (s) => document.querySelector(s);
const FLAG = { fatal: 1, injury: 2, ped: 4, bike: 8, impaired: 16, distracted: 32,
               aggressive: 64, young: 128, intersection: 256, dark: 512 };
const COLORS = { fatal: "#ef4444", injury: "#fb923c", pdo: "#22d3ee" };

const params = new URLSearchParams(location.search);
const state = {
  data: null, layer: params.get("layer") || "points",
  selectedId: params.get("inter") !== null ? parseInt(params.get("inter")) : null,
  radius: Math.min(2000, Math.max(50, parseInt(params.get("r")) || 100)),
  placing: false,
  selected: null, // {id, name, lat, lon, rank} once data loads
  yearRange: params.get("years") || null, // set from data meta if absent
  filters: { harmOnly: false, ped: false, bike: false, impaired: false, dark: false },
  filtered: [], // indices into columnar arrays
};
if (params.get("f")) {
  const f = params.get("f");
  state.filters = { harmOnly: f.includes("h"), ped: f.includes("p"), bike: f.includes("b"),
                    impaired: f.includes("i"), dark: f.includes("d") };
}

const map = L.map("map", { preferCanvas: true, maxZoom:19 }).setView([44.648, -63.575], 13);
L.control.scale({metric:true,imperial:false,maxWidth:105,position:"bottomleft"}).addTo(map);
// Keep reference labels above the points on both canvas basemaps.
map.createPane("labels");
map.getPane("labels").style.zIndex = 450;
map.getPane("labels").style.pointerEvents = "none";
let tiles;
function switchBase(mode) {
  const imagery = mode === "satellite";
  const root = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  const canvas = "Canvas/World_" + (mode === "dark" ? "Dark_" : "Light_") + "Gray_";
  const tile = (service, options) => L.tileLayer(root + service + "/MapServer/tile/{z}/{y}/{x}", {maxZoom:19,maxNativeZoom:imagery?19:16,...options});
  const layers = [tile(imagery ? "World_Imagery" : canvas+"Base", {
    attribution: imagery ? "Imagery © Esri, Maxar, Earthstar Geographics and the GIS user community"
      : "Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community"
  })];
  if (!imagery) layers.push(tile(canvas+"Reference", {pane:"labels"}));
  if (tiles) tiles.remove();
  tiles = L.layerGroup(layers).addTo(map);
  map.getContainer().dataset.base = mode;
  if(state.data) canvasLayer.draw();
}
switchBase("dark");
$("#base-map").onchange = e => switchBase(e.target.value);
$("#home-view").onclick = () => {map.closePopup();map.setView([44.648,-63.575],13)};
function expandMap(on) {
  document.body.classList.toggle("map-full",on);
  const button=$("#expand-map");
  button.setAttribute("aria-pressed",on);
  button.title=on?"Exit fullscreen":"Fullscreen";
  button.setAttribute("aria-label",button.title);
  if(on)button.focus();
  map.invalidateSize({animate:false});
}
$("#expand-map").onclick=()=>expandMap(!document.body.classList.contains("map-full"));
document.addEventListener("keydown", e=>{
  if(e.key==="Escape"&&!$("#filters").open&&!drawing&&!state.placing)expandMap(false);
});
for(const [id,target] of [["timeline","time-tools"],["tools-toggle","secondary"]]){
  $("#"+id).onclick=e=>{
    const open=e.currentTarget.getAttribute("aria-expanded")!=="true";
    e.currentTarget.setAttribute("aria-expanded",open);
    if(id==="timeline")$("#"+target).hidden=!open;
    else $("#secondary").classList.toggle("revealed",open);
    if(!open)stopYearPlay();
    map.invalidateSize({animate:false});
  };
}
new ResizeObserver(()=>map.invalidateSize({animate:false,pan:false})).observe($("#map"));

/* ---------- data helpers ---------- */
const C = () => state.data.collisions;
const yearOf = (i) => Math.floor(C().ymd[i] / 10000);
const isHarm = (i) => !!(C().flags[i] & (FLAG.fatal | FLAG.injury));
function yearBounds() {
  const [a, b] = state.yearRange.split("-").map(Number);
  return [a, b];
}
function passesFilters(i) {
  const f = state.filters, fl = C().flags[i];
  if (f.harmOnly && !(fl & (FLAG.fatal | FLAG.injury))) return false;
  if (f.ped && !(fl & FLAG.ped)) return false;
  if (f.bike && !(fl & FLAG.bike)) return false;
  if (f.impaired && !(fl & FLAG.impaired)) return false;
  if (f.dark && !(fl & FLAG.dark)) return false;
  return matchesCriteria(i);
}
function computeFiltered() {
  const [a, b] = yearBounds();
  state.filtered = [];
  for(const road of roadsByName.values())road.shown=0;
  for (let i = 0; i < C().lat.length; i++) {
    const y = yearOf(i);
    if (y >= a && y <= b && passesFilters(i)) {
      state.filtered.push(i);
      const road=roadById[C().street[i]];
      if(road)road.shown++;
    }
  }
  const harm = state.filtered.filter(isHarm).length;
  $("#filter-note").textContent =
    `${fmt.format(state.filtered.length)} collisions shown · ${fmt.format(harm)} injury`;
}
const pct = (x, digits = 1) => (x * 100).toFixed(digits) + "%";

/* ---------- canvas points / heat layer ---------- */
// Cache world coordinates and group identical reports once per filter change.
let pointIndex, indexedRows;
function visibleGroups(bounds) {
  if (indexedRows !== state.filtered) {
    indexedRows = state.filtered;
    pointIndex = new Map();
    const grouped = new Map();
    for (const i of indexedRows) {
      const key = C().lat[i] + "/" + C().lon[i];
      let point = grouped.get(key);
      if (!point) {
        const lat=C().lat[i]/1e5, lon=C().lon[i]/1e5;
        const cell=Math.floor(lat*50)*100000+Math.floor(lon*50);
        if (!pointIndex.has(cell)) pointIndex.set(cell,[]);
        point={i,lat,lon,world:map.project([lat,lon],0),severity:0,count:0,weights:[0,0,0]};
        grouped.set(key,point);
        pointIndex.get(cell).push(point);
      }
      const k=C().flags[i]&FLAG.fatal?2:isHarm(i)?1:0;
      point.weights[k]++;
      point.count++;
      if(k>point.severity){point.i=i;point.severity=k}
    }
  }
  const buckets=[[],[],[]];
  const south=bounds.getSouth(),north=bounds.getNorth(),west=bounds.getWest(),east=bounds.getEast();
  function visit(cell){
    if(!cell)return;
    for(const p of cell)if(p.lat>=south&&p.lat<=north&&p.lon>=west&&p.lon<=east)buckets[p.severity].push(p);
  }
  if((north-south)*(east-west)*2500>pointIndex.size){
    for(const cell of pointIndex.values())visit(cell);
  }else{
    for(let y=Math.floor(south*50);y<=Math.floor(north*50);y++)
      for(let x=Math.floor(west*50);x<=Math.floor(east*50);x++)visit(pointIndex.get(y*100000+x));
  }
  return buckets;
}
const heatSprites=new Map();
function heatSprite(radius,k){
  const key=radius*4+k;
  if(!heatSprites.has(key)){
    const stamp=document.createElement("canvas");
    stamp.width=stamp.height=2*radius;
    const ctx=stamp.getContext("2d"),w=[.03,.1,.4][k];
    const g=ctx.createRadialGradient(radius,radius,0,radius,radius,radius);
    g.addColorStop(0,`rgba(239,68,68,${.5*w})`);
    g.addColorStop(.4,`rgba(249,115,22,${.32*w})`);
    g.addColorStop(1,"rgba(29,78,216,0)");
    ctx.fillStyle=g;ctx.fillRect(0,0,2*radius,2*radius);
    heatSprites.set(key,stamp);
  }
  return heatSprites.get(key);
}
const CanvasLayer = L.Layer.extend({
  onAdd(map) {
    this._map = map;
    this._canvas = L.DomUtil.create("canvas", "collision-canvas");
    this._canvas.style.position = "absolute";
    this._canvas.style.pointerEvents = "none";
    map.getPanes().overlayPane.appendChild(this._canvas);
    map.on("move",this._move,this);
    map.on("zoomend resize moveend",this._move,this);
    this.draw();
  },
  onRemove(map) {
    map.off("move",this._move,this);
    map.off("zoomend resize moveend",this._move,this);
    cancelAnimationFrame(this.frame);
    this.frame=null;
    L.DomUtil.remove(this._canvas);
  },
  _move(){
    if(!this.anchor || !this.pixelOrigin.equals(map.getPixelOrigin()) || this.zoom!==map.getZoom() || !this.size.equals(map.getSize()) ||
       map.containerPointToLayerPoint([0,0]).distanceTo(this.anchor)>this.pad-32)this.draw();
  },
  draw(){
    if(!this._map || this.frame!=null)return;
    this.frame=requestAnimationFrame(()=>{this.frame=null;this._reset()});
  },
  _reset(){
    if(!state.data || !this._map || state.layer==="intersections")return;
    const canvas=this._canvas,ctx=canvas.getContext("2d");
    const size=this.size=map.getSize(),zoom=this.zoom=map.getZoom();
    const pad=this.pad=Math.min(160,Math.max(80,Math.round(size.y*.2)));
    this.pixelOrigin=map.getPixelOrigin().clone();
    this.anchor=map.containerPointToLayerPoint([0,0]);
    const pos=this.anchor.subtract([pad,pad]);
    L.DomUtil.setPosition(canvas,pos);
    const w=size.x+2*pad,h=size.y+2*pad,ratio=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.style.width=w+"px";canvas.style.height=h+"px";
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    const bounds=L.latLngBounds(map.containerPointToLatLng([-pad,-pad]),map.containerPointToLatLng([size.x+pad,size.y+pad]));
    const groups=visibleGroups(bounds),scale=map.getZoomScale(zoom,0),origin=map.getPixelOrigin().add(pos);
    if(state.layer==="heat"){
      const radius=Math.round(Math.max(9,Math.min(30,(zoom-9)*5.5)));
      const sprites=[0,1,2].map(k=>heatSprite(radius,k));
      ctx.globalCompositeOperation="lighter";
      for(const group of groups)for(const p of group){
        const x=Math.round(p.world.x*scale)-origin.x-radius,y=Math.round(p.world.y*scale)-origin.y-radius;
        for(let k=0;k<3;k++)for(let n=0;n<p.weights[k];n++)ctx.drawImage(sprites[k],x,y);
      }
      ctx.globalCompositeOperation="source-over";
      return;
    }
    const base = map.getContainer().dataset.base;
    const light = base === "light", satellite = base === "satellite";
    const t = Math.min(1,Math.max(0,(zoom-10)/9));
    const r = [1 + 4.3*t*t, 1.65 + 4.65*t*t, 2.8 + 4.6*t*t];
    const colors = light ? ["#007996","#d65400","#ae0c32"] : ["#36d9f2","#ff984c","#ff455c"];
    for(const group of groups)for(const p of group){
      const x=Math.round(p.world.x*scale)-origin.x,y=Math.round(p.world.y*scale)-origin.y;
      const {i,severity:k,count}=p;
      const inside = state.community ? areaMembers.has(i) :
        state.selected && zoom >= 14 ? distM(state.selected.lat,state.selected.lon,...pointOf(i))<=state.radius : null;
      const badge = zoom >= 17 && count>1;
      const radius = badge ? Math.max(r[k],count>=10?10:8) : r[k];
      ctx.beginPath();
      ctx.arc(x,y,radius,0,2*Math.PI);
      ctx.globalAlpha = inside===false ? .19 : inside || badge || k===2 ? 1 :
        k===1 ? .94 : Math.min(.94,(satellite || light ? .61 : .4)+.46*t*t);
      ctx.fillStyle=colors[k];
      ctx.fill();
      if (inside || k===2 || zoom>=14 || satellite) {
        ctx.strokeStyle=inside ? (light?"#09243c":"#fff") : light?"#fff":"#0a1525";
        ctx.lineWidth=inside ? 1.55 : zoom>=16 || k===2 ? 1.15 : .65;
        ctx.stroke();
      }
      if (badge) {
        ctx.fillStyle=light?"#fff":"#091423";
        ctx.font="bold 10px system-ui";
        ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.fillText(count,x,y+.5,radius*1.75);
      }
    }
    ctx.globalAlpha = 1;
  },
});
const canvasLayer = new CanvasLayer();

/* ---------- selected intersection highlight ---------- */
let highlight = null, profileCircle = null, circleLabel = null, draggingCentre = false;
function drawHighlight() {
  if (!state.selected) return;
  const ll = [state.selected.lat, state.selected.lon];
  if (profileCircle) profileCircle.setLatLng(ll).setRadius(state.radius)
    .setStyle({ opacity: 1, weight: 2,
                fillOpacity: 0.05 });
  else profileCircle = L.circle(ll, { interactive:false, radius: state.radius, color: "#2dd4bf",
    weight: 2, opacity: 1,
    fillColor: "#2dd4bf", fillOpacity: 0.05 }).addTo(map);
  const labelLl = [ll[0] + state.radius / 111320, ll[1]];
  if (circleLabel) circleLabel.setLatLng(labelLl)
    .setIcon(L.divIcon({ className: "", html: `<div class="circle-label">${state.radius} m</div>`,
      iconSize: [44, 14], iconAnchor: [22, 14] }));
  else circleLabel = L.marker(labelLl, { interactive: false,
    icon: L.divIcon({ className: "", html: `<div class="circle-label">${state.radius} m</div>`,
      iconSize: [44, 14], iconAnchor: [22, 14] }) }).addTo(map);
  if (highlight) { if (!draggingCentre) highlight.setLatLng(ll); }
  else {
    highlight = L.marker(ll, { draggable: true, keyboard: false,
      icon: L.divIcon({ className: "", html: '<div class="centre-handle" title="Drag to move the circle"></div>',
        iconSize: [36, 36], iconAnchor: [18, 18] }) }).addTo(map);
    highlight.on("dragstart", () => { draggingCentre = true; });
    highlight.on("drag", (e) => {
      const c = e.target.getLatLng();
      state.selected = { custom: true, name: "Custom area", lat: c.lat, lon: c.lng };
      state.selectedId = null;
      drawHighlight();
    });
    highlight.on("dragend", () => {
      draggingCentre = false;
      updatePanel(); canvasLayer.draw(); syncUrl();
    });
  }
}
function selectCustomArea(lat, lon) {
  clearCommunity();
  state.selected = { custom: true, name: "Custom area", lat, lon };
  state.selectedId = null;
  drawHighlight(); updatePanel(); canvasLayer.draw(); syncUrl();
}
function selectIntersection(x, { zoom = false, scroll = false } = {}) {
  clearCommunity();
  state.selected = x; state.selectedId = x.id;
  drawHighlight(); updatePanel(); canvasLayer.draw(); syncUrl();
  if (zoom) map.setView([x.lat, x.lon], Math.max(16,map.getZoom()));
  if (scroll) document.querySelector(".map-card").scrollIntoView({ behavior: "smooth" });
}
function distM(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * 111320;
  const dLon = (lon2 - lon1) * 111320 * Math.cos(lat1 * Math.PI / 180);
  return Math.hypot(dLat, dLon);
}

/* Official HRM community boundaries (simplified polygons). */
let communityLayer = null;
function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}
function inCommunity(lon, lat, feature) {
  const g = feature.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.some((poly) => pointInRing(lon, lat, poly[0]) &&
    !poly.slice(1).some((hole) => pointInRing(lon, lat, hole)));
}
function clearCommunity() {
  setPlacement(false);
  stopDrawing();
  state.community = null;
  if (communityLayer) { map.removeLayer(communityLayer); communityLayer = null; }
}
function selectCommunity(feature) {
  clearCommunity();
  state.community = feature;
  state.selected = null; state.selectedId = null;
  if (profileCircle) { map.removeLayer(profileCircle); profileCircle = null; }
  if (circleLabel) { map.removeLayer(circleLabel); circleLabel = null; }
  if (highlight) { map.removeLayer(highlight); highlight = null; }
  if (feature.street !== undefined) {
    const pts = streetPoints(feature.street);
    if (pts.length) map.fitBounds(L.latLngBounds(pts), {padding:[20,20], maxZoom:16});
  } else {
    communityLayer = L.geoJSON(feature, { interactive:false, style: {color:"#2dd4bf",weight:2,fillOpacity:0.06} }).addTo(map);
    map.fitBounds(communityLayer.getBounds(), { padding: [20, 20], maxZoom:16 });
  }
  updatePanel(); canvasLayer.draw(); syncUrl();
}

/* ---------- panel: intersection profile vs HRM baseline ---------- */
function statsFor(indices) {
  const n = indices.length || 1;
  const has = (bit) => indices.filter((i) => C().flags[i] & bit).length;
  const counts = {
    harm: indices.filter(isHarm).length, fatal: has(FLAG.fatal),
    ped: has(FLAG.ped), bike: has(FLAG.bike), impaired: has(FLAG.impaired),
    distracted: has(FLAG.distracted),
    dark: has(FLAG.dark), intersection: has(FLAG.intersection),
  };
  return {
    total: indices.length, ...counts,
    harmShare: counts.harm / n,
    pedShare: counts.ped / n, bikeShare: counts.bike / n,
    impairedShare: counts.impaired / n, distractedShare: counts.distracted / n,
    darkShare: counts.dark / n,
    intersectionShare: counts.intersection / n,
  };
}
function updatePanel() {
  $(".map-floating").hidden = !state.selected || !!drawing;
  const sel = state.selected;
  const comm = state.community;
  const overview = !sel && !comm;
  const mine = areaIndices(currentArea());
  areaMembers = new Set(mine);
  const s = statsFor(mine), base = statsFor(state.filtered);
  const [a, b] = yearBounds();
  const [cy0, cy1] = state.data.headlines.completeYears;
  const commName = comm ? areaName(comm) : null;
  $("#panel-title").textContent = commName || sel?.name || "Halifax overall";
  const scope = comm ? (comm.street !== undefined ? "Primary road name across HRM" : comm.custom ? "Drawn boundary" : "HRM community boundary")
    : overview ? "All HRM" : "Within " + state.radius + " m" + (sel.custom ? "" : " · nearby reports, any road");
  $("#panel-sub").textContent = scope + " · " + periodLabel();
  if(sel && !sel.custom)$("#panel-sub").textContent += " · Ranked #"+sel.rank+" by nearest intersection within 50 m, complete years only.";
  $("#panel-stats").innerHTML = profileStats(s);
  const rows = [
    ["Injury share", s.harm, s.harmShare, base.harmShare],
    ["Pedestrian share", s.ped, s.pedShare, base.pedShare],
    ["Cyclist share", s.bike, s.bikeShare, base.bikeShare],
    ["Impaired share", s.impaired, s.impairedShare, base.impairedShare],
    ["Distracted share", s.distracted, s.distractedShare, base.distractedShare],
    ["Dark/dusk/dawn", s.dark, s.darkShare, base.darkShare],
  ];
  $("#panel-compare").innerHTML = s.total ? pairedBars(rows,overview,s.total,base.total) : "";
  $("#panel-trend").innerHTML = trendLine(mine,a,b);
  // Top collision types among harm here.
  const byType = new Map();
  for (const i of mine) {
    if (!isHarm(i)) continue;
    const name = state.data.dicts.config[C().config[i]];
    byType.set(name, (byType.get(name) || 0) + 1);
  }
  const types = [...byType.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
  $("#panel-types").innerHTML = types.length ? `
    <div class="panel-section"><h3>How people are getting hurt ${overview ? "in Halifax" : comm ? "in " + commName : "here"}</h3>
    <ol>${types.map(([name, n]) => `<li>${name} <span class="place-counts">— ${fmt.format(n)} of ${fmt.format(s.harm)} injury collisions (${pct(n / Math.max(s.harm, 1), 0)})</span></li>`).join("")}</ol></div>` : "";
  const note = $("#panel-note");
  note.className = s.total < 30 ? "note panel-warning" : "note";
  note.textContent = comm
    ? comm.street !== undefined ? "Includes reports with this primary road name across HRM, grouping common road type abbreviations. Names can repeat or refer to separate segments." : comm.custom ? "Counts use the recorded coordinates within your polygon. Check points near its edges." : "Boundary is HRM's official community boundary (simplified for display); a few collisions near the edge may fall either side. Counts are not adjusted for population or traffic volume."
    : overview
    ? "Counts are police-reported collisions, not people: the open data has no person-count or serious-injury field, so injury collisions here include fatal collisions, and the fatal count is part of that total, not added to it. Injury coding changed in 2022 and 2024, so year-to-year harm counts are not perfectly comparable."
    : s.total === 0
    ? "No collisions match the current filters and years inside this circle."
    : s.total < 30
    ? `Small numbers — only ${fmt.format(s.total)} collisions match inside this circle, so shares will jump around. Widen the radius or years, or clear filters, before drawing conclusions.`
    : "Circles for nearby intersections overlap, so a collision can appear in more than one profile — the ranking table avoids that by assigning each collision to its nearest intersection. Counts are not adjusted for traffic volume: a busy intersection will record more harm without necessarily being riskier per trip, and small counts bounce year to year (regression to the mean).";
  renderArea(mine);
  if (state.community) canvasLayer.draw();
}

/* ---------- intersections layer + table ---------- */
let interLayer = null;
function sparkline(values) {
  const max = Math.max(...values, 1), w = 72, h = 22;
  const pts = values.map((v, i) =>
    `${(i / (values.length - 1) * w).toFixed(1)},${(h - 2 - v / max * (h - 5)).toFixed(1)}`).join(" ");
  return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="#fbbf24" stroke-width="1.8"/></svg>`;
}
function renderIntersections() {
  const d = state.data, h = d.headlines;
  const [y0, y1] = h.completeYears;
  const near=C().inter.map((id,i)=>i).filter(i=>C().inter[i]>=0&&isHarm(i)&&yearOf(i)>=y0&&yearOf(i)<=y1);
  const unflagged=near.filter(i=>!flagged(i,"intersection")).length;
  $("#rank-audit").textContent=fmt.format(unflagged)+" of "+fmt.format(near.length)+" nearby injury reports lack HRM’s intersection flag. A nearby crash can involve a driveway or another road. HRM’s flag does not identify a specific junction. Use Filters to check it separately.";
  $("#intersections-intro").innerHTML =
    `For ranking, each collision is assigned to its nearest named street intersection within ` +
    `${d.meta.snapRadiusM} m (no double-counting), ranked by injury collisions, ${y0}–${y1}. ` +
    `The top 20 account for ` +
    `<strong>${fmt.format(h.top20IntersectionHarm)}</strong> of ${fmt.format(h.harmCollisions)} ` +
    `injury collisions (${pct(h.top20ShareOfHarm)}). <span class="chip persistent">Persistent</span> ` +
    `means at least 2 assigned injury collisions in at least 5 of the ${y1 - y0 + 1} complete years. ` +
    `Click a row to zoom in — the profile panel then counts every collision within the circle (default 100 m) around it.`;
  $("#intersections-note").textContent =
    `${pct(h.snappedHarmShare, 0)} of injury collisions fall within ${d.meta.snapRadiusM} m of a named ` +
    `intersection; the rest are mid-block, on highways/ramps, or geocoded away from a junction. ` +
    `Rankings favour busy intersections (no traffic-volume denominator) and small counts bounce year to ` +
    `year — a high rank is a prompt for an engineering review, not proof of a design defect ` +
    `(regression to the mean applies).`;
  const tbody = $("#intersections-table tbody");
  const persistent = (t) => t.byYearHarm.filter((v) => v >= 2).length >= 5;
  tbody.innerHTML = d.topIntersections.slice(0, 20).map((t, i) => `
    <tr data-i="${i}" class="${i >= 10 ? "rank-extra" : ""}" ${i >= 10 ? "hidden" : ""}
      tabindex="0" title="Click to view on the map and see details">
      <td><span class="rank-num">${i + 1}</span>${t.name}${persistent(t) ?
        `<span class="chip persistent" title="At least 2 assigned injury collisions in at least 5 of ${y1 - y0 + 1} complete years">Persistent</span>` : ""}</td>
      <td><strong>${t.harm}</strong></td>
      <td>${t.fatal ? `<span class="chip fatal">${t.fatal} fatal</span>` : "0"}</td>
      <td>${fmt.format(t.total)}</td>
      <td>${t.vulnHarm}</td>
      <td>${sparkline(t.byYearHarm)}</td>
    </tr>`).join("");
  const moreBtn = $("#intersections-more");
  if (moreBtn) moreBtn.onclick = () => {
    const expanded = moreBtn.getAttribute("aria-expanded") === "true";
    tbody.querySelectorAll("tr.rank-extra").forEach((tr) => { tr.hidden = expanded; });
    moreBtn.setAttribute("aria-expanded", String(!expanded));
    moreBtn.textContent = expanded ? "Show 11–20" : "Show fewer";
  };
  tbody.querySelectorAll("tr").forEach((tr) => {
    const go = () => selectIntersection(d.topIntersections[+tr.dataset.i],
      { zoom: true, scroll: true });
    tr.addEventListener("click", go);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  });
  if (interLayer) interLayer.remove();
  interLayer = L.layerGroup(d.topIntersections.slice(0, 60).map((t, i) =>
    L.circleMarker([t.lat, t.lon], {
      bubblingMouseEvents:false, radius: 5 + Math.sqrt(t.harm) * 1.5, color: "#fecaca", weight: 1, renderer: L.svg(),
      fillColor: t.fatal ? COLORS.fatal : COLORS.injury, fillOpacity: 0.75,
    }).on("click", () => selectIntersection(t)).bindPopup(`<strong>#${i + 1} ${t.name}</strong><br>${t.harm} injury, ${t.fatal} fatal / ${fmt.format(t.total)}, ${y0}–${y1}.<br>` +
      `${t.vulnHarm} involved a pedestrian or cyclist.` +
      (persistent(t) ? `<br><span class="chip persistent">Persistent</span>` : ""))));
  if (state.layer === "intersections") interLayer.addTo(map);
}

/* ---------- static sections ---------- */
function barRows(rows, max, visibleCount = Infinity, extraClass = "") {
  return rows.map((r, i) => `
    <div class="bar-row ${i >= visibleCount ? extraClass : ""}" ${i >= visibleCount ? "hidden" : ""}><span class="bar-label">${r.label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(r.value / max * 100).toFixed(1)}%"></div></div>
      <span class="bar-value">${r.text}</span></div>`).join("");
}
function renderEmerging() {
  const d = state.data, cy = d.meta.completeYears;
  const mid = cy[Math.floor(cy.length / 2) - 1];
  const early = new Map(), recent = new Map();
  for (let i = 0; i < C().lat.length; i++) {
    if (!isHarm(i) || C().inter[i] < 0) continue;
    const y = yearOf(i);
    if (y < cy[0] || y > cy[cy.length - 1]) continue;
    const m = y <= mid ? early : recent;
    m.set(C().inter[i], (m.get(C().inter[i]) || 0) + 1);
  }
  const byId = new Map(d.searchIntersections.map((x) => [x.id, x]));
  const rows = [...new Set([...early.keys(), ...recent.keys()])]
    .map((id) => ({ x: byId.get(id), a: early.get(id) || 0, b: recent.get(id) || 0 }))
    .filter((r) => r.x && r.a + r.b >= 10);
  const up = [...rows].sort((p, q) => (q.b - q.a) - (p.b - p.a)).slice(0, 5);
  const down = [...rows].sort((p, q) => (p.b - p.a) - (q.b - q.a)).slice(0, 5);
  $("#emerging-intro").textContent =
    `Injury collisions assigned to each intersection, ${cy[0]}–${mid} versus ${mid + 1}–${cy[cy.length - 1]}. ` +
    `Locations have at least ten nearby injury reports across both periods.`;
  const maxDelta = Math.max(...up.map((r) => r.b - r.a),
    ...down.map((r) => r.a - r.b), 1);
  const draw = (mode) => {
    const rowsForMode = mode === "up" ? up : down;
    $("#emerging-list").innerHTML = rowsForMode.map((r) => {
      const delta = r.b - r.a;
      return `<li>
        <div class="emerging-row">
          <button data-id="${r.x.id}" title="Click to view on the map and see details">${r.x.name}</button>
          <span class="emerging-counts">${r.a} → ${r.b}</span>
          <span class="emerging-delta ${mode}">${delta > 0 ? "+" : ""}${delta}</span>
        </div>
        <div class="emerging-bar"><span class="${mode}" style="width:${Math.abs(delta) / maxDelta * 100}%"></span></div>
      </li>`;
    }).join("");
    document.querySelectorAll("#emerging-list button").forEach((b) =>
      b.addEventListener("click", () => {
        const x = byId.get(+b.dataset.id);
        if (x) selectIntersection(x, { zoom: true, scroll: true });
      }));
  };
  document.querySelectorAll("[data-emerging]").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-emerging]").forEach((x) =>
        x.classList.toggle("active", x === b));
      draw(b.dataset.emerging);
    }));
  draw("up");
}
function renderCharts() {
  const d = state.data, cy = d.meta.completeYears;
  const inComplete = (i) => { const y = yearOf(i); return y >= cy[0] && y <= cy[cy.length - 1]; };
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  let maxCell = 0, peakDay = 0, peakHour = 0, harmTotal = 0;
  const perInter = new Map();
  const pedByYear = new Map(cy.map((y) => [y, 0]));
  const bikeByYear = new Map(cy.map((y) => [y, 0]));
  const bothByYear = new Map(cy.map((y) => [y, 0]));
  const harmByYear = new Map(cy.map((y) => [y, 0]));
  for (let i = 0; i < C().lat.length; i++) {
    if (!inComplete(i) || !isHarm(i)) continue;
    harmTotal++;
    const ymd = C().ymd[i];
    const dow = (new Date(Date.UTC(Math.floor(ymd / 10000),
      Math.floor(ymd / 100) % 100 - 1, ymd % 100)).getUTCDay() + 6) % 7;
    grid[dow][C().hour[i]]++;
    if (grid[dow][C().hour[i]] > maxCell) {
      maxCell = grid[dow][C().hour[i]]; peakDay = dow; peakHour = C().hour[i];
    }
    if (C().inter[i] >= 0) perInter.set(C().inter[i], (perInter.get(C().inter[i]) || 0) + 1);
    harmByYear.set(yearOf(i), harmByYear.get(yearOf(i)) + 1);
    const isPed = !!(C().flags[i] & FLAG.ped), isBike = !!(C().flags[i] & FLAG.bike);
    if (isPed && isBike) bothByYear.set(yearOf(i), bothByYear.get(yearOf(i)) + 1);
    else if (isPed) pedByYear.set(yearOf(i), pedByYear.get(yearOf(i)) + 1);
    else if (isBike) bikeByYear.set(yearOf(i), bikeByYear.get(yearOf(i)) + 1);
  }
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const fullDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const hourLabel = (h) => h === 0 ? "12am" : h === 12 ? "12pm" :
    h < 12 ? `${h}am` : `${h - 12}pm`;
  $("#chart-when").innerHTML =
    `<p class="chart-takeaway">Injury collisions peak on weekday afternoons.</p>` +
    `<p class="muted">Each square is one weekday and hour, ${cy[0]}–${cy[cy.length - 1]}. ` +
    `The darkest square is ${fullDays[peakDay]} around ${hourLabel(peakHour)} ` +
    `(${fmt.format(maxCell)} injury collisions).</p>` +
    `<div class="heatmap"><span></span>` +
    Array.from({ length: 24 }, (_, h) =>
      `<span class="hm-hour">${h % 6 === 0 ? hourLabel(h) : ""}</span>`).join("") +
    grid.map((row, di) => `<span class="hm-day">${days[di]}</span>` + row.map((v, h) =>
      `<span class="hm-cell" title="${fullDays[di]} ${hourLabel(h)} — ${v} injury collisions" ` +
      `style="background:rgba(251,146,60,${(0.06 + 0.94 * v / maxCell).toFixed(2)})"></span>`).join("")).join("") +
    `</div><div class="heat-scale"><span>Fewer</span><span class="heat-scale-bar"></span><span>More</span></div>` +
    `<p class="chart-note">This is a count, not risk per trip: more people are travelling during weekday rush hours.</p>`;

  // Concentration as one 100% bar: where every injury collision falls.
  const sorted = [...perInter.values()].sort((a, b) => b - a);
  const sumTop = (n) => sorted.slice(0, n).reduce((a, b) => a + b, 0);
  const assigned = sorted.reduce((a, b) => a + b, 0);
  const groups = [
    { label: "Top 20 intersections", count: sumTop(20), color: "#ef4444" },
    { label: "Next 80 intersections", count: sumTop(100) - sumTop(20), color: "#fb923c" },
    { label: "Other named intersections", count: assigned - sumTop(100), color: "#2dd4bf" },
    { label: "Not at a named intersection", count: harmTotal - assigned, color: "#64748b" },
  ];
  $("#chart-concentration").innerHTML =
    `<p class="chart-takeaway">Most injury reports fall outside the 20 highest-count clusters.</p>` +
    `<p class="muted">Out of every 100 injury collisions in ${cy[0]}–${cy[cy.length - 1]}, ` +
    `only about ${Math.round(groups[0].count / harmTotal * 100)} are within 50 m of the 20 highest-count locations.</p>` +
    `<div class="concentration-bar" role="img" aria-label="Where injury collisions happen">` +
    groups.map((g) => `<span class="concentration-segment" title="${g.label}: ` +
      `${pct(g.count / harmTotal)} (${fmt.format(g.count)})" ` +
      `style="width:${g.count / harmTotal * 100}%;background:${g.color}"></span>`).join("") +
    `</div><div class="concentration-labels">` +
    groups.map((g) => `<div class="concentration-label">` +
      `<span class="legend-swatch" style="background:${g.color}"></span>` +
      `<span><strong>${pct(g.count / harmTotal)}</strong> ${g.label.toLowerCase()} ` +
      `<span class="muted">(${fmt.format(g.count)})</span></span></div>`).join("") +
    `</div><p class="chart-note">Intersections are assigned within 50 m. “Not at a named intersection” ` +
    `includes mid-block locations, highways and ramps. Fixing the top 20 matters, but it can only ` +
    `touch a small share of total harm.</p>`;

  // Who: pedestrian/cyclist share of each year's injury collisions.
  const shares = cy.map((y) => (pedByYear.get(y) + bikeByYear.get(y) + bothByYear.get(y)) / harmByYear.get(y));
  const maxShare = Math.max(...shares);
  const firstShare = shares[0], lastShare = shares[shares.length - 1];
  $("#chart-who").innerHTML =
    `<p class="chart-takeaway">About 1 in 5 injury collisions involves a pedestrian or cyclist.</p>` +
    `<p class="muted">Percentage of each year's injury collisions involving a pedestrian (orange) ` +
    `or cyclist (teal). The number under each percentage is the collision count.</p>` +
    `<div class="who-bars">` + cy.map((y, k) => {
      const ped = pedByYear.get(y), bike = bikeByYear.get(y), both = bothByYear.get(y);
      const total = ped + bike + both;
      return `<div class="who-col"><span class="who-val">${pct(shares[k])}</span>` +
        `<span class="who-count">${fmt.format(total)} collisions</span>` +
        `<div class="who-stack" style="height:${shares[k] / maxShare * 76}%" ` +
        `title="${y}: ${pct(shares[k])} pedestrian or cyclist (${fmt.format(total)} of ` +
        `${fmt.format(harmByYear.get(y))} injury collisions)">` +
        `<span class="who-segment ped" style="height:${ped / total * 100}%"></span>` +
        `<span class="who-segment bike" style="bottom:${ped / total * 100}%;height:${bike / total * 100}%"></span>` +
        `<span class="who-segment" style="bottom:${(ped + bike) / total * 100}%;height:${both / total * 100}%;background:#a78bfa"></span>` +
        `</div></div>`;
    }).join("") +
    `</div><div class="who-years">` + cy.map((y) => `<span>${y}</span>`).join("") + `</div>` +
    `<div class="chart-legend"><span><i class="legend-swatch" style="background:#fb923c"></i>Pedestrian</span>` +
    `<span><i class="legend-swatch" style="background:#2dd4bf"></i>Cyclist</span>` +
    `<span><i class="legend-swatch" style="background:#a78bfa"></i>Both</span></div>` +
    `<p class="chart-note">The share fell from ${pct(firstShare)} in ${cy[0]} to ${pct(lastShare)} in ` +
    `${cy[cy.length - 1]}, but the count was similar (${fmt.format(pedByYear.get(cy[0]) + bikeByYear.get(cy[0]))} ` +
    `then, ${fmt.format(pedByYear.get(cy[cy.length - 1]) + bikeByYear.get(cy[cy.length - 1]) + bothByYear.get(cy[cy.length - 1]))} now). ` +
    `Injury coding changed in 2022 and 2024, so percentages across years are not perfectly comparable.</p>`;
  document.querySelectorAll("[data-chart]").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-chart]").forEach((x) =>
        x.classList.toggle("active", x === b));
      ["when", "concentration", "who"].forEach((k) =>
        document.getElementById("chart-" + k).hidden = k !== b.dataset.chart);
    }));
}
let hurtSort = "count";
let hurtTab = "types";
function renderHurt() {
  const d = state.data, [y0, y1] = d.headlines.completeYears;
  const byPercent = hurtSort === "percent";
  document.querySelectorAll("[data-hurt-sort]").forEach((b) =>
    b.classList.toggle("active", b.dataset.hurtSort === hurtSort));
  document.querySelectorAll("[data-hurt-tab]").forEach((b) =>
    b.classList.toggle("active", b.dataset.hurtTab === hurtTab));
  $("#hurt-sort").hidden = hurtTab === "driver";
  const sortRows = (rows) => [...rows].sort((a, b) => byPercent ?
    b.harm / b.total - a.harm / a.total : b.harm - a.harm);
  const value = (x) => byPercent ? x.harm / x.total * 100 : x.harm;
  const sortNote = byPercent ?
    "Sorted by the percentage that caused injury — severity when it happens." :
    "Sorted by number of injury collisions — where the total burden is. Percentages show severity when it happens.";
  if (hurtTab === "driver") {
    $("#hurt-heading").textContent = "Driver actions in injury collisions";
    $("#hurt-sort-note").textContent =
      `Vehicle units in injury collisions, ${y0}–${y1}. One collision can involve several vehicles.`;
    const act = (d.vehicleFactors?.fields.DRIVER_ACTION_1 || [])
      .filter((x) => !/unknown|none|not applicable/i.test(x.value)).slice(0, 8);
    $("#hurt-list").innerHTML = barRows(act.map((x) => ({
      label: x.value, value: x.harmUnits,
      text: `${fmt.format(x.harmUnits)} vehicles`,
    })), act[0]?.harmUnits || 1);
    return;
  }
  const shortType = (name) => name
    .replace("Multiple vehicle - ", "")
    .replace("Single vehicle - hit a moving or stationary object on road surface", "Single vehicle: hit object")
    .replace("Single vehicle - ", "Single vehicle: ")
    .replace("one crossing path of other to the left", "crossing path, left")
    .replace("one crossing path of other to the right", "crossing path, right")
    .replace("left turn across opposing traffic", "left turn across traffic")
    .replace("right turn, including turning conflicts", "right turn")
    .replace(/^./, (ch) => ch.toUpperCase());
  const rows = hurtTab === "types" ?
    sortRows(d.collisionTypes.filter((x) => x.name !== "Unknown")).slice(0, 8) :
    sortRows(d.factors).slice(0, 8);
  $("#hurt-heading").textContent = hurtTab === "types" ?
    (byPercent ? "Collision types, by injury share" : "Collision types, by injury count") :
    (byPercent ? "Contributing factors, by injury share" : "Contributing factors, by injury count");
  $("#hurt-sort-note").textContent = sortNote;
  $("#hurt-list").innerHTML = barRows(rows.map((x) => ({
    label: hurtTab === "types" ? shortType(x.name) : x.name,
    value: value(x),
    text: `${fmt.format(x.harm)} injury / ${fmt.format(x.total)} (${pct(x.harm / x.total, 0)})`,
  })), Math.max(...rows.map(value)));
}
function renderStatic() {
  const d = state.data, h = d.headlines, [y0, y1] = h.completeYears;
  $("#feed-card").innerHTML =
    `<strong>${fmt.format(d.meta.totalRecords)} collisions · ${d.meta.coverageStart.slice(0, 4)}–${d.meta.coverageEnd}</strong>` +
    `HRM open data, police-reported. ${d.meta.partialYear} is a partial year (to ${d.meta.coverageEnd}) ` +
    `and is excluded from headline numbers.`;
  $("#findings").innerHTML = `
    <div class="finding"><div class="number red">${fmt.format(h.harmCollisions)}</div>
      <p>injury, ${h.fatalCollisions} fatal / ${fmt.format(h.totalCollisions)} reported, ${y0}–${y1}.</p></div>
    <div class="finding"><div class="number amber">${pct(h.intersectionRelatedHarmShare, 0)}</div>
      <p>of injury collisions carry the HRM intersection flag. Separately, the top 20 proximity clusters contain ` +
      `${pct(h.top20ShareOfHarm)} of all harm.</p></div>
    <div class="finding"><div class="number purple">${pct(h.vulnShareHarm, 0)}</div>
      <p>of harm involved a pedestrian or cyclist, though they are only ${pct(h.vulnShareCollisions)} of ` +
      `collisions. ${pct(h.vulnHarmRate, 0)} of their collisions were injury collisions, vs ` +
      `${pct(h.overallHarmRate, 0)} overall.</p></div>
    <div class="finding"><div class="number">${pct(h.darkHarmShare, 0)}</div>
      <p>of injury collisions happened in darkness, dusk or dawn.</p></div>`;

  renderIntersections();
  renderEmerging();
  renderCharts();

  const corr = d.corridors;
  $("#corridors").innerHTML = barRows(corr.map((c) => ({
    label: c.name, value: c.harm,
    text: `${c.harm} injury, ${c.fatal} fatal / ${fmt.format(c.total)}`,
  })), corr[0].harm, 10, "corridor-extra");
  const corrBtn = $("#corridors-more");
  if (corrBtn) corrBtn.onclick = () => {
    const expanded = corrBtn.getAttribute("aria-expanded") === "true";
    document.querySelectorAll(".corridor-extra").forEach((row) => { row.hidden = expanded; });
    corrBtn.setAttribute("aria-expanded", String(!expanded));
    corrBtn.textContent = expanded ? "Show 11–15" : "Show fewer";
  };

  renderHurt();
  const unknownType = d.collisionTypes.find((t) => t.name === "Unknown");
  $("#types-note").textContent =
    `Collision type is missing for ${unknownType ? fmt.format(unknownType.total) : 0} collisions (${y0}–${y1}). ` +
    `Factor flags overlap (a collision can be both distracted and aggressive) and reflect police coding at the scene.`;

  // Trends as line charts: change over time reads better than bars here.
  const lineChart = ({ values, labels, maxY, yTicks, formatValue, ariaLabel,
    annotations = [], valueLabels = true }) => {
    const W = 560, H = 230, left = 42, right = 14, top = 24, bottom = 34;
    const iw = W - left - right, ih = H - top - bottom;
    const x = (i) => left + i / Math.max(values.length - 1, 1) * iw;
    const y = (v) => top + ih - v / maxY * ih;
    const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const area = `${left},${top + ih} ${pts} ${x(values.length - 1)},${top + ih}`;
    return `<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ariaLabel}">` +
      yTicks.map((v) => `<line class="grid" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/>` +
        `<text x="${left - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("") +
      `<polygon class="area" points="${area}"/><polyline class="series" points="${pts}"/>` +
      annotations.map((a) => `<line class="annotation" x1="${x(a.index)}" x2="${x(a.index)}" ` +
        `y1="${top}" y2="${top + ih}"/><text x="${x(a.index) + 4}" y="${top + 11}">${a.label}</text>`).join("") +
      values.map((v, i) => `<circle class="point" cx="${x(i)}" cy="${y(v)}" r="4">` +
        `<title>${labels[i]}: ${formatValue(v)}</title></circle>` +
        (valueLabels ? `<text class="value" x="${x(i) + (i === 0 ? 9 : 0)}" y="${y(v) - 10}" text-anchor="${i === 0 ? "start" : "middle"}">${formatValue(v)}</text>` : "") +
        (labels[i] ? `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${labels[i]}</text>` : "")).join("") +
      `<line class="axis" x1="${left}" x2="${W - right}" y1="${top + ih}" y2="${top + ih}"/></svg>`;
  };
  const completeYears = d.meta.completeYears;
  $("#trend-rate").innerHTML = lineChart({
    values: completeYears.map((y) => d.byYear[y].ratePer100k),
    labels: completeYears.map(String),
    maxY: 250, yTicks: [0, 50, 100, 150, 200, 250],
    formatValue: (v) => Math.round(v),
    ariaLabel: "Line chart of injury collisions per 100,000 residents by year",
    annotations: [
      { index: completeYears.indexOf(2022), label: "coding" },
      { index: completeYears.indexOf(2024), label: "coding" },
    ],
  });
  $("#trend-rate-note").textContent =
    `Each point is injury collisions per 100,000 residents (Statistics Canada July 1 estimates, ` +
    `Halifax census division — the denominator HRM uses). ${d.meta.partialYear} is partial and has ` +
    `no official population estimate yet, so it is not plotted. Dashed lines mark injury-coding ` +
    `changes in 2022 and 2024: jumps partly reflect reporting, not only safety. The 2020 dip ` +
    `coincides with COVID-19 travel reductions.`;
  const hourLabels = d.when.byHourHarm.map((_, h) =>
    h === 0 ? "12am" : h === 6 ? "6am" : h === 12 ? "12pm" : h === 18 ? "6pm" : h === 23 ? "11pm" : "");
  $("#trend-when").innerHTML =
    `<p class="note">Injury collisions by hour of day, ${y0}–${y1}.</p>` +
    lineChart({
      values: d.when.byHourHarm, labels: hourLabels,
      maxY: 700, yTicks: [0, 200, 400, 600],
      formatValue: (v) => fmt.format(v),
      ariaLabel: "Line chart of injury collisions by hour of day",
      valueLabels: false,
    });
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const peakMonth = d.when.byMonthHarm.indexOf(Math.max(...d.when.byMonthHarm));
  const peakHour = d.when.byHourHarm.indexOf(Math.max(...d.when.byHourHarm));
  $("#trend-when-note").textContent =
    `The line peaks at ${peakHour > 12 ? peakHour - 12 + "pm" : peakHour + "am"} ` +
    `(${fmt.format(d.when.byHourHarm[peakHour])} injury collisions) and harm is highest in ` +
    `${monthNames[peakMonth]}. Winter months produce many collisions but a smaller share of ` +
    `injuries; late-evening collisions are fewer and more severe.`;

  const v = d.vulnerable;
  $("#vulnerable").innerHTML = `<div class="two-col">` +
    [["Pedestrians", v.pedestrian], ["Cyclists", v.cyclist]].map(([label, x]) => `
      <div><h3>${label}</h3>
      <div class="stat-grid">
        <div class="stat"><strong>${fmt.format(x.total)}</strong><span>collisions, ${y0}–${y1}</span></div>
        <div class="stat"><strong style="color:var(--injury)">${fmt.format(x.harm)}</strong><span>injury, ${x.fatal} fatal</span></div>
        <div class="stat"><strong>${pct(x.harm / x.total, 0)}</strong><span>were injury collisions</span></div>
        <div class="stat"><strong>${pct(x.darkShare, 0)}</strong><span>in dark / dusk / dawn</span></div>
      </div>
      <p class="note">${pct(x.intersectionShare, 0)} of their injury collisions were intersection-related. ` +
      `Yearly counts: ${x.byYear.join(", ")}.</p></div>`).join("") + `</div>`;

  $("#method-grid").innerHTML = `
    <details class="method-item" open><summary>Data</summary><p>Halifax Regional Municipality Traffic Collisions open data
      (${d.meta.coverageStart} to ${d.meta.coverageEnd}, ${fmt.format(d.meta.totalRecords)} records after cleaning),
      plus Involved Vehicle, Involved Pedestrian and Street Intersections tables. Police-reported collisions on public roads;
      minor collisions that were never reported are absent, and recent months are incomplete because files
      close with a lag. ${d.meta.partialYear} is partial and excluded from headlines and rankings.</p></details>
    <details class="method-item"><summary>What "injury collisions" means</summary><p>Injury collisions include fatal collisions:
      collisions flagged with a fatality or a non-fatal injury. Where a fatal count appears beside an
      injury count, it is already included in that injury count — it is not added to it. The open data does not distinguish serious from minor injury and counts collisions,
      not people — one collision can injure several people. HRM's Road Safety Strategy goal (downward trend
      in fatal + serious injury rate per 100,000 residents, Vision Zero by 2038) uses validated severity
      data that is not in this open table, so rates here cover <em>all</em> injury collisions, including fatal ones, and will read higher.</p></details>
    <details class="method-item"><summary>Area analysis and screening</summary><p>Map filters apply to area tabs and exports. Citywide charts and proximity ranks use all complete years. Circles and polygons use recorded coordinates. A road search uses the primary street name across HRM. Shared reports count in both comparison areas. Pinning holds the boundary while both areas follow filter changes.</p>
    <p>Vehicle movements and both driver-action fields are linked by collision key. Bars count a report once per category. Different vehicles may contribute actions and movements. A missing action is not proof of safe driving. Arrows are generic illustrations.</p>
    <p>For each configuration we compare the local share with the rest of filtered HRM using independent beta posteriors with uniform priors. This exploratory screen does not adjust for exposure, clustering, road type or repeated testing. The selected collision type disables this comparison. Prompts require three reports and field verification.</p></details>
    <details class="method-item"><summary>Intersections &amp; corridors</summary><p>Each collision is assigned to the nearest named street
      intersection within ${d.meta.snapRadiusM} m (nearest only). Sensitivity: ` +
      Object.entries(d.meta.snapSensitivity).map(([r, n]) => `${r} m → ${fmt.format(n)} matched`).join("; ") +
      `. Corridors group by the recorded street name. Neither ranking adjusts for traffic volume, street
      length, or pedestrian/cyclist exposure, and both are subject to regression to the mean.</p></details>
    <details class="method-item"><summary>Ranking vs profile</summary><p>Two definitions, labelled where they appear. The high-injury
      ranking assigns each collision to its nearest named intersection within ${d.meta.snapRadiusM} m, so
      nothing is double-counted and shares of total harm are meaningful. The profile panel counts every
      collision inside a circle around the selected intersection (default 100 m, adjustable 50–2,000 m),
      including approach collisions; nearby circles overlap, so profile totals can differ from the table’s
      and a collision can appear in several profiles. Neither adjusts for traffic volume. The harm-heat
      layer weights fatal collisions most, then injury, then property-damage-only; it is a visualization
      weight, not a risk score. Points are drawn for every filtered collision in view — fatal and injury
      points are never sampled out.</p></details>
    <details class="method-item"><summary>Population</summary><p>${d.meta.populationSource}. The census division is HRM plus four small
      reserves (~0.06% difference) and matches the denominator in HRM's Road Safety Annual Report.
      No rate is shown for ${d.meta.partialYear} until Statistics Canada publishes the estimate.</p></details>
    <details class="method-item"><summary>Licence</summary><p>Contains information licensed under the Open Government Licence – Halifax.
      Basemap © Esri, HERE, Garmin, OpenStreetMap contributors. Built by Sagar Bhandari; not an HRM product.</p></details>`;
  $("#footer").innerHTML =
    `Halifax Collision Explorer · Data: HRM open data (Open Government Licence – Halifax), ` +
    `Statistics Canada population estimates · Basemap: Esri dark gray · ` +
    `Methodology and limits above — counts describe reported harm, not risk per trip.`;
}

/* ---------- legend / layer switching ---------- */
function renderLegend() {
  const ranked = state.layer === "intersections";
  $("#filter-note").hidden = ranked;
  $("#legend").innerHTML = ranked
    ? '<span>Top 60 locations · all complete years · red indicates a fatality</span>'
    : state.layer === "heat"
    ? '<span><i class="heat-grad"></i>Harm density · fatalities weighted highest</span>'
    : '<span><i class="swatch-dot fatal-dot"></i>Fatal</span><span><i class="swatch-dot injury-dot"></i>Injury</span><span><i class="swatch-dot pdo-dot"></i>Property damage only</span>';
}
function setLayer(layer) {
  setPlacement(false);
  stopDrawing();
  state.layer = layer;
  if (state.data) $("#filter-note").title = layer === "intersections" ? "Ranks use all complete years" : "";
  document.querySelectorAll("[data-layer]").forEach((b) =>
    b.classList.toggle("active", b.dataset.layer === layer));
  if (layer === "intersections") {
    if (map.hasLayer(canvasLayer)) map.removeLayer(canvasLayer);
    if (interLayer && !map.hasLayer(interLayer)) interLayer.addTo(map);
  } else {
    if (interLayer && map.hasLayer(interLayer)) map.removeLayer(interLayer);
    if (!map.hasLayer(canvasLayer)) canvasLayer.addTo(map);
    canvasLayer.draw();
  }
  renderLegend(); syncUrl();
}

/* ---------- popup / map click ---------- */
function collisionPopup(i) {
  const d = state.data, ymd = C().ymd[i];
  const date = `${Math.floor(ymd / 10000)}-${String(Math.floor(ymd / 100) % 100).padStart(2, "0")}-${String(ymd % 100).padStart(2, "0")}`;
  const fl = C().flags[i];
  const tags = [];
  if (fl & FLAG.fatal) tags.push('<span class="chip fatal">fatality</span>');
  else if (fl & FLAG.injury) tags.push('<span class="chip injury">injury</span>');
  if (fl & FLAG.ped) tags.push("pedestrian");
  if (fl & FLAG.bike) tags.push("cyclist");
  if (fl & FLAG.impaired) tags.push("impaired");
  if (fl & FLAG.distracted) tags.push("distracted");
  return `<strong>${esc(d.dicts.road[C().road[i]])}</strong><br>${tags.join(" · ") || "property damage only"}
    <table class="popup-table">
    <tr><td>Date</td><td>${date}, ${String(C().hour[i]).padStart(2, "0")}:00 hour</td></tr>
    <tr><td>Type</td><td>${d.dicts.config[C().config[i]]}</td></tr>
    <tr><td>Road</td><td>${d.dicts.roadcfg[C().roadcfg[i]]}</td></tr>
    <tr><td>Light / weather</td><td>${d.dicts.light[C().light[i]]} / ${d.dicts.weather[C().weather[i]]}</td></tr>
    </table>${eventDetails(i)}`;
}
function openReports(best) {
  const matches = state.filtered.filter(i => C().lat[i]===C().lat[best] && C().lon[i]===C().lon[best]).reverse();
  const content=document.createElement("div");
  const report=document.createElement("div");
  const popup=L.popup({maxHeight:Math.max(155,Math.min(360,map.getSize().y-110))});
  if(matches.length>1){
    const s=statsFor(matches);
    const heading=document.createElement("strong");
    heading.textContent=matches.length+" collisions at this point";
    const summary=document.createElement("div");
    summary.textContent=s.harm+" injury (incl. "+s.fatal+" fatal) · "+(s.total-s.harm)+" property damage";
    const select=document.createElement("select");
    select.setAttribute("aria-label","Collision report");
    select.className="report-picker";
    matches.forEach((i,k)=>{
      const date=String(C().ymd[i]).replace(/(....)(..)(..)/,"$1-$2-$3");
      select.add(new Option((k+1)+" · "+date+" · "+severity(i),i));
    });
    select.onchange=()=>{report.innerHTML=collisionPopup(+select.value);popup.update()};
    content.append(heading,summary,select);
  }
  report.innerHTML=collisionPopup(matches[0]);
  content.append(report);
  popup.setLatLng(pointOf(best)).setContent(content).openOn(map);
}
map.on("click", (e) => {
  if (!state.data) return;
  if (drawing) {addVertex(e.latlng);return;}
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (state.placing || state.layer !== "points") {
    selectCustomArea(e.latlng.lat, e.latlng.lng);
    return;
  }
  // Hit test: nearest filtered point within a finger-friendly
  // tolerance on touch, tighter for a mouse cursor.
  let best = -1, bestD = coarse ? 15 : map.getZoom()>=17 ? 10 : 7;
  const clickPt = map.latLngToContainerPoint(e.latlng);
  const bounds = map.getBounds();
  for (const i of state.filtered) {
    const lat = C().lat[i] / 100000, lon = C().lon[i] / 100000;
    if (!bounds.contains([lat, lon])) continue;
    const p = map.latLngToContainerPoint([lat, lon]);
    const d = Math.hypot(p.x - clickPt.x, p.y - clickPt.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best >= 0) {
    openReports(best);
  } else selectCustomArea(e.latlng.lat,e.latlng.lng);
});

/* ---------- controls ---------- */
let urlTimer = null;
function syncUrl(immediate=false) {
  clearTimeout(urlTimer);
  const writeUrl = () => {
    const p = new URLSearchParams();
    if (state.selectedId !== null) {p.set("inter", state.selectedId); p.set("idType","hrm");}
    else if (state.selected && state.selected.custom)
      p.set("area", state.selected.lat.toFixed(5) + "," + state.selected.lon.toFixed(5));
    if (state.radius !== 100) p.set("r", state.radius);
    p.set("layer", state.layer); p.set("years", state.yearRange);
    const f = (state.filters.harmOnly ? "h" : "") + (state.filters.ped ? "p" : "") +
              (state.filters.bike ? "b" : "") + (state.filters.impaired ? "i" : "") +
              (state.filters.dark ? "d" : "");
    if (f) p.set("f", f);
    saveAreaParams(p);
    if(location.protocol!=="file:")history.replaceState(null, "", "?" + p.toString());
  };
  if(immediate)writeUrl();else urlTimer=setTimeout(writeUrl,300);
}
function refresh() { if(!state.data)return; map.closePopup(); computeFiltered(); canvasLayer.draw(); updatePanel(); syncUrl(); }

document.querySelectorAll("[data-layer]").forEach((b) =>
  b.addEventListener("click", () => setLayer(b.dataset.layer)));
function setPlacement(active) {
  state.placing = active;
  $("#place").textContent = active ? "Cancel selection" : "Select area";
  $("#place").setAttribute("aria-pressed", active);
  $("#map").classList.toggle("placing", active);
}
$("#place").onclick = () => {
  if (!state.data) return;
  stopDrawing();
  map.closePopup();
  if (state.layer === "intersections") setLayer("points");
  if(innerWidth<=900 && !state.placing)collapseProfile(true);
  setPlacement(!state.placing);
};
document.addEventListener("keydown", e => {
  if (e.key === "Escape") setPlacement(false);
});
$("#radius").value = state.radius;
$("#radius-value").textContent = state.radius + " m";
$("#radius").addEventListener("input", (e) => {
  state.radius = +e.target.value;
  $("#radius-value").textContent = state.radius + " m";
  drawHighlight(); canvasLayer.draw(); updatePanel(); syncUrl();
});
for (const [id, key] of [["f-fatal-injury", "harmOnly"], ["f-ped", "ped"], ["f-bike", "bike"],
                         ["f-impaired", "impaired"], ["f-dark", "dark"]]) {
  const el = document.getElementById(id);
  el.checked = state.filters[key];
  el.dataset.flag=key;
}
$("#year-range").addEventListener("change", (e) => {
  stopYearPlay(); state.yearRange = e.target.value; syncYearSlider(); refresh();
});
/* Year slider + play: scrub or animate one year at a time on the map.
   "All years" returns to the complete-years range. */
let yearPlayTimer = null;
function stopYearPlay() {
  if (yearPlayTimer) { clearInterval(yearPlayTimer); yearPlayTimer = null; }
  const b = $("#year-play"); if (b) b.textContent = "▶";
}
function syncYearSlider() {
  if (!state.data) return;
  const [a, b] = yearBounds();
  const slider = $("#year"), label = $("#year-value");
  if (a === b) {
    slider.value = a;
    slider.style.background = "linear-gradient(#2a3a5c, #2a3a5c)";
    slider.style.backgroundSize = "100% 4px";
    slider.style.backgroundRepeat = "no-repeat";
    slider.style.backgroundPosition = "center";
    label.textContent = a + (a === state.data.meta.partialYear ? " (partial)" : "");
  } else {
    slider.value = b;
    const years = state.data.meta.years;
    const span = years[years.length - 1] - years[0];
    const p1 = (a - years[0]) / span * 100, p2 = (b - years[0]) / span * 100;
    slider.style.background =
      `linear-gradient(to right, transparent ${p1}%, #2dd4bf ${p1}%, #2dd4bf ${p2}%, transparent ${p2}%), linear-gradient(#2a3a5c, #2a3a5c)`;
    slider.style.backgroundSize = "100% 4px";
    slider.style.backgroundRepeat = "no-repeat";
    slider.style.backgroundPosition = "center";
    label.textContent = `${a}–${b}`;
  }
}
function setSingleYear(y) {
  state.yearRange = `${y}-${y}`;
  const sel = $("#year-range"); if (sel) sel.value = state.yearRange;
  syncYearSlider(); refresh();
}
$("#year").addEventListener("input", (e) => { stopYearPlay(); setSingleYear(+e.target.value); });
$("#year-all").addEventListener("click", () => {
  stopYearPlay();
  if (!state.data) return;
  const cy = state.data.meta.completeYears;
  state.yearRange = `${cy[0]}-${cy[cy.length - 1]}`;
  $("#year-range").value = state.yearRange;
  syncYearSlider(); refresh();
});
$("#year-play").addEventListener("click", () => {
  if (!state.data) return;
  if (yearPlayTimer) { stopYearPlay(); return; }
  const years = state.data.meta.years;
  const [a, b] = yearBounds();
  let y = (a === b && years.includes(a)) ? a : years[0] - 1;
  $("#year-play").textContent = "❚❚";
  const step = () => {
    y += 1;
    if (y > years[years.length - 1]) { stopYearPlay(); return; }
    setSingleYear(y);
  };
  step();
  yearPlayTimer = setInterval(step, 1300);
});

/* Search: local intersection index (no external geocoder). */
const searchInput = $("#search"), searchResults = $("#search-results");
/* Curated neighbourhoods/communities: people search "Bedford", not a
   cross-street. Selecting one flies there and drops a 1 km custom area. */
const PLACES = [
  ["Halifax", 44.6488, -63.5752], ["Downtown Halifax", 44.6488, -63.5752], ["North End Halifax", 44.6620, -63.5950],
  ["South End Halifax", 44.6300, -63.5800], ["West End Halifax", 44.6450, -63.6050],
  ["Fairview", 44.6600, -63.6300], ["Clayton Park", 44.6600, -63.6600],
  ["Spryfield", 44.6100, -63.6200], ["Armdale", 44.6400, -63.6200],
  ["Bedford", 44.7320, -63.6600], ["West Bedford", 44.7200, -63.7000],
  ["Lower Sackville", 44.7800, -63.6800], ["Middle Sackville", 44.8000, -63.6900],
  ["Upper Sackville", 44.8300, -63.7000], ["Fall River", 44.8200, -63.6100],
  ["Hammonds Plains", 44.7400, -63.7600], ["Timberlea", 44.6500, -63.7200],
  ["Tantallon", 44.6700, -63.8600], ["Dartmouth", 44.6800, -63.5600],
  ["Downtown Dartmouth", 44.6650, -63.5650], ["Cole Harbour", 44.6600, -63.4900],
  ["Eastern Passage", 44.6100, -63.4900], ["Woodside", 44.6300, -63.5300],
  ["Burnside", 44.7100, -63.5900], ["Windsor Junction", 44.8000, -63.6200],
  ["Musquodoboit Harbour", 44.7900, -63.1500], ["Sheet Harbour", 44.9200, -62.5300],
];
const searchIcons = {
  place: '<path d="M4 7l10-4 7 7-4 10-13-3Z"/><circle cx="4" cy="7" r="1.6"/><circle cx="17" cy="20" r="1.6"/>',
  street: '<path d="M8 3L4 21M16 3l4 18M12 3v3m0 5v3m0 5v2"/>',
  i: '<path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>'
};
const junctionLabel = x => x.name.split("/").map(fullRoadName).join(" × ");
function searchLabel(name,terms){
  const lower=name.toLowerCase();
  for(const term of terms){
    const start=lower.indexOf(term);
    if(start<0)continue;
    const end=start+term.length;
    return esc(name.slice(0,start))+"<mark>"+esc(name.slice(start,end))+"</mark>"+esc(name.slice(end));
  }
  return esc(name);
}
searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  if (q.length < 3 || !state.data) { searchResults.hidden = true; return; }
  const key=q.split(/[×/]/).map(roadKey).join(" / ");
  const exactFirst=(a,b)=>Number(b.key===key)-Number(a.key===key);
  const placeHits = PLACES.filter(([name]) => name.toLowerCase().includes(q))
    .sort(([a],[b])=>Number(b.toLowerCase()===q)-Number(a.toLowerCase()===q)).slice(0,3);
  const streets = [...roadsByName.values()]
    .filter(r=>r.key!=="unknown" && (r.key.includes(key)||r.aliases.some(a=>a.includes(q))))
    .sort((a,b)=>exactFirst(a,b)||a.name.length-b.name.length).slice(0,3);
  const hits = junctionSearch.filter(r=>r.key.includes(key)||r.raw.includes(q))
    .sort(exactFirst).slice(0,8-placeHits.length).map(r=>r.x);
  const terms=[key.replaceAll(" / "," × "),q];
  const rows=[];
  function addResult(type,id,name,detail){
    const exact=terms.includes(name.toLowerCase());
    const html=`<button data-${type}="${id}">
      <svg aria-hidden="true" viewBox="0 0 24 24">${searchIcons[type]}</svg>
      <span>${searchLabel(name,terms)}<small>${esc(detail)}</small></span></button>`;
    rows.push({exact,html});
  }
  placeHits.forEach(([name],i)=>{
    const boundary=state.communities?.some(f=>f.properties.GSA_NAME===name.toUpperCase());
    addResult("place",i,name,boundary?"Area · Community boundary":"Area · 1 km radius");
  });
  hits.forEach((x,i)=>addResult("i",i,junctionLabel(x),
    `Intersection · ${x.harm} injury collision${x.harm===1?"":"s"}`));
  streets.forEach(({id,name,count,shown})=>addResult("street",id,name,
    `Road · ${fmt.format(shown)} of ${fmt.format(count)} collision${count===1?"":"s"} match${count===1?"es":""} filters`));
  searchResults.innerHTML=rows.sort((a,b)=>b.exact-a.exact).map(r=>r.html).join("")
    || "<button disabled>No match</button>";
  searchResults.scrollTop=0;
  for(const b of allNodes("[data-street]"))b.onclick=()=>{
    selectCommunity({street:+b.dataset.street});searchInput.value=roadById[+b.dataset.street].name;searchResults.hidden=true;setLayer("points");
  };
  searchResults.hidden = false;
  searchResults.querySelectorAll("button[data-place]").forEach((b) =>
    b.addEventListener("click", () => {
      const [name, lat, lon] = placeHits[+b.dataset.place];
      const feature = (state.communities || []).find((f) =>
        f.properties.GSA_NAME === name.toUpperCase());
      if (feature) {
        selectCommunity(feature);
        searchResults.hidden = true; searchInput.value = name;
        return;
      }
      clearCommunity();
      state.radius = 1000;
      $("#radius").value = 1000;
      $("#radius-value").textContent = "1 km";
      state.selected = { custom: true, name: name + " area", lat, lon };
      state.selectedId = null;
      drawHighlight(); updatePanel(); canvasLayer.draw(); syncUrl();
      map.setView([lat, lon], 13);
      searchResults.hidden = true; searchInput.value = name;
    }));
  searchResults.querySelectorAll("button[data-i]").forEach((b) =>
    b.addEventListener("click", () => {
      const x = hits[+b.dataset.i];
      selectIntersection(x, { zoom: true });
      searchResults.hidden = true; searchInput.value = junctionLabel(x);
    }));
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-box")) searchResults.hidden = true;
});

/* ---------- load ---------- */
(window.__COLLISION_DATA__
  ? Promise.resolve(window.__COLLISION_DATA__)
  : fetch("data/processed/app-data.json?v=20270101")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }))
  .then((data) => {
    state.data = data;
    indexRoadNames(data);
    if(state.selectedId !== null && params.get("idType") !== "hrm")
      state.selectedId=data.legacy[state.selectedId]??null;
    initArea();
    function loadCommunities(features){
      state.communities=features;
      const f=features.find(f=>f.properties.GSA_NAME===params.get("community"));
      if(f&&!state.selected&&!state.community)selectCommunity(f);
    }
    if (window.__COMMUNITIES__) state.communities = window.__COMMUNITIES__.features;
    else fetch("data/processed/communities.geojson").then((r) => r.json())
      .then((g) => { loadCommunities(g.features); }).catch(() => {});
    const cy = data.meta.completeYears;
    if (!state.yearRange) state.yearRange = `${cy[0]}-${cy[cy.length - 1]}`;
    const sel = $("#year-range");
    const opts = [
      [`${cy[0]}-${cy[cy.length - 1]}`, `${cy[0]}–${cy[cy.length - 1]} (complete years)`],
      [`${cy[cy.length - 5]}-${cy[cy.length - 1]}`, `Last 5 complete years`],
      [`${cy[cy.length - 3]}-${cy[cy.length - 1]}`, `Last 3 complete years`],
    ];
    if (data.meta.partialYear)
      opts.push([`${cy[0]}-${data.meta.partialYear}`, `Include ${data.meta.partialYear} (partial)`]);
    for (const y of data.meta.years)
      opts.push([`${y}-${y}`, `${y}${y === data.meta.partialYear ? " (partial)" : ""}`]);
    if (!opts.some(([v])=>v===state.yearRange)) state.yearRange=opts[0][0];
    sel.innerHTML = opts.map(([v, label]) =>
      `<option value="${v}" ${v === state.yearRange ? "selected" : ""}>${label}</option>`).join("");
    const yearSlider = $("#year");
    yearSlider.min = data.meta.years[0];
    yearSlider.max = data.meta.years[data.meta.years.length - 1];
    yearSlider.value = data.meta.years[0];
    syncYearSlider();
    renderStatic();
    computeFiltered();
    const areaParam = (params.get("area") || "").split(",").map(Number);
    if (areaParam.length === 2 && areaParam.every(Number.isFinite)) {
      state.selected = { custom: true, name: "Custom area", lat: areaParam[0], lon: areaParam[1] };
      state.selectedId = null;
    } else if (state.selectedId !== null) {
      const initial = data.searchIntersections.find((x) => x.id === state.selectedId);
      if (!initial) state.selectedId=null;
      if (initial) { state.selected = initial; state.selectedId = initial.id; }
    }
    drawHighlight();
    setLayer(state.layer);
    updatePanel();
    restoreArea();
    if(window.__COMMUNITIES__)loadCommunities(state.communities);
  })
  .catch((err) => {
    $("#feed-card").innerHTML = `<strong>Data failed to load</strong>Run a local server from the project folder (see README). (${err.message})`;
  });

document.querySelectorAll("[data-hurt-sort]").forEach((b) =>
  b.addEventListener("click", () => { hurtSort = b.dataset.hurtSort; renderHurt(); }));
document.querySelectorAll("[data-hurt-tab]").forEach((b) =>
  b.addEventListener("click", () => { hurtTab = b.dataset.hurtTab; renderHurt(); }));