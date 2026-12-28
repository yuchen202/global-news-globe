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
/* ---------- i18n: 中文 / English ---------- */
let LANG = localStorage.getItem("gng-lang") === "en" ? "en" : "zh";
const STRINGS = {
  zh:{brand:"环球新闻地图",brandSub:"Global News Globe",nav_home:"首页",nav_news:"快讯",nav_globe:"地球",nav_market:"市场",
    categories:"分类",regions:"地区",homeTitle:"全球快讯",beijingTime:"北京时间",topStories:"今日要闻",catEntry:"分类入口",
    openGlobe:"打开地球页",day:"白昼",terminator:"晨昏线",night:"黑夜 · 城市灯光",searchPh:"搜索标题、地点、来源…",searchLabel:"搜索快讯",
    impAll:"全部",impImportant:"重要",impMajor:"重大",globeHint:"拖拽旋转 · 点光点预览新闻 · 光点到期自动消失",timeline:"时间线",
    backToLive:"回到现在",h24ago:"24 小时前",h12ago:"12 小时前",now:"现在",
    expiryHint:"普通新闻光点停留约 30–60 分钟，重要新闻 3 小时，重大新闻 6 小时；回放会重现该时刻的光点与晨昏线。",
    activePoints:"当前光点",marketSub:"全球主要指数、黄金、原油与比特币",marketNews:"市场与经济快讯",back:"返回",
    footerNote:"新闻标题与摘要来自各媒体公开 RSS，版权归原媒体所有；本站只做聚合索引，点击阅读原文。中文标题与摘要为机器翻译。",
    loading:"数据加载中…",loadFail:"新闻数据加载失败，请稍后刷新。",loadFailShort:"新闻数据加载失败",
    updated:"数据更新于 {time} 北京时间，每 30 分钟自动刷新。",sources:"新闻源：{list}（公开 RSS）。",
    todayCount:"{n} 条全球快讯",noTop:"暂无要闻",heroKicker:"头条",catCount:"{n} 条快讯",global:"全球",
    beijingSuffix:"北京时间",newsCount:"共 {n} 条 · {cat} · {region}",hourHead:"{h} 点档（北京时间）",
    noNews:"没有符合条件的快讯",activeLive:"实时光点 {n} 个",activeAt:"该时刻光点 {n} 个",liveLabel:"现在 · 实时",
    noActive:"该时刻没有仍在停留的光点",replay:"▶ 回放",pause:"⏸ 暂停",noMarket:"行情暂时不可用",noMarketNews:"暂无市场快讯",
    importance:"重要性",source:"来源",place:"事发地",publishedBJ:"发布时间（北京时间）",localTime:"事发地约当地时间",
    lightUntil:"地球光点停留至",readOriginal:"阅读原文 ↗",locate:"在地球仪查看",related:"相关新闻",viewDetail:"查看详情",close:"关闭",
    noSummary:"（该来源未提供摘要，请阅读原文。）",all:"全部"},
  en:{brand:"Global News Globe",brandSub:"环球新闻地图",nav_home:"Home",nav_news:"News",nav_globe:"Globe",nav_market:"Markets",
    categories:"Categories",regions:"Regions",homeTitle:"Global News",beijingTime:"Beijing time",topStories:"Top Stories",catEntry:"Categories",
    openGlobe:"Open globe",day:"Day",terminator:"Terminator",night:"Night · City lights",searchPh:"Search headlines, places, sources…",searchLabel:"Search news",
    impAll:"All",impImportant:"Important",impMajor:"Major",globeHint:"Drag to rotate · Tap a light point for a preview · Points expire automatically",timeline:"Timeline",
    backToLive:"Back to live",h24ago:"24h ago",h12ago:"12h ago",now:"Now",
    expiryHint:"Ordinary light points stay 30–60 minutes, important ones 3 hours, major ones 6 hours. Replay restores the points and terminator of that moment.",
    activePoints:"Active light points",marketSub:"Global indices, gold, oil and Bitcoin",marketNews:"Market & economy news",back:"Back",
    footerNote:"Headlines and summaries come from public RSS feeds; copyright belongs to the original outlets. This site is an index only — tap through to read the original. Chinese headlines are machine-translated.",
    loading:"Loading data…",loadFail:"Failed to load news data. Please refresh later.",loadFailShort:"Failed to load news data",
    updated:"Updated {time} Beijing time · refreshes every 30 minutes.",sources:"Sources: {list} (public RSS).",
    todayCount:"{n} global headlines",noTop:"No top stories yet",heroKicker:"Top story",catCount:"{n} headlines",global:"Global",
    beijingSuffix:"Beijing",newsCount:"{n} headlines · {cat} · {region}",hourHead:"{h}:00 (Beijing)",
    noNews:"No headlines match your filters",activeLive:"{n} live light points",activeAt:"{n} light points then",liveLabel:"Now · Live",
    noActive:"No light points were active at that moment",replay:"▶ Replay",pause:"⏸ Pause",noMarket:"Market data unavailable",noMarketNews:"No market news yet",
    importance:"Importance",source:"Source",place:"Location",publishedBJ:"Published (Beijing)",localTime:"Approx. local time",
    lightUntil:"Light point stays until",readOriginal:"Read original ↗",locate:"View on globe",related:"Related news",viewDetail:"View details",close:"Close",
    noSummary:"(No summary from this source — please read the original.)",all:"All"}
};
const CAT_EN = {"政治":"Politics","经济":"Economy","市场":"Markets","冲突":"Conflict","灾害":"Disasters","科技":"Technology","社会":"Society","气候":"Climate","全部":"All"};
const REGION_EN = {"亚洲":"Asia","欧洲":"Europe","北美":"North America","南美":"South America","中东":"Middle East","非洲":"Africa","大洋洲":"Oceania","全球":"Global","极地":"Polar","全部":"All"};
const MARKET_EN = {"标普500":"S&P 500","纳斯达克":"Nasdaq","道琼斯":"Dow Jones","恒生指数":"Hang Seng","日经225":"Nikkei 225","黄金":"Gold","原油WTI":"WTI Crude","比特币":"Bitcoin"};
function t(key, vars){
  let out = (STRINGS[LANG] && STRINGS[LANG][key]) || STRINGS.zh[key] || key;
  if (vars) for (const k in vars) out = out.split("{"+k+"}").join(vars[k]);
  return out;
}
function catLabel(c){ return LANG==="en" ? (CAT_EN[c]||c) : c; }
function regionLabel(r){ return LANG==="en" ? (REGION_EN[r]||r) : r; }
function marketLabel(n){ return LANG==="en" ? (MARKET_EN[n]||n) : n; }
function itemTitle(i){ return LANG==="zh" ? (i.title_zh||i.title) : i.title; }
function itemSummary(i){ return LANG==="zh" ? (i.summary_zh||i.summary) : i.summary; }
function itemPlace(i){ return LANG==="zh" ? (i.place_zh||i.place) : i.place; }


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
function locale(){ return LANG==="en" ? "en-US" : "zh-CN"; }
const fmtBJ = {format:d=>new Intl.DateTimeFormat(locale(),{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).format(d)};
const fmtBJFull = {format:d=>new Intl.DateTimeFormat(locale(),{timeZone:"Asia/Shanghai",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(d)};
function relTime(d, now){
  const m = Math.round((now-d)/60000);
  if (LANG==="en"){
    if (m<1) return "just now"; if (m<60) return m+"m ago";
    const h = Math.floor(m/60); if (h<24) return h+"h ago"; return Math.floor(h/24)+"d ago";
  }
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
    <span class="news-main"><span class="news-title">${esc(itemTitle(item))}</span>
    <span class="news-meta"><span class="imp">${"●".repeat(item.importance)}</span>
    <span class="src">${esc(item.source)}</span><span>${item.place?esc(itemPlace(item)):t("global")}</span>
    <span><time datetime="${item.published_at}">${fmtBJ.format(p)} ${t("beijingSuffix")}</time> · ${relTime(p,now)}</span></span></span>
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
    (!q || (i.title+" "+(i.title_zh||"")+" "+(i.summary||"")+" "+(i.summary_zh||"")+" "+(i.place||"")+" "+(i.place_zh||"")+" "+i.source+" "+i.category+" "+catLabel(i.category)).toLowerCase().includes(q)));
}
function renderHome(){
  const now=new Date();
  $("#todayLine").textContent=new Intl.DateTimeFormat(locale(),{timeZone:"Asia/Shanghai",month:"long",day:"numeric",weekday:"long"}).format(now)
    +" · "+t("todayCount",{n:DATA.items.length});
  const top=[...DATA.items].filter(i=>i.importance>=4).slice(0,6);
  const list=(top.length?top:DATA.items.slice(0,6));
  $("#topStories").innerHTML=list.map(newsRow).join("")||'<div class="empty">'+t("noTop")+'</div>';
  bindRows($("#topStories"));
  const hero=list[0], hs=$("#heroStory");
  if(hero&&hs){
    hs.hidden=false;
    hs.innerHTML=`<span class="hs-kicker">${t("heroKicker")} · ${esc(catLabel(hero.category))}</span>
      <span class="hs-title">${esc(itemTitle(hero))}</span>
      <span class="hs-meta">${esc(hero.source)}${hero.place?" · "+esc(itemPlace(hero)):""} · ${relTime(new Date(hero.published_at),now)}</span>`;
    hs.onclick=()=>openDetail(hero);
  } else if(hs){ hs.hidden=true; }
  $("#marketStrip").innerHTML=DATA.markets.map(m=>
    `<div class="market-chip"><span class="m-name">${esc(marketLabel(m.name))}</span><b>${m.price.toLocaleString()}</b>
     <span class="m-chg ${m.change_pct>=0?"up":"down"}">${m.change_pct>=0?"▲":"▼"} ${Math.abs(m.change_pct)}%</span></div>`).join("");
  $("#catGrid").innerHTML=CATS.map(c=>{
    const n=DATA.items.filter(i=>i.category===c).length;
    return `<button class="cat-tile" data-cat="${c}"><span class="tile-chev" aria-hidden="true">›</span><b><span class="cat-dot" style="display:inline-block;background:${CAT_COLORS[c]}"></span> ${catLabel(c)}</b><span>${t("catCount",{n})}</span></button>`;
  }).join("");
  document.querySelectorAll(".cat-tile").forEach(b=>b.onclick=()=>{setCat(b.dataset.cat);showView("news");});
}
function renderNews(){
  const items=filtered();
  $("#newsCount").textContent=t("newsCount",{n:items.length,cat:catLabel(state.cat),region:regionLabel(state.region)});
  let html="", lastHour="";
  for(const item of items.slice(0,120)){
    const bjHour=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",hour12:false}).format(new Date(item.published_at));
    const hour=bjHour;
    if(hour!==lastHour){html+=`<div class="hour-head">${t("hourHead",{h:hour})}</div>`;lastHour=hour;}
    html+=newsRow(item);
  }
  $("#newsList").innerHTML=html||'<div class="empty">'+t("noNews")+'</div>';
  bindRows($("#newsList"));
}
function renderGlobePage(){
  const when=cursorDate();
  const act=DATA.items.filter(i=>activeAt(i,when));
  const label=state.cursor?t("activeAt",{n:act.length}):t("activeLive",{n:act.length});
  $("#activeCount").textContent=label; $("#activeCount2").textContent=label;
  $("#cursorLabel").textContent=state.cursor?fmtBJFull.format(when)+" "+t("beijingSuffix"):t("liveLabel");
  $("#activeList").innerHTML=act.slice(0,30).map(newsRow).join("")||'<div class="empty">'+t("noActive")+'</div>';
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
    `<div class="market-row"><b>${esc(marketLabel(m.name))}</b><span class="price">${m.price.toLocaleString()}</span>
     <span class="chg ${m.change_pct>=0?"up":"down"}">${m.change_pct>=0?"+":""}${m.change_pct}%</span></div>`).join("")
    ||'<div class="empty">'+t("noMarket")+'</div>';
  const items=DATA.items.filter(i=>i.category==="市场"||i.category==="经济").slice(0,20);
  $("#marketNews").innerHTML=items.map(newsRow).join("")||'<div class="empty">'+t("noMarketNews")+'</div>';
  bindRows($("#marketNews"));
}
function openDetail(item){
  state.selected=item; state.lastView=state.view;
  const p=new Date(item.published_at), exp=expiryOf(item);
  const localT=item.lon!=null?new Date(p.getTime()+Math.round(item.lon/15)*3600000):null;
  const related=DATA.items.filter(i=>i.id!==item.id&&(i.region===item.region||i.category===item.category)).slice(0,5);
  $("#detailBody").innerHTML=`
    <div class="detail-head">
    <span class="tag" style="color:${CAT_COLORS[item.category]}"><span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>${catLabel(item.category)} · ${t("importance")} ${item.importance}/5</span>
    <h2>${esc(itemTitle(item))}</h2>
    <p class="detail-meta">${esc(item.source)}${item.place?" · "+esc(itemPlace(item)):""} · <time datetime="${item.published_at}">${fmtBJ.format(p)} ${t("beijingSuffix")}</time> · ${relTime(p,new Date())}</p>
    <p class="detail-summary">${esc(itemSummary(item)||t("noSummary"))}</p>
    </div>
    <div class="card info-card">
      <div class="info-row"><span>${t("source")}</span><b>${esc(item.source)} · ${esc(item.channel)}</b></div>
      <div class="info-row"><span>${t("place")}</span><b>${esc(item.place?itemPlace(item):t("global"))}</b></div>
      <div class="info-row"><span>${t("publishedBJ")}</span><b>${fmtBJFull.format(p)}</b></div>
      ${localT?`<div class="info-row"><span>${t("localTime")}</span><b>${new Intl.DateTimeFormat(locale(),{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"UTC"}).format(localT)}</b></div>`:""}
      <div class="info-row"><span>${t("lightUntil")}</span><b>${fmtBJFull.format(exp)} ${t("beijingSuffix")}</b></div>
    </div>
    <div class="detail-actions">
      <a class="primary-btn" href="${esc(item.url)}" target="_blank" rel="noopener">${t("readOriginal")}</a>
      ${item.lat!=null?'<button class="secondary-btn" id="locateBtn">'+t("locate")+'</button>':""}
    </div>
    <h3 class="section-title">${t("related")}</h3>
    <div class="card list-card" id="relatedList">${related.map(newsRow).join("")}</div>`;
  showView("detail", true);
  bindRows($("#relatedList"));
  const lb=$("#locateBtn");
  if(lb) lb.onclick=()=>{showView("globe");flyTo(item.lon,item.lat);};
}
function flyTo(lon,lat){ globe.targetLon=lon; globe.targetLat=Math.max(-55,Math.min(65,lat)); }

/* ---------- light-point preview popover ----------
   Tap a point -> small preview card near it (bottom sheet on phones).
   Idle auto-rotation pauses while it is open so it can be read; during
   drag / fly-to / timeline replay it follows the point each frame and
   closes when the point rotates behind the globe or expires. */
let preview=null; /* {item, canvas, h} */
const popEl=document.createElement("div");
popEl.className="globe-pop"; popEl.setAttribute("role","dialog"); popEl.setAttribute("aria-live","polite");
function renderPreview(){
  if(!preview) return;
  const item=preview.item, p=new Date(item.published_at), summary=itemSummary(item);
  popEl.setAttribute("aria-label",itemTitle(item));
  popEl.innerHTML=`
    <span class="pop-arrow" aria-hidden="true"></span>
    <div class="pop-head">
      <span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>
      <span class="pop-cat" style="color:${CAT_COLORS[item.category]}">${esc(catLabel(item.category))}</span>
      <span class="pop-imp" title="${t("importance")} ${item.importance}/5">${"●".repeat(item.importance)}<b>${item.importance}/5</b></span>
    </div>
    <button class="pop-close" aria-label="${t("close")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    <span class="pop-title">${esc(itemTitle(item))}</span>
    ${summary?`<p class="pop-summary">${esc(summary)}</p>`:""}
    <div class="pop-meta"><span class="src">${esc(item.source)}</span>${item.place?" · "+esc(itemPlace(item)):""} · <time datetime="${item.published_at}">${relTime(p,new Date())}</time></div>
    <div class="pop-foot"><button class="pop-detail"><span>${t("viewDetail")}</span><svg aria-hidden="true"><use href="#i-chev"/></svg></button></div>`;
  popEl.querySelector(".pop-close").onclick=()=>closePreview();
  popEl.querySelector(".pop-detail").onclick=()=>{ const it=preview.item; closePreview(false); openDetail(it); };
  preview.h=popEl.offsetHeight;
}
function openPreview(item,canvas){
  state.selected=item;
  preview={item,canvas,h:0};
  canvas.parentElement.appendChild(popEl);
  if(!matchMedia("(max-width:640px)").matches)
    popEl.style.width=Math.min(320,canvas.clientWidth-24)+"px";
  renderPreview();
  positionPreview();
  void popEl.offsetWidth; /* restart the fade/scale transition */
  popEl.classList.add("open");
}
function closePreview(clearSelection=true){
  if(!preview) return;
  preview=null;
  popEl.classList.remove("open");
  popEl.remove();
  if(clearSelection) state.selected=null;
}
function positionPreview(){
  if(!preview) return;
  const {item,canvas}=preview;
  if(!canvas.offsetParent || !activeAt(item,cursorDate())){ closePreview(); return; }
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const p=project(item.lon,item.lat,w/2,h/2,Math.min(w,h)/2-14);
  if(!p){ closePreview(); return; } /* rotated behind the globe */
  if(matchMedia("(max-width:640px)").matches){ /* bottom sheet via CSS */
    popEl.classList.remove("above","below"); return;
  }
  const pw=Math.min(320,w-24);
  popEl.style.width=pw+"px";
  const ph=preview.h||popEl.offsetHeight; preview.h=ph;
  const gap=14;
  let above=p.y-gap-ph>=10;
  if(!above && p.y+gap+ph>h-10) above=p.y>h/2; /* neither side fits: roomier side */
  const top=Math.max(10,Math.min(above?p.y-gap-ph:p.y+gap,h-ph-10));
  const left=Math.max(12,Math.min(p.x-pw/2,w-pw-12));
  popEl.style.left=left+"px"; popEl.style.top=top+"px";
  popEl.classList.toggle("above",above);
  popEl.classList.toggle("below",!above);
  const arrow=popEl.querySelector(".pop-arrow");
  if(arrow) arrow.style.left=Math.max(22,Math.min(p.x-left,pw-22))+"px";
}

function showView(view, keepNav){
  closePreview(view!=="detail"); /* keep selection ring when entering detail */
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
    `<button class="chip ${state.cat===c?"active":""}" aria-pressed="${state.cat===c}" data-c="${c}">${catLabel(c)}</button>`).join("");
  $("#regionChips").innerHTML=["全部",...REGIONS].map(r=>
    `<button class="chip ${state.region===r?"active":""}" aria-pressed="${state.region===r}" data-r="${r}">${regionLabel(r)}</button>`).join("");
  $("#sideCats").innerHTML=CATS.map(c=>
    `<button data-c="${c}" aria-pressed="${state.cat===c}" class="${state.cat===c?"active":""}">${catLabel(c)}<span class="n">${DATA.items.filter(i=>i.category===c).length}</span></button>`).join("");
  $("#sideRegions").innerHTML=REGIONS.map(r=>
    `<button data-r="${r}" aria-pressed="${state.region===r}" class="${state.region===r?"active":""}">${regionLabel(r)}<span class="n">${DATA.items.filter(i=>i.region===r).length}</span></button>`).join("");
  document.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{setCat(b.dataset.c);showView("news");});
  document.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{setRegion(b.dataset.r);showView("news");});
}
function tickClocks(){
  const now=new Date();
  $("#beijingClock").textContent=new Intl.DateTimeFormat(locale(),{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(now);
  const zones=LANG==="en"
    ? [["Beijing","Asia/Shanghai"],["Tokyo","Asia/Tokyo"],["London","Europe/London"],["New York","America/New_York"]]
    : [["北京","Asia/Shanghai"],["东京","Asia/Tokyo"],["伦敦","Europe/London"],["纽约","America/New_York"]];
  $("#worldClocks").innerHTML=zones.map(([name,tz])=>{
    const t=new Intl.DateTimeFormat(locale(),{timeZone:tz,hour:"2-digit",minute:"2-digit",hour12:false}).format(now);
    const d=new Intl.DateTimeFormat(locale(),{timeZone:tz,month:"numeric",day:"numeric",weekday:"short"}).format(now);
    return `<div class="clock"><b>${t}</b><span>${name} · ${d}</span></div>`;
  }).join("");
}

/* ---------- interaction ---------- */
function bindGlobe(canvas){
  if(!canvas) return;
  canvas.addEventListener("pointerdown",e=>{
    globe.dragging=true;globe.moved=0;globe.lastX=e.clientX;globe.lastY=e.clientY;
    globe.startX=e.clientX;globe.startY=e.clientY;
    globe.targetLon=null;canvas.setPointerCapture(e.pointerId);canvas.style.cursor="grabbing";
  });
  canvas.addEventListener("pointermove",e=>{
    if(!globe.dragging) return;
    const dx=e.clientX-globe.lastX, dy=e.clientY-globe.lastY;
    globe.moved=Math.max(globe.moved,Math.hypot(e.clientX-globe.startX,e.clientY-globe.startY));
    globe.lon-=dx*.28; globe.lat=Math.max(-60,Math.min(70,globe.lat+dy*.22));
    globe.lastX=e.clientX;globe.lastY=e.clientY;
  });
  canvas.addEventListener("pointercancel",()=>{
    globe.dragging=false;canvas.style.cursor="grab";
  });
  canvas.addEventListener("pointerup",e=>{
    globe.dragging=false;canvas.style.cursor="grab";
    if(globe.moved>8) return; /* it was a drag-rotate, not a tap */
    const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top;
    /* forgiving 26px hit radius; among overlapping points (within 10px of
       the nearest) prefer the most important, then the newest */
    const cands=(canvas._hits||[])
      .map(hit=>({hit,d:Math.hypot(hit.x-x,hit.y-y)}))
      .filter(c=>c.d<=26);
    if(!cands.length){ closePreview(); return; } /* tap on empty globe */
    const dmin=Math.min(...cands.map(c=>c.d));
    const best=cands.filter(c=>c.d<=dmin+10).sort((a,b)=>
      b.hit.item.importance-a.hit.item.importance ||
      new Date(b.hit.item.published_at)-new Date(a.hit.item.published_at) ||
      a.d-b.d)[0];
    openPreview(best.hit.item,canvas);
  });
}
function animate(){
  if(globe.targetLon!=null){
    let d=((globe.targetLon-globe.lon+540)%360)-180;
    globe.lon+=d*.07; globe.lat+=(globe.targetLat-globe.lat)*.07;
    if(Math.abs(d)<.4) globe.targetLon=null;
  } else if(!REDUCED_MOTION && !globe.dragging && !state.cursor && state.view!=="detail" && !preview){
    globe.lon+=.018; // slow idle rotation in live mode (paused while previewing)
  }
  drawGlobe($("#homeGlobe")); drawGlobe($("#mainGlobe"));
  if(preview) positionPreview(); /* follow the point; closes on expiry/behind-globe */
  requestAnimationFrame(animate);
}

/* ---------- language switching ---------- */
function renderMeta(){
  if (!DATA.generated_at) { $("#updatedAt").textContent=t("loading"); return; }
  $("#updatedAt").textContent=t("updated",{time:fmtBJFull.format(new Date(DATA.generated_at))});
  const ok=DATA.sources.filter(x=>x.ok).map(x=>x.source);
  $("#sourceLine").textContent=t("sources",{list:[...new Set(ok)].join(LANG==="en"?", ":"、")});
}
function applyLang(lang, rerender=true){
  LANG = lang==="en" ? "en" : "zh";
  localStorage.setItem("gng-lang", LANG);
  document.documentElement.lang = LANG==="en" ? "en" : "zh-CN";
  document.title = LANG==="en" ? "Global News Globe – Live headlines on a rotating globe" : "环球新闻地图 – 在地球仪上看全球快讯 | Global News Globe";
  document.querySelectorAll("[data-i18n]").forEach(el=>{ el.textContent=t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el=>{ el.placeholder=t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el=>{ el.setAttribute("aria-label",t(el.dataset.i18nAria)); });
  document.querySelectorAll(".lang-switch button").forEach(b=>{
    const on=b.dataset.lang===LANG;
    b.classList.toggle("active",on); b.setAttribute("aria-pressed",on);
  });
  $("#playBtn").textContent=state.playing?t("pause"):t("replay");
  renderMeta(); tickClocks();
  if (!rerender) return;
  syncChips(); renderHome(); renderNews(); renderGlobePage(); renderMarket();
  if (state.selected && $("#view-detail").classList.contains("active")){
    const keep=state.lastView; openDetail(state.selected); state.lastView=keep;
  }
  if (preview){ renderPreview(); positionPreview(); }
}
function initControls(){
  document.querySelectorAll("#mainNav button,#tabbar button").forEach(b=>b.onclick=()=>showView(b.dataset.view));
  document.querySelectorAll(".lang-switch button").forEach(b=>b.onclick=()=>applyLang(b.dataset.lang));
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
  $("#liveBtn").onclick=()=>{state.cursor=null;state.playing=false;tl.value=1440;$("#playBtn").textContent=t("replay");renderGlobePage();};
  $("#playBtn").onclick=()=>{
    state.playing=!state.playing;
    $("#playBtn").textContent=state.playing?t("pause"):t("replay");
    if(state.playing && +tl.value>=1440) tl.value=0;
  };
  setInterval(()=>{
    if(!state.playing) return;
    tl.value=Math.min(1440,+tl.value+6);
    const minsAgo=1440-(+tl.value);
    state.cursor=minsAgo<=0?null:new Date(Date.now()-minsAgo*60000);
    if(minsAgo<=0){state.playing=false;$("#playBtn").textContent=t("replay");}
    renderGlobePage();
  },120);
  bindGlobe($("#homeGlobe")); bindGlobe($("#mainGlobe"));
  document.addEventListener("keydown",e=>{ if(e.key==="Escape") closePreview(); });
  document.addEventListener("pointerdown",e=>{
    /* tap outside closes — except on the globe itself (tap logic there),
       the language switch and timeline controls (preview follows those) */
    if(preview && !popEl.contains(e.target) && e.target!==preview.canvas &&
       !e.target.closest(".lang-switch,.timeline-card")) closePreview();
  });
  addEventListener("resize",()=>{drawTimeline(); if(preview){preview.h=0; positionPreview();}});
}
async function load(){
  initControls(); applyLang(LANG,false); tickClocks(); setInterval(tickClocks,1000);
  try{
    const resp=await fetch("data/news.json",{cache:"no-cache"});
    if(!resp.ok) throw new Error(resp.status);
    DATA=await resp.json();
  }catch(e){
    $("#updatedAt").textContent=t("loadFail");
    $("#topStories").innerHTML='<div class="empty">'+t("loadFailShort")+'</div>';
    return;
  }
  renderMeta();
  syncChips(); renderHome(); renderNews(); renderGlobePage(); renderMarket();
  // centre the globe on the most important live light point
  const hot=DATA.items.find(i=>i.importance>=4&&activeAt(i,new Date()))||DATA.items.find(i=>activeAt(i,new Date()));
  if(hot) flyTo(hot.lon,hot.lat);
  animate();
  setInterval(()=>{ if(state.view==="globe") renderGlobePage(); },60000);
}
load();
