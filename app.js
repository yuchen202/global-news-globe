"use strict";
const $ = (s) => document.querySelector(s);
const CATS = ["政治","经济","市场","冲突","灾害","科技","社会","气候"];
const CAT_COLORS = {"政治":"#007aff","经济":"#ff9500","市场":"#ff3b30","冲突":"#af52de","灾害":"#ff6b00","科技":"#32ade6","社会":"#ff2d55","气候":"#34c759"}; /* iOS system colors, dots only */
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;
const REGIONS = ["亚洲","欧洲","北美","南美","中东","非洲","大洋洲","全球"];
let DATA = {items:[], markets:[], sources:[], generated_at:null};
let state = {view:"home", cat:"全部", region:"全部", imp:0, query:"", selected:null, newsLimit:120,
             cursor:null /* Date or null=live */, playing:false, lastView:"home"};
let globe = {lon:105, lat:24, targetLon:null, targetLat:null, dragging:false, lastX:0, lastY:0, moved:0,
             zoom:1, targetZoom:null};
const ZOOM_MIN=1, ZOOM_MAX=4, GLOBE_HOME={lon:105,lat:24};
function clampZoom(z){ return Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,z)); }
/* ---------- i18n: 中文 / English ---------- */
let LANG = localStorage.getItem("gng-lang") === "en" ? "en" : "zh";
const STRINGS = {
  zh:{brand:"环球新闻地图",brandSub:"Global News Globe",nav_home:"首页",nav_news:"快讯",nav_globe:"地球",nav_market:"市场",
    categories:"分类",regions:"地区",homeTitle:"全球快讯",beijingTime:"北京时间",topStories:"今日要闻",catEntry:"分类入口",
    openGlobe:"打开地球页",day:"白昼",terminator:"晨昏线",night:"黑夜",searchPh:"搜索标题、地点、来源…",searchLabel:"搜索快讯",
    impAll:"全部",impImportant:"重要",impMajor:"重大",globeHint:"一指滑动旋转 · 双指捏合缩放 · 点光点预览新闻",zoomIn:"放大地球",zoomOut:"缩小地球",zoomReset:"复位地球视角",timeline:"时间线",
    backToLive:"回到现在",h24ago:"24 小时前",h12ago:"12 小时前",now:"现在",
    expiryHint:"光点停留：普通新闻约 4 小时，重要新闻约 8 小时，重大新闻约 24 小时，越新越亮、临近到期淡出。未提及地点的新闻标在来源媒体所在地。回放会重现该时刻的光点与晨昏线。",
    activePoints:"当前光点",marketSub:"全球主要指数、黄金、原油与比特币",marketNews:"市场与经济快讯",back:"返回",
    footerNote:"新闻标题与摘要来自各媒体公开 RSS，版权归原媒体所有；本站只做聚合索引，点击阅读原文。中文标题与摘要为机器翻译。",
    loading:"数据加载中…",loadFail:"新闻数据加载失败，请稍后刷新。",loadFailShort:"新闻数据加载失败",
    updated:"数据更新于 {time} 北京时间，每 2 分钟自动刷新。",loadMore:"加载更多（还有 {n} 条）",alsoReported:"其他报道媒体",sources:"新闻源：{list}（公开 RSS）。",
    todayCount:"{n} 条全球快讯",noTop:"暂无要闻",heroKicker:"头条",catCount:"{n} 条快讯",global:"全球",
    beijingSuffix:"北京时间",newsCount:"共 {n} 条 · {cat} · {region}",hourHead:"{h} 点档（北京时间）",
    noNews:"没有符合条件的快讯",activeLive:"实时光点 {n} 个",activeAt:"该时刻光点 {n} 个",liveLabel:"现在 · 实时",
    noActive:"该时刻没有仍在停留的光点",replay:"▶ 回放",pause:"⏸ 暂停",noMarket:"行情暂时不可用",noMarketNews:"暂无市场快讯",
    importance:"重要性",source:"来源",place:"事发地",publishedBJ:"发布时间（北京时间）",localTime:"事发地约当地时间",
    lightUntil:"地球光点停留至",readOriginal:"阅读原文 ↗",locate:"在地球仪查看",related:"相关新闻",viewDetail:"查看详情",close:"关闭",
    noSummary:"（该来源未提供摘要，请阅读原文。）",all:"全部",globeKicker:"环球新闻地图 · 实时地球",globeTitle:"地球",globeLede:"全球快讯按事发地标在地球上：陆地与国界为矢量面和线，晨昏线按真实太阳位置分隔昼夜，光点按重要程度停留 4–24 小时。",statPoints:"当前光点",statNamed:"地点定位覆盖",statSources:"新闻来源",boundaryNote:"国家边界：Natural Earth（公共领域），已简化供网页显示；国界画法不代表政治立场。",sourceBase:"（来源地）",namedOf:"{n} / {total} 条已定位到事发地",prevNews:"上一条",nextNews:"下一条",countryStories:"{country} · {n} 条"},
  en:{brand:"Global News Globe",brandSub:"环球新闻地图",nav_home:"Home",nav_news:"News",nav_globe:"Globe",nav_market:"Markets",
    categories:"Categories",regions:"Regions",homeTitle:"Global News",beijingTime:"Beijing time",topStories:"Top Stories",catEntry:"Categories",
    openGlobe:"Open globe",day:"Day",terminator:"Terminator",night:"Night",searchPh:"Search headlines, places, sources…",searchLabel:"Search news",
    impAll:"All",impImportant:"Important",impMajor:"Major",globeHint:"Drag to rotate · Pinch or scroll to zoom · Tap a point to preview",zoomIn:"Zoom in",zoomOut:"Zoom out",zoomReset:"Reset globe view",timeline:"Timeline",
    backToLive:"Back to live",h24ago:"24h ago",h12ago:"12h ago",now:"Now",
    expiryHint:"Light points stay about 4 hours (ordinary), 8 hours (important) or 24 hours (major); fresher points are brighter and fade before expiring. Stories naming no place are pinned at the outlet\u2019s home base. Replay restores the points and terminator of that moment.",
    activePoints:"Active light points",marketSub:"Global indices, gold, oil and Bitcoin",marketNews:"Market & economy news",back:"Back",
    footerNote:"Headlines and summaries come from public RSS feeds; copyright belongs to the original outlets. This site is an index only — tap through to read the original. Chinese headlines are machine-translated.",
    loading:"Loading data…",loadFail:"Failed to load news data. Please refresh later.",loadFailShort:"Failed to load news data",
    updated:"Updated {time} Beijing time · refreshes every 2 minutes.",loadMore:"Load more ({n} remaining)",alsoReported:"Also reported by",sources:"Sources: {list} (public RSS).",
    todayCount:"{n} global headlines",noTop:"No top stories yet",heroKicker:"Top story",catCount:"{n} headlines",global:"Global",
    beijingSuffix:"Beijing",newsCount:"{n} headlines · {cat} · {region}",hourHead:"{h}:00 (Beijing)",
    noNews:"No headlines match your filters",activeLive:"{n} live light points",activeAt:"{n} light points then",liveLabel:"Now · Live",
    noActive:"No light points were active at that moment",replay:"▶ Replay",pause:"⏸ Pause",noMarket:"Market data unavailable",noMarketNews:"No market news yet",
    importance:"Importance",source:"Source",place:"Location",publishedBJ:"Published (Beijing)",localTime:"Approx. local time",
    lightUntil:"Light point stays until",readOriginal:"Read original ↗",locate:"View on globe",related:"Related news",viewDetail:"View details",close:"Close",
    noSummary:"(No summary from this source — please read the original.)",all:"All",globeKicker:"Global News Globe · Live",globeTitle:"Globe",globeLede:"Headlines pinned where they happened: land and borders drawn as vector shapes and lines, the terminator following the real sun, light points staying 4–24 hours by importance.",statPoints:"Active points",statNamed:"Place coverage",statSources:"Sources",boundaryNote:"Country boundaries: Natural Earth (public domain), simplified for the web; borders imply no political position.",sourceBase:" (source base)",namedOf:"{n} of {total} located to a named place",prevNews:"Previous",nextNews:"Next",countryStories:"{country} · {n} stories"}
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
function placeLabel(i){ return itemPlace(i) + (i.place_precision==="source" ? t("sourceBase") : ""); }


/* ---------- vector world: land faces, borders, country labels ----------
   Boundaries: Natural Earth 50m (public domain) via world-atlas, simplified
   into assets/world-countries.json and loaded locally (no runtime CDN).
   Rendering is orthographic: every ring vertex is a unit vector, rotated
   into view space (x right, y up, z toward viewer) and clipped against
   the z>=0 horizon plane, so coastlines and borders end exactly at the
   limb. Land is one even-odd fill; borders are one stroke of the
   front-facing segment portions. */
let WORLD=null; /* [{rings:[Float32Array xyz...], c:[x,y,z], sinR}] */
const COUNTRY_LABELS=[ /* [en, zh, lon, lat, tier] — tier 1 largest first */
  ["China","中国",104,35,1],["United States","美国",-98,39.5,1],["Russia","俄罗斯",95,62,1],
  ["India","印度",78.4,21.1,1],["Brazil","巴西",-52,-10,1],["Canada","加拿大",-106,57,1],
  ["Australia","澳大利亚",134,-25.3,1],["Indonesia","印度尼西亚",113,-2.2,1],
  ["Japan","日本",138.3,37.5,2],["Germany","德国",10.4,51.1,2],["United Kingdom","英国",-2.5,54,2],
  ["France","法国",2.5,46.6,2],["Mexico","墨西哥",-102.6,23.6,2],["South Korea","韩国",127.9,36.5,2],
  ["Türkiye","土耳其",35.2,38.9,2],["Saudi Arabia","沙特阿拉伯",45.1,24.6,2],["Iran","伊朗",53.7,32.4,2],
  ["Egypt","埃及",30.8,26.8,2],["Nigeria","尼日利亚",7.5,9.6,2],["South Africa","南非",25,-29,2],
  ["Ukraine","乌克兰",31.2,48.4,2],["Poland","波兰",19.1,51.9,2],["Spain","西班牙",-3.6,40.2,2],
  ["Italy","意大利",12.8,42.8,2],["Kazakhstan","哈萨克斯坦",67,48,2],["Pakistan","巴基斯坦",69.3,30.4,2],
  ["Thailand","泰国",101,15.9,2],["Vietnam","越南",108.3,14.1,2],["Philippines","菲律宾",121.8,12.9,2],
  ["Argentina","阿根廷",-63.6,-38.4,2],["Algeria","阿尔及利亚",2.6,28,2],["Ethiopia","埃塞俄比亚",40.5,9.1,2],
  ["Kenya","肯尼亚",37.9,0.5,2],["Sweden","瑞典",16.5,62,2],["Norway","挪威",9.5,61.5,2],
  ["Mongolia","蒙古",103.8,46.9,3],["Myanmar","缅甸",96,21.9,3],["Malaysia","马来西亚",102.2,4.2,3],
  ["Bangladesh","孟加拉国",90.4,23.7,3],["Nepal","尼泊尔",84.1,28.4,3],["Sri Lanka","斯里兰卡",80.8,7.9,3],
  ["Afghanistan","阿富汗",67.7,33.9,3],["Uzbekistan","乌兹别克斯坦",64.6,41.4,3],["Iraq","伊拉克",43.7,33.2,3],
  ["Israel","以色列",34.9,31,3],["Yemen","也门",47.6,15.6,3],["Syria","叙利亚",38,35,3],
  ["Netherlands","荷兰",5.3,52.2,3],["Greece","希腊",21.8,39.1,3],["Portugal","葡萄牙",-8,39.6,3],
  ["Ireland","爱尔兰",-8.2,53.4,3],["Denmark","丹麦",9.5,56.3,3],["Finland","芬兰",25.7,63.5,3],
  ["Czechia","捷克",15.5,49.8,3],["Hungary","匈牙利",19.5,47.2,3],["Romania","罗马尼亚",25,45.9,3],
  ["Belarus","白俄罗斯",27.9,53.9,3],["Iceland","冰岛",-18.7,65,3],["Greenland","格陵兰",-41,72.5,3],
  ["Chile","智利",-71.5,-33,3],["Peru","秘鲁",-75,-9.2,3],["Colombia","哥伦比亚",-74.1,4.6,3],
  ["Venezuela","委内瑞拉",-66.6,6.4,3],["Cuba","古巴",-77.8,21.5,3],["Libya","利比亚",17.2,26.3,3],
  ["Sudan","苏丹",30,12.9,3],["Mali","马里",-2,17.6,3],["DR Congo","刚果（金）",23.7,-2.9,3],
  ["Angola","安哥拉",17.9,-12.3,3],["Tanzania","坦桑尼亚",34.9,-6.4,3],["Somalia","索马里",46.2,5.2,3],
  ["Madagascar","马达加斯加",46.9,-19.9,3],["Morocco","摩洛哥",-6,31.8,3],["Ghana","加纳",-1.2,7.9,3],
  ["New Zealand","新西兰",172.8,-41.8,3],["Papua New Guinea","巴布亚新几内亚",147,-6.3,3],
  ["North Korea","朝鲜",127.5,40.3,3],["Taiwan","台湾",121,23.7,3],["Singapore","新加坡",103.8,1.35,3],
  ["Cambodia","柬埔寨",105,12.7,4],["Laos","老挝",104.5,19.8,4],["Brunei","文莱",114.9,4.7,4],
  ["Bhutan","不丹",90.4,27.5,4],["Azerbaijan","阿塞拜疆",47.6,40.3,4],["Georgia","格鲁吉亚",43.7,42,4],
  ["Armenia","亚美尼亚",44.8,40.3,4],["Qatar","卡塔尔",51.2,25.3,4],["Kuwait","科威特",47.5,29.3,4],
  ["Oman","阿曼",56.5,21.5,4],["Jordan","约旦",36.6,31.2,4],["Lebanon","黎巴嫩",35.9,33.9,4],
  ["Cyprus","塞浦路斯",33,35.1,4],["Slovakia","斯洛伐克",19.7,48.7,4],["Croatia","克罗地亚",16.4,45.3,4],
  ["Serbia","塞尔维亚",20.8,44,4],["Bulgaria","保加利亚",25.5,42.8,4],["Lithuania","立陶宛",23.9,56,4],
  ["Latvia","拉脱维亚",24.9,56.9,4],["Estonia","爱沙尼亚",25,58.8,4],["Switzerland","瑞士",8.2,46.8,4],
  ["Austria","奥地利",14.1,47.6,4],["Belgium","比利时",4.6,50.6,4],["Tunisia","突尼斯",9.6,33.9,4],
  ["Cameroon","喀麦隆",12.4,5.7,4],["Uganda","乌干达",32.4,1.4,4],["Zambia","赞比亚",27.9,-14.3,4],
  ["Mozambique","莫桑比克",35.5,-17.3,4],["Ecuador","厄瓜多尔",-78.2,-1.8,4],["Bolivia","玻利维亚",-64.7,-17.1,4],
  ["Paraguay","巴拉圭",-58.4,-23.4,4],["Uruguay","乌拉圭",-55.8,-32.5,4],["Guatemala","危地马拉",-90.4,15.5,4],
  ["Panama","巴拿马",-80.8,8.4,4],["Dominican Rep.","多米尼加",-70.2,18.7,4],["Haiti","海地",-72.4,19,4],
];
function toVec(lon,lat){
  const r=Math.PI/180, la=lat*r, lo=lon*r;
  return [Math.cos(la)*Math.cos(lo), Math.cos(la)*Math.sin(lo), Math.sin(la)];
}
async function loadWorld(){
  try{
    const resp=await fetch("assets/world-countries.json");
    if(!resp.ok) throw new Error(resp.status);
    const data=await resp.json();
    WORLD=data.countries.map(c=>{
      const rings=c.r.map(flat=>{
        const v=new Float32Array(flat.length/2*3);
        for(let i=0,j=0;i<flat.length;i+=2,j+=3){
          const p=toVec(flat[i],flat[i+1]); v[j]=p[0];v[j+1]=p[1];v[j+2]=p[2];
        }
        return v;
      });
      /* raw lon/lat rings + bbox kept for country lookup (preview paging) */
      let bx0=180,by0=90,bx1=-180,by1=-90;
      for(const flat of c.r) for(let i=0;i<flat.length;i+=2){
        if(flat[i]<bx0)bx0=flat[i]; if(flat[i]>bx1)bx1=flat[i];
        if(flat[i+1]<by0)by0=flat[i+1]; if(flat[i+1]>by1)by1=flat[i+1];
      }
      /* bounding cap for back-face culling: centre + angular radius */
      let cx=0,cy=0,cz=0,n=0;
      for(const ring of rings) for(let i=0;i<ring.length;i+=3){cx+=ring[i];cy+=ring[i+1];cz+=ring[i+2];n++;}
      const cl=Math.hypot(cx,cy,cz)||1; cx/=cl;cy/=cl;cz/=cl;
      let minDot=1;
      for(const ring of rings) for(let i=0;i<ring.length;i+=3)
        minDot=Math.min(minDot,cx*ring[i]+cy*ring[i+1]+cz*ring[i+2]);
      return {name:c.n,rings,raw:c.r,bbox:[bx0,by0,bx1,by1],
              c:[cx,cy,cz],sinR:Math.sqrt(Math.max(0,1-minDot*minDot))};
    });
  }catch(e){ WORLD=null; /* globe still draws ocean, terminator and points */ }
}
/* ---------- country lookup for preview paging ----------
   Which country a light point belongs to, so the preview can page
   through that country's active stories. Frontend-only (no change to
   the 5-minute fetch): (1) the place label the fetcher assigned
   ("New York, USA" -> USA, "Bangladesh" -> Bangladesh) via an alias
   table — most reliable, it knows what the story is about; (2) if the
   label names no country (EU, Jerusalem, Kashmir, sea straits...),
   point-in-polygon against the Natural Earth rings; (3) simplified
   coastlines miss some coastal cities (Chennai, Hong Kong, Beirut),
   so fall back to the nearest country polygon within 0.35 degrees
   (coastal misses measure under 0.05; wider would claim sea stories
   like the Persian Gulf for a neighbouring country).
   Still nothing (open ocean) -> no paging group. Source-base pins
   group by their pinned coordinates, keeping the "(source base)" tag. */
const COUNTRY_ZH_EXTRA={"United States of America":"美国","United Kingdom":"英国",
  "Turkey":"土耳其","Dem. Rep. Congo":"刚果（金）","Dominican Rep.":"多米尼加",
  "S. Sudan":"南苏丹","Palestine":"巴勒斯坦","Burkina Faso":"布基纳法索",
  "Moldova":"摩尔多瓦","Niger":"尼日尔","Hong Kong":"中国","Macao":"中国"};
const COUNTRY_ALIAS={"USA":"United States of America","United States":"United States of America",
  "UK":"United Kingdom","Türkiye":"Turkey","DR Congo":"Dem. Rep. Congo",
  "Dominican Republic":"Dominican Rep.","South Sudan":"S. Sudan",
  "Palestinian territories":"Palestine","West Bank":"Palestine","Hong Kong":"China","Macao":"China"};
function countryZh(en){
  if(COUNTRY_ZH_EXTRA[en]) return COUNTRY_ZH_EXTRA[en];
  const hit=COUNTRY_LABELS.find(c=>c[0]===en);
  return hit?hit[1]:en;
}
function countryFromPlace(place){
  if(!place) return null;
  const tail=place.includes(", ")?place.slice(place.lastIndexOf(", ")+2):place;
  const name=COUNTRY_ALIAS[tail]||tail;
  if(["EU","Jerusalem","Kashmir","Persian Gulf","Strait of Hormuz"].includes(tail)) return null;
  return {key:name,en:name,zh:countryZh(name)};
}
function ringContains(flat,lon,lat){
  let inside=false;
  for(let i=0,j=flat.length-2;i<flat.length;j=i,i+=2){
    const xi=flat[i],yi=flat[i+1],xj=flat[j],yj=flat[j+1];
    if(((yi>lat)!==(yj>lat)) && lon<(xj-xi)*(lat-yi)/(yj-yi)+xi) inside=!inside;
  }
  return inside;
}
function segDist2(px,py,ax,ay,bx,by){
  const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
  let t=l2?((px-ax)*dx+(py-ay)*dy)/l2:0; t=Math.max(0,Math.min(1,t));
  const ex=ax+t*dx-px,ey=ay+t*dy-py; return ex*ex+ey*ey;
}
function countryFromCoords(lon,lat,world){
  if(!world||lon==null||lat==null) return null;
  let best=null,bestArea=Infinity;
  for(const c of world){
    const [x0,y0,x1,y1]=c.bbox;
    if(lon<x0||lon>x1||lat<y0||lat>y1) continue;
    let hits=0; for(const flat of c.raw) if(ringContains(flat,lon,lat)) hits++;
    if(hits%2===1){ /* enclaves: smallest containing country wins */
      const area=(x1-x0)*(y1-y0);
      if(area<bestArea){bestArea=area;best=c;}
    }
  }
  if(!best){ /* coastal miss: nearest polygon within 0.35 degrees */
    const kx=Math.cos(lat*Math.PI/180), px=lon*kx;
    let bd=0.1225; /* 0.35^2 */
    for(const c of world){
      const [x0,y0,x1,y1]=c.bbox;
      if(lon<x0-2.5||lon>x1+2.5||lat<y0-2.5||lat>y1+2.5) continue;
      for(const flat of c.raw)
        for(let i=0,j=flat.length-2;i<flat.length;j=i,i+=2){
          const d=segDist2(px,lat,flat[j]*kx,flat[j+1],flat[i]*kx,flat[i+1]);
          if(d<bd){bd=d;best=c;}
        }
    }
  }
  if(!best) return null;
  const name=COUNTRY_ALIAS[best.name]||best.name;
  return {key:name,en:name,zh:countryZh(name)};
}
function countryOf(item){
  if(item._country!==undefined && (item._country||!WORLD)) return item._country;
  item._country=countryFromPlace(item.place)||countryFromCoords(item.lon,item.lat,WORLD);
  return item._country;
}
function countryLabel(c){ return LANG==="en"?c.en:c.zh; }
/* Active stories in the same country at the cursor moment, most
   important first, then newest — the preview paging group. */
function previewGroup(item){
  const c=countryOf(item);
  if(!c) return {country:null,list:[item],index:0};
  const list=activeItems(cursorDate())
    .filter(i=>{const k=countryOf(i);return k&&k.key===c.key;})
    .sort((a,b)=>b.importance-a.importance||b._pub-a._pub);
  const index=Math.max(0,list.findIndex(i=>i.id===item.id));
  return {country:c,list:list.length?list:[item],index};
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
/* Light-point lifetime by importance — keep in sync with fetch_news.py */
const EXPIRY_MINUTES={5:1440,4:480,3:360,2:240,1:180};
function expiryOf(item){ return new Date((item._pub??new Date(item.published_at).getTime()) + (EXPIRY_MINUTES[item.importance]||item.expiry_minutes||240)*60000); }
/* Precompute per-item timestamps / jitter / unit vector once per data
   load, so drawing several hundred light points each frame stays cheap. */
function prepareItems(){
  for(const item of DATA.items){
    item._pub=new Date(item.published_at).getTime();
    item._exp=item._pub+(EXPIRY_MINUTES[item.importance]||item.expiry_minutes||240)*60000;
    const pos=jitterOf(item); item._pos=pos; item._vec=toVec(pos.lon,pos.lat);
  }
  activeCache.key=null;
}
let activeCache={key:null,list:[]};
function activeItems(when){
  const key=(DATA.generated_at||"")+"|"+Math.floor(when.getTime()/30000);
  if(activeCache.key!==key){
    activeCache={key,list:DATA.items.filter(i=>activeAt(i,when))
      .sort((a,b)=>a.importance-b.importance)}; /* major points drawn on top */
  }
  return activeCache.list;
}
function activeAt(item, when){
  const t=when.getTime();
  return item.lat!=null && (item._pub??new Date(item.published_at).getTime())<=t
    && t<(item._exp??expiryOf(item).getTime());
}
function fadeOf(item, when){
  /* fresher = brighter; gentle dimming over the lifetime, then fade out */
  const p=item._pub??new Date(item.published_at).getTime(), e=item._exp??expiryOf(item).getTime();
  const age=(when.getTime()-p)/Math.max(1,e-p);
  if(age<0) return 0;
  if(age<.75) return 1-.45*(age/.75);
  return Math.max(.06,.55*(1-(age-.75)/.25));
}
/* deterministic jitter so same-city / source-base points do not stack */
function jitterOf(item){
  let h=0; for(const ch of item.id) h=(h*31+ch.charCodeAt(0))>>>0;
  const a=((h%1000)/1000-.5)*2, b=(((h/1000|0)%1000)/1000-.5)*2;
  const scale=item.place_precision==="source"?1.15:item.place_precision==="country"?.55:.22;
  return {lat:item.lat+a*scale*.7,
          lon:item.lon+b*scale/Math.max(.35,Math.cos(item.lat*Math.PI/180))};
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
/* Inverse orthographic projection: screen offset from disc centre ->
   lon/lat, or null outside the disc. Pure, so it can be unit-checked. */
function inverseProject(lon0,lat0,dx,dy,R){
  const x=dx/R, y=-dy/R, rho=Math.hypot(x,y);
  if(rho>1) return null;
  if(rho<1e-9) return {lon:lon0,lat:lat0};
  const rad=Math.PI/180, c=Math.asin(rho), la0=lat0*rad;
  const lat=Math.asin(Math.cos(c)*Math.sin(la0)+y*Math.sin(c)*Math.cos(la0)/rho)/rad;
  const lon=lon0+Math.atan2(x*Math.sin(c),
    rho*Math.cos(la0)*Math.cos(c)-y*Math.sin(la0)*Math.sin(c))/rad;
  return {lon:((lon+540)%360)-180,lat};
}
/* Zoom by `factor`, anchored at canvas point (px,py): the geographic
   point under the fingers/cursor stays under them (centre moves toward
   the anchor by 1-1/k of the offset — exact on the centre axis, a close
   approximation off-axis). Outside the disc it zooms about the centre. */
function anchorZoom(canvas,px,py,factor){
  const old=globe.zoom, next=clampZoom(old*factor);
  if(Math.abs(next-old)<1e-6) return;
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const R=(Math.min(w,h)/2-14)*old;
  const anchor=inverseProject(globe.lon,globe.lat,px-w/2,py-h/2,R);
  globe.zoom=next; globe.targetZoom=null; globe.targetLon=null;
  if(anchor){
    const f=1-old/next;
    let dLon=((anchor.lon-globe.lon+540)%360)-180;
    globe.lon+=dLon*f;
    globe.lat=Math.max(-60,Math.min(70,globe.lat+(anchor.lat-globe.lat)*f));
    /* Newton refinement: nudge the centre until the anchor projects
       back onto the exact finger/cursor point (sub-pixel) */
    const R2=(Math.min(w,h)/2-14)*next;
    for(let i=0;i<4;i++){
      const p=project(anchor.lon,anchor.lat,w/2,h/2,R2);
      if(!p) break;
      const ex=px-p.x, ey=py-p.y;
      if(Math.hypot(ex,ey)<.25) break;
      const e=.01, lon0=globe.lon, lat0=globe.lat;
      globe.lon=lon0+e; const px1=project(anchor.lon,anchor.lat,w/2,h/2,R2);
      globe.lon=lon0; globe.lat=lat0+e;
      const py1=project(anchor.lon,anchor.lat,w/2,h/2,R2);
      globe.lat=lat0;
      if(!px1||!py1) break;
      const jxx=(px1.x-p.x)/e, jxy=(py1.x-p.x)/e,
            jyx=(px1.y-p.y)/e, jyy=(py1.y-p.y)/e;
      const det=jxx*jyy-jxy*jyx;
      if(Math.abs(det)<1e-6) break;
      globe.lon=lon0+(ex*jyy-ey*jxy)/det;
      globe.lat=Math.max(-60,Math.min(70,lat0+(ey*jxx-ex*jyx)/det));
    }
  }
}
/* Button zoom: smooth (log-space) animation toward the target level,
   about the centre; instant under prefers-reduced-motion. */
function animateZoom(factor){
  const next=clampZoom((globe.targetZoom||globe.zoom)*factor);
  if(REDUCED_MOTION){ globe.zoom=next; globe.targetZoom=null; return; }
  globe.targetZoom=next;
}
function resetGlobeView(){
  flyTo(GLOBE_HOME.lon,GLOBE_HOME.lat);
  if(REDUCED_MOTION){ globe.zoom=1; globe.targetZoom=null; }
  else globe.targetZoom=1;
}
let zoomBtnState="";
function syncZoomButtons(){
  const key=(globe.zoom<=ZOOM_MIN+.001?"min":"")+(globe.zoom>=ZOOM_MAX-.001?"max":"");
  if(key===zoomBtnState) return;
  zoomBtnState=key;
  document.querySelectorAll('.globe-zoom button[data-zoom="out"]')
    .forEach(b=>{b.disabled=key.includes("min");});
  document.querySelectorAll('.globe-zoom button[data-zoom="in"]')
    .forEach(b=>{b.disabled=key.includes("max");});
}
/* Morgan Stanley palette: deep navy ink (#002b49), white, pale blue-grey
   ocean, one restrained blue accent (#187aba), muted brass terminator.
   Flat fills, hairlines, no gradients or glow. */
const GLOBE_STYLE={ocean:"#e6eef4",land:"#ffffff",border:"rgba(0,43,73,.38)",
  coast:"rgba(0,43,73,.6)",graticule:"rgba(0,43,73,.08)",night:"rgba(0,43,73,.36)",
  terminator:"#a86e14",label:"#002b49",rim:"rgba(0,43,73,.5)"};
/* investment-bank chart palette: distinguishable but muted */
const POINT_COLORS={"政治":"#0b5fa5","经济":"#1b7a6e","市场":"#b7791f","冲突":"#a4262c",
  "灾害":"#c05621","科技":"#2b7cd3","社会":"#5b5ea6","气候":"#2f7d32"};
function slerp(a,b,t){
  const d=Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]));
  const th=Math.acos(d); if(th<1e-6) return a;
  const s1=Math.sin((1-t)*th)/Math.sin(th), s2=Math.sin(t*th)/Math.sin(th);
  return [a[0]*s1+b[0]*s2,a[1]*s1+b[1]*s2,a[2]*s1+b[2]*s2];
}
function drawGlobe(canvas){
  if (!canvas || !canvas.offsetParent) return [];
  const dpr=Math.min(devicePixelRatio||1,2), w=canvas.clientWidth, h=canvas.clientHeight;
  if (canvas.width!==Math.round(w*dpr)){canvas.width=w*dpr;canvas.height=h*dpr;}
  const ctx=canvas.getContext("2d"); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const cx=w/2, cy=h/2, R=(Math.min(w,h)/2-14)*globe.zoom, when=cursorDate(), sun=sunPosition(when);
  /* view basis: r = screen right, u = screen up, v = toward viewer */
  const rad=Math.PI/180, lo=globe.lon*rad, la=globe.lat*rad;
  const r=[-Math.sin(lo),Math.cos(lo),0];
  const u=[-Math.sin(la)*Math.cos(lo),-Math.sin(la)*Math.sin(lo),Math.cos(la)];
  const v=[Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)];
  const proj=p=>[cx+R*(p[0]*r[0]+p[1]*r[1]+p[2]*r[2]),
                 cy-R*(p[0]*u[0]+p[1]*u[1]+p[2]*u[2]),
                 p[0]*v[0]+p[1]*v[1]+p[2]*v[2]];
  /* ocean disc */
  ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fillStyle=GLOBE_STYLE.ocean;ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.clip();
  /* graticule every 20 degrees, horizon-clipped segments */
  ctx.strokeStyle=GLOBE_STYLE.graticule;ctx.lineWidth=1;ctx.beginPath();
  const gratLine=pts=>{
    let prev=null;
    for(const p of pts){
      const q=proj(p);
      if(prev){
        const a=prev,b=q;
        if(a[2]>=0||b[2]>=0){
          let p1=a,p2=b;
          if(a[2]<0||b[2]<0){const t=a[2]/(a[2]-b[2]);
            const m=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,0];
            if(a[2]<0)p1=m;else p2=m;}
          ctx.moveTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1]);
        }
      }
      prev=q;
    }
  };
  const gratStep=globe.zoom>=2.2?10:20;
  for(let lon=-180;lon<180;lon+=gratStep){
    const pts=[];for(let lat=-80;lat<=80;lat+=4)pts.push(toVec(lon,lat));gratLine(pts);
  }
  for(let lat=-60;lat<=60;lat+=gratStep){
    const pts=[];for(let lon=-180;lon<=180;lon+=4)pts.push(toVec(lon,lat));gratLine(pts);
  }
  ctx.stroke();
  /* land faces + borders */
  if(WORLD){
    const fill=new Path2D(), stroke=new Path2D();
    for(const country of WORLD){
      const c=country.c;
      if(c[0]*v[0]+c[1]*v[1]+c[2]*v[2] < -country.sinR-.02) continue; /* fully behind */
      for(const ring of country.rings){
        const n=ring.length/3, pts=new Array(n);
        for(let i=0;i<n;i++){
          const x=ring[i*3],y=ring[i*3+1],z=ring[i*3+2];
          pts[i]=[cx+R*(x*r[0]+y*r[1]+z*r[2]),cy-R*(x*u[0]+y*u[1]+z*u[2]),
                  x*v[0]+y*v[1]+z*v[2]];
        }
        /* fill: Sutherland-Hodgman clip of the ring against depth>=0 */
        let poly=pts;
        const clipped=[];
        for(let i=0;i<poly.length;i++){
          const cur=poly[i], nxt=poly[(i+1)%poly.length];
          if(cur[2]>=0) clipped.push(cur);
          if((cur[2]>=0)!==(nxt[2]>=0)){
            const t=cur[2]/(cur[2]-nxt[2]);
            clipped.push([cur[0]+(nxt[0]-cur[0])*t,cur[1]+(nxt[1]-cur[1])*t,0]);
          }
        }
        if(clipped.length>=3){
          fill.moveTo(clipped[0][0],clipped[0][1]);
          for(let i=1;i<clipped.length;i++)fill.lineTo(clipped[i][0],clipped[i][1]);
          fill.closePath();
        }
        /* borders: only the front-facing portion of each original segment,
           so no artificial chords are stroked along the limb */
        for(let i=0;i<n;i++){
          const a=pts[i], b=pts[(i+1)%n];
          if(a[2]<0&&b[2]<0) continue;
          let p1=a,p2=b;
          if(a[2]<0||b[2]<0){const t=a[2]/(a[2]-b[2]);
            const m=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,0];
            if(a[2]<0)p1=m;else p2=m;}
          stroke.moveTo(p1[0],p1[1]);stroke.lineTo(p2[0],p2[1]);
        }
      }
    }
    ctx.fillStyle=GLOBE_STYLE.land;ctx.fill(fill,"evenodd");
    /* night hemisphere + terminator (exact great-circle construction) */
    drawNight(ctx,cx,cy,R,proj,v,sun);
    ctx.strokeStyle=GLOBE_STYLE.border;ctx.lineWidth=globe.zoom>=2?.85:.7;ctx.stroke(stroke);
  }else{
    drawNight(ctx,cx,cy,R,proj,v,sun);
  }
  ctx.restore();
  ctx.beginPath();ctx.arc(cx,cy,R,0,7);
  ctx.strokeStyle=GLOBE_STYLE.rim;ctx.lineWidth=1;ctx.stroke();
  /* news light points: size by importance, brightness by freshness */
  const hits=[], pulse=REDUCED_MOTION?1:1+.12*Math.sin(Date.now()/520);
  const active=activeItems(when); /* cached 30s; several hundred points */
  for(const item of active){
    const pos=item._pos||jitterOf(item);
    const q=proj(item._vec||toVec(pos.lon,pos.lat));
    if(q[2]<.015) continue;
    const fade=fadeOf(item,when), col=POINT_COLORS[item.category]||"#0b5fa5";
    const base=(2.1+item.importance*.78)*(w<480?.76:1)*(1+.07*(globe.zoom-1))*(item.importance>=4?pulse:1);
    if(item.importance>=4){
      ctx.globalAlpha=(w<480?.10:.16)*fade;ctx.fillStyle=col;
      ctx.beginPath();ctx.arc(q[0],q[1],base*(w<480?1.8:2.3),0,7);ctx.fill();
    }
    ctx.globalAlpha=fade;ctx.fillStyle=col;
    ctx.beginPath();ctx.arc(q[0],q[1],base,0,7);ctx.fill();
    ctx.globalAlpha=Math.min(1,fade+.15);ctx.strokeStyle="#fff";ctx.lineWidth=1.2;ctx.stroke();
    ctx.globalAlpha=1;
    if(state.selected && state.selected.id===item.id){
      ctx.strokeStyle=GLOBE_STYLE.label;ctx.lineWidth=1.6;
      ctx.beginPath();ctx.arc(q[0],q[1],base*2.1,0,7);ctx.stroke();
    }
    hits.push({x:q[0],y:q[1],item});
  }
  /* country labels: front-facing only, tier order, rectangle collision skip */
  if(WORLD){
    const maxTier=Math.min(4,(w<480?2:3)+(globe.zoom>=1.7?1:0));
    const cands=[];
    for(const [en,zh,lon,lat,tier] of COUNTRY_LABELS){
      if(tier>maxTier) continue;
      const q=proj(toVec(lon,lat));
      if(q[2]<Math.max(.06,.30/globe.zoom)) continue; /* too close to the limb */
      cands.push({text:LANG==="en"?en:zh,x:q[0],y:q[1],depth:q[2],tier,
                  night:sunCos(lon,lat,sun)<0});
    }
    cands.sort((a,b)=>a.tier-b.tier||b.depth-a.depth);
    const placed=[], fontFamily=getComputedStyle(document.body).fontFamily;
    ctx.textAlign="center";ctx.textBaseline="middle";
    for(const c of cands){
      const size=(c.tier===1?12:c.tier===2?11:c.tier===3?10:9.5)-(w<480?1:0);
      ctx.font=`600 ${size}px ${fontFamily}`;
      const tw=ctx.measureText(c.text).width, th=size+4;
      const rect=[c.x-tw/2-3,c.y-th/2,c.x+tw/2+3,c.y+th/2];
      if(placed.some(o=>rect[0]<o[2]&&rect[2]>o[0]&&rect[1]<o[3]&&rect[3]>o[1])) continue;
      placed.push(rect);
      ctx.globalAlpha=(.5+.5*c.depth)*(c.night?.8:1);
      ctx.lineWidth=3;ctx.strokeStyle="rgba(246,249,251,.88)";
      ctx.strokeText(c.text,c.x,c.y);
      ctx.fillStyle=GLOBE_STYLE.label;ctx.fillText(c.text,c.x,c.y);
    }
    ctx.globalAlpha=1;
  }
  canvas._hits=hits;
  return hits;
}
function drawNight(ctx,cx,cy,R,proj,v,sun){
  const s=toVec(sun.lon,sun.lat);
  const cross=[v[1]*s[2]-v[2]*s[1],v[2]*s[0]-v[0]*s[2],v[0]*s[1]-v[1]*s[0]];
  const cl=Math.hypot(...cross), vs=v[0]*s[0]+v[1]*s[1]+v[2]*s[2];
  if(cl<1e-4){ /* sun straight at / behind the viewer */
    if(vs<0){ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fillStyle=GLOBE_STYLE.night;ctx.fill();}
    return;
  }
  const a=cross.map(x=>x/cl), na=a.map(x=>-x);
  const norm=p=>{const l=Math.hypot(...p);return p.map(x=>x/l);};
  const termMid=norm([v[0]-vs*s[0],v[1]-vs*s[1],v[2]-vs*s[2]]);   /* terminator, front */
  const limbMid=norm([-(s[0]-vs*v[0]),-(s[1]-vs*v[1]),-(s[2]-vs*v[2])]); /* limb, nightmost */
  const arc=(p,mid,q,n)=>{const out=[];
    for(let i=0;i<=n;i++){const t=i/n;
      out.push(t<.5?slerp(p,mid,t*2):slerp(mid,q,(t-.5)*2));}return out;};
  const termArc=arc(a,termMid,na,48), limbArc=arc(na,limbMid,a,48);
  ctx.beginPath();
  [...termArc,...limbArc].forEach((p,i)=>{
    const q=proj(p); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);
  });
  ctx.closePath();ctx.fillStyle=GLOBE_STYLE.night;ctx.fill();
  ctx.beginPath();
  termArc.forEach((p,i)=>{const q=proj(p);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);});
  ctx.strokeStyle=GLOBE_STYLE.terminator;ctx.lineWidth=1.6;ctx.globalAlpha=.9;ctx.stroke();
  ctx.globalAlpha=1;
}

/* ---------- rendering ---------- */
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function newsRow(item){
  const now=new Date(), p=new Date(item.published_at);
  return `<button class="news-row" data-id="${item.id}">
    <span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>
    <span class="news-main"><span class="news-title">${esc(itemTitle(item))}</span>
    <span class="news-meta"><span class="imp">${"●".repeat(item.importance)}</span>
    <span class="src">${esc(item.source)}</span><span>${item.place?esc(placeLabel(item)):t("global")}</span>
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
      <span class="hs-meta">${esc(hero.source)}${hero.place?" · "+esc(placeLabel(hero)):""} · ${relTime(new Date(hero.published_at),now)}</span>`;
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
  for(const item of items.slice(0,state.newsLimit)){
    const bjHour=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",hour12:false}).format(new Date(item.published_at));
    const hour=bjHour;
    if(hour!==lastHour){html+=`<div class="hour-head">${t("hourHead",{h:hour})}</div>`;lastHour=hour;}
    html+=newsRow(item);
  }
  if(items.length>state.newsLimit)
    html+=`<button class="load-more" id="loadMoreBtn">${t("loadMore",{n:items.length-state.newsLimit})}</button>`;
  $("#newsList").innerHTML=html||'<div class="empty">'+t("noNews")+'</div>';
  bindRows($("#newsList"));
  const more=$("#loadMoreBtn");
  if(more) more.onclick=()=>{state.newsLimit+=120;renderNews();};
}
function renderGlobePage(){
  const when=cursorDate();
  const act=activeItems(when);
  const label=state.cursor?t("activeAt",{n:act.length}):t("activeLive",{n:act.length});
  $("#activeCount").textContent=label; $("#activeCount2").textContent=label;
  $("#cursorLabel").textContent=state.cursor?fmtBJFull.format(when)+" "+t("beijingSuffix"):t("liveLabel");
  $("#activeList").innerHTML=act.slice(0,30).map(newsRow).join("")||'<div class="empty">'+t("noActive")+'</div>';
  const named=DATA.items.filter(i=>i.place_precision!=="source").length;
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
    ctx.fillStyle=(i+.5)/48<=cursorFrac?"#187aba":"rgba(0,43,73,.20)";
    const bh=Math.max(2,v/max*(h-6));
    ctx.beginPath();ctx.roundRect(i*bw+1,h-bh,bw-2,bh,2);ctx.fill();
  });
  if(cursorFrac<1){
    ctx.fillStyle="#a86e14";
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
    <p class="detail-meta">${esc(item.source)}${item.place?" · "+esc(placeLabel(item)):""} · <time datetime="${item.published_at}">${fmtBJ.format(p)} ${t("beijingSuffix")}</time> · ${relTime(p,new Date())}</p>
    <p class="detail-summary">${esc(itemSummary(item)||t("noSummary"))}</p>
    </div>
    <div class="card info-card">
      <div class="info-row"><span>${t("source")}</span><b>${esc(item.source)} · ${esc(item.channel)}</b></div>
      ${item.also_sources&&item.also_sources.length?`<div class="info-row"><span>${t("alsoReported")}</span><b>${esc(item.also_sources.join(LANG==="en"?", ":"、"))}</b></div>`:""}
      <div class="info-row"><span>${t("place")}</span><b>${esc(item.place?placeLabel(item):t("global"))}</b></div>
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
  /* paging group recomputed each render so timeline replay, language
     switches and the 5-minute data refresh keep it current */
  const group=previewGroup(item);
  preview.group=group.list; preview.index=group.index; preview.country=group.country;
  const pager=group.country&&group.list.length>1?`
    <div class="pop-pager">
      <button class="pop-page" data-dir="-1" aria-label="${t("prevNews")}" ${group.index<=0?"disabled":""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5.5-6 6.5 6 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${t("prevNews")}</span></button>
      <span class="pop-page-info">${esc(t("countryStories",{country:countryLabel(group.country),n:group.list.length}))} · ${group.index+1} / ${group.list.length}</span>
      <button class="pop-page" data-dir="1" aria-label="${t("nextNews")}" ${group.index>=group.list.length-1?"disabled":""}><span>${t("nextNews")}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5.5 6 6.5-6 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </div>`:"";
  popEl.setAttribute("aria-label",itemTitle(item));
  popEl.innerHTML=`
    <span class="pop-arrow" aria-hidden="true"></span>
    <div class="pop-head">
      <span class="cat-dot" style="background:${CAT_COLORS[item.category]}"></span>
      <span class="pop-cat" style="color:${CAT_COLORS[item.category]}">${esc(catLabel(item.category))}</span>
    </div>
    <button class="pop-close" aria-label="${t("close")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
    <span class="pop-title">${esc(itemTitle(item))}</span>
    ${summary?`<p class="pop-summary">${esc(summary)}</p>`:""}
    <div class="pop-meta"><span class="src">${esc(item.source)}</span>${item.place?" · "+esc(placeLabel(item)):""} · <time datetime="${item.published_at}">${relTime(p,new Date())}</time></div>
    ${pager}
    <div class="pop-foot"><button class="pop-detail"><span>${t("viewDetail")}</span><svg aria-hidden="true"><use href="#i-chev"/></svg></button></div>`;
  popEl.querySelectorAll(".pop-page").forEach(b=>b.onclick=()=>pagePreview(+b.dataset.dir));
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
/* Page within the same country (no wrap-around: ends disable). The
   selection ring moves to the new point; if it is behind the globe or
   off-canvas at the current zoom, the globe flies to it and the popover
   waits (preview.flying) instead of closing mid-flight. */
function pagePreview(dir){
  if(!preview) return;
  const group=previewGroup(preview.item);
  const next=group.index+dir;
  if(next<0||next>=group.list.length) return;
  const item=group.list[next];
  preview.item=item; state.selected=item;
  renderPreview();
  const canvas=preview.canvas, w=canvas.clientWidth, h=canvas.clientHeight;
  const pos=jitterOf(item);
  const p=project(pos.lon,pos.lat,w/2,h/2,(Math.min(w,h)/2-14)*globe.zoom);
  if(!p||p.x<0||p.x>w||p.y<0||p.y>h){
    preview.flying=true;
    flyTo(pos.lon,pos.lat);
  }
  positionPreview();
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
  const pos=jitterOf(item);
  const p=project(pos.lon,pos.lat,w/2,h/2,(Math.min(w,h)/2-14)*globe.zoom);
  if(!p || p.x<-8 || p.x>w+8 || p.y<-8 || p.y>h+8){
    if(preview.flying && globe.targetLon!=null){
      /* paging flight in progress: hold the popover centred until the
         point swings into view, then anchor to it as usual */
      if(!matchMedia("(max-width:640px)").matches){
        const pw=Math.min(320,w-24), ph=preview.h||popEl.offsetHeight;
        popEl.style.width=pw+"px";
        popEl.style.left=((w-pw)/2)+"px";
        popEl.style.top=Math.max(10,(h-ph)/2)+"px";
        popEl.classList.remove("above","below");
      }
      return;
    }
    preview.flying=false;
    closePreview(); return; /* behind the globe or zoomed/panned off-canvas */
  }
  preview.flying=false;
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
function setCat(c){state.cat=c;state.newsLimit=120;syncChips();renderNews();}
function setRegion(r){state.region=r;state.newsLimit=120;syncChips();renderNews();}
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
  const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"";
  const tzCity=tz.split("/").pop().replace(/_/g," ");
  const localT=new Intl.DateTimeFormat(locale(),{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(now);
  document.querySelectorAll(".local-clock-time").forEach(el=>el.textContent=localT);
  document.querySelectorAll(".local-clock-label").forEach(el=>el.textContent=(LANG==="en"?"Local time":"本地时间")+(tzCity?" · "+tzCity:""));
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
  /* Pointer Events state machine:
     1 finger / mouse drag = rotate · 2 fingers = pinch zoom (+ pan by
     midpoint) · tap (<=8px, never pinched) = preview nearest point.
     touch-action:none on the canvas keeps the browser from scrolling
     or pinch-zooming the page itself. */
  const pointers=new Map(); /* pointerId -> {x,y} */
  let pinching=false, pinchDist=0, pinchZoom=1, lastMid=null, suppressTap=false;
  const dragScale=()=>Math.pow(globe.zoom,.7); /* slower rotation when zoomed */
  canvas.addEventListener("pointerdown",e=>{
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    globe.dragging=true; globe.targetLon=null; canvas.style.cursor="grabbing";
    if(preview) preview.flying=false; /* user grabbed the globe: flight over */
    if(pointers.size===1){
      globe.moved=0; globe.lastX=e.clientX; globe.lastY=e.clientY;
      globe.startX=e.clientX; globe.startY=e.clientY;
    }else if(pointers.size===2){
      pinching=true; suppressTap=true; /* a pinch is never a tap */
      const [a,b]=[...pointers.values()];
      pinchDist=Math.hypot(a.x-b.x,a.y-b.y)||1;
      pinchZoom=globe.zoom;
      lastMid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    }
  });
  canvas.addEventListener("pointermove",e=>{
    if(!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinching && pointers.size>=2){
      const [a,b]=[...pointers.values()];
      const dist=Math.hypot(a.x-b.x,a.y-b.y)||1;
      const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      const rect=canvas.getBoundingClientRect();
      /* zoom about the pinch midpoint, then pan with midpoint movement */
      anchorZoom(canvas,mid.x-rect.left,mid.y-rect.top,
                 clampZoom(pinchZoom*dist/pinchDist)/globe.zoom);
      if(lastMid){
        globe.lon-=(mid.x-lastMid.x)*.28/dragScale();
        globe.lat=Math.max(-60,Math.min(70,globe.lat+(mid.y-lastMid.y)*.22/dragScale()));
      }
      lastMid=mid;
      return;
    }
    if(!globe.dragging || pointers.size!==1) return;
    const dx=e.clientX-globe.lastX, dy=e.clientY-globe.lastY;
    globe.moved=Math.max(globe.moved,Math.hypot(e.clientX-globe.startX,e.clientY-globe.startY));
    globe.lon-=dx*.28/dragScale();
    globe.lat=Math.max(-60,Math.min(70,globe.lat+dy*.22/dragScale()));
    globe.lastX=e.clientX;globe.lastY=e.clientY;
  });
  const endPointer=e=>{
    const wasPinching=pinching;
    pointers.delete(e.pointerId);
    if(pointers.size<2){ pinching=false; lastMid=null; }
    if(pointers.size===1){
      /* one finger lifted mid-pinch: continue rotating from the remaining
         finger's current position — no jump, and no tap on release */
      const [p]=[...pointers.values()];
      globe.lastX=p.x; globe.lastY=p.y; globe.startX=p.x; globe.startY=p.y;
      globe.moved=999; suppressTap=true;
      return;
    }
    if(pointers.size>0) return;
    globe.dragging=false; canvas.style.cursor="grab";
    const tapOk=!suppressTap && !wasPinching && globe.moved<=8 && e.type==="pointerup";
    suppressTap=false;
    if(!tapOk) return; /* drag-rotate / pinch / cancel: not a tap */
    const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top;
    /* forgiving 26px hit radius (screen-constant at any zoom); among
       overlapping points (within 10px of the nearest) prefer the most
       important, then the newest */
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
  };
  canvas.addEventListener("pointerup",endPointer);
  canvas.addEventListener("pointercancel",endPointer);
  /* desktop wheel zoom about the cursor; page must not scroll */
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    const rect=canvas.getBoundingClientRect();
    anchorZoom(canvas,e.clientX-rect.left,e.clientY-rect.top,
               Math.exp(-e.deltaY*.0016));
  },{passive:false});
  canvas.addEventListener("dblclick",e=>{
    const rect=canvas.getBoundingClientRect();
    anchorZoom(canvas,e.clientX-rect.left,e.clientY-rect.top,e.shiftKey?1/1.7:1.7);
  });
}
function animate(){
  if(globe.targetZoom!=null){
    const d=Math.log(globe.targetZoom)-Math.log(globe.zoom);
    globe.zoom=clampZoom(globe.zoom*Math.exp(d*.16));
    if(Math.abs(d)<.01){globe.zoom=globe.targetZoom;globe.targetZoom=null;}
  }
  syncZoomButtons();
  if(globe.targetLon!=null){
    let d=((globe.targetLon-globe.lon+540)%360)-180;
    globe.lon+=d*.07; globe.lat+=(globe.targetLat-globe.lat)*.07;
    if(Math.abs(d)<.4) globe.targetLon=null;
  } else if(!REDUCED_MOTION && !globe.dragging && !state.cursor && state.view!=="detail" && !preview && globe.zoom<=1.05){
    globe.lon+=.018; /* slow idle rotation; paused while previewing or zoomed in */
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
  $("#searchBox").addEventListener("input",e=>{state.query=e.target.value;state.newsLimit=120;renderNews();});
  document.querySelectorAll("#impSeg button").forEach(b=>b.onclick=()=>{
    state.imp=+b.dataset.imp;state.newsLimit=120;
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
  document.querySelectorAll(".globe-zoom button").forEach(b=>b.onclick=()=>{
    if(b.dataset.zoom==="in") animateZoom(1.45);
    else if(b.dataset.zoom==="out") animateZoom(1/1.45);
    else resetGlobeView();
  });
  syncZoomButtons();
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ closePreview(); return; }
    if(!preview||/INPUT|TEXTAREA/.test(document.activeElement?.tagName||"")) return;
    if(e.key==="ArrowLeft") pagePreview(-1);
    else if(e.key==="ArrowRight") pagePreview(1);
  });
  document.addEventListener("pointerdown",e=>{
    /* tap outside closes — except on the globe itself (tap logic there),
       the language switch and timeline controls (preview follows those) */
    if(preview && !popEl.contains(e.target) && e.target!==preview.canvas &&
       !e.target.closest(".lang-switch,.timeline-card,.globe-zoom")) closePreview();
  });
  addEventListener("resize",()=>{drawTimeline(); if(preview){preview.h=0; positionPreview();}});
}
let lastDataFetch=0;
async function fetchData(){
  /* Prefer the Cloudflare Worker aggregate (refreshed every 2 min);
     fall back to the GitHub-hosted snapshot if it is unreachable/empty. */
  let data=null;
  try{
    const ctl=new AbortController(); const to=setTimeout(()=>ctl.abort(),8000);
    const r=await fetch("https://global-news-globe-api.chenyijia202.workers.dev/news.json",{signal:ctl.signal});
    clearTimeout(to);
    if(r.ok){ const d=await r.json(); if(d && d.items && d.items.length>=100) data=d; }
  }catch(e){}
  if(!data){
    const resp=await fetch("data/news.json",{cache:"no-cache"});
    if(!resp.ok) throw new Error(resp.status);
    data=await resp.json();
  }
  DATA=data;
  prepareItems();
  lastDataFetch=Date.now();
}
/* Data refreshes every 2 minutes server-side; pull it in without a page
   reload, preserving view, filters, globe position and any open preview. */
async function refreshData(){
  const prevGenerated=DATA.generated_at;
  try{ await fetchData(); }catch(e){ return; }
  if(DATA.generated_at===prevGenerated) return;
  if(state.selected)
    state.selected=DATA.items.find(i=>i.id===state.selected.id)||state.selected;
  if(preview){
    const fresh=DATA.items.find(i=>i.id===preview.item.id);
    if(fresh){ preview.item=fresh; renderPreview(); positionPreview(); }
  }
  renderMeta(); syncChips();
  renderHome(); renderNews(); renderGlobePage(); renderMarket();
}
async function load(){
  loadWorld(); /* boundaries arrive async; globe fills in when ready */
  initControls(); applyLang(LANG,false); tickClocks(); setInterval(tickClocks,1000);
  try{
    await fetchData();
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
  setInterval(()=>{ if(!document.hidden) refreshData(); },2*60000);
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden && Date.now()-lastDataFetch>=2*60000) refreshData();
  });
}
load();
