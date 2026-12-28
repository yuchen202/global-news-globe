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
    openGlobe:"打开地球页",day:"白昼",terminator:"晨昏线",night:"黑夜",searchPh:"搜索标题、地点、来源…",searchLabel:"搜索快讯",
    impAll:"全部",impImportant:"重要",impMajor:"重大",globeHint:"拖拽旋转 · 点光点预览新闻 · 光点按重要程度停留 4–24 小时",timeline:"时间线",
    backToLive:"回到现在",h24ago:"24 小时前",h12ago:"12 小时前",now:"现在",
    expiryHint:"光点停留：普通新闻约 4 小时，重要新闻约 8 小时，重大新闻约 24 小时，越新越亮、临近到期淡出。未提及地点的新闻标在来源媒体所在地。回放会重现该时刻的光点与晨昏线。",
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
    noSummary:"（该来源未提供摘要，请阅读原文。）",all:"全部",globeKicker:"环球新闻地图 · 实时地球",globeTitle:"地球",globeLede:"全球快讯按事发地标在地球上：陆地与国界为矢量面和线，晨昏线按真实太阳位置分隔昼夜，光点按重要程度停留 4–24 小时。",statPoints:"当前光点",statNamed:"地点定位覆盖",statSources:"新闻来源",boundaryNote:"国家边界：Natural Earth（公共领域），已简化供网页显示；国界画法不代表政治立场。",sourceBase:"（来源地）",namedOf:"{n} / {total} 条已定位到事发地"},
  en:{brand:"Global News Globe",brandSub:"环球新闻地图",nav_home:"Home",nav_news:"News",nav_globe:"Globe",nav_market:"Markets",
    categories:"Categories",regions:"Regions",homeTitle:"Global News",beijingTime:"Beijing time",topStories:"Top Stories",catEntry:"Categories",
    openGlobe:"Open globe",day:"Day",terminator:"Terminator",night:"Night",searchPh:"Search headlines, places, sources…",searchLabel:"Search news",
    impAll:"All",impImportant:"Important",impMajor:"Major",globeHint:"Drag to rotate · Tap a light point for a preview · Points stay 4–24 hours by importance",timeline:"Timeline",
    backToLive:"Back to live",h24ago:"24h ago",h12ago:"12h ago",now:"Now",
    expiryHint:"Light points stay about 4 hours (ordinary), 8 hours (important) or 24 hours (major); fresher points are brighter and fade before expiring. Stories naming no place are pinned at the outlet\u2019s home base. Replay restores the points and terminator of that moment.",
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
    noSummary:"(No summary from this source — please read the original.)",all:"All",globeKicker:"Global News Globe · Live",globeTitle:"Globe",globeLede:"Headlines pinned where they happened: land and borders drawn as vector shapes and lines, the terminator following the real sun, light points staying 4–24 hours by importance.",statPoints:"Active points",statNamed:"Place coverage",statSources:"Sources",boundaryNote:"Country boundaries: Natural Earth (public domain), simplified for the web; borders imply no political position.",sourceBase:" (source base)",namedOf:"{n} of {total} located to a named place"}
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
      /* bounding cap for back-face culling: centre + angular radius */
      let cx=0,cy=0,cz=0,n=0;
      for(const ring of rings) for(let i=0;i<ring.length;i+=3){cx+=ring[i];cy+=ring[i+1];cz+=ring[i+2];n++;}
      const cl=Math.hypot(cx,cy,cz)||1; cx/=cl;cy/=cl;cz/=cl;
      let minDot=1;
      for(const ring of rings) for(let i=0;i<ring.length;i+=3)
        minDot=Math.min(minDot,cx*ring[i]+cy*ring[i+1]+cz*ring[i+2]);
      return {rings,c:[cx,cy,cz],sinR:Math.sqrt(Math.max(0,1-minDot*minDot))};
    });
  }catch(e){ WORLD=null; /* globe still draws ocean, terminator and points */ }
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
function expiryOf(item){ return new Date(new Date(item.published_at).getTime() + (EXPIRY_MINUTES[item.importance]||item.expiry_minutes||240)*60000); }
function activeAt(item, when){
  const p = new Date(item.published_at);
  return item.lat!=null && p<=when && when<expiryOf(item);
}
function fadeOf(item, when){
  /* fresher = brighter; gentle dimming over the lifetime, then fade out */
  const p=new Date(item.published_at).getTime(), e=expiryOf(item).getTime();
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
/* Consulting-report palette: deep navy ink, pale ocean, white land,
   one bright-blue accent, amber terminator. Flat fills, hairlines. */
const GLOBE_STYLE={ocean:"#e9eff5",land:"#fbfcfe",border:"rgba(5,28,44,.42)",
  coast:"rgba(5,28,44,.65)",graticule:"rgba(5,28,44,.09)",night:"rgba(5,28,44,.34)",
  terminator:"#c77400",label:"#051c2c",rim:"rgba(5,28,44,.55)"};
const POINT_COLORS={"政治":"#2251ff","经济":"#007a87","市场":"#b54708","冲突":"#b42318",
  "灾害":"#dc6803","科技":"#175cd3","社会":"#363f72","气候":"#027a48"};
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
  const cx=w/2, cy=h/2, R=Math.min(w,h)/2-14, when=cursorDate(), sun=sunPosition(when);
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
  for(let lon=-180;lon<180;lon+=20){
    const pts=[];for(let lat=-80;lat<=80;lat+=4)pts.push(toVec(lon,lat));gratLine(pts);
  }
  for(let lat=-60;lat<=60;lat+=20){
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
    ctx.strokeStyle=GLOBE_STYLE.border;ctx.lineWidth=.7;ctx.stroke(stroke);
  }else{
    drawNight(ctx,cx,cy,R,proj,v,sun);
  }
  ctx.restore();
  ctx.beginPath();ctx.arc(cx,cy,R,0,7);
  ctx.strokeStyle=GLOBE_STYLE.rim;ctx.lineWidth=1;ctx.stroke();
  /* country labels: front-facing only, tier order, rectangle collision skip */
  if(WORLD){
    const maxTier=w<480?2:3;
    const cands=[];
    for(const [en,zh,lon,lat,tier] of COUNTRY_LABELS){
      if(tier>maxTier) continue;
      const q=proj(toVec(lon,lat));
      if(q[2]<.30) continue; /* too close to the limb */
      cands.push({text:LANG==="en"?en:zh,x:q[0],y:q[1],depth:q[2],tier,
                  night:sunCos(lon,lat,sun)<0});
    }
    cands.sort((a,b)=>a.tier-b.tier||b.depth-a.depth);
    const placed=[], fontFamily=getComputedStyle(document.body).fontFamily;
    ctx.textAlign="center";ctx.textBaseline="middle";
    for(const c of cands){
      const size=c.tier===1?12:c.tier===2?11:10;
      ctx.font=`600 ${size}px ${fontFamily}`;
      const tw=ctx.measureText(c.text).width, th=size+4;
      const rect=[c.x-tw/2-3,c.y-th/2,c.x+tw/2+3,c.y+th/2];
      if(placed.some(o=>rect[0]<o[2]&&rect[2]>o[0]&&rect[1]<o[3]&&rect[3]>o[1])) continue;
      placed.push(rect);
      ctx.globalAlpha=(.5+.5*c.depth)*(c.night?.8:1);
      ctx.lineWidth=3;ctx.strokeStyle="rgba(244,247,250,.85)";
      ctx.strokeText(c.text,c.x,c.y);
      ctx.fillStyle=GLOBE_STYLE.label;ctx.fillText(c.text,c.x,c.y);
    }
    ctx.globalAlpha=1;
  }
  /* news light points: size by importance, brightness by freshness */
  const hits=[], pulse=REDUCED_MOTION?1:1+.12*Math.sin(Date.now()/520);
  const active=DATA.items.filter(i=>activeAt(i,when))
    .sort((a,b)=>a.importance-b.importance); /* major points drawn on top */
  for(const item of active){
    const pos=jitterOf(item);
    const q=proj(toVec(pos.lon,pos.lat));
    if(q[2]<.015) continue;
    const fade=fadeOf(item,when), col=POINT_COLORS[item.category]||"#2251ff";
    const base=(2.1+item.importance*.78)*(item.importance>=4?pulse:1);
    if(item.importance>=4){
      ctx.globalAlpha=.16*fade;ctx.fillStyle=col;
      ctx.beginPath();ctx.arc(q[0],q[1],base*2.3,0,7);ctx.fill();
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
  const named=DATA.items.filter(i=>i.place_precision!=="source").length;
  $("#statPoints").textContent=act.length;
  $("#statNamed").textContent=DATA.items.length?Math.round(named/DATA.items.length*100)+"%":"—";
  $("#statNamedSub").textContent=t("namedOf",{n:named,total:DATA.items.length});
  $("#statSources").textContent=new Set(DATA.sources.filter(x=>x.ok).map(x=>x.source)).size;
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
    ctx.fillStyle=(i+.5)/48<=cursorFrac?"#2251ff":"rgba(5,28,44,.22)";
    const bh=Math.max(2,v/max*(h-6));
    ctx.beginPath();ctx.roundRect(i*bw+1,h-bh,bw-2,bh,2);ctx.fill();
  });
  if(cursorFrac<1){
    ctx.fillStyle="#c77400";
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
    <div class="pop-meta"><span class="src">${esc(item.source)}</span>${item.place?" · "+esc(placeLabel(item)):""} · <time datetime="${item.published_at}">${relTime(p,new Date())}</time></div>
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
  const pos=jitterOf(item);
  const p=project(pos.lon,pos.lat,w/2,h/2,Math.min(w,h)/2-14);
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
  loadWorld(); /* boundaries arrive async; globe fills in when ready */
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
