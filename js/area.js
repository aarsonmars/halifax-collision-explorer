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
 initProfile();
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
// Expand only terminal road types. Keep directions, route numbers and junction IDs intact.
const roadTypes=new Map(Object.entries({
 rd:"Road",st:"Street",ave:"Avenue",dr:"Drive",blvd:"Boulevard",hwy:"Highway",
 ln:"Lane",ct:"Court",cres:"Crescent",pkwy:"Parkway",pl:"Place",ter:"Terrace"
}));
function fullRoadName(text){
 return text.trim().replace(/\s+/g," ").replace(/ (\w+)\.?$/i,(original,type)=>{
  const expanded=roadTypes.get(type.toLowerCase());
  return expanded?" "+expanded:original;
 });
}
const roadKey=text=>fullRoadName(text).toLowerCase();
const roadById=[],roadsByName=new Map();
let junctionSearch=[];
function indexRoadNames(data){
 // The processed address drops the number from "7100 BLOCK QUINPOOL RD".
 // Only group a block label when its underlying road exists in the dictionary.
 const known=new Set(names("street").map(roadKey));
 names("street").forEach((raw,id)=>{
  const base=raw.replace(/^block\s+/i,"");
  const name=fullRoadName(known.has(roadKey(base))?base:raw),key=name.toLowerCase();
  if(!roadsByName.has(key))roadsByName.set(key,{name,id,key,count:0,aliases:[]});
  const road=roadsByName.get(key);
  road.aliases.push(raw.toLowerCase());
  roadById[id]=road;
 });
 for(const id of data.collisions.street)if(roadById[id])roadById[id].count++;
 junctionSearch=data.searchIntersections.map(x=>({
  x,key:x.name.split("/").map(roadKey).join(" / "),raw:x.name.toLowerCase()
 }));
}
const streetPoints=id=>C().street.flatMap((v,i)=>roadById[v]===roadById[id]?[pointOf(i)]:[]);
const currentArea=()=>state.community || (state.selected?{...state.selected,radius:state.radius}:null);
function areaName(a){
 if(!a)return "Halifax overall";
 if(a.street!==undefined)return roadById[a.street].name;
 if(a.geometry)return a.custom?"Custom polygon":a.properties.GSA_NAME.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
 return a.name+" · "+a.radius+" m"+(a.custom?" · "+a.lat.toFixed(4)+", "+a.lon.toFixed(4):"");
}
function areaIndices(a){
 if(!a)return state.filtered;
 if(a.street!==undefined)return state.filtered.filter(i=>roadById[C().street[i]]===roadById[a.street]);
 if(a.geometry)return state.filtered.filter(i=>inCommunity(C().lon[i]/1e5,C().lat[i]/1e5,a));
 return state.filtered.filter(i=>distM(a.lat,a.lon,...pointOf(i))<=a.radius);
}
function saveAreaParams(p){
 for(const [k,v] of criteria)p.set("by_"+k,choices(k)[v]);
 const a=state.community;
 if(a?.custom)p.set("polygon",JSON.stringify(a.geometry.coordinates[0].slice(0,-1)));
 else if(a?.street!==undefined)p.set("street",roadById[a.street].name);
 else if(a)p.set("community",a.properties.GSA_NAME);
}
function restoreArea(){
 if(state.selected)map.setView([state.selected.lat,state.selected.lon],state.radius>500?13:16);
 const key=roadKey(params.get("street")||"");
 const road=roadsByName.get(key)||roadsByName.get(key.replace(/^block\s+/,""));
 if(road)selectCommunity({street:road.id});
 if(params.has("polygon")){
  try{const ring=JSON.parse(params.get("polygon"));if(validRing(ring))useRing(ring)}catch{}
 }
}
function startDrawing(){
 if(innerWidth<=900)collapseProfile(true);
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
 $("#pin").textContent=pinned?"End comparison":"Compare";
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
 const row=({name,v,n})=>{
 const label=shortName(name);
 return `<button class="area-bar${k==="config"?" config-bar":""}" data-key="${k}" data-code="${v}" aria-pressed="${criteria.get(k)===v}">
 ${k==="config"?'<span class="config-icon">'+configIcon(name)+'</span>':""}
 <span class="bar-content"><span class="bar-label">${esc(label.charAt(0).toUpperCase()+label.slice(1))}</span>
 <span class="bar-track"><i style="width:${Math.min(100,n*100/ids.length)}%"></i></span></span>
 <span class="bar-numbers"><strong>${fmt.format(n)}</strong><small>${pct(n/ids.length,0)}</small></span></button>`;
 };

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
 return `<p>Select a row to filter. Bars show the share of matching collisions.</p>${bars(ids,"config","Collision types")}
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
 for(const i of ids)if(grid[C().dow[i]] && C().hour[i]>=0 && C().hour[i]<24)grid[C().dow[i]][C().hour[i]]++;
 return grid;
}
const conditionSections=new Set(["time"]);
function conditionsPanel(ids){
 const grid=heatCells(ids),peak=Math.max(...grid.flat());
 const peakDay=grid.findIndex(row=>row.includes(peak)),peakHour=grid[peakDay].indexOf(peak);
 const surface=ids.filter(i=>valueAt(i,"surface")==="Wet").length;
 const lowLight=ids.filter(i=>["Darkness","Dusk","Dawn"].includes(valueAt(i,"light"))).length;
 const scale=Array.from({length:8},(_,i)=>"<small>"+String(i*3).padStart(2,"0")+"</small>").join("");
 const monthly=Array(12).fill(0);
 for(const i of ids)monthly[monthOf(i)]++;
 const monthMax=Math.max(1,...monthly);
 const colors=["#90b9ec","#66d6ba","#f5c478","#e99b70"];
 const section=(key,title,subtitle,body)=>`<details class="condition-section" data-condition="${key}" ${conditionSections.has(key)?"open":""}>
 <summary><span><strong>${title}</strong><small>${subtitle}</small></span></summary><div class="condition-body">${body}</div></details>`;
 const heat=`<div class="area-grid"><span></span>${scale}${grid.map((row,d)=>"<span>"+week[d]+"</span>"+row.map((n,h)=>{
 const msg=week[d]+" "+specials.hour[h]+" · "+fmt.format(n)+" collisions";
 return `<button title="${msg}" aria-label="${msg}" data-day="${d}" data-hour="${h}" style="--alpha:${peak?n/peak:0}" ${n?"":"disabled"}></button>`;
 }).join("")).join("")}</div>
 <div class="heat-legend"><span>0</span><i></i><span>${fmt.format(peak)} collisions</span></div>
 <output id="cell">${peak?week[peakDay]+" "+specials.hour[peakHour]+" · "+fmt.format(peak)+" collisions":"No recorded times"}. Select a cell to filter.</output>`;
 const monthChart=`<div class="month-chart">${monthly.map((n,m)=>{
 const season=Math.floor(((m+1)%12)/3);
 return `<button class="month-column" data-key="month" data-code="${m}" aria-pressed="${criteria.get("month")===m}" title="${months[m]} · ${fmt.format(n)} collisions">
 <span class="month-count">${fmt.format(n)}</span><span class="month-track"><i style="height:${n*100/monthMax}%;background:${colors[season]}"></i></span><span>${months[m]}</span></button>`;
 }).join("")}</div><div class="season-legend">${specials.season.map((name,i)=>`<button class="season-filter" data-key="season" data-code="${i}" aria-pressed="${criteria.get("season")===i}"><i style="background:${colors[i]}"></i>${name}</button>`).join("")}</div><small>Choose a month or season to filter.</small>`;
 return `<div class="conditions-summary">
 <div><strong>${peak?week[peakDay]+" "+specials.hour[peakHour]:"—"}</strong><small>Peak time</small></div>
 <div><strong>${pct(surface/ids.length)}</strong><small>Wet road</small></div>
 <div><strong>${pct(lowLight/ids.length)}</strong><small>Low light</small></div></div>
 ${section("time","Time of day","Weekday and hour",heat)}
 ${section("environment","Environmental conditions","Weather, surface and lighting",bars(ids,"weather","Weather",4)+bars(ids,"roadSurface","Road surface",4)+bars(ids,"light","Lighting",4))}
 ${section("season","Seasonal patterns","Monthly collision totals",monthChart)}
 <p class="conditions-note">Shares use all matching reports, including unknown conditions. Hours are as recorded. Counts reflect reported collisions and travel exposure.</p>`;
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
 ${items.map(x=>reviewCard(x,ids.length)).join("")||"No recurring pattern met these review rules."}
 <p>Verify local standards, traffic volumes and original reports. No estimate of local treatment benefit is implied.</p>`;
}
function factorsPanel(ids){
 const missing=ids.filter(i=>!codes(i,"action").length).length;
 return `<p>Each bar counts collisions once. Actions can overlap or involve different drivers. These entries cannot establish cause or fault.</p>
 ${bars(ids,"action","Recorded driver actions")}<p>${fmt.format(missing)} without a specific action.</p>
 ${bars(ids,"factor","Driving flags")}<p>Select any bar to filter the map.</p>`;
}

function renderArea(ids){
 const target=state.community||state.selected;
 if(target && target!==renderArea.previous && innerWidth<=900 && !drawing)collapseProfile(false);
 if(innerWidth<=900 && !target && renderArea.previous)collapseProfile(true);
 renderArea.previous=target;
 const local=currentArea();
 $("#panel-body").scrollTop=0;
 $("#panel-stats").hidden=!!areaTab;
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
 for(const section of detail.querySelectorAll("[data-condition]"))section.ontoggle=()=>{
  if(section.open)conditionSections.add(section.dataset.condition);
  else conditionSections.delete(section.dataset.condition);
 };
 for(const b of detail.querySelectorAll(".area-bar,.month-column,.season-filter"))b.onclick=()=>{
  const k=b.dataset.key,v=+b.dataset.code;
  if(criteria.get(k)===v)criteria.delete(k);else criteria.set(k,v);
  applyCriteria();
 };
 for(const b of allNodes("[data-day]")){
  b.onpointerenter=b.onfocus=()=>$("#cell").textContent=b.title;
  b.onclick=()=>{criteria.set("dow",+b.dataset.day);criteria.set("hour",+b.dataset.hour);applyCriteria()};
 }
 if(local&&ids.length){
  reportList(detail,ids);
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
function profileStats(s){
 const tile=(label,value,color)=>`<div><strong style="color:var(--${color})">${value}</strong>${label}</div>`;
 return `<div class="metrics">${tile("Collisions",fmt.format(s.total),"text")}${tile("Injury collisions",fmt.format(s.harm),"orange")}${tile("Of which fatal",s.fatal,"fatal")}${tile("Injury share",s.total?pct(s.harmShare):"—","text")}</div>
 <div class="people">Pedestrian <b>${s.ped}</b> &nbsp; · &nbsp; Cyclist <b>${s.bike}</b></div>`;
}
function trendLine(ids,a,b){
 const ys=Array.from({length:b-a+1},(_,i)=>a+i);
 const values=ys.map(y=>ids.filter(i=>yearOf(i)===y&&isHarm(i)).length);
 const max=Math.max(1,...values),partial=b===state.data.meta.partialYear;
 const x=i=>a===b?170:21+i*298/(b-a), y=v=>105-v/max*78;
 const dots=values.map((v,i)=>{
  const last=partial&&i===values.length-1;
  return `<g class="trend-col"><title>${ys[i]} · ${v} injury collisions${last?" (partial)":""}</title>
  ${i?`<line x1="${x(i-1)}" y1="${y(values[i-1])}" x2="${x(i)}" y2="${y(v)}" stroke="#fb923c" stroke-width="2.4" stroke-dasharray="${last?"4 4":"none"}"/>`:""}
  <circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${last?"#101925":"#fb923c"}" stroke="#fb923c" stroke-width="2"/>
  <text x="${x(i)}" y="${y(v)-10}">${v}</text><text x="${x(i)}" y="126" fill="#9fb0c3">${ys[i]}${last?"*":""}</text></g>`;
 }).join("");
 return `<h3>Injury collisions by year</h3><svg class="yearline" viewBox="0 0 340 134" role="img" aria-label="${ys.map((v,i)=>v+' · '+values[i]).join(', ')}">
 <path stroke="#304156" d="M10 27H330M10 66H330M10 105H330"/>${dots}</svg>
 ${partial?"<small>* Partial year through "+state.data.meta.coverageEnd+"</small>":""}`;
}
function pairedBars(rows,overall,n,m){
 const limit=Math.max(.01,...rows.flatMap(r=>r.slice(2)));
 const name=overall?"HRM overall":$("#panel-title").textContent;
 const bar=(v,ref)=>`<div class="barline ${ref?"ref":""}"><span>${esc(ref?"HRM overall":name)}</span><i><b style="width:${v*100/limit}%"></b></i><strong>${pct(v)}</strong></div>`;
 return `<h3>${overall?"Collision shares":esc(name)+" compared with HRM"}</h3><small>${overall?"All matching reports":"Same filters · HRM includes this area"} · shared scale to ${pct(limit)}</small>`+rows.map(([label,k,v,b])=>{
 const ratio=!overall&&n>=30&&k>=5&&b*m>=10&&b>0?v/b:null;
 return `<div class="sharepair"><div>${label} · ${fmt.format(k)}${ratio!==null?`<em>${ratio.toFixed(2)}× HRM</em>`:""}</div>${bar(v,false)}${overall?"":bar(b,true)}</div>`;
 }).join("");
}
function configIcon(name){
 const paths=/rear end/.test(name)?["M3 13H17","M23 13H37"]:
 /head on/.test(name)?["M2 13H16","M38 13H24"]:
 /sideswipe/.test(name)?["M3 7L35 12",name.includes("approaching")?"M35 19L4 14":"M3 19L35 14"]:
 /left turn/.test(name)?["M23 24V15Q23 7 15 7H6","M31 2V22"]:
 /right turn/.test(name)?["M15 24V15Q15 7 23 7H35"]:
 /crossing|right angle/.test(name)?["M3 13H36","M20 24V2"]:null;
 if(!paths){
 const direction=name.includes("right")?1:-1;
 const offRoad='<path stroke="#718096" stroke-dasharray="3 3" d="M10 2V24M30 2V24"/><path stroke="#2dd4bf" d="M20 24V15L'+(20+direction*17)+' 3m'+(-direction*7)+' 1l'+(direction*7)+' -1v7"/>';
 const arrow='<path stroke="#2dd4bf" d="M3 13H23m-5 -4l5 4-5 4"/>';
 const image=/off road/.test(name)?offRoad:
 /parked vehicle/.test(name)?arrow+'<rect x="27" y="7" width="11" height="12" rx="2" stroke="#fb923c"/>':
 /object on road/.test(name)?arrow+'<path stroke="#fb923c" d="M32 6l6 7-6 7-6-7Z"/>':
 /rollover/.test(name)?'<rect x="14" y="5" width="12" height="16" rx="2" transform="rotate(35 20 13)" stroke="#fb923c"/><path stroke="#2dd4bf" d="M6 19A15 15 0 0 1 34 19l-5-3m5 3 4-4"/>':
 '<path stroke="#72869b" d="M15 8a5 5 0 1 1 7 4c-2 1-2 3-2 5m0 5h.1"/>';
 return `<svg aria-hidden="true" width="39" height="25" viewBox="0 0 40 26" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${image}</svg>`;
 }
 return `<svg aria-hidden="true" width="39" height="25" viewBox="0 0 40 26">${paths.map((p,i)=>{
 const angle=p.startsWith("M20")?-90:p.startsWith("M31")?90:/H24$|H6$|L4 14$/.test(p)?180:0;
 const end=p.match(/(?:H|L)(\d+)(?: (\d+))?$/);
 const [x,y]=end?[end[1],end[2]|| (angle===180&&p.endsWith("H6")||p.endsWith("H35")?7:13)]:angle===90?[31,22]:[20,2];
 return `<g stroke="${i?"#fb923c":"#2dd4bf"}" stroke-width="2" fill="none"><path d="${p}"/><path transform="translate(${x} ${y}) rotate(${angle})" d="M-5 -4L0 0L-5 4"/></g>`;
 }).join("")}</svg>`;
}
function reviewCard(x,n){
 const question={"Pedestrian and left turn":"Do turning and crossing movements overlap?","Pedestrian involvement":"Are people visible from each approach?","Cyclist involvement":"Where do turning paths cross cycling routes?","Rear-end collisions":"Do queues extend beyond the visible approach?","Crossing movements":"Are priority and controls clear from each approach?"};
 return `<article class="well"><strong>${x.title}</strong><br>${x.n} of ${n} selected reports · ${pct(x.n/n)}
 <details><summary>Possible contributing conditions</summary><p>${question[x.title]||"Do reports share a location and movement?"}</p></details>
 <details><summary>Field investigation</summary><p>${x.check}</p></details>
 <details><summary>Options and evidence</summary><p>${x.option}</p><a target="_blank" rel="noopener" href="${x.url}">FHWA guidance ↗</a></details></article>`;
}
function reportList(detail,ids){
 detail.insertAdjacentHTML("beforeend",`<details class="reports"><summary>Inspect reports · ${fmt.format(ids.length)}</summary>
 <input type="search" aria-label="Search reports" placeholder="Date, road, action or movement"><select aria-label="Sort reports"><option>Newest first</option><option>Oldest first</option><option>Severity first</option></select><div id="records"></div></details>`);
 const input=$(".reports input"),sort=$(".reports select"),box=$("#records");
 let limit=15,rows=[];
 const date=i=>String(C().ymd[i]).replace(/(....)(..)(..)/,"$1-$2-$3")+" "+String(C().hour[i]).padStart(2,"0")+":00";
 const summary=i=>[date(i),severity(i),valueAt(i,"road"),valueAt(i,"config"),labelsFor(i,"movement"),labelsFor(i,"action")];
 function show(){
  box.innerHTML=rows.slice(0,limit).map(i=>{
   const [when,tag,road,type,move,action]=summary(i);
   return `<button class="record" data-report="${i}"><span><b>${when}</b> · <em style="color:${flagged(i,"fatal")?"#ff7373":isHarm(i)?"#fb923c":"#62d8e6"}">${tag}</em><br>${esc(road)}<br>${esc(shortName(type))}<br>${esc([move,action].filter(Boolean).join(" · "))}</span><small>Locate ↗</small></button>`;
  }).join("")+(rows.length>limit?'<button id="next-reports">Show 15 more</button>':rows.length?"":"No matching reports");
 }
 function refreshList(){
  const q=input.value.trim().toLowerCase();
  rows=q?ids.filter(i=>summary(i).join(" ").toLowerCase().includes(q)):ids.slice();
  if(sort.selectedIndex!==1)rows.reverse();
  const score=i=>flagged(i,"fatal")?2:+isHarm(i);
  if(sort.selectedIndex===2)rows.sort((a,b)=>score(b)-score(a));
  limit=15;show();
 }
 input.oninput=sort.onchange=refreshList;
 box.onclick=e=>{
  if(e.target.id==="next-reports"){limit+=15;show();return}
  const b=e.target.closest("[data-report]");if(!b)return;
  const i=+b.dataset.report;setLayer("points");
  map.setView(pointOf(i),Math.max(16,map.getZoom()),{animate:false});
  L.popup().setLatLng(pointOf(i)).setContent(collisionPopup(i)).openOn(map);
  if(innerWidth<=900){collapseProfile(true);$("#map").scrollIntoView({block:"center"})}
 };
 refreshList();
}
function collapseProfile(hide){
 $("#panel").hidden=hide;
 $("#restore-panel").hidden=!hide;
 $(".layout").classList.toggle("collapsed",hide);
}
function initProfile(){
 const layout=$(".layout"),grip=$("#grip"),mobile=()=>innerWidth<=900;
 function size(v){
  const length=Math.round(Math.max(mobile()?215:346,Math.min(v,mobile()?innerHeight*.85:Math.min(650,innerWidth*.48))));
  layout.style.setProperty(mobile()?"--sheet":"--profile",length+"px");
  grip.setAttribute("aria-valuenow",length);
  grip.setAttribute("aria-orientation",mobile()?"horizontal":"vertical");
  try{localStorage.setItem(mobile()?"sheetSize":"profileSize",length)}catch{}
 }
 function restore(){
  let saved;
  try{saved=+localStorage.getItem(mobile()?"sheetSize":"profileSize")}catch{}
  size(saved||(mobile()?innerHeight*.45:410));
 }
 restore();window.addEventListener("resize",restore);
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);e.preventDefault()};
 grip.onpointermove=e=>{
  if(!grip.hasPointerCapture(e.pointerId))return;
  size(mobile()?innerHeight-e.clientY:$("#panel").getBoundingClientRect().right-e.clientX);
 };
 grip.onkeydown=e=>{
  if(!e.key.startsWith("Arrow"))return;
  e.preventDefault();size(+grip.getAttribute("aria-valuenow")+(/Left|Up/.test(e.key)?20:-20));
 };
 const opener=$("#restore-panel"),close=$("#collapse"),screenSize=matchMedia("(max-width:900px)");
 function placeOpener(){
  if(screenSize.matches) $(".map-summary").before(opener);
  else $("#panel").before(opener);
  opener.querySelector("span").textContent=screenSize.matches?"View analysis":"Analysis";
 }
 placeOpener();
 screenSize.addEventListener("change",placeOpener);
 close.onclick=()=>{collapseProfile(true);opener.focus()};
 opener.onclick=()=>{collapseProfile(false);close.focus({preventScroll:true})};
 if(mobile())collapseProfile(true);
 $("#share").onclick=async()=>{
  syncUrl(true);
  if(location.protocol==="file:"){alert("Open the served Explorer to share a link.");return}
  try{await navigator.clipboard.writeText(location.href);$("#share").textContent="Copied";setTimeout(()=>$("#share").textContent="Share",1800)}
  catch{prompt("Copy this analysis link",location.href)}
 };
 document.addEventListener("click",e=>{if(!e.target.closest("#exports")||e.target.closest("#exports button"))$("#exports").open=false});
}

