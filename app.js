"use strict";
const $ = (s) => document.querySelector(s);
const CATS = ["政治","经济","市场","冲突","灾害","科技","社会","气候"];
const CAT_COLORS = {"政治":"#007aff","经济":"#ff9500","市场":"#ff3b30","冲突":"#af52de","灾害":"#ff6b00","科技":"#32ade6","社会":"#ff2d55","气候":"#34c759"}; /* iOS system colors, dots only */
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;
const REGIONS = ["亚洲","欧洲","北美","南美","中东","非洲","大洋洲","全球"];
let DATA = {items:[], markets:[], sources:[], generated_at:null};
let state = {view:"home", cat:"全部", region:"全部", imp:0, query:"", selected:null,
             cursor:null /* Date or null=live */, playing:false, lastView:"home"};
let globe = {lon:105, lat:24, targetLon:null, targetLat:null, dragging:false, lastX:0, lastY:0, moved:0};

/* ---------- land polygons (rough coastlines, [lon,lat]) ---------- */
const LAND = [
[[-168,66],[-140,70],[-125,71],[-110,68],[-95,69],[-85,66],[-80,73],[-75,72],[-65,62],[-55,52],[-60,46],[-70,42],[-74,40],[-76,35],[-80,32],[-81,26],[-84,30],[-89,30],[-94,29],[-97,26],[-97,22],[-94,18],[-90,21],[-87,21],[-83,9],[-79,9],[-83,15],[-90,14],[-95,16],[-102,20],[-108,23],[-112,29],[-117,33],[-122,37],[-124,46],[-130,54],[-145,60],[-158,58],[-165,60]],
[[-45,60],[-30,68],[-22,70],[-25,76],[-40,80],[-55,76],[-58,68],[-53,62]],
[[-79,9],[-72,12],[-64,10],[-52,5],[-44,-3],[-35,-8],[-39,-15],[-40,-22],[-48,-26],[-52,-33],[-58,-39],[-65,-41],[-65,-45],[-67,-50],[-69,-54],[-71,-54],[-74,-48],[-73,-40],[-72,-30],[-70,-20],[-70,-15],[-75,-15],[-79,-8],[-80,-4],[-77,1],[-80,5]],
[[-17,15],[-10,31],[0,36],[10,37],[11,34],[20,32],[30,31],[33,27],[36,22],[39,15],[43,12],[48,11],[51,12],[48,5],[42,-2],[40,-10],[38,-18],[35,-24],[31,-29],[26,-34],[19,-35],[16,-29],[14,-22],[12,-15],[13,-5],[9,0],[9,4],[-8,4],[-13,8],[-17,12]],
[[-9,43],[-2,44],[0,46],[-5,48],[0,49],[5,50],[8,54],[8,57],[12,56],[18,56],[21,60],[25,66],[30,70],[45,68],[50,60],[40,52],[35,48],[30,46],[28,41],[23,40],[23,36],[19,42],[15,44],[12,46],[8,44],[3,43],[0,39],[-2,37],[-6,36],[-9,37]],
[[-5,50],[-3,53],[-5,56],[-3,58],[0,54],[1,51]],
[[30,46],[40,52],[50,60],[60,69],[80,73],[100,77],[120,73],[140,72],[160,70],[178,66],[170,60],[158,52],[142,50],[140,40],[129,33],[122,31],[120,25],[110,20],[108,12],[104,2],[100,6],[98,10],[94,17],[91,22],[88,22],[80,15],[77,8],[72,20],[66,25],[61,25],[57,27],[52,26],[48,30],[44,29],[42,37],[36,36],[30,36],[27,37],[30,41],[28,46]],
[[35,29],[42,12],[45,12],[52,15],[59,22],[55,26],[50,29],[43,29]],
[[113,-22],[114,-28],[115,-34],[118,-35],[124,-33],[130,-32],[136,-35],[140,-38],[145,-38],[150,-37],[153,-30],[153,-25],[151,-20],[146,-19],[142,-11],[142,-15],[136,-15],[136,-12],[132,-11],[126,-14],[122,-17],[118,-20]],
[[130,31],[133,34],[137,35],[140,36],[141,40],[142,44],[140,42],[138,38],[135,34],[131,33]],
[[95,5],[100,0],[105,-3],[110,-3],[115,-2],[120,-1],[125,-2],[131,-3],[136,-4],[141,-5],[146,-7],[150,-9],[147,-9],[140,-8],[133,-4],[126,-5],[119,-8],[112,-7],[105,-6],[98,2]],
[[167,-45],[172,-41],[174,-37],[176,-38],[174,-41],[169,-46]],
[[-22,64],[-14,64],[-14,66],[-22,66]],
[[120,18],[122,16],[121,13],[123,10],[122,7],[120,10],[119,14]],
];
function inPoly(lon, lat, poly){
  let inside = false;
  for (let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i][0], yi=poly[i][1], xj=poly[j][0], yj=poly[j][1];
    if (((yi>lat)!==(yj>lat)) && (lon < (xj-xi)*(lat-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
const LAND_DOTS = [];
for (let lat=-56; lat<=82; lat+=1.7){
  const step = 1.7/Math.max(.28, Math.cos(lat*Math.PI/180));
  for (let lon=-180; lon<180; lon+=step){
    if (LAND.some(p=>inPoly(lon,lat,p))){
      const h = Math.abs(Math.sin(lon*12.9898+lat*78.233)*43758.5453)%1;
      LAND_DOTS.push({lon,lat,city:h<.10});
    }
  }
}
/* ---------- time helpers ---------- */
const fmtBJ = new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
const fmtBJFull = new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});
function relTime(d, now){
  const m = Math.round((now-d)/60000);
  if (m<1) return "刚刚"; if (m<60) return m+" 分钟前";
  const h = Math.floor(m/60); if (h<24) return h+" 小时前"; return Math.floor(h/24)+" 天前";
}
function cursorDate(){ return state.cursor || new Date(); }
function expiryOf(item){ return new Date(new Date(item.published_at).getTime() + item.expiry_minutes*60000); }
function activeAt(item, when){
  const p = new Date(item.published_at);
  return item.lat!=null && p<=when && when<expiryOf(item);
}
function fadeOf(item, when){
  const p=new Date(item.published_at).getTime(), e=expiryOf(item).getTime();
  const remain=(e-when.getTime())/(e-p);
  return remain>=.2 ? 1 : Math.max(.08, remain/.2);
}
/* ---------- sun / terminator ---------- */
function sunPosition(date){
  const start = Date.UTC(date.getUTCFullYear(),0,0);
  const day = (date-start)/86400000;
  const decl = -23.44*Math.cos(2*Math.PI*(day+10)/365.24);
  const utcH = date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
  return {lat:decl, lon:(12-utcH)*15};
}
function sunCos(lon,lat,sun){
  const r=Math.PI/180;
  return Math.sin(lat*r)*Math.sin(sun.lat*r)+Math.cos(lat*r)*Math.cos(sun.lat*r)*Math.cos((lon-sun.lon)*r);
}
function project(lon,lat,cx,cy,R){
  const r=Math.PI/180, dLon=(lon-globe.lon)*r, la=lat*r, la0=globe.lat*r;
  const cosc=Math.sin(la0)*Math.sin(la)+Math.cos(la0)*Math.cos(la)*Math.cos(dLon);
  if (cosc<0.02) return null;
  return {x:cx+R*Math.cos(la)*Math.sin(dLon),
          y:cy-R*(Math.cos(la0)*Math.sin(la)-Math.sin(la0)*Math.cos(la)*Math.cos(dLon)), cosc};
}
function drawGlobe(canvas){
  if (!canvas || !canvas.offsetParent) return [];
  const dpr=Math.min(devicePixelRatio||1,2), w=canvas.clientWidth, h=canvas.clientHeight;
  if (canvas.width!==w*dpr){canvas.width=w*dpr;canvas.height=h*dpr;}
  const ctx=canvas.getContext("2d"); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const cx=w/2, cy=h/2, R=Math.min(w,h)/2-14, when=cursorDate(), sun=sunPosition(when);
  // ocean sphere with day/night gradient toward the sun
  const sp=project(sun.lon,sun.lat,cx,cy,R);
  const gx=sp?sp.x:cx+(Math.cos((sun.lon-globe.lon)*Math.PI/180)>=0?R:-R), gy=sp?sp.y:cy;
  const grad=ctx.createRadialGradient(gx,gy,R*.1,cx,cy,R*1.25);
  grad.addColorStop(0,"#1d4e79"); grad.addColorStop(.45,"#123a63"); grad.addColorStop(.72,"#0a1f3d"); grad.addColorStop(1,"#050d1f");
  ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fillStyle=grad;ctx.fill();
  ctx.strokeStyle="rgba(160,200,240,.28)";ctx.lineWidth=1;ctx.stroke();
  // graticule
  ctx.strokeStyle="rgba(148,197,255,.10)";ctx.lineWidth=1;
  for(let lon=-180;lon<180;lon+=30){ctx.beginPath();let started=false;
    for(let lat=-80;lat<=80;lat+=4){const p=project(lon,lat,cx,cy,R);if(!p){started=false;continue;}
      started?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);started=true;}ctx.stroke();}
  // land dots: bright day side, dark + city lights on night side, amber terminator
  const dotR=Math.max(1.15,R/215);
  for(const d of LAND_DOTS){
    const p=project(d.lon,d.lat,cx,cy,R); if(!p) continue;
    const c=sunCos(d.lon,d.lat,sun);
    if (c>0.10) ctx.fillStyle=`rgba(165,220,255,${.55+.4*Math.min(1,c)})`;
    else if (c>-0.10) ctx.fillStyle="rgba(255,196,64,.95)";           // terminator band
    else if (d.city) ctx.fillStyle="rgba(255,190,90,.9)";              // city lights
    else ctx.fillStyle="rgba(70,100,150,.38)";
    ctx.beginPath();ctx.arc(p.x,p.y,dotR,0,7);ctx.fill();
  }
  // news light points
  const hits=[], pulse=REDUCED_MOTION?1:1+.22*Math.sin(Date.now()/460);
  for(const item of DATA.items){
    if(!activeAt(item,when)) continue;
    const p=project(item.lon,item.lat,cx,cy,R); if(!p) continue;
    const fade=fadeOf(item,when), col=CAT_COLORS[item.category]||"#fff";
    const base=(2.6+item.importance*1.15)*pulse;
    ctx.globalAlpha=.22*fade;ctx.fillStyle=col;
    ctx.beginPath();ctx.arc(p.x,p.y,base*2.6,0,7);ctx.fill();
    ctx.globalAlpha=fade;ctx.beginPath();ctx.arc(p.x,p.y,base,0,7);ctx.fill();
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(p.x,p.y,base*.42,0,7);ctx.fill();
    ctx.globalAlpha=1;
    if(state.selected && state.selected.id===item.id){
      ctx.strokeStyle="#fff";ctx.lineWidth=1.6;
      ctx.beginPath();ctx.arc(p.x,p.y,base*2.1,0,7);ctx.stroke();
    }
    hits.push({x:p.x,y:p.y,item});
  }
  canvas._hits=hits;
  return hits;
}

/* ---------- rendering ---------- */
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function newsRow(item){
  const now=new Date(), p=new Date(item.published_at);
  return `<button class="news-row" data-id="${item.id}">
    <span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>
    <span class="news-main"><span class="news-title">${esc(item.title)}</span>
    <span class="news-meta"><span class="imp">${"●".repeat(item.importance)}</span>
    <span class="src">${esc(item.source)}</span><span>${item.place?esc(item.place):"全球"}</span>
    <span>${fmtBJ.format(p)} 北京时间 · ${relTime(p,now)}</span></span></span>
    <span class="chev">›</span></button>`;
}
function bindRows(el){
  el.querySelectorAll(".news-row").forEach(b=>b.onclick=()=>{
    const item=DATA.items.find(i=>i.id===b.dataset.id); if(item) openDetail(item);
  });
}
function filtered(){
  const q=state.query.trim().toLowerCase();
  return DATA.items.filter(i=>
    (state.cat==="全部"||i.category===state.cat) &&
    (state.region==="全部"||i.region===state.region) &&
    i.importance>=state.imp &&
    (!q || (i.title+" "+(i.place||"")+" "+i.source).toLowerCase().includes(q)));
}
function renderHome(){
  const now=new Date();
  $("#todayLine").textContent=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",month:"long",day:"numeric",weekday:"long"}).format(now)
    +" · "+DATA.items.length+" 条全球快讯";
  const top=[...DATA.items].filter(i=>i.importance>=4).slice(0,6);
  const list=(top.length?top:DATA.items.slice(0,6));
  $("#topStories").innerHTML=list.map(newsRow).join("")||'<div class="empty">暂无要闻</div>';
  bindRows($("#topStories"));
  const hero=list[0], hs=$("#heroStory");
  if(hero&&hs){
    hs.hidden=false;
    hs.innerHTML=`<span class="hs-kicker">头条 · ${esc(hero.category)}</span>
      <span class="hs-title">${esc(hero.title)}</span>
      <span class="hs-meta">${esc(hero.source)}${hero.place?" · "+esc(hero.place):""} · ${relTime(new Date(hero.published_at),now)}</span>`;
    hs.onclick=()=>openDetail(hero);
  } else if(hs){ hs.hidden=true; }
  $("#marketStrip").innerHTML=DATA.markets.map(m=>
    `<div class="market-chip"><span class="m-name">${esc(m.name)}</span><b>${m.price.toLocaleString()}</b>
     <span class="m-chg ${m.change_pct>=0?"up":"down"}">${m.change_pct>=0?"▲":"▼"} ${Math.abs(m.change_pct)}%</span></div>`).join("");
  $("#catGrid").innerHTML=CATS.map(c=>{
    const n=DATA.items.filter(i=>i.category===c).length;
    return `<button class="cat-tile" data-cat="${c}"><b><span class="cat-dot" style="display:inline-block;background:${CAT_COLORS[c]}"></span> ${c}</b><span>${n} 条快讯</span></button>`;
  }).join("");
  document.querySelectorAll(".cat-tile").forEach(b=>b.onclick=()=>{setCat(b.dataset.cat);showView("news");});
}
function renderNews(){
  const items=filtered();
  $("#newsCount").textContent=`共 ${items.length} 条 · ${state.cat} · ${state.region}`;
  let html="", lastHour="";
  for(const item of items.slice(0,120)){
    const hour=fmtBJ.format(new Date(item.published_at)).replace(/:\d\d$/,"")+" 点档";
    if(hour!==lastHour){html+=`<div class="hour-head">${hour}（北京时间）</div>`;lastHour=hour;}
    html+=newsRow(item);
  }
  $("#newsList").innerHTML=html||'<div class="empty">没有符合条件的快讯</div>';
  bindRows($("#newsList"));
}
function renderGlobePage(){
  const when=cursorDate();
  const act=DATA.items.filter(i=>activeAt(i,when));
  const label=state.cursor?`该时刻光点 ${act.length} 个`:`实时光点 ${act.length} 个`;
  $("#activeCount").textContent=label; $("#activeCount2").textContent=label;
  $("#cursorLabel").textContent=state.cursor?fmtBJFull.format(when)+" 北京时间":"现在 · 实时";
  $("#activeList").innerHTML=act.slice(0,30).map(newsRow).join("")||'<div class="empty">该时刻没有仍在停留的光点</div>';
  bindRows($("#activeList"));
  drawTimeline();
}
function drawTimeline(){
  const c=$("#timelineBars"); if(!c||!c.offsetParent) return;
  const dpr=Math.min(devicePixelRatio||1,2), w=c.clientWidth, h=44;
  c.width=w*dpr;c.height=h*dpr;
  const ctx=c.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const now=Date.now(), buckets=new Array(48).fill(0);
  for(const i of DATA.items){
    const age=(now-new Date(i.published_at))/3600000;
    if(age>=0&&age<24) buckets[47-Math.floor(age*2)]++;
  }
  const max=Math.max(1,...buckets), bw=w/48;
  const cursorFrac=(+$("#timeline").value)/1440;
  buckets.forEach((v,i)=>{
    ctx.fillStyle=(i+.5)/48<=cursorFrac?"rgba(0,122,255,.85)":"rgba(120,120,128,.3)";
    const bh=Math.max(2,v/max*(h-6));
    ctx.beginPath();ctx.roundRect(i*bw+1,h-bh,bw-2,bh,2);ctx.fill();
  });
  if(cursorFrac<1){
    ctx.fillStyle="#ff3b30";
    ctx.fillRect(cursorFrac*w-1,0,2,h);
  }
}
function renderMarket(){
  $("#marketList").innerHTML=DATA.markets.map(m=>
    `<div class="market-row"><b>${esc(m.name)}</b><span class="price">${m.price.toLocaleString()}</span>
     <span class="chg ${m.change_pct>=0?"up":"down"}">${m.change_pct>=0?"+":""}${m.change_pct}%</span></div>`).join("")
    ||'<div class="empty">行情暂时不可用</div>';
  const items=DATA.items.filter(i=>i.category==="市场"||i.category==="经济").slice(0,20);
  $("#marketNews").innerHTML=items.map(newsRow).join("")||'<div class="empty">暂无市场快讯</div>';
  bindRows($("#marketNews"));
}
function openDetail(item){
  state.selected=item; state.lastView=state.view;
  const p=new Date(item.published_at), exp=expiryOf(item);
  const localT=item.lon!=null?new Date(p.getTime()+Math.round(item.lon/15)*3600000):null;
  const related=DATA.items.filter(i=>i.id!==item.id&&(i.region===item.region||i.category===item.category)).slice(0,5);
  $("#detailBody").innerHTML=`
    <div class="detail-head">
    <span class="tag" style="color:${CAT_COLORS[item.category]}"><span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>${item.category} · 重要性 ${item.importance}/5</span>
    <h1>${esc(item.title)}</h1>
    </div>
    <p class="detail-summary">${esc(item.summary||"（该来源未提供摘要，请阅读原文。）")}</p>
    <div class="card info-card">
      <div class="info-row"><span>来源</span><b>${esc(item.source)} · ${esc(item.channel)}</b></div>
      <div class="info-row"><span>事发地</span><b>${esc(item.place||"全球")}</b></div>
      <div class="info-row"><span>发布时间（北京时间）</span><b>${fmtBJFull.format(p)}</b></div>
      ${localT?`<div class="info-row"><span>事发地约当地时间</span><b>${localT.getUTCMonth()+1}月${localT.getUTCDate()}日 ${String(localT.getUTCHours()).padStart(2,"0")}:${String(localT.getUTCMinutes()).padStart(2,"0")}</b></div>`:""}
      <div class="info-row"><span>地球光点停留至</span><b>${fmtBJFull.format(exp)} 北京时间</b></div>
    </div>
    <div class="detail-actions">
      <a class="primary-btn" href="${esc(item.url)}" target="_blank" rel="noopener">阅读原文 ↗</a>
      ${item.lat!=null?'<button class="secondary-btn" id="locateBtn">在地球仪查看</button>':""}
    </div>
    <h2 class="section-title">相关新闻</h2>
    <div class="card list-card" id="relatedList">${related.map(newsRow).join("")}</div>`;
  showView("detail", true);
  bindRows($("#relatedList"));
  const lb=$("#locateBtn");
  if(lb) lb.onclick=()=>{showView("globe");flyTo(item.lon,item.lat);};
}
function flyTo(lon,lat){ globe.targetLon=lon; globe.targetLat=Math.max(-55,Math.min(65,lat)); }
function showView(view, keepNav){
  if(view!=="detail") state.view=view;
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+view));
  document.querySelectorAll("#mainNav button,#tabbar button").forEach(b=>{
    const on=b.dataset.view===(view==="detail"?state.lastView:view);
    b.classList.toggle("active",on); b.setAttribute("aria-pressed",on);
  });
  window.scrollTo({top:0});
  if(view==="home")renderHome(); if(view==="news")renderNews();
  if(view==="globe")renderGlobePage(); if(view==="market")renderMarket();
}
function setCat(c){state.cat=c;syncChips();renderNews();}
function setRegion(r){state.region=r;syncChips();renderNews();}
function syncChips(){
  $("#catChips").innerHTML=["全部",...CATS].map(c=>
    `<button class="chip ${state.cat===c?"active":""}" aria-pressed="${state.cat===c}" data-c="${c}">${c}</button>`).join("");
  $("#regionChips").innerHTML=["全部",...REGIONS].map(r=>
    `<button class="chip ${state.region===r?"active":""}" aria-pressed="${state.region===r}" data-r="${r}">${r}</button>`).join("");
  $("#sideCats").innerHTML=CATS.map(c=>
    `<button data-c="${c}" aria-pressed="${state.cat===c}" class="${state.cat===c?"active":""}">${c}<span class="n">${DATA.items.filter(i=>i.category===c).length}</span></button>`).join("");
  $("#sideRegions").innerHTML=REGIONS.map(r=>
    `<button data-r="${r}" aria-pressed="${state.region===r}" class="${state.region===r?"active":""}">${r}<span class="n">${DATA.items.filter(i=>i.region===r).length}</span></button>`).join("");
  document.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{setCat(b.dataset.c);showView("news");});
  document.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{setRegion(b.dataset.r);showView("news");});
}
function tickClocks(){
  const now=new Date();
  $("#beijingClock").textContent=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(now);
  const zones=[["北京","Asia/Shanghai"],["东京","Asia/Tokyo"],["伦敦","Europe/London"],["纽约","America/New_York"]];
  $("#worldClocks").innerHTML=zones.map(([name,tz])=>{
    const t=new Intl.DateTimeFormat("zh-CN",{timeZone:tz,hour:"2-digit",minute:"2-digit",hour12:false}).format(now);
    const d=new Intl.DateTimeFormat("zh-CN",{timeZone:tz,month:"numeric",day:"numeric",weekday:"short"}).format(now);
    return `<div class="clock"><b>${t}</b><span>${name} · ${d}</span></div>`;
  }).join("");
}

/* ---------- interaction ---------- */
function bindGlobe(canvas){
  if(!canvas) return;
  canvas.addEventListener("pointerdown",e=>{
    globe.dragging=true;globe.moved=0;globe.lastX=e.clientX;globe.lastY=e.clientY;
    globe.targetLon=null;canvas.setPointerCapture(e.pointerId);canvas.style.cursor="grabbing";
  });
  canvas.addEventListener("pointermove",e=>{
    if(!globe.dragging) return;
    const dx=e.clientX-globe.lastX, dy=e.clientY-globe.lastY;
    globe.moved+=Math.abs(dx)+Math.abs(dy);
    globe.lon-=dx*.28; globe.lat=Math.max(-60,Math.min(70,globe.lat+dy*.22));
    globe.lastX=e.clientX;globe.lastY=e.clientY;
  });
  canvas.addEventListener("pointerup",e=>{
    globe.dragging=false;canvas.style.cursor="grab";
    if(globe.moved>6) return;
    const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top;
    let best=null,bd=26;
    for(const hit of (canvas._hits||[])){
      const d=Math.hypot(hit.x-x,hit.y-y); if(d<bd){bd=d;best=hit;}
    }
    if(best) openDetail(best.item);
  });
}
function animate(){
  if(globe.targetLon!=null){
    let d=((globe.targetLon-globe.lon+540)%360)-180;
    globe.lon+=d*.07; globe.lat+=(globe.targetLat-globe.lat)*.07;
    if(Math.abs(d)<.4) globe.targetLon=null;
  } else if(!REDUCED_MOTION && !globe.dragging && !state.cursor && state.view!=="detail"){
    globe.lon+=.018; // slow idle rotation in live mode
  }
  drawGlobe($("#homeGlobe")); drawGlobe($("#mainGlobe"));
  requestAnimationFrame(animate);
}
function initControls(){
  document.querySelectorAll("#mainNav button,#tabbar button").forEach(b=>b.onclick=()=>showView(b.dataset.view));
  document.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>showView(b.dataset.goto));
  $("#backBtn").onclick=()=>showView(state.lastView||"home");
  $("#searchBox").addEventListener("input",e=>{state.query=e.target.value;renderNews();});
  document.querySelectorAll("#impSeg button").forEach(b=>b.onclick=()=>{
    state.imp=+b.dataset.imp;
    document.querySelectorAll("#impSeg button").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b);});
    renderNews();
  });
  const tl=$("#timeline");
  tl.addEventListener("input",()=>{
    const minsAgo=1440-(+tl.value);
    state.cursor=minsAgo<=0?null:new Date(Date.now()-minsAgo*60000);
    renderGlobePage();
  });
  $("#liveBtn").onclick=()=>{state.cursor=null;state.playing=false;tl.value=1440;$("#playBtn").textContent="▶ 回放";renderGlobePage();};
  $("#playBtn").onclick=()=>{
    state.playing=!state.playing;
    $("#playBtn").textContent=state.playing?"⏸ 暂停":"▶ 回放";
    if(state.playing && +tl.value>=1440) tl.value=0;
  };
  setInterval(()=>{
    if(!state.playing) return;
    tl.value=Math.min(1440,+tl.value+6);
    const minsAgo=1440-(+tl.value);
    state.cursor=minsAgo<=0?null:new Date(Date.now()-minsAgo*60000);
    if(minsAgo<=0){state.playing=false;$("#playBtn").textContent="▶ 回放";}
    renderGlobePage();
  },120);
  bindGlobe($("#homeGlobe")); bindGlobe($("#mainGlobe"));
  addEventListener("resize",()=>{drawTimeline();});
}
async function load(){
  initControls(); tickClocks(); setInterval(tickClocks,1000);
  try{
    const resp=await fetch("data/news.json",{cache:"no-cache"});
    if(!resp.ok) throw new Error(resp.status);
    DATA=await resp.json();
  }catch(e){
    $("#updatedAt").textContent="新闻数据加载失败，请稍后刷新。";
    $("#topStories").innerHTML='<div class="empty">新闻数据加载失败</div>';
    return;
  }
  const gen=new Date(DATA.generated_at);
  $("#updatedAt").textContent="数据更新于 "+fmtBJFull.format(gen)+" 北京时间，每 30 分钟自动刷新。";
  const ok=DATA.sources.filter(s=>s.ok).map(s=>s.source);
  $("#sourceLine").textContent="新闻源："+[...new Set(ok)].join("、")+"（公开 RSS）。";
  syncChips(); renderHome(); renderNews(); renderGlobePage(); renderMarket();
  // centre the globe on the most important live light point
  const hot=DATA.items.find(i=>i.importance>=4&&activeAt(i,new Date()))||DATA.items.find(i=>activeAt(i,new Date()));
  if(hot) flyTo(hot.lon,hot.lat);
  animate();
  setInterval(()=>{ if(state.view==="globe") renderGlobePage(); },60000);
}
load();
