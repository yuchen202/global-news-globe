#!/usr/bin/env python3
"""Fetch global news RSS feeds and build data/news.json for GitHub Pages.

Only headlines, short summaries, source names and original links are stored.
No full article text is republished.
"""
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "news.json"
UA = {"User-Agent": "Mozilla/5.0 (compatible; GlobalNewsGlobe/1.0; +https://github.com/)"}

FEEDS = [
    ("BBC", "World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("BBC", "Business", "https://feeds.bbci.co.uk/news/business/rss.xml"),
    ("The Guardian", "World", "https://www.theguardian.com/world/rss"),
    ("Al Jazeera", "All", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("DW", "All", "https://rss.dw.com/rdf/rss-en-all"),
    ("The New York Times", "World", "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"),
    ("CNBC", "Top News", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114"),
    ("NPR", "News", "https://feeds.npr.org/1001/rss.xml"),
    ("The Japan Times", "All", "https://www.japantimes.co.jp/feed/"),
    ("The Straits Times", "World", "https://www.straitstimes.com/news/world/rss.xml"),
    ("SCMP", "China", "https://www.scmp.com/rss/91/feed"),
    ("Times of India", "World", "https://timesofindia.indiatimes.com/rssfeeds/296589292.cms"),
]

# name -> (lat, lon, place label, region)
PLACES = {
    "washington": (38.9, -77.0, "Washington, USA", "北美"), "new york": (40.7, -74.0, "New York, USA", "北美"),
    "los angeles": (34.1, -118.2, "Los Angeles, USA", "北美"), "chicago": (41.9, -87.6, "Chicago, USA", "北美"),
    "houston": (29.8, -95.4, "Houston, USA", "北美"), "florida": (27.8, -81.7, "Florida, USA", "北美"),
    "california": (36.8, -119.4, "California, USA", "北美"), "texas": (31.0, -100.0, "Texas, USA", "北美"),
    "united states": (39.8, -98.6, "United States", "北美"), "u.s.": (39.8, -98.6, "United States", "北美"),
    "america": (39.8, -98.6, "United States", "北美"), "trump": (38.9, -77.0, "Washington, USA", "北美"),
    "white house": (38.9, -77.0, "Washington, USA", "北美"), "pentagon": (38.9, -77.1, "Washington, USA", "北美"),
    "canada": (56.1, -106.3, "Canada", "北美"), "toronto": (43.7, -79.4, "Toronto, Canada", "北美"),
    "ottawa": (45.4, -75.7, "Ottawa, Canada", "北美"), "mexico": (23.6, -102.6, "Mexico", "北美"),
    "mexico city": (19.4, -99.1, "Mexico City, Mexico", "北美"), "greenland": (71.7, -42.6, "Greenland", "北美"),
    "brazil": (-14.2, -51.9, "Brazil", "南美"), "sao paulo": (-23.6, -46.6, "São Paulo, Brazil", "南美"),
    "argentina": (-38.4, -63.6, "Argentina", "南美"), "buenos aires": (-34.6, -58.4, "Buenos Aires, Argentina", "南美"),
    "chile": (-35.7, -71.5, "Chile", "南美"), "peru": (-9.2, -75.0, "Peru", "南美"),
    "colombia": (4.6, -74.1, "Colombia", "南美"), "venezuela": (6.4, -66.6, "Venezuela", "南美"),
    "caracas": (10.5, -66.9, "Caracas, Venezuela", "南美"), "cuba": (21.5, -77.8, "Cuba", "北美"),
    "london": (51.5, -0.1, "London, UK", "欧洲"), "britain": (54.0, -2.5, "United Kingdom", "欧洲"),
    "united kingdom": (54.0, -2.5, "United Kingdom", "欧洲"), "england": (52.4, -1.5, "England, UK", "欧洲"),
    "scotland": (57.0, -4.2, "Scotland, UK", "欧洲"), "ireland": (53.4, -8.2, "Ireland", "欧洲"),
    "paris": (48.9, 2.4, "Paris, France", "欧洲"), "france": (46.6, 2.5, "France", "欧洲"),
    "berlin": (52.5, 13.4, "Berlin, Germany", "欧洲"), "germany": (51.1, 10.4, "Germany", "欧洲"),
    "madrid": (40.4, -3.7, "Madrid, Spain", "欧洲"), "spain": (40.2, -3.6, "Spain", "欧洲"),
    "rome": (41.9, 12.5, "Rome, Italy", "欧洲"), "italy": (42.8, 12.8, "Italy", "欧洲"),
    "brussels": (50.8, 4.4, "Brussels, Belgium", "欧洲"), "netherlands": (52.2, 5.3, "Netherlands", "欧洲"),
    "amsterdam": (52.4, 4.9, "Amsterdam, Netherlands", "欧洲"), "switzerland": (46.8, 8.2, "Switzerland", "欧洲"),
    "geneva": (46.2, 6.1, "Geneva, Switzerland", "欧洲"), "vienna": (48.2, 16.4, "Vienna, Austria", "欧洲"),
    "poland": (51.9, 19.1, "Poland", "欧洲"), "warsaw": (52.2, 21.0, "Warsaw, Poland", "欧洲"),
    "ukraine": (48.4, 31.2, "Ukraine", "欧洲"), "kyiv": (50.5, 30.5, "Kyiv, Ukraine", "欧洲"),
    "kiev": (50.5, 30.5, "Kyiv, Ukraine", "欧洲"), "russia": (61.5, 105.3, "Russia", "欧洲"),
    "moscow": (55.8, 37.6, "Moscow, Russia", "欧洲"), "belarus": (53.7, 27.9, "Belarus", "欧洲"),
    "sweden": (60.1, 18.6, "Sweden", "欧洲"), "stockholm": (59.3, 18.1, "Stockholm, Sweden", "欧洲"),
    "norway": (60.5, 8.5, "Norway", "欧洲"), "denmark": (56.3, 9.5, "Denmark", "欧洲"),
    "finland": (61.9, 25.7, "Finland", "欧洲"), "greece": (39.1, 21.8, "Greece", "欧洲"),
    "athens": (38.0, 23.7, "Athens, Greece", "欧洲"), "portugal": (39.6, -8.0, "Portugal", "欧洲"),
    "hungary": (47.2, 19.5, "Hungary", "欧洲"), "czech": (49.8, 15.5, "Czechia", "欧洲"),
    "romania": (45.9, 25.0, "Romania", "欧洲"), "bulgaria": (42.8, 25.5, "Bulgaria", "欧洲"),
    "serbia": (44.0, 20.8, "Serbia", "欧洲"), "croatia": (45.1, 15.2, "Croatia", "欧洲"),
    "iceland": (65.0, -18.7, "Iceland", "欧洲"), "european union": (50.8, 4.4, "Brussels, EU", "欧洲"),
    "nato": (50.9, 4.4, "Brussels, NATO HQ", "欧洲"),
    "turkey": (38.9, 35.2, "Türkiye", "中东"), "türkiye": (38.9, 35.2, "Türkiye", "中东"),
    "istanbul": (41.0, 29.0, "Istanbul, Türkiye", "中东"), "ankara": (39.9, 32.9, "Ankara, Türkiye", "中东"),
    "israel": (31.0, 34.9, "Israel", "中东"), "jerusalem": (31.8, 35.2, "Jerusalem", "中东"),
    "tel aviv": (32.1, 34.8, "Tel Aviv, Israel", "中东"), "gaza": (31.4, 34.4, "Gaza", "中东"),
    "palestinian": (31.9, 35.2, "Palestinian territories", "中东"), "west bank": (31.9, 35.3, "West Bank", "中东"),
    "lebanon": (33.9, 35.9, "Lebanon", "中东"), "beirut": (33.9, 35.5, "Beirut, Lebanon", "中东"),
    "syria": (35.0, 38.0, "Syria", "中东"), "damascus": (33.5, 36.3, "Damascus, Syria", "中东"),
    "iran": (32.4, 53.7, "Iran", "中东"), "tehran": (35.7, 51.4, "Tehran, Iran", "中东"),
    "iraq": (33.2, 43.7, "Iraq", "中东"), "baghdad": (33.3, 44.4, "Baghdad, Iraq", "中东"),
    "saudi arabia": (24.6, 45.1, "Saudi Arabia", "中东"), "riyadh": (24.7, 46.7, "Riyadh, Saudi Arabia", "中东"),
    "dubai": (25.2, 55.3, "Dubai, UAE", "中东"), "abu dhabi": (24.5, 54.4, "Abu Dhabi, UAE", "中东"),
    "qatar": (25.3, 51.2, "Qatar", "中东"), "doha": (25.3, 51.5, "Doha, Qatar", "中东"),
    "yemen": (15.6, 47.6, "Yemen", "中东"), "oman": (21.5, 55.9, "Oman", "中东"),
    "kuwait": (29.3, 47.5, "Kuwait", "中东"), "jordan": (31.2, 36.6, "Jordan", "中东"),
    "egypt": (26.8, 30.8, "Egypt", "非洲"), "cairo": (30.0, 31.2, "Cairo, Egypt", "非洲"),
    "libya": (26.3, 17.2, "Libya", "非洲"), "sudan": (12.9, 30.0, "Sudan", "非洲"),
    "khartoum": (15.6, 32.5, "Khartoum, Sudan", "非洲"), "ethiopia": (9.1, 40.5, "Ethiopia", "非洲"),
    "somalia": (5.2, 46.2, "Somalia", "非洲"), "kenya": (0.5, 37.9, "Kenya", "非洲"),
    "nairobi": (-1.3, 36.8, "Nairobi, Kenya", "非洲"), "nigeria": (9.6, 7.5, "Nigeria", "非洲"),
    "lagos": (6.5, 3.4, "Lagos, Nigeria", "非洲"), "south africa": (-29.0, 25.0, "South Africa", "非洲"),
    "johannesburg": (-26.2, 28.0, "Johannesburg, South Africa", "非洲"), "morocco": (31.8, -6.0, "Morocco", "非洲"),
    "algeria": (28.0, 2.6, "Algeria", "非洲"), "tunisia": (33.9, 9.6, "Tunisia", "非洲"),
    "ghana": (7.9, -1.2, "Ghana", "非洲"), "mali": (17.6, -2.0, "Mali", "非洲"),
    "congo": (-2.9, 23.7, "DR Congo", "非洲"), "mozambique": (-17.3, 35.5, "Mozambique", "非洲"),
    "zimbabwe": (-19.0, 29.9, "Zimbabwe", "非洲"), "tanzania": (-6.4, 34.9, "Tanzania", "非洲"),
    "uganda": (1.4, 32.4, "Uganda", "非洲"), "rwanda": (-2.0, 30.1, "Rwanda", "非洲"),
    "china": (35.0, 104.9, "China", "亚洲"), "beijing": (39.9, 116.4, "Beijing, China", "亚洲"),
    "shanghai": (31.2, 121.5, "Shanghai, China", "亚洲"), "hong kong": (22.3, 114.2, "Hong Kong", "亚洲"),
    "taiwan": (23.7, 121.0, "Taiwan", "亚洲"), "taipei": (25.0, 121.6, "Taipei, Taiwan", "亚洲"),
    "japan": (36.2, 138.3, "Japan", "亚洲"), "tokyo": (35.7, 139.7, "Tokyo, Japan", "亚洲"),
    "south korea": (36.5, 127.9, "South Korea", "亚洲"), "seoul": (37.6, 127.0, "Seoul, South Korea", "亚洲"),
    "north korea": (40.3, 127.5, "North Korea", "亚洲"), "pyongyang": (39.0, 125.8, "Pyongyang, North Korea", "亚洲"),
    "india": (21.1, 78.4, "India", "亚洲"), "new delhi": (28.6, 77.2, "New Delhi, India", "亚洲"),
    "delhi": (28.6, 77.2, "Delhi, India", "亚洲"), "mumbai": (19.1, 72.9, "Mumbai, India", "亚洲"),
    "pakistan": (30.4, 69.3, "Pakistan", "亚洲"), "islamabad": (33.7, 73.1, "Islamabad, Pakistan", "亚洲"),
    "bangladesh": (23.7, 90.4, "Bangladesh", "亚洲"), "dhaka": (23.8, 90.4, "Dhaka, Bangladesh", "亚洲"),
    "nepal": (28.4, 84.1, "Nepal", "亚洲"), "kathmandu": (27.7, 85.3, "Kathmandu, Nepal", "亚洲"),
    "sri lanka": (7.9, 80.8, "Sri Lanka", "亚洲"), "afghanistan": (33.9, 67.7, "Afghanistan", "亚洲"),
    "kabul": (34.5, 69.2, "Kabul, Afghanistan", "亚洲"), "myanmar": (21.9, 96.0, "Myanmar", "亚洲"),
    "thailand": (15.9, 101.0, "Thailand", "亚洲"), "bangkok": (13.8, 100.5, "Bangkok, Thailand", "亚洲"),
    "vietnam": (14.1, 108.3, "Vietnam", "亚洲"), "hanoi": (21.0, 105.9, "Hanoi, Vietnam", "亚洲"),
    "philippines": (12.9, 121.8, "Philippines", "亚洲"), "manila": (14.6, 121.0, "Manila, Philippines", "亚洲"),
    "indonesia": (-2.2, 118.0, "Indonesia", "亚洲"), "jakarta": (-6.2, 106.9, "Jakarta, Indonesia", "亚洲"),
    "malaysia": (4.2, 101.9, "Malaysia", "亚洲"), "kuala lumpur": (3.1, 101.7, "Kuala Lumpur, Malaysia", "亚洲"),
    "singapore": (1.35, 103.8, "Singapore", "亚洲"), "cambodia": (12.7, 105.0, "Cambodia", "亚洲"),
    "mongolia": (46.9, 103.8, "Mongolia", "亚洲"), "kazakhstan": (48.0, 67.0, "Kazakhstan", "亚洲"),
    "uzbekistan": (41.4, 64.6, "Uzbekistan", "亚洲"),
    "australia": (-25.3, 133.8, "Australia", "大洋洲"), "sydney": (-33.9, 151.2, "Sydney, Australia", "大洋洲"),
    "melbourne": (-37.8, 145.0, "Melbourne, Australia", "大洋洲"), "canberra": (-35.3, 149.1, "Canberra, Australia", "大洋洲"),
    "new zealand": (-41.8, 172.8, "New Zealand", "大洋洲"), "auckland": (-36.8, 174.8, "Auckland, New Zealand", "大洋洲"),
    "papua new guinea": (-6.3, 147.0, "Papua New Guinea", "大洋洲"), "fiji": (-17.7, 178.1, "Fiji", "大洋洲"),
    "arctic": (82.0, 0.0, "Arctic", "极地"), "antarctica": (-82.0, 0.0, "Antarctica", "极地"),
}

CATEGORY_KEYWORDS = [
    ("冲突", ["war", "missile", "airstrike", "air strike", "troops", "ceasefire", "invasion",
              "drone attack", "shelling", "hostage", "terror attack", "gunmen", "bombing", "offensive", "frontline"]),
    ("灾害", ["earthquake", "flood", "wildfire", "hurricane", "typhoon", "cyclone", "landslide", "eruption",
              "tsunami", "storm kills", "collapsed", "plane crash", "train crash", "explosion kills"]),
    ("市场", ["stock", "shares", "nasdaq", "s&p", "dow jones", "oil price", "gold price", "bitcoin",
              "crypto", "bond yield", "wall street", "investors", "market rally", "sell-off"]),
    ("经济", ["inflation", "interest rate", "central bank", "federal reserve", "gdp", "economy", "tariff",
              "trade deal", "unemployment", "recession", "budget", "tax", "exports", "imports"]),
    ("科技", ["artificial intelligence", " ai ", "chip", "semiconductor", "spacex", "rocket", "satellite",
              "cyber", "software", "iphone", "google", "microsoft", "openai", "nvidia", "tesla"]),
    ("气候", ["climate", "emissions", "global warming", "heatwave", "drought", "carbon", "renewable"]),
    ("政治", ["election", "president", "prime minister", "parliament", "summit", "sanctions", "diplomat",
              "minister", "government", "vote", "referendum", "coup", "protest", "treaty"]),
]
MAJOR_WORDS = ["war declared", "nuclear strike", "nuclear weapon", "earthquake kills", "mass shooting", "ceasefire deal",
               "invasion", "missile strike", "terror attack", "state of emergency", "assassinated"]
IMPORTANT_WORDS = ["killed", "dead", "election", "summit", "sanctions", "earthquake", "ceasefire",
                   "airstrike", "missile", "crash", "resigns", "arrested", "evacuat", "hostage", "coup"]

MARKETS = [
    ("标普500", "%5EGSPC"), ("纳斯达克", "%5EIXIC"), ("道琼斯", "%5EDJI"), ("恒生指数", "%5EHSI"),
    ("日经225", "%5EN225"), ("黄金", "GC%3DF"), ("原油WTI", "CL%3DF"), ("比特币", "BTC-USD"),
]


def clean(text):
    text = re.sub(r"<[^>]+>", " ", text or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def parse_date(value):
    if not value:
        return None
    value = value.strip()
    try:
        dt = parsedate_to_datetime(value)
    except Exception:
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except Exception:
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def local(tag):
    return tag.rsplit("}", 1)[-1].lower()


def child_text(item, names):
    for child in item:
        if local(child.tag) in names and child.text:
            return child.text.strip()
        if local(child.tag) == "link" and "link" in names:
            href = child.attrib.get("href")
            if href:
                return href
    return ""


def locate(text):
    low = " " + text.lower() + " "
    best = None
    for name, info in PLACES.items():
        if re.search(r"(?<![a-z])" + re.escape(name) + r"(?![a-z])", low):
            if best is None or len(name) > len(best[0]):
                best = (name, info)
    return best[1] if best else None


def classify(text):
    low = " " + text.lower() + " "
    for cat, words in CATEGORY_KEYWORDS:
        if any(w in low for w in words):
            return cat
    return "社会"


def importance(title, summary):
    low = (title + " " + summary).lower()
    if any(w in low for w in MAJOR_WORDS):
        return 5
    score = 2
    if any(w in low for w in IMPORTANT_WORDS):
        score += 1
    if re.search(r"\b\d+\s+(killed|dead|injured)\b", low):
        score += 1
    return min(score, 4)


def expiry_minutes(imp):
    return {5: 360, 4: 180, 3: 60, 2: 45, 1: 30}[imp]


def fetch_feed(source, channel, url, now):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = resp.read()
    root = ET.fromstring(raw)
    items = []
    for node in root.iter():
        if local(node.tag) not in ("item", "entry"):
            continue
        title = clean(child_text(node, {"title"}))
        link = clean(child_text(node, {"link"}))
        summary = clean(child_text(node, {"description", "summary", "subtitle"}))[:280]
        published = parse_date(child_text(node, {"pubdate", "published", "updated", "date"}))
        if not title or not link or not published:
            continue
        if published < now - timedelta(hours=48) or published > now + timedelta(hours=2):
            continue
        place = locate(title + ". " + summary)
        imp = importance(title, summary)
        items.append({
            "id": hashlib.sha1((source + link).encode()).hexdigest()[:16],
            "title": title,
            "summary": summary,
            "source": source,
            "channel": channel,
            "url": link,
            "published_at": published.isoformat().replace("+00:00", "Z"),
            "category": classify(title + " " + summary),
            "importance": imp,
            "expiry_minutes": expiry_minutes(imp),
            "place": place[2] if place else None,
            "region": place[3] if place else "全球",
            "lat": place[0] if place else None,
            "lon": place[1] if place else None,
        })
    return items


# ---------- English -> Chinese translation ----------
# Primary: SimplyTranslate "iciba" engine (free, no key; title+summary are
# sent in one request joined by a separator that survives translation).
# Fallbacks: MyMemory, then Google's public gtx endpoint. Every provider is
# best-effort: any failure falls back to the English original and must never
# fail the whole fetch. Translations from the previous news.json are reused
# (matched by id/url) so each 30-minute run only translates new items.
SEP = "\n@@@\n"
CJK = re.compile(r"[\u4e00-\u9fff]")
TRANSLATE_WORKERS = 4
TRANSLATE_DEADLINE_S = 12 * 60  # hard budget so a slow provider can't stall cron


def _get_json(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def _tr_iciba(text):
    url = ("https://simplytranslate.org/api/translate/?engine=iciba"
           "&from=en&to=zh-CN&text=" + urllib.parse.quote(text))
    return (_get_json(url).get("translated_text") or "").strip()


def _tr_mymemory(text):
    # 500-byte request limit; truncate on a byte boundary.
    raw = text.encode("utf-8")[:480]
    text = raw.decode("utf-8", "ignore")
    url = ("https://api.mymemory.translated.net/get?langpair=en|zh-CN&q="
           + urllib.parse.quote(text))
    data = _get_json(url)
    out = ((data.get("responseData") or {}).get("translatedText") or "").strip()
    if "QUERY LENGTH LIMIT" in out.upper() or "INVALID" in out.upper():
        return ""
    return out


def _tr_google(text):
    url = ("https://translate.googleapis.com/translate_a/single?client=gtx"
           "&sl=en&tl=zh-CN&dt=t&q=" + urllib.parse.quote(text))
    data = _get_json(url)
    return "".join(seg[0] for seg in (data[0] or []) if seg and seg[0]).strip()


def _valid_zh(text):
    return bool(text) and bool(CJK.search(text))


def translate_pair(title, summary):
    """Return (title_zh, summary_zh); either may fall back to English."""
    combined = title + SEP + summary if summary else title
    for attempt in range(3):  # primary provider with backoff
        try:
            out = _tr_iciba(combined)
            parts = out.split("@@@")
            t_zh = parts[0].strip() if parts else ""
            s_zh = parts[1].strip() if len(parts) > 1 else ""
            if _valid_zh(t_zh):
                return t_zh, (s_zh if _valid_zh(s_zh) else summary)
        except Exception:
            pass
        if attempt < 2:
            time.sleep(1.5 * (attempt + 1))
    for provider in (_tr_mymemory, _tr_google):  # fallbacks, one try each
        try:
            t_zh = provider(title)
            if _valid_zh(t_zh):
                s_zh = ""
                if summary:
                    try:
                        s_zh = provider(summary)
                    except Exception:
                        s_zh = ""
                return t_zh, (s_zh if _valid_zh(s_zh) else summary)
        except Exception:
            continue
    return title, summary


def load_translation_cache():
    """Reuse title_zh/summary_zh/place_zh from the previous news.json."""
    by_id, by_url, places = {}, {}, {}
    try:
        prev = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        return by_id, by_url, places
    for item in prev.get("items", []):
        if item.get("title_zh") and _valid_zh(item["title_zh"]):
            entry = (item.get("title"), item["title_zh"], item.get("summary_zh") or "")
            by_id[item.get("id")] = entry
            by_url[item.get("url")] = entry
        if item.get("place") and item.get("place_zh") and _valid_zh(item["place_zh"]):
            places[item["place"]] = item["place_zh"]
    return by_id, by_url, places


def translate_items(items):
    by_id, by_url, place_cache = load_translation_cache()
    todo = []
    for item in items:
        cached = by_id.get(item["id"]) or by_url.get(item["url"])
        if cached and cached[0] == item["title"]:
            item["title_zh"] = cached[1]
            item["summary_zh"] = cached[2] or item["summary"]
        else:
            todo.append(item)
    print(f"translation: {len(items) - len(todo)} cached, {len(todo)} new")
    deadline = time.time() + TRANSLATE_DEADLINE_S
    done = 0
    if todo and not os.environ.get("NO_TRANSLATE"):
        with ThreadPoolExecutor(TRANSLATE_WORKERS) as pool:
            futures = {pool.submit(translate_pair, i["title"], i["summary"]): i
                       for i in todo}
            for fut in as_completed(futures):
                item = futures[fut]
                try:
                    item["title_zh"], item["summary_zh"] = fut.result()
                except Exception:
                    item["title_zh"], item["summary_zh"] = item["title"], item["summary"]
                done += 1
                if time.time() > deadline:
                    print("translation deadline reached; rest fall back to English",
                          file=sys.stderr)
                    for other in todo:
                        other.setdefault("title_zh", other["title"])
                        other.setdefault("summary_zh", other["summary"])
                    break
    for item in items:  # fields always present; English is the fallback
        item.setdefault("title_zh", item["title"])
        item.setdefault("summary_zh", item["summary"])
    ok = sum(1 for i in items if _valid_zh(i["title_zh"]))
    print(f"translation: title_zh {ok}/{len(items)} "
          f"({ok / max(1, len(items)):.0%}) contain Chinese")
    translate_places(items, place_cache)


def translate_places(items, cache):
    places = sorted({i["place"] for i in items if i.get("place")})
    missing = [p for p in places if p not in cache]
    if missing and not os.environ.get("NO_TRANSLATE"):
        for start in range(0, len(missing), 15):  # batch lines in one request
            chunk = missing[start:start + 15]
            try:
                out = _tr_iciba(SEP.join(chunk))
                parts = [p.strip() for p in out.split("@@@")]
                if len(parts) == len(chunk):
                    for src, dst in zip(chunk, parts):
                        if _valid_zh(dst):
                            cache[src] = dst
            except Exception as exc:
                print(f"place translation failed: {exc}", file=sys.stderr)
    for item in items:
        item["place_zh"] = cache.get(item.get("place")) or item.get("place")


def fetch_markets():
    out = []
    for name, symbol in MARKETS:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=5d"
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.load(resp)
            meta = data["chart"]["result"][0]["meta"]
            price = meta.get("regularMarketPrice")
            prev = meta.get("chartPreviousClose") or meta.get("previousClose")
            if price is None:
                continue
            change = ((price - prev) / prev * 100) if prev else 0.0
            out.append({"name": name, "price": round(price, 2), "change_pct": round(change, 2)})
        except Exception as exc:  # keep page working if a quote fails
            print(f"market {name} failed: {exc}", file=sys.stderr)
    return out


def main():
    now = datetime.now(timezone.utc)
    all_items, status = [], []
    for source, channel, url in FEEDS:
        try:
            try:
                got = fetch_feed(source, channel, url, now)
            except Exception:
                got = fetch_feed(source, channel, url, now)  # one retry for slow feeds
            all_items.extend(got)
            status.append({"source": source, "channel": channel, "ok": True, "count": len(got)})
            print(f"{source} {channel}: {len(got)}")
        except Exception as exc:
            status.append({"source": source, "channel": channel, "ok": False, "count": 0, "error": str(exc)[:160]})
            print(f"{source} {channel}: FAILED {exc}", file=sys.stderr)

    seen, unique = set(), []
    for item in sorted(all_items, key=lambda x: x["published_at"], reverse=True):
        key = re.sub(r"[^a-z0-9]+", "", item["title"].lower())[:90]
        if key in seen:
            continue
        seen.add(key)
        unique.append(item)
    capped, per_source = [], {}
    for item in unique:
        if per_source.get(item["source"], 0) >= 32:
            continue
        per_source[item["source"]] = per_source.get(item["source"], 0) + 1
        capped.append(item)
    unique = capped[:300]
    try:
        translate_items(unique)
    except Exception as exc:  # translation must never sink the fetch
        print(f"translation step failed, keeping English: {exc}", file=sys.stderr)
        for item in unique:
            item.setdefault("title_zh", item["title"])
            item.setdefault("summary_zh", item["summary"])
            item.setdefault("place_zh", item.get("place"))

    payload = {
        "generated_at": now.isoformat().replace("+00:00", "Z"),
        "sources": status,
        "markets": fetch_markets(),
        "items": unique,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    located = sum(1 for i in unique if i["lat"] is not None)
    print(f"Wrote {OUT}: {len(unique)} items, {located} located, {len(payload['markets'])} markets")
    if not unique:
        raise SystemExit("No news items fetched; refusing to publish empty data")


if __name__ == "__main__":
    main()
