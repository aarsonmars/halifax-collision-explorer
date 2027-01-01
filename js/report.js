'use strict';
// A4 vector pages with selectable text, standard PDF fonts and URI annotations.
function siteDocument(){
 const pages=[],measure=document.createElement('canvas').getContext('2d');
 let page;
 const ink='152d41',teal='096b65',muted='496375',white='ffffff',pale='e9f3f4';
 const rgb=c=>c.match(/../g).map(v=>(parseInt(v,16)/255).toFixed(3)).join(' ');
 const literal=s=>String(s).replace(/[–—]/g,'-').replace(/[’‘]/g,"'").replace(/[^\x20-\x7e]/g,c=>c.charCodeAt(0)<256?'\\'+c.charCodeAt(0).toString(8):'?').replace(/[()]/g,'\\$&');
 const start=()=>{page={body:'',links:[]};pages.push(page)};
 const push=s=>page.body+=s+'\n';
 function box(x,y,w,h,c){push(rgb(c)+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f')}
 function width(s,size,bold){measure.font=(bold?'bold ':'')+size+'px Arial';return measure.measureText(s).width}
 function txt(x,y,s,size=10,bold=false,c=ink,max=517){
  const font=Math.min(size,size*max/Math.max(1,width(String(s),size,bold))).toFixed(2);
  push('BT /'+(bold?'B':'R')+' '+font+' Tf '+rgb(c)+' rg '+x+' '+(842-y)+' Td ('+literal(s)+') Tj ET');
 }
 function para(y,s,size=10,c=ink,x=39,w=517){
  let line='';
  for(const word of s.split(/\s+/)){
   if(line&&width(line+' '+word,size,false)>w){txt(x,y,line,size,false,c,w);line='';y+=size+4}
   line+=(line?' ':'')+word;
  }
  txt(x,y,line,size,false,c,w);
  return y+size+4;
 }
 function link(x,y,name,url){
  txt(x,y,name,10,true,teal,245);
  page.links.push('<< /Type /Annot /Subtype /Link /Rect ['+x+' '+(839-y)+' '+(x+245)+' '+(855-y)+'] /Border [0 0 0] /A << /S /URI /URI ('+literal(url)+') >> >>');
 }
 function inset(ids,roads){
  const area=currentArea();
  const x=39,y=196,w=272,h=162;
  const rings=area?.geometry?(area.geometry.type==="Polygon"?area.geometry.coordinates:area.geometry.coordinates.flat()):[];
  const bounds=rings.length?L.latLngBounds(rings.flat().map(([lon,lat])=>[lat,lon])):
    area?.radius?L.latLng(area.lat,area.lon).toBounds(area.radius*2):L.latLngBounds(ids.map(pointOf));
  const {lat,lng}=bounds.getCenter(),dx=111320*Math.cos(lat*Math.PI/180);
  const scale=.9*Math.min(w/Math.max(100,dx*(bounds.getEast()-bounds.getWest())),h/Math.max(100,111320*(bounds.getNorth()-bounds.getSouth())));
  const X=v=>x+w/2+(v-lng)*dx*scale,Y=v=>842-y-h/2+(v-lat)*111320*scale;
  const pos=(lon,lat)=>X(lon).toFixed(1)+" "+Y(lat).toFixed(1);
  box(x,y,w,h,"e7edf1");push("q "+x+" "+(842-y-h)+" "+w+" "+h+" re W n");
  push("0.65 0.71 0.76 RG 0.55 w");
  for(const road of roads){
   if(!road[0]&&scale<.04)continue;
   let path="",prev=null;
   for(let i=1;i<road.length;i+=2){
    const a=-63+road[i]/10000,b=44+road[i+1]/10000;
    if(prev&&Math.max(X(a),X(prev[0]))>=x&&Math.min(X(a),X(prev[0]))<=x+w&&Math.max(Y(b),Y(prev[1]))>=842-y-h&&Math.min(Y(b),Y(prev[1]))<=842-y)
     path+=pos(...prev)+" m "+pos(a,b)+" l ";
    prev=[a,b];
   }
   if(path)push(path+"S");
  }
  if(area?.radius)rings.push(Array.from({length:64},(_,i)=>[lng+area.radius*Math.cos(i*Math.PI/32)/dx,lat+area.radius*Math.sin(i*Math.PI/32)/111320]));
  for(const ring of rings)push("0 .4 .38 RG 1.2 w "+ring.map((p,i)=>pos(...p)+(i?" l":" m")).join(" ")+" h S");
  const used=new Set();
  for(const i of [...ids].sort((a,b)=>Number(isHarm(a))-Number(isHarm(b)))){
   const [lat,lon]=pointOf(i),key=Math.round(X(lon))+" "+Math.round(Y(lat))+" "+isHarm(i);
   if(used.has(key))continue;used.add(key);
   push((isHarm(i)?".82 .22 .05":".21 .36 .49")+" rg "+pos(lon,lat)+" 1.6 1.6 re f");
  }
  push("Q");
  box(x+5,y+5,16,16,white);txt(x+9,y+17,"N",10,true);
 }
 function finish(){
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','',
   ...['Helvetica','Helvetica-Bold'].map(name=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+name+' /Encoding /WinAnsiEncoding >>')];
  const ids=[];
  for(const p of pages){
   const content=objects.push('<< /Length '+p.body.length+' >>\nstream\n'+p.body+'endstream');
   const links=p.links.map(a=>objects.push(a)+' 0 R');
   ids.push(objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+content+' 0 R /Annots ['+links.join(' ')+'] >>')+' 0 R');
  }
  objects[1]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.join(' ')+'] >>';
  let pdf='%PDF-1.4\n',xref='0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
   xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
   pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  const offset=pdf.length;
  return new Blob([pdf+'xref\n0 '+(objects.length+1)+'\n'+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'],{type:'application/pdf'});
 }
 return {start,txt,para,box,link,inset,finish,ink,teal,muted,white,pale};
}
async function exportPdf(){
 const btn=$("#pdf");btn.disabled=true;btn.textContent="Saving…";
 try{
  stopYearPlay();
  const snapshot=areaMembers;
  const roads=window.__STREETS__??await fetch("data/processed/streets.json").then(r=>r.json());
  if(snapshot!==areaMembers){alert("The selection changed. Choose PDF again for the current area.");return}
  const ids=[...areaMembers];if(!ids.length)return;
  downloadFile(areaPdf(ids,roads),"pdf");
 }catch(err){console.error(err);alert("Could not export PDF. Check the local street data and try again.")}
 finally{btn.disabled=!areaMembers.size;btn.textContent="PDF ↓"}
}
function areaPdf(ids,roads){
 const {start,txt,para,box,link,inset,finish,ink,teal,muted,white,pale}=siteDocument();
 const stats=statsFor(ids),n=ids.length,filters=filterList().join(" / ")||"All collisions";
 function header(i,title){
  start();box(0,0,595,100,ink);
  txt(39,29,"HALIFAX COLLISION EXPLORER    /    "+title,10,true,"83e4cf");
  txt(39,59,areaName(currentArea()),20,true,white);
  txt(39,84,periodLabel()+"   /   "+n+" selected   /   Data through "+state.data.meta.coverageEnd,10,false,white);
  box(39,788,517,1,"c9d6dc");
  txt(39,805,"Source · HRM Open Data   /   Open Government Licence - Halifax   /   Independent analysis",9,false,muted);
  txt(39,822,"Police reports count collisions, not people. Injury includes fatal collisions. Reporting changes affect trends.",8,false,muted);
  txt(530,817,i+" / 2",10,true);
 }
 const heading=(y,name)=>txt(39,y,name,14,true);
 const breakdown=(x,y,title,key,num)=>{
  txt(x,y,title,12,true,teal);
  const rows=distribution(ids,key).slice(0,num);
  if(!rows.length)txt(x,y+20,"No specific entries",10,false,muted);
  rows.forEach(({name,n:v},j)=>{
   const top=y+20+j*18;
   box(x,top-11,200*v/n,14,pale);
   txt(x+3,top,shortName(name),9,false,ink,192);
   txt(x+205,top,v,9,true);
  });
 };
 header(1,"AREA PROFILE");
 [[stats.harm,"WITH INJURY"],[stats.fatal,"FATAL"],[stats.ped,"PEDESTRIAN"],[stats.bike,"CYCLIST"]].forEach(([v,k],i)=>{
  box(39+130*i,115,126,49,pale);
  txt(50+i*130,137,v,16,true,teal);txt(50+130*i,153,k,8,true,muted);
 });
 heading(186,"Selected locations");
 inset(ids,roads);
 txt(39,372,"Orange · injury     Blue · other     Teal · area boundary where applicable",8,false,muted,272);
 txt(326,209,"Injury collisions by year",12,true,teal);
 const [a,b]=yearBounds(),years=Array.from({length:b-a+1},(_,i)=>a+i);
 const counts=years.map(y=>ids.filter(i=>yearOf(i)===y&&isHarm(i)).length);
 years.forEach((y,i)=>{
  txt(326,230+i*17,y+(y===state.data.meta.partialYear?"*":""),9);
  if(counts[i])box(362,222+i*17,141*counts[i]/Math.max(1,...counts),7,teal);
  txt(513,230+i*17,counts[i],9,true);
 });
 if(b===state.data.meta.partialYear)txt(326,382,"* Partial year",8,false,muted);
 const a0=currentArea();
 if(a0?.radius)txt(39,384,"Centre · "+a0.lat.toFixed(5)+", "+a0.lon.toFixed(5),8,false,muted);
 if(a0?.street!==undefined)txt(39,384,"Primary street name across HRM. Segments may be disconnected.",8,false,muted);
 breakdown(39,411,"Leading configurations","config",6);
 breakdown(309,411,"Reported manoeuvres","movement",6);
 breakdown(39,562,"Specific driver actions","action",5);
 breakdown(309,562,"Driving flags","factor",3);
 para(681,"Counts can overlap. Driver actions and movements may involve different units. No cause or fault is inferred.",9,muted);
 const end=para(708,"Filters · "+filters,filters.length>315?8:9);
 if(end>783)throw Error("Too many filter labels");
 header(2,"CONDITIONS AND REVIEW");
 heading(130,"Day and hour");
 const grid=heatCells(ids),max=Math.max(...grid.flat());
 for(let h=0;h<24;h++)txt(77+20*h,151,String(h).padStart(2,"0"),8,true,muted);
 grid.forEach((row,d)=>{
  txt(39,167+15*d,week[d],9,true);
  row.forEach((k,h)=>{
   box(72+h*20,156+d*15,19,14,k?k===max?teal:"a2dcd1":pale);
   if(k)txt(75+h*20,167+d*15,k,8,true,k===max?white:ink,15);
  });
 });
 breakdown(39,288,"Weather","weather",4);breakdown(309,288,"Road surface","roadSurface",4);
 txt(39,384,"Light · "+distribution(ids,"light").map(x=>x.name+" "+x.n).join(" / "),10);
 heading(417,"Compared with the rest of HRM");
 const flags=unusual(ids);
 para(438,flags.length?flags.slice(0,3).map(x=>shortName(x.name)+" · "+pct(x.n/n)+" here vs "+pct(x.other)+" elsewhere").join(". "):
 "No flag or comparison unavailable. Requires an area, no type filter, 10 reports here and 50 elsewhere.",10);
 para(479,"Exploratory flags require three reports and 95% model probability of a higher share. No adjustment for multiple comparisons or travel exposure.",9,muted);
 heading(528,"Questions for field review");
 const items=currentArea()?reviewItems(ids).slice(0,2):[];
 if(!items.length)para(553,!currentArea()?"Choose an area in the Explorer for local review prompts. Citywide counts combine unrelated locations.":"No recurring review pattern reached three reports. Examine individual severe events and verify the locations, movements and conditions before drawing conclusions.");
 items.forEach((item,i)=>{
  const y=552+i*93;
  txt(39,y,item.title+" · "+item.n+" of "+n,11,true,teal);
  para(y+17,item.check+" "+item.option,10);
  link(39,y+65,"FHWA guidance and evidence",item.url);
 });
 para(750,"Check original reports, current site conditions and local design standards. These questions do not establish that a treatment will work at this location.",9,muted);
 return finish();
}