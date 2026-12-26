"use strict";
/* Halifax Collision Explorer — where is the harm concentrated, and who bears it?
   Data: HRM Traffic Collisions open data (see Methodology). Harm = fatal +
   injury collisions (collisions with a fatality or non-fatal injury). */
const fmt = new Intl.NumberFormat("en-CA");
const $ = (s) => document.querySelector(s);
const FLAG = { fatal: 1, injury: 2, ped: 4, bike: 8, impaired: 16, distracted: 32,
               aggressive: 64, young: 128, intersection: 256, dark: 512 };
const COLORS = { fatal: "#ef4444", injury: "#fb923c", ped: "#c084fc", bike: "#4ade80", pdo: "#38bdf8" };

const params = new URLSearchParams(location.search);
const state = {
  data: null, layer: params.get("layer") || "points",
  center: [parseFloat(params.get("lat")) || 44.648, parseFloat(params.get("lon")) || -63.575],
  radius: parseInt(params.get("r")) || 1500,
  yearRange: params.get("years") || null, // set from data meta if absent
  filters: { harmOnly: false, ped: false, bike: false, impaired: false, dark: false },
  filtered: [], // indices into columnar arrays
};
if (params.get("f")) {
  const f = params.get("f");
  state.filters = { harmOnly: f.includes("h"), ped: f.includes("p"), bike: f.includes("b"),
                    impaired: f.includes("i"), dark: f.includes("d") };
}

const map = L.map("map", { preferCanvas: true }).setView(state.center, 13);
// Esri dark gray canvas + labels (CARTO tiles return "API key required").
const esriCanvas = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
L.tileLayer(esriCanvas + "World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
  attribution: "Esri, HERE, Garmin, OpenStreetMap contributors, and the GIS user community",
  maxZoom: 16,
}).addTo(map);
map.createPane("labels");
map.getPane("labels").style.zIndex = 450;
map.getPane("labels").style.pointerEvents = "none";
L.tileLayer(esriCanvas + "World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 16, pane: "labels" }).addTo(map);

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
  return true;
}
function computeFiltered() {
  const [a, b] = yearBounds();
  state.filtered = [];
  for (let i = 0; i < C().lat.length; i++) {
    const y = yearOf(i);
    if (y >= a && y <= b && passesFilters(i)) state.filtered.push(i);
  }
  const harm = state.filtered.filter(isHarm).length;
  $("#filter-note").textContent =
    `${fmt.format(state.filtered.length)} collisions shown · ${fmt.format(harm)} fatal + injury`;
}
function pointColor(i) {
  const fl = C().flags[i];
  if (fl & FLAG.fatal) return COLORS.fatal;
  if (fl & FLAG.injury) return COLORS.injury;
  if (fl & FLAG.ped) return COLORS.ped;
  if (fl & FLAG.bike) return COLORS.bike;
  return COLORS.pdo;
}
const pct = (x, digits = 1) => (x * 100).toFixed(digits) + "%";

/* ---------- canvas points / heat layer ---------- */
const CanvasLayer = L.Layer.extend({
  onAdd(map) {
    this._map = map;
    this._canvas = L.DomUtil.create("canvas", "collision-canvas");
    this._canvas.style.position = "absolute";
    this._canvas.style.pointerEvents = "none";
    map.getPanes().overlayPane.appendChild(this._canvas);
    map.on("move zoom resize moveend zoomend", this._reset, this);
    this._reset();
  },
  onRemove(map) {
    L.DomUtil.remove(this._canvas);
    map.off("move zoom resize moveend zoomend", this._reset, this);
  },
  _reset() {
    const size = this._map.getSize();
    const topLeft = this._map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this._canvas, topLeft);
    this._canvas.width = size.x; this._canvas.height = size.y;
    this._topLeft = topLeft;
    this.draw();
  },
  draw() {
    if (!state.data || state.layer === "intersections") return;
    const ctx = this._canvas.getContext("2d");
    const size = this._map.getSize();
    ctx.clearRect(0, 0, size.x, size.y);
    const bounds = this._map.getBounds().pad(0.05);
    const zoom = this._map.getZoom();
    const pts = [];
    for (const i of state.filtered) {
      const lat = C().lat[i] / 100000, lon = C().lon[i] / 100000;
      if (lat < bounds.getSouth() || lat > bounds.getNorth() ||
          lon < bounds.getWest() || lon > bounds.getEast()) continue;
      const p = this._map.latLngToContainerPoint([lat, lon]);
      pts.push([p.x, p.y, i]);
    }
    if (state.layer === "heat") {
      const r = Math.max(9, Math.min(30, (zoom - 9) * 5.5));
      ctx.globalCompositeOperation = "lighter";
      for (const [x, y, i] of pts) {
        const fl = C().flags[i];
        const w = fl & FLAG.fatal ? 0.4 : fl & FLAG.injury ? 0.1 : 0.03;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(239,68,68,${0.5 * w})`);
        g.addColorStop(0.4, `rgba(249,115,22,${0.32 * w})`);
        g.addColorStop(1, "rgba(29,78,216,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      return;
    }
    // Points: property-damage first, harm on top. Fatal/injury always drawn.
    const order = (i) => (C().flags[i] & FLAG.fatal) ? 3 : isHarm(i) ? 2 : 1;
    pts.sort((a, b) => order(a[2]) - order(b[2]));
    for (const [x, y, i] of pts) {
      const fl = C().flags[i];
      const fatal = fl & FLAG.fatal;
      ctx.beginPath();
      ctx.arc(x, y, fatal ? 6 : isHarm(i) ? 3.1 : 2.2, 0, 7);
      ctx.fillStyle = pointColor(i);
      ctx.globalAlpha = fatal ? 1 : isHarm(i) ? 0.9 : 0.45;
      ctx.fill();
      if (fatal) {
        ctx.globalAlpha = 0.9; ctx.strokeStyle = "#fecaca"; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  },
});
const canvasLayer = new CanvasLayer();

/* ---------- circle + centre handle ---------- */
let circle = null, centreMarker = null;
function drawCircle() {
  if (circle) circle.setLatLng(state.center).setRadius(state.radius);
  else circle = L.circle(state.center, { radius: state.radius, color: "#2dd4bf",
    weight: 2, fillColor: "#2dd4bf", fillOpacity: 0.06 }).addTo(map);
  if (centreMarker) centreMarker.setLatLng(state.center);
  else {
    centreMarker = L.marker(state.center, { draggable: true,
      icon: L.divIcon({ className: "", html:
        '<div style="width:16px;height:16px;border:3px solid #2dd4bf;border-radius:50%;background:rgba(11,15,22,.7);box-shadow:0 0 0 2px #0b0f16"></div>',
        iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map);
    centreMarker.on("drag", (e) => { state.center = [e.latlng.lat, e.latlng.lng]; drawCircle(); });
    centreMarker.on("dragend", () => { updatePanel(); syncUrl(); });
  }
}
function distM(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * 111320;
  const dLon = (lon2 - lon1) * 111320 * Math.cos(lat1 * Math.PI / 180);
  return Math.hypot(dLat, dLon);
}

/* ---------- panel: circle stats vs HRM baseline ---------- */
function statsFor(indices) {
  const n = indices.length || 1;
  const has = (bit) => indices.filter((i) => C().flags[i] & bit).length;
  return {
    total: indices.length,
    harm: indices.filter(isHarm).length,
    fatal: has(FLAG.fatal),
    harmShare: indices.filter(isHarm).length / n,
    pedShare: has(FLAG.ped) / n, bikeShare: has(FLAG.bike) / n,
    impairedShare: has(FLAG.impaired) / n, darkShare: has(FLAG.dark) / n,
    intersectionShare: has(FLAG.intersection) / n,
  };
}
function baselineStats() {
  const [a, b] = yearBounds();
  const idx = [];
  for (let i = 0; i < C().lat.length; i++) {
    const y = yearOf(i);
    if (y >= a && y <= b) idx.push(i);
  }
  return statsFor(idx);
}
function updatePanel() {
  const [clat, clon] = state.center;
  const inside = state.filtered.filter((i) =>
    distM(clat, clon, C().lat[i] / 100000, C().lon[i] / 100000) <= state.radius);
  const s = statsFor(inside), base = baselineStats();
  const [a, b] = yearBounds();
  $("#panel-title").textContent = `Inside the circle (${(state.radius / 1000).toFixed(1)} km)`;
  $("#panel-sub").textContent =
    `${a}–${b}${state.data.meta.partialYear === b ? " (partial year)" : ""}, filters applied. ` +
    `Bars compare this area with Halifax overall in the same years (white tick).`;
  $("#panel-stats").innerHTML = `
    <div class="stat"><strong>${fmt.format(s.total)}</strong><span>collisions</span></div>
    <div class="stat"><strong style="color:var(--injury)">${fmt.format(s.harm)}</strong><span>fatal + injury collisions</span></div>
    <div class="stat"><strong style="color:var(--fatal)">${fmt.format(s.fatal)}</strong><span>collisions with a fatality</span></div>
    <div class="stat"><strong>${pct(s.harmShare)}</strong><span>caused injury or death (HRM ${pct(base.harmShare)})</span></div>`;
  const rows = [
    ["Injury/death share", s.harmShare, base.harmShare],
    ["Pedestrian share", s.pedShare, base.pedShare],
    ["Cyclist share", s.bikeShare, base.bikeShare],
    ["Impaired share", s.impairedShare, base.impairedShare],
    ["Dark/dusk/dawn", s.darkShare, base.darkShare],
    ["Intersection-related", s.intersectionShare, base.intersectionShare],
  ];
  $("#panel-compare").innerHTML = rows.map(([label, v, bv]) => {
    const max = Math.max(v, bv, 0.01) * 1.25;
    return `<div class="compare-row"><span class="lbl">${label}</span>
      <div class="compare-track">
        <div class="compare-fill" style="width:${(v / max * 100).toFixed(1)}%"></div>
        <div class="compare-base" style="left:${(bv / max * 100).toFixed(1)}%"></div>
      </div>
      <span class="compare-val"><strong>${pct(v)}</strong> vs ${pct(bv)}</span></div>`;
  }).join("");
  $("#panel-note").textContent = s.total < 30
    ? "Few collisions in this circle — shares will jump around. Widen the radius or years before drawing conclusions."
    : "Counts are not adjusted for traffic volume or population in the circle; a busy area will have more collisions without necessarily being riskier per trip.";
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
  $("#intersections-intro").innerHTML =
    `Collisions snapped to the nearest named street intersection within ${d.meta.snapRadiusM} m, ` +
    `ranked by fatal + injury collisions, ${y0}–${y1}. The top 20 account for ` +
    `<strong>${fmt.format(h.top20IntersectionHarm)}</strong> of ${fmt.format(h.harmCollisions)} ` +
    `fatal + injury collisions (${pct(h.top20ShareOfHarm)}). Click a row to zoom.`;
  $("#intersections-note").textContent =
    `${pct(h.snappedHarmShare, 0)} of fatal + injury collisions fall within ${d.meta.snapRadiusM} m of a named ` +
    `intersection; the rest are mid-block, on highways/ramps, or geocoded away from a junction. ` +
    `Rankings favour busy intersections (no traffic-volume denominator) and small counts bounce year to ` +
    `year — a high rank is a prompt for an engineering review, not proof of a design defect ` +
    `(regression to the mean applies).`;
  const tbody = $("#intersections-table tbody");
  tbody.innerHTML = d.topIntersections.slice(0, 20).map((t, i) => `
    <tr data-i="${i}" tabindex="0">
      <td><span class="rank-num">${i + 1}</span>${t.name}</td>
      <td><strong>${t.harm}</strong></td>
      <td>${t.fatal ? `<span class="chip fatal">${t.fatal} fatal</span>` : "0"}</td>
      <td>${fmt.format(t.total)}</td>
      <td>${t.vulnHarm}</td>
      <td>${sparkline(t.byYearHarm)}</td>
    </tr>`).join("");
  tbody.querySelectorAll("tr").forEach((tr) => {
    const go = () => {
      const t = d.topIntersections[+tr.dataset.i];
      state.center = [t.lat, t.lon]; state.radius = 400;
      $("#radius").value = 400; $("#radius-value").textContent = "0.4 km";
      map.setView(state.center, 16); drawCircle(); updatePanel(); syncUrl();
      document.querySelector(".map-card").scrollIntoView({ behavior: "smooth" });
    };
    tr.addEventListener("click", go);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  });
  if (interLayer) interLayer.remove();
  interLayer = L.layerGroup(d.topIntersections.slice(0, 60).map((t, i) =>
    L.circleMarker([t.lat, t.lon], {
      radius: 5 + Math.sqrt(t.harm) * 1.5, color: "#fecaca", weight: 1, renderer: L.svg(),
      fillColor: t.fatal ? COLORS.fatal : COLORS.injury, fillOpacity: 0.75,
    }).bindPopup(`<strong>#${i + 1} ${t.name}</strong><br>${t.harm} fatal + injury collisions ` +
      `(${t.fatal} with a fatality) of ${fmt.format(t.total)} total, ${y0}–${y1}.<br>` +
      `${t.vulnHarm} involved a pedestrian or cyclist.`)));
  if (state.layer === "intersections") interLayer.addTo(map);
}

/* ---------- static sections ---------- */
function barRows(rows, max) {
  return rows.map((r) => `
    <div class="bar-row"><span class="bar-label">${r.label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(r.value / max * 100).toFixed(1)}%"></div></div>
      <span class="bar-value">${r.text}</span></div>`).join("");
}
function renderStatic() {
  const d = state.data, h = d.headlines, [y0, y1] = h.completeYears;
  $("#feed-card").innerHTML =
    `<strong>${fmt.format(d.meta.totalRecords)} collisions · ${d.meta.coverageStart.slice(0, 4)}–${d.meta.coverageEnd}</strong>` +
    `HRM open data, police-reported. ${d.meta.partialYear} is a partial year (to ${d.meta.coverageEnd}) ` +
    `and is excluded from headline numbers.`;
  $("#findings").innerHTML = `
    <div class="finding"><div class="number red">${fmt.format(h.harmCollisions)}</div>
      <p>fatal + injury collisions in ${y0}–${y1}, including ${h.fatalCollisions} collisions with a fatality, ` +
      `out of ${fmt.format(h.totalCollisions)} reported collisions.</p></div>
    <div class="finding"><div class="number amber">${pct(h.intersectionRelatedHarmShare, 0)}</div>
      <p>of fatal + injury collisions were intersection-related. The top 20 intersections alone account for ` +
      `${pct(h.top20ShareOfHarm)} of all harm.</p></div>
    <div class="finding"><div class="number purple">${pct(h.vulnShareHarm, 0)}</div>
      <p>of harm involved a pedestrian or cyclist, though they are only ${pct(h.vulnShareCollisions)} of ` +
      `collisions. ${pct(h.vulnHarmRate, 0)} of their collisions cause injury or death, vs ` +
      `${pct(h.overallHarmRate, 0)} overall.</p></div>
    <div class="finding"><div class="number">${pct(h.darkHarmShare, 0)}</div>
      <p>of fatal + injury collisions happened in darkness, dusk or dawn.</p></div>`;

  renderIntersections();

  const corr = d.corridors;
  $("#corridors").innerHTML = barRows(corr.map((c) => ({
    label: c.name, value: c.harm,
    text: `${c.harm} fatal + injury (${c.fatal} fatal) / ${fmt.format(c.total)} total`,
  })), corr[0].harm);

  const types = d.collisionTypes.filter((t) => t.name !== "Unknown").slice(0, 10);
  $("#collision-types").innerHTML = barRows(types.map((t) => ({
    label: t.name.replace("Multiple vehicle - ", "").replace("Single vehicle - ", "Single vehicle: ")
      .replace(/^./, (ch) => ch.toUpperCase()),
    value: t.harm, text: `${t.harm} harm / ${fmt.format(t.total)} (${pct(t.harm / t.total, 0)} injure)`,
  })), types[0].harm);
  const fac = d.factors;
  let facHtml = barRows(fac.map((f) => ({
    label: f.name, value: f.harm,
    text: `${f.harm} harm / ${fmt.format(f.total)} (${pct(f.harm / f.total, 0)} injure)`,
  })), Math.max(...fac.map((f) => f.harm)));
  if (d.vehicleFactors) {
    const vf = d.vehicleFactors;
    const act = (vf.fields.DRIVER_ACTION_1 || []).filter((x) => !/unknown|none|not applicable/i.test(x.value)).slice(0, 6);
    if (act.length) {
      facHtml += `<h3 style="margin-top:1.2rem">Driver actions in harm collisions</h3>
        <p class="note">Vehicle units in fatal + injury collisions (${y0}–${y1}); one collision can involve several vehicles.</p>` +
        barRows(act.map((x) => ({ label: x.value, value: x.harmUnits,
          text: `${fmt.format(x.harmUnits)} vehicles` })), act[0].harmUnits);
    }
  }
  $("#factors").innerHTML = facHtml;
  const unknownType = d.collisionTypes.find((t) => t.name === "Unknown");
  $("#types-note").textContent =
    `Collision type is missing for ${unknownType ? fmt.format(unknownType.total) : 0} collisions (${y0}–${y1}). ` +
    `Factor flags overlap (a collision can be both distracted and aggressive) and reflect police coding at the scene.`;

  // Trends: rate per 100k, complete years + partial shown hatched without rate
  const years = d.meta.years;
  const rates = years.map((y) => d.byYear[y].ratePer100k);
  const maxRate = Math.max(...rates.filter(Boolean));
  $("#trend-rate").innerHTML = `<div class="chart-bars">` + years.map((y) => {
    const v = d.byYear[y];
    const height = v.ratePer100k ? v.ratePer100k / maxRate * 100 : 12;
    return `<div class="col"><span class="bar-value">${v.ratePer100k ?? "—"}</span>
      <div class="bar ${v.complete ? "" : "partial"}" style="height:${height}%"></div>
      <span class="bar-label">${y}${v.complete ? "" : "*"}</span></div>`;
  }).join("") + `</div>`;
  $("#trend-rate-note").textContent =
    `Fatal + injury collisions per 100,000 residents (Statistics Canada July 1 estimates, Halifax census ` +
    `division — the denominator HRM uses). *${d.meta.partialYear} is partial and has no official population ` +
    `estimate yet, so no rate is shown. Note the jump in injury coding in 2022 and 2024: year-to-year ` +
    `moves partly reflect reporting, not only safety. 2020 dip coincides with COVID-19 travel reductions.`;
  const hourMax = Math.max(...d.when.byHourHarm);
  $("#trend-when").innerHTML =
    `<p class="note">Fatal + injury collisions by hour of day, ${y0}–${y1}.</p>
     <div class="chart-bars" style="height:100px">` +
    d.when.byHourHarm.map((v, hr) => `<div class="col">
      <div class="bar" style="height:${v / hourMax * 100}%"></div>
      <span class="bar-label">${hr % 3 === 0 ? hr : ""}</span></div>`).join("") + `</div>`;
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const peakMonth = d.when.byMonthHarm.indexOf(Math.max(...d.when.byMonthHarm));
  $("#trend-when-note").textContent =
    `Harm peaks in the afternoon rush and in ${monthNames[peakMonth]}. Winter months produce many ` +
    `collisions but a smaller share of injuries; late-evening collisions are fewer and more severe.`;

  const v = d.vulnerable;
  $("#vulnerable").innerHTML = `<div class="two-col">` +
    [["Pedestrians", v.pedestrian], ["Cyclists", v.cyclist]].map(([label, x]) => `
      <div><h3>${label}</h3>
      <div class="stat-grid">
        <div class="stat"><strong>${fmt.format(x.total)}</strong><span>collisions, ${y0}–${y1}</span></div>
        <div class="stat"><strong style="color:var(--injury)">${fmt.format(x.harm)}</strong><span>fatal + injury (${x.fatal} fatal)</span></div>
        <div class="stat"><strong>${pct(x.harm / x.total, 0)}</strong><span>cause injury or death</span></div>
        <div class="stat"><strong>${pct(x.darkShare, 0)}</strong><span>in dark / dusk / dawn</span></div>
      </div>
      <p class="note">${pct(x.intersectionShare, 0)} of their fatal + injury collisions were intersection-related. ` +
      `Yearly counts: ${x.byYear.join(", ")}.</p></div>`).join("") + `</div>`;

  $("#method-grid").innerHTML = `
    <div><h3>Data</h3><p>Halifax Regional Municipality Traffic Collisions open data
      (${d.meta.coverageStart} to ${d.meta.coverageEnd}, ${fmt.format(d.meta.totalRecords)} records after cleaning),
      plus Involved Vehicle and Street Intersections tables. Police-reported collisions on public roads;
      minor collisions that were never reported are absent, and recent months are incomplete because files
      close with a lag. ${d.meta.partialYear} is partial and excluded from headlines and rankings.</p></div>
    <div><h3>What "harm" means</h3><p>Fatal + injury collisions: collisions flagged with a fatality or a
      non-fatal injury. The open data does not distinguish serious from minor injury and counts collisions,
      not people — one collision can injure several people. HRM's Road Safety Strategy goal (downward trend
      in fatal + serious injury rate per 100,000 residents, Vision Zero by 2038) uses validated severity
      data that is not in this open table, so rates here are fatal + <em>all</em> injury and will read higher.</p></div>
    <div><h3>Intersections &amp; corridors</h3><p>Each collision is assigned to the nearest named street
      intersection within ${d.meta.snapRadiusM} m (nearest only). Sensitivity: ` +
      Object.entries(d.meta.snapSensitivity).map(([r, n]) => `${r} m → ${fmt.format(n)} matched`).join("; ") +
      `. Corridors group by the recorded street name. Neither ranking adjusts for traffic volume, street
      length, or pedestrian/cyclist exposure, and both are subject to regression to the mean.</p></div>
    <div><h3>Circle &amp; heat</h3><p>The circle counts filtered collisions inside the radius and compares
      shares with Halifax overall in the same years. The harm-heat layer weights fatal collisions most,
      then injury, then property-damage-only; it is a visualization weight, not a risk score. Points are
      drawn for every filtered collision in view — fatal and injury points are never sampled out.</p></div>
    <div><h3>Population</h3><p>${d.meta.populationSource}. The census division is HRM plus four small
      reserves (~0.06% difference) and matches the denominator in HRM's Road Safety Annual Report.
      No rate is shown for ${d.meta.partialYear} until Statistics Canada publishes the estimate.</p></div>
    <div><h3>Licence</h3><p>Contains information licensed under the Open Government Licence – Halifax.
      Basemap © Esri, HERE, Garmin, OpenStreetMap contributors. Built by Sagar Bhandari; not an HRM product.</p></div>`;
  $("#footer").innerHTML =
    `Halifax Collision Explorer · Data: HRM open data (Open Government Licence – Halifax), ` +
    `Statistics Canada population estimates · Basemap: Esri dark gray · ` +
    `Methodology and limits above — counts describe reported harm, not risk per trip.`;
}

/* ---------- legend / layer switching ---------- */
function renderLegend() {
  const el = $("#legend");
  if (state.layer === "points") {
    el.innerHTML = `
      <span><i class="swatch-dot fatal-dot"></i>Collision with a fatality</span>
      <span><i class="swatch-dot injury-dot"></i>Collision with injury</span>
      <span><i class="swatch-dot ped-dot"></i>Pedestrian (no injury recorded)</span>
      <span><i class="swatch-dot bike-dot"></i>Cyclist (no injury recorded)</span>
      <span><i class="swatch-dot pdo-dot"></i>Property damage only</span>
      <span>Click a point for details; click elsewhere to move the circle.</span>`;
  } else if (state.layer === "heat") {
    el.innerHTML = `<span><i class="heat-grad"></i>Harm density (fatal weighted most, then injury, then property-damage)</span>
      <span>Heat shows concentration, not risk per trip.</span>`;
  } else {
    el.innerHTML = `<span><i class="swatch-dot fatal-dot"></i>Top-60 high-injury intersections (red = at least one fatal collision)</span>
      <span>Marker size grows with fatal + injury count. Click for details.</span>`;
  }
}
function setLayer(layer) {
  state.layer = layer;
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
  return `<strong>${d.dicts.road[C().road[i]]}</strong><br>${tags.join(" · ") || "property damage only"}
    <table class="popup-table">
    <tr><td>Date</td><td>${date}, ${String(C().hour[i]).padStart(2, "0")}:00 hour</td></tr>
    <tr><td>Type</td><td>${d.dicts.config[C().config[i]]}</td></tr>
    <tr><td>Road</td><td>${d.dicts.roadcfg[C().roadcfg[i]]}</td></tr>
    <tr><td>Light / weather</td><td>${d.dicts.light[C().light[i]]} / ${d.dicts.weather[C().weather[i]]}</td></tr>
    </table>`;
}
map.on("click", (e) => {
  if (!state.data) return;
  // Nearest filtered point within 12 px wins; otherwise move the circle.
  let best = -1, bestD = 12;
  const clickPt = map.latLngToContainerPoint(e.latlng);
  const bounds = map.getBounds();
  for (const i of state.filtered) {
    const lat = C().lat[i] / 100000, lon = C().lon[i] / 100000;
    if (!bounds.contains([lat, lon])) continue;
    const p = map.latLngToContainerPoint([lat, lon]);
    const d = Math.hypot(p.x - clickPt.x, p.y - clickPt.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best >= 0 && state.layer === "points") {
    L.popup().setLatLng([C().lat[best] / 100000, C().lon[best] / 100000])
      .setContent(collisionPopup(best)).openOn(map);
  } else {
    state.center = [e.latlng.lat, e.latlng.lng];
    drawCircle(); updatePanel(); syncUrl();
  }
});

/* ---------- controls ---------- */
let urlTimer = null;
function syncUrl() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const p = new URLSearchParams();
    p.set("lat", state.center[0].toFixed(5)); p.set("lon", state.center[1].toFixed(5));
    p.set("r", state.radius); p.set("layer", state.layer); p.set("years", state.yearRange);
    const f = (state.filters.harmOnly ? "h" : "") + (state.filters.ped ? "p" : "") +
              (state.filters.bike ? "b" : "") + (state.filters.impaired ? "i" : "") +
              (state.filters.dark ? "d" : "");
    if (f) p.set("f", f);
    history.replaceState(null, "", "?" + p.toString());
  }, 300);
}
function refresh() { computeFiltered(); canvasLayer.draw(); updatePanel(); syncUrl(); }

document.querySelectorAll("[data-layer]").forEach((b) =>
  b.addEventListener("click", () => setLayer(b.dataset.layer)));
$("#radius").value = state.radius;
$("#radius-value").textContent = (state.radius / 1000).toFixed(1) + " km";
$("#radius").addEventListener("input", (e) => {
  state.radius = +e.target.value;
  $("#radius-value").textContent = (state.radius / 1000).toFixed(1) + " km";
  drawCircle(); updatePanel(); syncUrl();
});
for (const [id, key] of [["f-fatal-injury", "harmOnly"], ["f-ped", "ped"], ["f-bike", "bike"],
                         ["f-impaired", "impaired"], ["f-dark", "dark"]]) {
  const el = document.getElementById(id);
  el.checked = state.filters[key];
  el.addEventListener("change", () => { state.filters[key] = el.checked; refresh(); });
}
$("#year-range").addEventListener("change", (e) => { state.yearRange = e.target.value; refresh(); });

/* Search: local intersection index (no external geocoder). */
const searchInput = $("#search"), searchResults = $("#search-results");
searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  if (q.length < 3 || !state.data) { searchResults.hidden = true; return; }
  const hits = state.data.searchIntersections
    .filter((x) => x.name.toLowerCase().includes(q)).slice(0, 8);
  searchResults.innerHTML = hits.length
    ? hits.map((x, i) => `<button data-i="${i}">${x.name} <span class="muted">(${x.harm} harm)</span></button>`).join("")
    : `<button disabled>No intersection match</button>`;
  searchResults.hidden = false;
  searchResults.querySelectorAll("button[data-i]").forEach((b) =>
    b.addEventListener("click", () => {
      const x = hits[+b.dataset.i];
      state.center = [x.lat, x.lon];
      map.setView(state.center, 16);
      drawCircle(); updatePanel(); syncUrl();
      searchResults.hidden = true; searchInput.value = x.name;
    }));
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-box")) searchResults.hidden = true;
});

/* ---------- load ---------- */
(window.__COLLISION_DATA__
  ? Promise.resolve(window.__COLLISION_DATA__)
  : fetch("data/processed/app-data.json")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }))
  .then((data) => {
    state.data = data;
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
    sel.innerHTML = opts.map(([v, label]) =>
      `<option value="${v}" ${v === state.yearRange ? "selected" : ""}>${label}</option>`).join("");
    renderStatic();
    computeFiltered();
    drawCircle();
    setLayer(state.layer);
    updatePanel();
  })
  .catch((err) => {
    $("#feed-card").innerHTML = `<strong>Data failed to load</strong>Run a local server from the project folder (see README). (${err.message})`;
  });
