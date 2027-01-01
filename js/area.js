"use strict";
const esc = v => String(v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const allNodes = selector => [...document.querySelectorAll(selector)];
const names = key => state.data.dicts[key];
const valueAt = (i,key) => names(key)[C()[key][i]];
const week = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const monthOf = i => Math.floor(C().ymd[i]/100)%100-1;
const periodLabel = () => state.yearRange.replace("-","–")+(yearBounds()[1]===state.data.meta.partialYear?" (partial)":"");
const severity = i => C().flags[i]&1 ? "Fatal" : isHarm(i) ? "Non-fatal injury" : "Property damage only";
const factors = {impaired:"Impaired",distracted:"Distracted",aggressive:"Aggressive"};
const flagged = (i,k) => !!(C().flags[i]&FLAG[k]);
const fields = {severity:"Severity",users:"Road users",config:"Collision type",movement:"Movement",action:"Driver action",
 factor:"Driving flag",related:"HRM intersection flag",roadcfg:"Road configuration",crossing:"Pedestrian location",
 weather:"Weather",roadSurface:"Road surface",light:"Light",dow:"Weekday",hour:"Hour",season:"Season",month:"Month"};
const specials = {users:["Neither pedestrian nor cyclist"],severity:["Fatal","Non-fatal injury","Property damage only"],factor:Object.values(factors),
 related:["Yes","No"],dow:week,hour:Array.from({length:24},(_,i)=>String(i).padStart(2,"0")+":00"),
 season:["Winter","Spring","Summer","Autumn"],month:months};
const choices = key => specials[key] || names(key==="roadSurface"?"surface":key);
const criteria = new Map();
function codes(i,k){
 switch(k){
  case "movement":return [...new Set(C().units[i].map(u=>u[0]))];
  case "action":return [...new Set(C().units[i].flatMap(u=>u.slice(2)))];
  case "crossing":return C().crossing[i];
  case "users":return C().flags[i]&12?[]:[0];
  case "severity":return [specials.severity.indexOf(severity(i))];
  case "factor":return Object.keys(factors).flatMap((k,j)=>flagged(i,k)?[j]:[]);
  case "related":return [flagged(i,"intersection")?0:1];
  case "season":return [Math.floor(((monthOf(i)+1)%12)/3)];
  case "month":return [monthOf(i)];
  default:return [C()[k==="roadSurface"?"surface":k][i]];
 }
}
function matchesCriteria(i){
 for(const [k,v] of criteria)if(!codes(i,k).includes(v))return false;
 return true;
}
const labelsFor = (i,k) => codes(i,k).map(v=>choices(k)[v]).join(" / ");
function eventDetails(i){
 const units=C().units[i].map(([m,d,...a])=>[names("movement")[m],names("direction")[d],...a.map(j=>names("action")[j])].join(" · "));
 return `<div class="unit-info">Surface · ${esc(valueAt(i,"surface"))}<br>HRM intersection · ${labelsFor(i,"related")}<br>
 ${esc([labelsFor(i,"crossing"),labelsFor(i,"factor")].filter(Boolean).join(" · "))}
 ${units.map(u=>"<div>"+esc(u)+"</div>").join("")}</div>`;
}
function filterList(){
 return [...allNodes(".chips-row input").filter(el=>state.filters[el.dataset.flag]).map(el=>el.parentElement.textContent.trim()),
 ...[...criteria].map(([k,v])=>fields[k]+" · "+choices(k)[v])];
}
function applyCriteria(){
 stopYearPlay();
 if(criteria.has("users")){state.filters.ped=state.filters.bike=false;$("#f-ped").checked=$("#f-bike").checked=false}
 if(criteria.get("severity")===2){state.filters.harmOnly=false;$("#f-fatal-injury").checked=false}
 setLayer("points");refresh();
}
function initArea(){
 $("#criteria").innerHTML=Object.entries(fields).map(([k,label])=>`<label>${label}<select data-field="${k}">
 <option value="">Any</option>${choices(k).map((s,i)=>`<option value="${i}">${esc(s)}</option>`).join("")}</select></label>`).join("");
 for(const k of Object.keys(fields)){
  const v=params.get("by_"+k);
  if(v!==null&&choices(k).includes(v))criteria.set(k,choices(k).indexOf(v));
 }
 $("#advanced").onclick=()=>{
  stopYearPlay();
  for(const el of allNodes("[data-field]"))el.value=criteria.get(el.dataset.field)??"";
  for(const el of allNodes("[data-flag]"))el.checked=state.filters[el.dataset.flag];
  $("#filters").showModal();
 };
 $("#filters form").onsubmit=e=>{
  if(e.submitter?.value!=="apply")return;
  criteria.clear();
  for(const el of allNodes("[data-flag]"))state.filters[el.dataset.flag]=el.checked;
  for(const el of allNodes("[data-field]"))if(el.value!=="")criteria.set(el.dataset.field,+el.value);
  applyCriteria();
 };
 $("#clear-criteria").onclick=()=>{
  criteria.clear();for(const k in state.filters)state.filters[k]=false;
  for(const el of allNodes(".chips-row input"))el.checked=false;
  $("#filters").close();applyCriteria();
 };
 for(const id of ["#f-ped","#f-bike"])$(id).onchange=()=>{if($(id).checked)$('[data-field="users"]').value=""};
 $("#f-fatal-injury").onchange=()=>{if($("#f-fatal-injury").checked && $('[data-field="severity"]').value==="2")$('[data-field="severity"]').value=""};
 $("#draw").onclick=startDrawing;
 $("#undo").onclick=()=>{drawing.pop();showDrawing()};
 $("#cancel").onclick=stopDrawing;
 $("#finish").onclick=finishDrawing;
 document.addEventListener("keydown",e=>{if(drawing&&e.key==="Escape")stopDrawing()});
 $("#reset-area").onclick=()=>{clearCommunity();clearCircle();$("#search").value="";refresh()};
 $("#pin").onclick=pinArea;
 $("#csv").onclick=exportCsv;
 $("#pdf").onclick=exportPdf;
 $("#tabs").innerHTML=["Overview","Patterns","Factors","Conditions","Review"].map((t,i)=>`<button data-tab="${i}">${t}</button>`).join("");
 for(const el of allNodes("[data-tab]"))el.onclick=()=>{areaTab=+el.dataset.tab;renderArea([...areaMembers])};
}
function clearCircle(){
 state.selected=state.selectedId=null;
 for(const l of [profileCircle,circleLabel,highlight])if(l)l.remove();
 profileCircle=circleLabel=highlight=null;
}
let areaMembers=new Set(),areaTab=0,pinned=null,drawing=null,sketch=null;
const pointOf=i=>[C().lat[i]/1e5,C().lon[i]/1e5];
const streetPoints=id=>C().street.flatMap((v,i)=>v===id?[pointOf(i)]:[]);
const currentArea=()=>state.community || (state.selected?{...state.selected,radius:state.radius}:null);
function areaName(a){
 if(!a)return "Halifax overall";
 if(a.street!==undefined)return names("street")[a.street];
 if(a.geometry)return a.custom?"Custom polygon":a.properties.GSA_NAME.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
 return a.name+" · "+a.radius+" m"+(a.custom?" · "+a.lat.toFixed(4)+", "+a.lon.toFixed(4):"");
}
function areaIndices(a){
 if(!a)return state.filtered;
 if(a.street!==undefined)return state.filtered.filter(i=>C().street[i]===a.street);
 if(a.geometry)return state.filtered.filter(i=>inCommunity(C().lon[i]/1e5,C().lat[i]/1e5,a));
 return state.filtered.filter(i=>distM(a.lat,a.lon,...pointOf(i))<=a.radius);
}
function saveAreaParams(p){
 for(const [k,v] of criteria)p.set("by_"+k,choices(k)[v]);
 const a=state.community;
 if(a?.custom)p.set("polygon",JSON.stringify(a.geometry.coordinates[0].slice(0,-1)));
 else if(a?.street!==undefined)p.set("street",names("street")[a.street]);
 else if(a)p.set("community",a.properties.GSA_NAME);
}
function restoreArea(){
 if(state.selected)map.setView([state.selected.lat,state.selected.lon],state.radius>500?13:16);
 const id=names("street").indexOf(params.get("street"));
 if(id>=0)selectCommunity({street:id});
 if(params.has("polygon")){
  try{const ring=JSON.parse(params.get("polygon"));if(validRing(ring))useRing(ring)}catch{}
 }
}
function startDrawing(){
 if(!state.data)return;
 setLayer("points");map.closePopup();map.doubleClickZoom.disable();
 drawing=[];sketch=L.layerGroup().addTo(map);
 $("#map").classList.add("placing");
 $("#draw-tools").hidden=false;$(".map-floating").hidden=true;$("#draw").disabled=true;
 showDrawing();
}
function stopDrawing(){
 if(!drawing)return;
 sketch.remove();drawing=null;map.doubleClickZoom.enable();
 $("#map").classList.remove("placing");
 $("#draw-tools").hidden=true;$(".map-floating").hidden=!state.selected;$("#draw").disabled=false;
}
function addVertex(ll){
 if(drawing.length>=80)return;
 drawing.push([+ll.lng.toFixed(6),+ll.lat.toFixed(6)]);showDrawing();
}
function showDrawing(){
 sketch.clearLayers();
 const pts=drawing.map(([x,y])=>[y,x]);
 L.polygon(pts,{interactive:false,color:"#fbbf24",weight:2}).addTo(sketch);
 for(const p of pts)L.circleMarker(p,{interactive:false,radius:4,fillOpacity:1,color:"#fff"}).addTo(sketch);
 $("#instructions").textContent="Tap corners · "+pts.length+"/80";
 $("#finish").disabled=pts.length<3;$("#undo").disabled=!pts.length;
}
function validRing(r){
 if(!Array.isArray(r)||r.length<3||r.length>80||!r.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85))return false;
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const next=i=>r[(i+1)%r.length];
 if(new Set(r.map(String)).size!==r.length||Math.abs(r.reduce((s,v,i)=>s+cross(r[0],v,next(i)),0))<1e-11)return false;
 for(let i=0;i<r.length;i++)for(let j=i+2;j<r.length;j++){
  if(i===0&&j===r.length-1)continue;
  const a=r[i],b=next(i),c=r[j],d=next(j);
  if([0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k])))continue;
  if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return false;
 }
 return true;
}
function useRing(r){
 selectCommunity({type:"Feature",custom:true,properties:{},geometry:{type:"Polygon",coordinates:[[...r,r[0]]]}});
}
function finishDrawing(){
 if(!validRing(drawing)){$("#instructions").textContent="Undo crossing or repeated corners";return}
 useRing(drawing);
}
// Integrate the site Beta(k+1,n-k+1) survival function against the
// independent peer Beta(j+1,m-j+1) posterior using a beta-binomial CDF.
function abovePeers(k,n,j,m){
 const a=j+1,b=m-j+1,N=n+1;
 let logMass=0,total=0;
 for(let i=0;i<N;i++)logMass+=Math.log((b+i)/(a+b+i));
 for(let i=0;i<=k;i++){
  total+=Math.exp(logMass);
  logMass+=Math.log((N-i)*(a+i)/((i+1)*(b+N-i-1)));
 }
 return Math.min(1,total);
}

function distribution(ids,k){
 const counts=choices(k).map((name,v)=>({name,v,n:0}));
 for(const i of ids)for(const v of codes(i,k))counts[v].n++;
 return counts.filter(c=>c.n).sort((a,b)=>b.n-a.n);
}
function pinArea(){
 if(pinned){pinned=null;renderArea([...areaMembers]);return}
 if(!currentArea())return;
 pinned=currentArea();
 renderArea([...areaMembers]);
}
function comparisonPanel(ids){
 $("#pin").textContent=pinned?"End comparison":"Pin as A";
 $("#pin").disabled=!pinned&&!currentArea();
 $("#pin").title="Pin this area, then choose another on the map";
 if(!pinned)return "";
 const a=areaIndices(pinned),x=statsFor(a),y=statsFor(ids);
 const countRear=rows=>rows.filter(i=>valueAt(i,"config").endsWith("rear end")).length;
 const share=(n,d)=>d?pct(n/d):"—";
 const rows=[["Collisions",x.total,y.total],["Injury incl. fatal",x.harm,y.harm],["Fatal",x.fatal,y.fatal],
 ["Pedestrian",x.ped,y.ped],["Cyclist",x.bike,y.bike],["Injury share",share(x.harm,x.total),share(y.harm,y.total)],
 ["Rear-end share",share(countRear(a),a.length),share(countRear(ids),ids.length)],["Low light",share(x.dark,x.total),share(y.dark,y.total)]];
 return `<div class="well"><strong>A · ${esc(areaName(pinned))}</strong><br>B · ${esc(areaName(currentArea()))}
 <table><tr><th>Same filters</th><th>A</th><th>B</th></tr>${rows.map(([k,v,w])=>`<tr><td>${k}</td><td>${v}</td><td>${w}</td></tr>`).join("")}</table>
 <small>Choose another area to update B. Exports cover B only. Shared reports · ${a.filter(i=>areaMembers.has(i)).length}. Counts depend on traffic and area size.</small></div>`;
}
const shortName=s=>s.replace(/^(Multiple|Single) vehicle - /,"");
function bars(ids,k,title,limit=6){
 const list=distribution(ids,k);
 if(!list.length)return "";
 const row=({name,v,n})=>`<button class="area-bar" data-key="${k}" data-code="${v}" aria-pressed="${criteria.get(k)===v}">
 <span>${esc(shortName(name))}</span><strong>${fmt.format(n)} · ${pct(n/ids.length,0)}</strong>
 <i style="width:${n*100/list[0].n}%"></i></button>`;
 return `<h3>${title}</h3>${list.slice(0,limit).map(row).join("")}${list.length>limit?`<details><summary>Show ${list.length-limit} more</summary>${list.slice(limit).map(row).join("")}</details>`:""}`;
}
function unusual(ids){
 if(!currentArea()||criteria.has("config")||ids.length<10||state.filtered.length-ids.length<50)return [];
 const others=state.filtered.filter(i=>!areaMembers.has(i));
 const ref=new Map(distribution(others,"config").map(x=>[x.v,x.n]));
 return distribution(ids,"config").filter(x=>x.n>=3&&x.name!=="Unknown").map(x=>{
  const j=ref.get(x.v)||0;
  return {...x,other:j/others.length,prob:abovePeers(x.n,ids.length,j,others.length)};
 }).filter(x=>x.n/ids.length>x.other&&x.prob>=.95);
}
function patternPanel(ids){
 const flags=unusual(ids);
 const message=flags.length?flags.map(x=>`<div class="well"><strong>${esc(shortName(x.name))}</strong><br>
 ${pct(x.n/ids.length)} here · ${pct(x.other)} elsewhere in HRM<br>Probability of higher share · ${x.prob>.999?"&gt;99.9%":pct(x.prob)}</div>`).join(""):
 !currentArea()?"Choose an area to compare with the rest of HRM.":criteria.has("config")?"Clear the collision type filter to compare shares.":
 ids.length<10||state.filtered.length-ids.length<50?"Comparison needs 10 reports here and 50 elsewhere.":"No known configuration met the screening thresholds.";
 const movement=criteria.has("movement")?choices("movement")[criteria.get("movement")]:distribution(ids,"movement").find(x=>x.name.startsWith("Turning")||x.name.startsWith("Going straight"))?.name;
 return `<p>Select a bar to filter the map and panel.</p>${bars(ids,"config","Collision types")}
 <h3>Unusually high shares</h3>${message}
 <details><summary>How to interpret this</summary><p>Same filters, excluding this area. At least three reports and 95% posterior probability of a higher share under independent uniform beta priors. Repeated tests can flag chance patterns. Road mix and traffic differ. This is exploratory, not a risk estimate.</p></details>
 ${movementSketch(ids,movement)}${bars(ids,"movement","Recorded manoeuvres")}
 <p>Each manoeuvre counts once per collision. Several can occur together.</p>
 ${bars(ids,"related","HRM intersection classification") }${bars(ids,"roadcfg","Road configuration") }${bars(ids,"crossing","Pedestrian location") }`;
}
function movementSketch(ids,name){
 const path={"Turning left":"M85 89V60Q85 37 54 37H20","Turning right":"M85 89V79Q85 60 109 60H137",
 "Going straight ahead":"M85 89V12","Reversing":"M85 15V86","Changing lanes":"M86 89C86 48 64 61 64 11","U-turn":"M86 89V51A13 13 0 0 0 60 51V85"}[name];
 if(!path)return "";
 const m=names("movement").indexOf(name),dirs=new Map();
 for(const i of ids)for(const [m0,d] of C().units[i])if(m0===m)dirs.set(d,(dirs.get(d)||0)+1);
 return `<div class="well"><svg class="sketch" viewBox="0 0 150 100" aria-label="Illustration of ${name}" role="img">
 <path stroke="#36485a" stroke-width="46" d="M74 0V100M0 49H150"/><path stroke="#9fb0c3" stroke-dasharray="5 4" d="M74 0V26M74 72V100M0 49H51M97 49H150"/>
 <defs><marker id="arrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path fill="#2dd4bf" d="M0 0L4 2L0 4Z"/></marker></defs>
 <path d="${path}" stroke="#2dd4bf" stroke-width="4" fill="none" marker-end="url(#arrow)"/></svg>
 <strong>${name}</strong><br>Reported unit directions<br>${[...dirs].sort((a,b)=>b[1]-a[1]).map(([d,n])=>esc(names("direction")[d])+" "+n).join(" · ")}
 <p>Illustration only. Exact paths and impact points are unknown.</p></div>`;
}
function heatCells(ids){
 const grid=week.map(()=>Array(24).fill(0));
 for(const i of ids)grid[C().dow[i]][C().hour[i]]++;
 return grid;
}
function conditionsPanel(ids){
 const grid=heatCells(ids),peak=Math.max(...grid.flat());
 const scale=Array.from({length:8},(_,i)=>"<small>"+String(i*3).padStart(2,"0")+"</small>").join("");
 return `<h3>Day and hour</h3><div class="area-grid"><span></span>${scale}${grid.map((row,d)=>"<span>"+week[d]+"</span>"+row.map((n,h)=>{
 const msg=week[d]+" "+specials.hour[h]+" · "+n+" collisions";
 return `<button title="${msg}" aria-label="${msg}" data-day="${d}" data-hour="${h}" style="--alpha:${.28+.72*n/peak}" ${n?"":"disabled"}></button>`;
 }).join("")).join("")}</div><output id="cell">Peak cell · ${peak}. Select a cell to filter.</output>
 ${bars(ids,"weather","Weather") }${bars(ids,"roadSurface","Road surface") }${bars(ids,"light","Lighting") }${bars(ids,"season","Season") }${bars(ids,"month","Month",12)}
 <p>Hours as recorded. Counts can reflect how often people travel under these conditions.</p>`;
}
function reviewItems(ids){
 const items=[];
 function add(test,title,check,option,url){
  const n=ids.filter(test).length;
  if(n>=3)items.push({title,n,check,option,url});
 }
 const fhwa="https://highways.dot.gov/safety/proven-safety-countermeasures/";
 const left=names("movement").indexOf("Turning left");
 add(i=>flagged(i,"ped")&&C().units[i].some(u=>u[0]===left),"Pedestrian and left turn","Confirm which turns overlapped the walk phase. Check current timing and visibility.","At signals, compare a pedestrian head start with turn separation. Check queue and accessibility impacts.","https://highways.dot.gov/sites/fhwa.dot.gov/files/FHWA-HRT-18-044.pdf");
 add(i=>flagged(i,"ped"),"Pedestrian involvement","Observe crossing demand, lighting and sight lines at the reported hours.","Assess crosswalk visibility and parking setbacks. Check speeds and crossing length.",fhwa+"crosswalk-visibility-enhancements");
 add(i=>flagged(i,"bike"),"Cyclist involvement","Trace cycling routes through driveways and turns. Check lane continuity.","Compare crossing alignment and separation. Verify speeds and turning volumes.","https://highways.dot.gov/sites/fhwa.dot.gov/files/2022-07/fhwasa18077.pdf");
 add(i=>valueAt(i,"config").endsWith("rear end"),"Rear-end collisions","Measure queue lengths, sudden stops and sight distance by approach.","If queues from turns obstruct through traffic, assess storage and crossing distance.",fhwa+"dedicated-left-and-right-turn-lanes-intersections");
 add(i=>/right angle|crossing path/.test(valueAt(i,"config")),"Crossing movements","Verify approach controls, obstruction and priority in individual reports.","Where signals exist, inspect display visibility and glare before considering contrast improvements.",fhwa+"backplates-retroreflective-borders");
 return items;
}
function reviewPanel(ids){
 if(!currentArea())return "<h3>Field review</h3>Choose an area or street to inspect local patterns. Citywide totals combine unrelated sites.";
 const items=reviewItems(ids);
 return `<h3>Questions for field review</h3><p>Prompts appear after three matching reports. Inspect individual severe events even with fewer cases. Check whether reports share a location before evaluating changes.</p>
 ${items.map(x=>`<article class="well"><strong>${x.title} · ${x.n} of ${ids.length}</strong><p>${x.check}</p><p>${x.option}</p><a target="_blank" rel="noopener" href="${x.url}">FHWA evidence ↗</a></article>`).join("")||"No recurring pattern met these review rules."}
 <p>Verify local standards, traffic volumes and original reports. No estimate of local treatment benefit is implied.</p>`;
}
function factorsPanel(ids){
 const missing=ids.filter(i=>!codes(i,"action").length).length;
 return `<p>Each bar counts collisions once. Actions can overlap or involve different drivers. These entries cannot establish cause or fault.</p>
 ${bars(ids,"action","Recorded driver actions")}<p>${fmt.format(missing)} without a specific action.</p>
 ${bars(ids,"factor","Driving flags")}<p>Select any bar to filter the map.</p>`;
}

function renderArea(ids){
 const local=currentArea();
 $("#panel").scrollTop=0;
 $("#overview").hidden=!!areaTab;
 $("#area-summary").innerHTML="";
 if(local&&!areaTab&&ids.length>=3){
  const lead=reviewItems(ids)[0];
  if(lead){
   $("#area-summary").innerHTML=`<button class="area-lead"><strong>${lead.title} · ${lead.n} of ${ids.length}</strong><span>View field checks →</span></button>`;
   $("#area-summary button").onclick=()=>$('[data-tab="4"]').click();
  }
 }
 $("#comparison").innerHTML=comparisonPanel(ids);
 const active=filterList();
 $("#advanced").textContent="Filters"+(active.length?" ("+active.length+")":"");
 $("#selections").innerHTML=[...criteria].map(([k,v])=>`<button data-drop="${k}">${esc(fields[k]+" · "+choices(k)[v])} ×</button>`).join("");
 for(const el of allNodes("[data-flag]")){
  const key=el.dataset.flag;
  if(!state.filters[key])continue;
  const btn=document.createElement("button");
  btn.textContent=el.parentElement.textContent.trim()+" ×";
  btn.onclick=()=>{state.filters[key]=el.checked=false;refresh()};
  $("#selections").prepend(btn);
 }
 for(const btn of allNodes("[data-drop]"))btn.onclick=()=>{criteria.delete(btn.dataset.drop);refresh()};
 for(const b of allNodes("[data-tab]"))b.setAttribute("aria-pressed",+b.dataset.tab===areaTab);
 $("#pdf").disabled=$("#csv").disabled=!ids.length;
 const detail=$("#analysis");
 detail.innerHTML=ids.length?(areaTab?[null,patternPanel,factorsPanel,conditionsPanel,reviewPanel][areaTab](ids):""):"No matching reports. Try clearing a filter.";
 for(const b of allNodes("[data-key]"))if(b.classList.contains("area-bar"))b.onclick=()=>{
  const k=b.dataset.key,v=+b.dataset.code;
  if(criteria.get(k)===v)criteria.delete(k);else criteria.set(k,v);
  applyCriteria();
 };
 for(const b of allNodes("[data-day]")){
  b.onpointerenter=b.onfocus=()=>$("#cell").textContent=b.title;
  b.onclick=()=>{criteria.set("dow",+b.dataset.day);criteria.set("hour",+b.dataset.hour);applyCriteria()};
 }
 if(local&&ids.length){
  detail.insertAdjacentHTML("beforeend",`<details class="reports"><summary>Inspect reports · ${fmt.format(ids.length)}</summary><div id="records"></div></details>`);
  let limit=0;
  function more(){
   $("#next-reports")?.remove();
   const part=ids.slice(Math.max(0,ids.length-limit-15),ids.length-limit).reverse();
   limit+=part.length;
   $("#records").insertAdjacentHTML("beforeend",part.map(i=>`<button class="record" data-report="${i}">${C().ymd[i]} · ${severity(i)}<br>${esc(valueAt(i,"road"))} · ${esc(shortName(valueAt(i,"config")) )}</button>`).join("")+(limit<ids.length?'<button id="next-reports">Next reports</button>':""));
   if($("#next-reports"))$("#next-reports").onclick=more;
  }
  $("#records").onclick=e=>{
   const b=e.target.closest("[data-report]");if(!b)return;
   const i=+b.dataset.report;setLayer("points");
   map.setView(pointOf(i),16,{animate:false});
   L.popup().setLatLng(pointOf(i)).setContent(collisionPopup(i)).openOn(map);
   if(innerWidth<=900)$("#map").scrollIntoView({block:"center"});
  };
  more();
 }
}
function downloadFile(blob,ext){
 const a=document.createElement("a");
 a.href=URL.createObjectURL(blob);a.download="halifax-"+state.yearRange+"."+ext;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function exportCsv(){
 const header=["Area","Period","Filters","Date","Hour","Latitude","Longitude","Roads","Severity","Pedestrian","Cyclist","Movement","Direction","Driver action","Driving flags","Crossing","Configuration","HRM intersection","Road configuration","Light","Weather","Surface"];
 const loc=currentArea();
 const common=[areaName(loc)+(loc?.radius&&!loc.custom?" ("+loc.lat.toFixed(5)+", "+loc.lon.toFixed(5)+")":""),periodLabel(),filterList().join(" / ")];
 const csv=row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,typeof v==="number"?"$&":"'$&").replaceAll('"','""')+'"').join(",");
 const rows=[csv(header)];
 for(const i of areaMembers)rows.push(csv([...common,C().ymd[i],C().hour[i],...pointOf(i),valueAt(i,"road"),severity(i),flagged(i,"ped"),flagged(i,"bike"),
 ...[0,1].map(t=>C().units[i].map(u=>names(t?"direction":"movement")[u[t]]).join(" / ")),
 ...["action","factor","crossing","config","related","roadcfg","light","weather","roadSurface"].map(k=>labelsFor(i,k))]));
 downloadFile(new Blob(["\uFEFF"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}),"csv");
}