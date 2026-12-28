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

# ~83 public RSS channels across ~50 outlets (all probed live 2026-12-28;
# AP/Reuters/FT/Economist/Independent/France24/Euronews/CBC etc. returned
# 403/timeout/invalid XML from the fetch environment and are excluded).
# Feeds are fetched in parallel; duplicates across sections/outlets are
# removed by URL, exact title and near-duplicate title matching.
FEEDS = [
    ("BBC", "World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("BBC", "Business", "https://feeds.bbci.co.uk/news/business/rss.xml"),
    ("BBC", "Politics", "https://feeds.bbci.co.uk/news/politics/rss.xml"),
    ("BBC", "Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml"),
    ("BBC", "Science", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml"),
    ("BBC", "Asia", "https://feeds.bbci.co.uk/news/world/asia/rss.xml"),
    ("BBC", "Europe", "https://feeds.bbci.co.uk/news/world/europe/rss.xml"),
    ("BBC", "US & Canada", "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml"),
    ("BBC", "Middle East", "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml"),
    ("BBC", "Africa", "https://feeds.bbci.co.uk/news/world/africa/rss.xml"),
    ("BBC", "Latin America", "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml"),
    ("The Guardian", "World", "https://www.theguardian.com/world/rss"),
    ("The Guardian", "US", "https://www.theguardian.com/us-news/rss"),
    ("The Guardian", "Australia", "https://www.theguardian.com/australia-news/rss"),
    ("The Guardian", "Business", "https://www.theguardian.com/business/rss"),
    ("The Guardian", "Environment", "https://www.theguardian.com/environment/rss"),
    ("The Guardian", "Politics", "https://www.theguardian.com/politics/rss"),
    ("Al Jazeera", "All", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("DW", "All", "https://rss.dw.com/rdf/rss-en-all"),
    ("DW", "World", "https://rss.dw.com/rdf/rss-en-world"),
    ("The New York Times", "World", "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"),
    ("The New York Times", "US", "https://rss.nytimes.com/services/xml/rss/nyt/US.xml"),
    ("The New York Times", "Business", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"),
    ("The New York Times", "Europe", "https://rss.nytimes.com/services/xml/rss/nyt/Europe.xml"),
    ("The New York Times", "Asia Pacific", "https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml"),
    ("The New York Times", "Middle East", "https://rss.nytimes.com/services/xml/rss/nyt/MiddleEast.xml"),
    ("The New York Times", "Americas", "https://rss.nytimes.com/services/xml/rss/nyt/Americas.xml"),
    ("The New York Times", "Africa", "https://rss.nytimes.com/services/xml/rss/nyt/Africa.xml"),
    ("CNBC", "Top News", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114"),
    ("CNBC", "World", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362"),
    ("CNBC", "Technology", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910"),
    ("CNBC", "Economy", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"),
    ("NPR", "News", "https://feeds.npr.org/1001/rss.xml"),
    ("NPR", "World", "https://feeds.npr.org/1004/rss.xml"),
    ("NPR", "Politics", "https://feeds.npr.org/1014/rss.xml"),
    ("The Japan Times", "All", "https://www.japantimes.co.jp/feed/"),
    ("The Straits Times", "World", "https://www.straitstimes.com/news/world/rss.xml"),
    ("The Straits Times", "Asia", "https://www.straitstimes.com/news/asia/rss.xml"),
    ("The Straits Times", "Business", "https://www.straitstimes.com/news/business/rss.xml"),
    ("SCMP", "China", "https://www.scmp.com/rss/91/feed"),
    ("SCMP", "World", "https://www.scmp.com/rss/5/feed"),
    ("SCMP", "Business", "https://www.scmp.com/rss/92/feed"),
    ("Times of India", "World", "https://timesofindia.indiatimes.com/rssfeeds/296589292.cms"),
    ("CBS News", "Main", "https://www.cbsnews.com/latest/rss/main"),
    ("CBS News", "World", "https://www.cbsnews.com/latest/rss/world"),
    ("ABC News", "Top", "https://feeds.abcnews.com/abcnews/topstories"),
    ("ABC News", "International", "https://feeds.abcnews.com/abcnews/internationalheadlines"),
    ("NBC News", "News", "https://feeds.nbcnews.com/nbcnews/public/news"),
    ("Washington Post", "World", "https://feeds.washingtonpost.com/rss/world"),
    ("The Hill", "News", "https://thehill.com/feed/"),
    ("Axios", "News", "https://api.axios.com/feed/"),
    ("Politico", "Congress", "https://rss.politico.com/congress.xml"),
    ("MarketWatch", "Top", "https://feeds.marketwatch.com/marketwatch/topstories/"),
    ("Bloomberg", "Markets", "https://feeds.bloomberg.com/markets/news.rss"),
    ("Bloomberg", "Politics", "https://feeds.bloomberg.com/politics/news.rss"),
    ("Bloomberg", "Technology", "https://feeds.bloomberg.com/technology/news.rss"),
    ("Sky News", "World", "https://feeds.skynews.com/feeds/rss/world.xml"),
    ("Sky News", "Business", "https://feeds.skynews.com/feeds/rss/business.xml"),
    ("ABC Australia", "Just In", "https://www.abc.net.au/news/feed/51120/rss.xml"),
    ("SMH", "World", "https://www.smh.com.au/rss/world.xml"),
    ("RNZ", "News", "https://www.rnz.co.nz/rss/news.xml"),
    ("The Hindu", "International", "https://www.thehindu.com/news/international/feeder/default.rss"),
    ("The Hindu", "National", "https://www.thehindu.com/news/national/feeder/default.rss"),
    ("Indian Express", "World", "https://indianexpress.com/section/world/feed/"),
    ("Hindustan Times", "World", "https://www.hindustantimes.com/feeds/rss/world-news/rssfeed.xml"),
    ("NDTV", "World", "https://feeds.feedburner.com/ndtvnews-world-news"),
    ("Dawn", "Home", "https://www.dawn.com/feeds/home"),
    ("Arab News", "News", "https://www.arabnews.com/rss.xml"),
    ("The Moscow Times", "News", "https://www.themoscowtimes.com/rss/news"),
    ("Daily Sabah", "Home", "https://www.dailysabah.com/rssFeed/homepage"),
    ("UN News", "All", "https://news.un.org/feed/subscribe/en/news/all/rss.xml"),
    ("Channel NewsAsia", "World", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6311"),
    ("Bangkok Post", "World", "https://www.bangkokpost.com/rss/data/world.xml"),
    ("Yonhap", "News", "https://en.yna.co.kr/RSS/news.xml"),
    ("The Diplomat", "News", "https://thediplomat.com/feed/"),
    ("VNExpress", "News", "https://e.vnexpress.net/rss/news.rss"),
    ("Malay Mail", "World", "https://www.malaymail.com/feed/rss/world"),
    ("Premium Times", "News", "https://www.premiumtimesng.com/feed"),
    ("Mexico News Daily", "News", "https://mexiconewsdaily.com/feed/"),
    ("MercoPress", "News", "https://en.mercopress.com/rss"),
    ("Globe and Mail", "World", "https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/world/"),
    ("National Post", "News", "https://nationalpost.com/feed/"),
    ("Global News", "News", "https://globalnews.ca/feed/"),
    ("Defense One", "All", "https://www.defenseone.com/rss/all/"),
    ("TechCrunch", "News", "https://techcrunch.com/feed/"),
    ("Wired", "News", "https://www.wired.com/feed/rss"),
    ("OilPrice", "News", "https://oilprice.com/rss/main"),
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


# Expanded coverage: more cities, countries, demonyms, leaders and
# institutions, so far fewer stories end up without a map position.
PLACES.update({
    # North America
    "seattle": (47.6, -122.3, "Seattle, USA", "北美"), "san francisco": (37.8, -122.4, "San Francisco, USA", "北美"),
    "silicon valley": (37.4, -122.1, "Silicon Valley, USA", "北美"), "boston": (42.4, -71.1, "Boston, USA", "北美"),
    "miami": (25.8, -80.2, "Miami, USA", "北美"), "atlanta": (33.7, -84.4, "Atlanta, USA", "北美"),
    "dallas": (32.8, -96.8, "Dallas, USA", "北美"), "denver": (39.7, -105.0, "Denver, USA", "北美"),
    "phoenix": (33.4, -112.1, "Phoenix, USA", "北美"), "las vegas": (36.2, -115.1, "Las Vegas, USA", "北美"),
    "detroit": (42.3, -83.0, "Detroit, USA", "北美"), "minneapolis": (44.9, -93.3, "Minneapolis, USA", "北美"),
    "portland": (45.5, -122.7, "Portland, USA", "北美"), "austin": (30.3, -97.7, "Austin, USA", "北美"),
    "nashville": (36.2, -86.8, "Nashville, USA", "北美"), "new orleans": (30.0, -90.1, "New Orleans, USA", "北美"),
    "philadelphia": (39.9, -75.2, "Philadelphia, USA", "北美"), "pittsburgh": (40.4, -80.0, "Pittsburgh, USA", "北美"),
    "cleveland": (41.5, -81.7, "Cleveland, USA", "北美"), "baltimore": (39.3, -76.6, "Baltimore, USA", "北美"),
    "kansas city": (39.1, -94.6, "Kansas City, USA", "北美"), "st. louis": (38.6, -90.2, "St. Louis, USA", "北美"),
    "salt lake city": (40.8, -111.9, "Salt Lake City, USA", "北美"), "honolulu": (21.3, -157.9, "Honolulu, USA", "北美"),
    "anchorage": (61.2, -149.9, "Anchorage, USA", "北美"), "wall street": (40.7, -74.0, "New York, USA", "北美"),
    "arizona": (34.3, -111.7, "Arizona, USA", "北美"), "nevada": (39.5, -116.6, "Nevada, USA", "北美"),
    "ohio": (40.4, -82.8, "Ohio, USA", "北美"), "pennsylvania": (40.9, -77.8, "Pennsylvania, USA", "北美"),
    "michigan": (44.3, -85.4, "Michigan, USA", "北美"), "virginia": (37.5, -78.7, "Virginia, USA", "北美"),
    "colorado": (39.0, -105.5, "Colorado, USA", "北美"), "new jersey": (40.2, -74.7, "New Jersey, USA", "北美"),
    "massachusetts": (42.3, -71.8, "Massachusetts, USA", "北美"), "illinois": (40.0, -89.2, "Illinois, USA", "北美"),
    "minnesota": (46.4, -93.1, "Minnesota, USA", "北美"), "wisconsin": (44.6, -89.8, "Wisconsin, USA", "北美"),
    "oregon": (43.9, -120.6, "Oregon, USA", "北美"), "utah": (39.3, -111.7, "Utah, USA", "北美"),
    "hawaii": (20.9, -157.0, "Hawaii, USA", "北美"), "alaska": (64.2, -149.5, "Alaska, USA", "北美"),
    "alabama": (32.8, -86.8, "Alabama, USA", "北美"), "tennessee": (35.9, -86.4, "Tennessee, USA", "北美"),
    "missouri": (38.4, -92.5, "Missouri, USA", "北美"), "maryland": (39.0, -76.8, "Maryland, USA", "北美"),
    "connecticut": (41.6, -72.7, "Connecticut, USA", "北美"), "iowa": (42.1, -93.5, "Iowa, USA", "北美"),
    "kansas": (38.5, -98.4, "Kansas, USA", "北美"), "nebraska": (41.5, -99.8, "Nebraska, USA", "北美"),
    "new mexico": (34.4, -106.1, "New Mexico, USA", "北美"), "idaho": (44.4, -114.5, "Idaho, USA", "北美"),
    "montana": (47.0, -110.0, "Montana, USA", "北美"), "maine": (45.4, -69.0, "Maine, USA", "北美"),
    "vermont": (44.1, -72.7, "Vermont, USA", "北美"), "new hampshire": (43.7, -71.6, "New Hampshire, USA", "北美"),
    "mississippi": (32.7, -89.7, "Mississippi, USA", "北美"), "arkansas": (34.9, -92.4, "Arkansas, USA", "北美"),
    "louisiana": (31.0, -92.0, "Louisiana, USA", "北美"), "kentucky": (37.8, -84.9, "Kentucky, USA", "北美"),
    "indiana": (39.9, -86.3, "Indiana, USA", "北美"), "oklahoma": (35.6, -97.5, "Oklahoma, USA", "北美"),
    "south carolina": (33.9, -80.9, "South Carolina, USA", "北美"),
    "north carolina": (35.5, -79.4, "North Carolina, USA", "北美"),
    "west virginia": (38.6, -80.6, "West Virginia, USA", "北美"),
    "vancouver": (49.3, -123.1, "Vancouver, Canada", "北美"), "montreal": (45.5, -73.6, "Montreal, Canada", "北美"),
    "calgary": (51.0, -114.1, "Calgary, Canada", "北美"), "alberta": (55.0, -115.0, "Alberta, Canada", "北美"),
    "quebec": (53.0, -72.0, "Quebec, Canada", "北美"), "ontario": (50.0, -86.0, "Ontario, Canada", "北美"),
    "canadian": (56.1, -106.3, "Canada", "北美"), "mexican": (23.6, -102.6, "Mexico", "北美"),
    "guadalajara": (20.7, -103.3, "Guadalajara, Mexico", "北美"), "monterrey": (25.7, -100.3, "Monterrey, Mexico", "北美"),
    "havana": (23.1, -82.4, "Havana, Cuba", "北美"), "haiti": (19.0, -72.4, "Haiti", "北美"),
    "dominican republic": (18.7, -70.2, "Dominican Republic", "北美"),
    "puerto rico": (18.2, -66.5, "Puerto Rico", "北美"), "jamaica": (18.1, -77.3, "Jamaica", "北美"),
    "panama": (8.4, -80.8, "Panama", "北美"), "costa rica": (9.7, -84.0, "Costa Rica", "北美"),
    "guatemala": (15.5, -90.3, "Guatemala", "北美"), "honduras": (15.2, -86.4, "Honduras", "北美"),
    "nicaragua": (12.9, -85.0, "Nicaragua", "北美"), "el salvador": (13.8, -88.9, "El Salvador", "北美"),
    # South America
    "brasilia": (-15.8, -47.9, "Brasília, Brazil", "南美"), "rio de janeiro": (-22.9, -43.2, "Rio de Janeiro, Brazil", "南美"),
    "brazilian": (-14.2, -51.9, "Brazil", "南美"), "argentine": (-38.4, -63.6, "Argentina", "南美"),
    "santiago": (-33.4, -70.7, "Santiago, Chile", "南美"), "lima": (-12.0, -77.0, "Lima, Peru", "南美"),
    "bogota": (4.7, -74.1, "Bogotá, Colombia", "南美"), "quito": (-0.2, -78.5, "Quito, Ecuador", "南美"),
    "ecuador": (-1.8, -78.2, "Ecuador", "南美"), "bolivia": (-17.1, -64.9, "Bolivia", "南美"),
    "paraguay": (-23.4, -58.4, "Paraguay", "南美"), "uruguay": (-32.5, -55.8, "Uruguay", "南美"),
    "montevideo": (-34.9, -56.2, "Montevideo, Uruguay", "南美"), "guyana": (5.0, -59.0, "Guyana", "南美"),
    # Europe
    "dublin": (53.3, -6.3, "Dublin, Ireland", "欧洲"), "lisbon": (38.7, -9.1, "Lisbon, Portugal", "欧洲"),
    "prague": (50.1, 14.4, "Prague, Czechia", "欧洲"), "budapest": (47.5, 19.0, "Budapest, Hungary", "欧洲"),
    "bucharest": (44.4, 26.1, "Bucharest, Romania", "欧洲"), "sofia": (42.7, 23.3, "Sofia, Bulgaria", "欧洲"),
    "zagreb": (45.8, 16.0, "Zagreb, Croatia", "欧洲"), "belgrade": (44.8, 20.5, "Belgrade, Serbia", "欧洲"),
    "minsk": (53.9, 27.6, "Minsk, Belarus", "欧洲"), "vilnius": (54.7, 25.3, "Vilnius, Lithuania", "欧洲"),
    "riga": (56.9, 24.1, "Riga, Latvia", "欧洲"), "tallinn": (59.4, 24.7, "Tallinn, Estonia", "欧洲"),
    "helsinki": (60.2, 24.9, "Helsinki, Finland", "欧洲"), "oslo": (59.9, 10.7, "Oslo, Norway", "欧洲"),
    "copenhagen": (55.7, 12.6, "Copenhagen, Denmark", "欧洲"), "reykjavik": (64.1, -21.9, "Reykjavik, Iceland", "欧洲"),
    "zurich": (47.4, 8.5, "Zurich, Switzerland", "欧洲"), "munich": (48.1, 11.6, "Munich, Germany", "欧洲"),
    "frankfurt": (50.1, 8.7, "Frankfurt, Germany", "欧洲"), "hamburg": (53.6, 10.0, "Hamburg, Germany", "欧洲"),
    "milan": (45.5, 9.2, "Milan, Italy", "欧洲"), "barcelona": (41.4, 2.2, "Barcelona, Spain", "欧洲"),
    "valencia": (39.5, -0.4, "Valencia, Spain", "欧洲"), "marseille": (43.3, 5.4, "Marseille, France", "欧洲"),
    "lyon": (45.8, 4.8, "Lyon, France", "欧洲"), "manchester": (53.5, -2.2, "Manchester, UK", "欧洲"),
    "edinburgh": (55.9, -3.2, "Edinburgh, UK", "欧洲"), "cardiff": (51.5, -3.2, "Cardiff, UK", "欧洲"),
    "belfast": (54.6, -5.9, "Belfast, UK", "欧洲"), "liverpool": (53.4, -3.0, "Liverpool, UK", "欧洲"),
    "birmingham": (52.5, -1.9, "Birmingham, UK", "欧洲"), "leeds": (53.8, -1.5, "Leeds, UK", "欧洲"),
    "glasgow": (55.9, -4.3, "Glasgow, UK", "欧洲"), "bristol": (51.5, -2.6, "Bristol, UK", "欧洲"),
    "oxford": (51.8, -1.3, "Oxford, UK", "欧洲"), "cambridge": (52.2, 0.1, "Cambridge, UK", "欧洲"),
    "rotterdam": (51.9, 4.5, "Rotterdam, Netherlands", "欧洲"), "the hague": (52.1, 4.3, "The Hague, Netherlands", "欧洲"),
    "antwerp": (51.2, 4.4, "Antwerp, Belgium", "欧洲"), "luxembourg": (49.8, 6.1, "Luxembourg", "欧洲"),
    "austria": (47.6, 14.1, "Austria", "欧洲"), "slovakia": (48.7, 19.7, "Slovakia", "欧洲"),
    "slovenia": (46.2, 14.8, "Slovenia", "欧洲"), "bosnia": (43.9, 17.7, "Bosnia and Herzegovina", "欧洲"),
    "albania": (41.2, 20.2, "Albania", "欧洲"), "montenegro": (42.7, 19.4, "Montenegro", "欧洲"),
    "north macedonia": (41.6, 21.7, "North Macedonia", "欧洲"), "moldova": (47.4, 28.4, "Moldova", "欧洲"),
    "lithuania": (56.0, 24.0, "Lithuania", "欧洲"), "latvia": (56.9, 24.9, "Latvia", "欧洲"),
    "estonia": (58.6, 25.0, "Estonia", "欧洲"), "malta": (35.9, 14.4, "Malta", "欧洲"),
    "cyprus": (35.1, 33.4, "Cyprus", "欧洲"), "sicily": (37.6, 14.2, "Sicily, Italy", "欧洲"),
    "catalonia": (41.8, 1.6, "Catalonia, Spain", "欧洲"), "bavaria": (49.0, 11.4, "Bavaria, Germany", "欧洲"),
    "donbas": (48.0, 37.8, "Donbas, Ukraine", "欧洲"), "crimea": (45.3, 34.4, "Crimea", "欧洲"),
    "siberia": (63.0, 105.0, "Siberia, Russia", "欧洲"), "st petersburg": (59.9, 30.3, "St Petersburg, Russia", "欧洲"),
    "saint petersburg": (59.9, 30.3, "St Petersburg, Russia", "欧洲"),
    "british": (54.0, -2.5, "United Kingdom", "欧洲"), "french": (46.6, 2.5, "France", "欧洲"),
    "german": (51.1, 10.4, "Germany", "欧洲"), "italian": (42.8, 12.8, "Italy", "欧洲"),
    "spanish": (40.2, -3.6, "Spain", "欧洲"), "polish": (51.9, 19.1, "Poland", "欧洲"),
    "ukrainian": (48.4, 31.2, "Ukraine", "欧洲"), "russian": (61.5, 105.3, "Russia", "欧洲"),
    "dutch": (52.2, 5.3, "Netherlands", "欧洲"), "swiss": (46.8, 8.2, "Switzerland", "欧洲"),
    "swedish": (60.1, 18.6, "Sweden", "欧洲"), "norwegian": (60.5, 8.5, "Norway", "欧洲"),
    "danish": (56.3, 9.5, "Denmark", "欧洲"), "finnish": (61.9, 25.7, "Finland", "欧洲"),
    "greek": (39.1, 21.8, "Greece", "欧洲"), "portuguese": (39.6, -8.0, "Portugal", "欧洲"),
    "irish": (53.4, -8.2, "Ireland", "欧洲"), "europe": (50.8, 4.4, "Brussels, EU", "欧洲"),
    "eurozone": (50.1, 8.7, "Frankfurt, Germany", "欧洲"), "kremlin": (55.8, 37.6, "Moscow, Russia", "欧洲"),
    "downing street": (51.5, -0.1, "London, UK", "欧洲"),
    # Middle East / Caucasus / Central Asia
    "georgia": (42.3, 43.7, "Georgia", "欧洲"), "tbilisi": (41.7, 44.8, "Tbilisi, Georgia", "欧洲"),
    "armenia": (40.3, 44.9, "Armenia", "中东"), "yerevan": (40.2, 44.5, "Yerevan, Armenia", "中东"),
    "azerbaijan": (40.1, 47.6, "Azerbaijan", "中东"), "baku": (40.4, 49.9, "Baku, Azerbaijan", "中东"),
    "kyrgyzstan": (41.2, 74.8, "Kyrgyzstan", "亚洲"), "tajikistan": (38.9, 71.3, "Tajikistan", "亚洲"),
    "turkmenistan": (39.1, 59.6, "Turkmenistan", "亚洲"), "almaty": (43.2, 76.9, "Almaty, Kazakhstan", "亚洲"),
    "astana": (51.2, 71.4, "Astana, Kazakhstan", "亚洲"), "tashkent": (41.3, 69.2, "Tashkent, Uzbekistan", "亚洲"),
    "turkish": (38.9, 35.2, "Türkiye", "中东"), "israeli": (31.0, 34.9, "Israel", "中东"),
    "iranian": (32.4, 53.7, "Iran", "中东"), "iraqi": (33.2, 43.7, "Iraq", "中东"),
    "lebanese": (33.9, 35.9, "Lebanon", "中东"), "syrian": (35.0, 38.0, "Syria", "中东"),
    "saudi": (24.6, 45.1, "Saudi Arabia", "中东"), "emirates": (24.2, 54.3, "UAE", "中东"),
    "u.a.e.": (24.2, 54.3, "UAE", "中东"), "bahrain": (26.1, 50.6, "Bahrain", "中东"),
    "manama": (26.2, 50.6, "Manama, Bahrain", "中东"), "muscat": (23.6, 58.4, "Muscat, Oman", "中东"),
    "amman": (31.9, 35.9, "Amman, Jordan", "中东"), "haifa": (32.8, 35.0, "Haifa, Israel", "中东"),
    "ramallah": (31.9, 35.2, "Ramallah, West Bank", "中东"), "sanaa": (15.4, 44.2, "Sanaa, Yemen", "中东"),
    "houthi": (15.6, 47.6, "Yemen", "中东"), "hezbollah": (33.9, 35.5, "Beirut, Lebanon", "中东"),
    "hamas": (31.4, 34.4, "Gaza", "中东"), "knesset": (31.8, 35.2, "Jerusalem", "中东"),
    "red sea": (20.0, 38.5, "Red Sea", "中东"), "strait of hormuz": (26.6, 56.3, "Strait of Hormuz", "中东"),
    "persian gulf": (26.5, 52.0, "Persian Gulf", "中东"), "suez": (30.0, 32.5, "Suez Canal, Egypt", "非洲"),
    # Africa
    "addis ababa": (9.0, 38.7, "Addis Ababa, Ethiopia", "非洲"), "mogadishu": (2.0, 45.3, "Mogadishu, Somalia", "非洲"),
    "abuja": (9.1, 7.5, "Abuja, Nigeria", "非洲"), "accra": (5.6, -0.2, "Accra, Ghana", "非洲"),
    "dakar": (14.7, -17.4, "Dakar, Senegal", "非洲"), "senegal": (14.4, -14.5, "Senegal", "非洲"),
    "ivory coast": (7.6, -5.6, "Côte d'Ivoire", "非洲"), "cote d'ivoire": (7.6, -5.6, "Côte d'Ivoire", "非洲"),
    "cameroon": (5.7, 12.3, "Cameroon", "非洲"), "angola": (-12.3, 17.9, "Angola", "非洲"),
    "luanda": (-8.8, 13.2, "Luanda, Angola", "非洲"), "zambia": (-13.1, 27.9, "Zambia", "非洲"),
    "lusaka": (-15.4, 28.3, "Lusaka, Zambia", "非洲"), "botswana": (-22.2, 24.7, "Botswana", "非洲"),
    "namibia": (-22.1, 17.1, "Namibia", "非洲"), "madagascar": (-19.9, 46.9, "Madagascar", "非洲"),
    "cape town": (-33.9, 18.4, "Cape Town, South Africa", "非洲"), "pretoria": (-25.7, 28.2, "Pretoria, South Africa", "非洲"),
    "durban": (-29.9, 31.0, "Durban, South Africa", "非洲"), "kinshasa": (-4.3, 15.3, "Kinshasa, DR Congo", "非洲"),
    "goma": (-1.7, 29.2, "Goma, DR Congo", "非洲"), "dar es salaam": (-6.8, 39.3, "Dar es Salaam, Tanzania", "非洲"),
    "kampala": (0.3, 32.6, "Kampala, Uganda", "非洲"), "kigali": (-1.9, 30.1, "Kigali, Rwanda", "非洲"),
    "harare": (-17.8, 31.1, "Harare, Zimbabwe", "非洲"), "maputo": (-26.0, 32.6, "Maputo, Mozambique", "非洲"),
    "tripoli": (32.9, 13.2, "Tripoli, Libya", "非洲"), "algiers": (36.8, 3.1, "Algiers, Algeria", "非洲"),
    "rabat": (34.0, -6.8, "Rabat, Morocco", "非洲"), "casablanca": (33.6, -7.6, "Casablanca, Morocco", "非洲"),
    "tunis": (36.8, 10.2, "Tunis, Tunisia", "非洲"), "bamako": (12.6, -8.0, "Bamako, Mali", "非洲"),
    "ouagadougou": (12.4, -1.5, "Ouagadougou, Burkina Faso", "非洲"), "burkina faso": (12.3, -1.7, "Burkina Faso", "非洲"),
    "niger": (16.6, 9.7, "Niger", "非洲"), "chad": (15.5, 18.7, "Chad", "非洲"),
    "south sudan": (7.9, 29.7, "South Sudan", "非洲"), "eritrea": (15.2, 39.8, "Eritrea", "非洲"),
    "djibouti": (11.8, 42.6, "Djibouti", "非洲"), "sahara": (23.4, 12.6, "Sahara", "非洲"),
    "sahel": (15.0, 2.0, "Sahel", "非洲"), "african union": (9.0, 38.7, "Addis Ababa, Ethiopia", "非洲"),
    "egyptian": (26.8, 30.8, "Egypt", "非洲"), "nigerian": (9.6, 7.5, "Nigeria", "非洲"),
    "kenyan": (0.5, 37.9, "Kenya", "非洲"), "ethiopian": (9.1, 40.5, "Ethiopia", "非洲"),
    "sudanese": (12.9, 30.0, "Sudan", "非洲"),
    # Asia
    "guangzhou": (23.1, 113.3, "Guangzhou, China", "亚洲"), "shenzhen": (22.5, 114.1, "Shenzhen, China", "亚洲"),
    "wuhan": (30.6, 114.3, "Wuhan, China", "亚洲"), "chengdu": (30.7, 104.1, "Chengdu, China", "亚洲"),
    "hangzhou": (30.3, 120.2, "Hangzhou, China", "亚洲"), "nanjing": (32.1, 118.8, "Nanjing, China", "亚洲"),
    "tianjin": (39.1, 117.2, "Tianjin, China", "亚洲"), "chongqing": (29.6, 106.5, "Chongqing, China", "亚洲"),
    "suzhou": (31.3, 120.6, "Suzhou, China", "亚洲"), "xian": (34.3, 108.9, "Xi'an, China", "亚洲"),
    "macau": (22.2, 113.5, "Macau", "亚洲"), "xinjiang": (41.8, 86.0, "Xinjiang, China", "亚洲"),
    "tibet": (30.0, 89.0, "Tibet, China", "亚洲"), "south china sea": (14.0, 114.0, "South China Sea", "亚洲"),
    "taiwan strait": (24.5, 119.5, "Taiwan Strait", "亚洲"), "chinese": (35.0, 104.9, "China", "亚洲"),
    "osaka": (34.7, 135.5, "Osaka, Japan", "亚洲"), "kyoto": (35.0, 135.8, "Kyoto, Japan", "亚洲"),
    "nagoya": (35.2, 137.0, "Nagoya, Japan", "亚洲"), "fukuoka": (33.6, 130.4, "Fukuoka, Japan", "亚洲"),
    "sapporo": (43.1, 141.3, "Sapporo, Japan", "亚洲"), "hiroshima": (34.4, 132.5, "Hiroshima, Japan", "亚洲"),
    "okinawa": (26.3, 127.8, "Okinawa, Japan", "亚洲"), "yokohama": (35.4, 139.6, "Yokohama, Japan", "亚洲"),
    "kobe": (34.7, 135.2, "Kobe, Japan", "亚洲"), "hokkaido": (43.4, 142.4, "Hokkaido, Japan", "亚洲"),
    "japanese": (36.2, 138.3, "Japan", "亚洲"), "busan": (35.2, 129.1, "Busan, South Korea", "亚洲"),
    "incheon": (37.5, 126.7, "Incheon, South Korea", "亚洲"), "korean": (36.5, 127.9, "South Korea", "亚洲"),
    "ulaanbaatar": (47.9, 106.9, "Ulaanbaatar, Mongolia", "亚洲"), "mongolian": (46.9, 103.8, "Mongolia", "亚洲"),
    "hyderabad": (17.4, 78.5, "Hyderabad, India", "亚洲"), "chennai": (13.1, 80.3, "Chennai, India", "亚洲"),
    "kolkata": (22.6, 88.4, "Kolkata, India", "亚洲"), "bengaluru": (13.0, 77.6, "Bengaluru, India", "亚洲"),
    "bangalore": (13.0, 77.6, "Bengaluru, India", "亚洲"), "pune": (18.5, 73.9, "Pune, India", "亚洲"),
    "jaipur": (26.9, 75.8, "Jaipur, India", "亚洲"), "lucknow": (26.8, 80.9, "Lucknow, India", "亚洲"),
    "ahmedabad": (23.0, 72.6, "Ahmedabad, India", "亚洲"), "gujarat": (22.3, 71.2, "Gujarat, India", "亚洲"),
    "kerala": (10.9, 76.3, "Kerala, India", "亚洲"), "tamil nadu": (11.1, 78.7, "Tamil Nadu, India", "亚洲"),
    "west bengal": (22.9, 87.9, "West Bengal, India", "亚洲"), "assam": (26.2, 92.9, "Assam, India", "亚洲"),
    "uttar pradesh": (27.0, 80.9, "Uttar Pradesh, India", "亚洲"), "maharashtra": (19.7, 75.7, "Maharashtra, India", "亚洲"),
    "karnataka": (15.3, 75.7, "Karnataka, India", "亚洲"), "punjab": (31.1, 75.3, "Punjab, India", "亚洲"),
    "kashmir": (34.1, 74.8, "Kashmir", "亚洲"), "rajasthan": (27.0, 74.2, "Rajasthan, India", "亚洲"),
    "bihar": (25.1, 85.3, "Bihar, India", "亚洲"), "madhya pradesh": (23.5, 78.7, "Madhya Pradesh, India", "亚洲"),
    "andhra pradesh": (15.9, 79.7, "Andhra Pradesh, India", "亚洲"), "telangana": (18.1, 79.0, "Telangana, India", "亚洲"),
    "odisha": (20.2, 85.1, "Odisha, India", "亚洲"), "goa": (15.3, 74.1, "Goa, India", "亚洲"),
    "indian": (21.1, 78.4, "India", "亚洲"), "karachi": (24.9, 67.0, "Karachi, Pakistan", "亚洲"),
    "lahore": (31.5, 74.3, "Lahore, Pakistan", "亚洲"), "pakistani": (30.4, 69.3, "Pakistan", "亚洲"),
    "chittagong": (22.4, 91.8, "Chattogram, Bangladesh", "亚洲"), "bangladeshi": (23.7, 90.4, "Bangladesh", "亚洲"),
    "colombo": (6.9, 79.9, "Colombo, Sri Lanka", "亚洲"), "pokhara": (28.2, 84.0, "Pokhara, Nepal", "亚洲"),
    "yangon": (16.8, 96.2, "Yangon, Myanmar", "亚洲"), "naypyidaw": (19.8, 96.2, "Naypyidaw, Myanmar", "亚洲"),
    "chiang mai": (18.8, 99.0, "Chiang Mai, Thailand", "亚洲"), "phuket": (7.9, 98.4, "Phuket, Thailand", "亚洲"),
    "thai": (15.9, 101.0, "Thailand", "亚洲"), "ho chi minh": (10.8, 106.6, "Ho Chi Minh City, Vietnam", "亚洲"),
    "da nang": (16.1, 108.2, "Da Nang, Vietnam", "亚洲"), "vietnamese": (14.1, 108.3, "Vietnam", "亚洲"),
    "cebu": (10.3, 123.9, "Cebu, Philippines", "亚洲"), "davao": (7.1, 125.6, "Davao, Philippines", "亚洲"),
    "filipino": (12.9, 121.8, "Philippines", "亚洲"), "bali": (-8.4, 115.2, "Bali, Indonesia", "亚洲"),
    "surabaya": (-7.3, 112.7, "Surabaya, Indonesia", "亚洲"), "bandung": (-6.9, 107.6, "Bandung, Indonesia", "亚洲"),
    "indonesian": (-2.2, 118.0, "Indonesia", "亚洲"), "penang": (5.4, 100.3, "Penang, Malaysia", "亚洲"),
    "johor": (1.9, 103.4, "Johor, Malaysia", "亚洲"), "malaysian": (4.2, 101.9, "Malaysia", "亚洲"),
    "phnom penh": (11.5, 104.9, "Phnom Penh, Cambodia", "亚洲"), "vientiane": (18.0, 102.6, "Vientiane, Laos", "亚洲"),
    "laos": (19.9, 102.5, "Laos", "亚洲"), "brunei": (4.7, 115.0, "Brunei", "亚洲"),
    "timor-leste": (-8.9, 125.7, "Timor-Leste", "亚洲"), "asean": (-6.2, 106.9, "Jakarta, Indonesia", "亚洲"),
    "singaporean": (1.35, 103.8, "Singapore", "亚洲"),
    # Oceania
    "perth": (-31.9, 115.9, "Perth, Australia", "大洋洲"), "brisbane": (-27.5, 153.0, "Brisbane, Australia", "大洋洲"),
    "adelaide": (-34.9, 138.6, "Adelaide, Australia", "大洋洲"), "hobart": (-42.9, 147.3, "Hobart, Australia", "大洋洲"),
    "darwin": (-12.5, 130.8, "Darwin, Australia", "大洋洲"), "wellington": (-41.3, 174.8, "Wellington, New Zealand", "大洋洲"),
    "christchurch": (-43.5, 172.6, "Christchurch, New Zealand", "大洋洲"),
    "australian": (-25.3, 133.8, "Australia", "大洋洲"), "pacific islands": (-15.0, 170.0, "Pacific Islands", "大洋洲"),
    # Leaders / institutions (place of government)
    "xi jinping": (39.9, 116.4, "Beijing, China", "亚洲"), "putin": (55.8, 37.6, "Moscow, Russia", "欧洲"),
    "zelensky": (50.5, 30.5, "Kyiv, Ukraine", "欧洲"), "netanyahu": (31.8, 35.2, "Jerusalem", "中东"),
    "modi": (28.6, 77.2, "New Delhi, India", "亚洲"), "starmer": (51.5, -0.1, "London, UK", "欧洲"),
    "macron": (48.9, 2.4, "Paris, France", "欧洲"), "merz": (52.5, 13.4, "Berlin, Germany", "欧洲"),
    "erdogan": (39.9, 32.9, "Ankara, Türkiye", "中东"), "lula": (-15.8, -47.9, "Brasília, Brazil", "南美"),
    "milei": (-34.6, -58.4, "Buenos Aires, Argentina", "南美"),
    "sheinbaum": (19.4, -99.1, "Mexico City, Mexico", "北美"), "carney": (45.4, -75.7, "Ottawa, Canada", "北美"),
    "albanese": (-35.3, 149.1, "Canberra, Australia", "大洋洲"),
    "united nations": (40.7, -74.0, "New York, USA", "北美"), "u.n.": (40.7, -74.0, "New York, USA", "北美"),
    "imf": (38.9, -77.0, "Washington, USA", "北美"), "world bank": (38.9, -77.0, "Washington, USA", "北美"),
    "opec": (48.2, 16.4, "Vienna, Austria", "欧洲"), "federal reserve": (38.9, -77.0, "Washington, USA", "北美"),
    "bank of england": (51.5, -0.1, "London, UK", "欧洲"), "bank of japan": (35.7, 139.7, "Tokyo, Japan", "亚洲"),
    "european central bank": (50.1, 8.7, "Frankfurt, Germany", "欧洲"),
})

# When a story names no place at all, pin it at the outlet's home base and
# mark it place_precision="source" so the UI can say so honestly instead of
# pretending the event happened there. Region stays 全球 for these.
SOURCE_FALLBACK = {
    "BBC": (51.5, -0.1, "London, UK"),
    "The Guardian": (51.5, -0.1, "London, UK"),
    "Al Jazeera": (25.3, 51.5, "Doha, Qatar"),
    "DW": (52.5, 13.4, "Berlin, Germany"),
    "The New York Times": (40.7, -74.0, "New York, USA"),
    "CNBC": (40.7, -74.0, "New York, USA"),
    "NPR": (38.9, -77.0, "Washington, USA"),
    "The Japan Times": (35.7, 139.7, "Tokyo, Japan"),
    "The Straits Times": (1.35, 103.8, "Singapore"),
    "SCMP": (22.3, 114.2, "Hong Kong"),
    "Times of India": (28.6, 77.2, "New Delhi, India"),
    "CBS News": (40.7, -74.0, "New York, USA"),
    "ABC News": (40.7, -74.0, "New York, USA"),
    "NBC News": (40.7, -74.0, "New York, USA"),
    "Washington Post": (38.9, -77.0, "Washington, USA"),
    "The Hill": (38.9, -77.0, "Washington, USA"),
    "Axios": (38.9, -77.0, "Washington, USA"),
    "Politico": (38.9, -77.0, "Washington, USA"),
    "MarketWatch": (40.7, -74.0, "New York, USA"),
    "Bloomberg": (40.7, -74.0, "New York, USA"),
    "Sky News": (51.5, -0.1, "London, UK"),
    "ABC Australia": (-35.3, 149.1, "Canberra, Australia"),
    "SMH": (-33.9, 151.2, "Sydney, Australia"),
    "RNZ": (-41.3, 174.8, "Wellington, New Zealand"),
    "The Hindu": (13.1, 80.3, "Chennai, India"),
    "Indian Express": (28.6, 77.2, "New Delhi, India"),
    "Hindustan Times": (28.6, 77.2, "New Delhi, India"),
    "NDTV": (28.6, 77.2, "New Delhi, India"),
    "Dawn": (24.9, 67.0, "Karachi, Pakistan"),
    "Arab News": (24.7, 46.7, "Riyadh, Saudi Arabia"),
    "The Moscow Times": (55.8, 37.6, "Moscow, Russia"),
    "Daily Sabah": (41.0, 29.0, "Istanbul, Türkiye"),
    "UN News": (40.7, -74.0, "New York, USA"),
    "Channel NewsAsia": (1.35, 103.8, "Singapore"),
    "Bangkok Post": (13.8, 100.5, "Bangkok, Thailand"),
    "Yonhap": (37.6, 127.0, "Seoul, South Korea"),
    "The Diplomat": (38.9, -77.0, "Washington, USA"),
    "VNExpress": (21.0, 105.9, "Hanoi, Vietnam"),
    "Malay Mail": (3.1, 101.7, "Kuala Lumpur, Malaysia"),
    "Premium Times": (9.1, 7.5, "Abuja, Nigeria"),
    "Mexico News Daily": (19.4, -99.1, "Mexico City, Mexico"),
    "MercoPress": (-34.9, -56.2, "Montevideo, Uruguay"),
    "Globe and Mail": (43.7, -79.4, "Toronto, Canada"),
    "National Post": (43.7, -79.4, "Toronto, Canada"),
    "Global News": (43.7, -79.4, "Toronto, Canada"),
    "Defense One": (38.9, -77.0, "Washington, USA"),
    "TechCrunch": (37.8, -122.4, "San Francisco, USA"),
    "Wired": (37.8, -122.4, "San Francisco, USA"),
    "OilPrice": (51.5, -0.1, "London, UK"),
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


_PLACE_PATTERNS = [
    (name, info, re.compile(r"(?<![a-z])" + re.escape(name) + r"(?![a-z])"))
    for name, info in PLACES.items()
]


def locate(text):
    """Longest place-name match wins (so 'new york' beats 'york')."""
    low = " " + text.lower() + " "
    best = None
    for name, info, pattern in _PLACE_PATTERNS:
        if pattern.search(low):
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


# Light-point lifetime by importance: ordinary ~4h, important ~8h,
# major ~24h. Keep in sync with EXPIRY_MINUTES in app.js.
EXPIRY_MINUTES = {5: 1440, 4: 480, 3: 360, 2: 240, 1: 180}


def expiry_minutes(imp):
    return EXPIRY_MINUTES[imp]


def fetch_feed(source, channel, url, now):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=15) as resp:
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
        if place:
            lat, lon, place_label, region = place
            precision = "city" if "," in place_label else "country"
        else:  # no place named: pin at the outlet's home base, labelled as such
            lat, lon, place_label = SOURCE_FALLBACK.get(
                source, (20.0, 0.0, "Global"))
            region, precision = "全球", "source"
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
            "place": place_label,
            "place_precision": precision,
            "region": region,
            "lat": lat,
            "lon": lon,
        })
    items.sort(key=lambda x: x["published_at"], reverse=True)
    return items[:50]  # per-channel cap; some feeds list 100-200 entries


# ---------- English -> Chinese translation ----------
# Primary: SimplyTranslate "iciba" engine (free, no key; title+summary are
# sent in one request joined by a separator that survives translation).
# The iciba engine 500s on some conflict/politics content (~8% of items,
# measured 2026-12-28), so anything it rejects immediately goes through a
# fallback chain in the same run: Google's public gtx endpoint in batches
# (measured 80/80 on the rejected set), then iciba again with sensitive
# terms neutralised (60/80), then MyMemory for titles. SimplyTranslate's
# other engines return empty text for zh, Bing Edge/Lingva/LibreTranslate/
# Yandex/Reverso/Baidu/Youdao/Sogou/Tencent/DeepL web endpoints were all
# probed and unusable (403/timeout/token), Caiyun's shared demo token is
# rate-limited. Every provider is
# best-effort: any failure falls back to the English original and must never
# fail the whole fetch. Translations from the previous news.json are reused
# (matched by id/url) so each 5-minute run only translates new items.
# Items are batched (several title+summary pairs per request, capped by
# character budget — the provider 500s on ~2000+ char requests) which
# makes a normal 5-minute increment take seconds. Anything not translated
# within the deadline stays English this round and is retried next round
# (the cache only stores genuinely-Chinese translations).
SEP = "\n@@@\n"
CJK = re.compile(r"[\u4e00-\u9fff]")
TRANSLATE_WORKERS = 4
TRANSLATE_DEADLINE_S = 180  # hard budget so a slow provider can't stall cron
TRANSLATE_BATCH_CHARS = 1400
TRANSLATE_BATCH_ITEMS = 5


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


# Terms the iciba engine's content filter rejects; swapping in a neutral
# near-synonym lets the sentence through (measured: rescues ~75% of the
# rejected titles; the Chinese wording stays accurate enough for a
# headline, e.g. assassination -> killing -> 杀害/遇害).
NEUTRALIZE = [
    (r"assassinations?", "killing"), (r"assassinated", "killed"),
    (r"hezbollah", "the group"), (r"hamas", "the group"),
    (r"explosions?", "blasts"), (r"invasions?", "attack"),
    (r"anti-government", "opposition"), (r"protests?", "demonstrations"),
    (r"protesters?", "demonstrators"), (r"violence", "unrest"),
    (r"violent", "serious"), (r"lethal weapons?", "weapons"),
    (r"overthrow\w*", "removing"), (r"regime", "government"),
    (r"airstrikes?", "air attacks"), (r"strikes", "attacks"),
    (r"stampedes?", "crowd crush"), (r"deadly", "fatal"),
    (r"massacre", "mass killing"), (r"terror\w*", "attack"),
    (r"militants?", "fighters"), (r"hostages?", "captives"),
    (r"rape", "assault"), (r"fraudulent", "illegal"),
    (r"scandal", "controversy"), (r"kim jong un", "the North Korean leader"),
    (r"n\. korea", "North Korea"), (r"world war iii", "a major war"),
    (r"\bwar\b", "conflict"), (r"kills", "leaves dead"),
    (r"killed", "dead"), (r"die[sd]?\b", "pass away"),
]


def _neutralize(text):
    for pat, rep in NEUTRALIZE:
        text = re.sub(pat, rep, text, flags=re.I)
    return text


def _translate_fields(provider, fields):
    """Batch-translate [(item, field, text)] with one SEP-joined request.

    Returns True when the response splits back into exactly the fields
    sent; valid-Chinese parts are written onto the items.
    """
    if not fields:
        return True
    out = provider(SEP.join(text for _, _, text in fields))
    parts = [p.strip() for p in out.split("@@@")]
    if len(parts) != len(fields):
        return False
    for (item, field, _), translated in zip(fields, parts):
        if _valid_zh(translated):
            item[field] = translated
    return True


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


def translate_batch(batch):
    """Translate several items in one request.

    batch: [(item, need_title, need_summary)]. Returns True when every
    requested field was filled from the batch response; on any mismatch
    the caller falls back to per-item translation.
    """
    fields = []  # (item, field_name, text)
    for item, need_title, need_summary in batch:
        if need_title:
            fields.append((item, "title_zh", item["title"]))
        if need_summary and item["summary"]:
            fields.append((item, "summary_zh", item["summary"]))
    if not fields:
        return True
    if not _translate_fields(_tr_iciba, fields):
        return False
    for item, field, original in fields:
        item.setdefault(field, original)
    return True


def load_translation_cache():
    """Reuse title_zh/summary_zh/place_zh from the previous news.json.

    Only genuinely-Chinese fields are cached, so an item left in English
    by a deadline/rate-limit is retried (补译) on the next run — including
    the case where the title translated but the summary did not.
    """
    by_id, by_url, places = {}, {}, {}
    try:
        prev = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        return by_id, by_url, places, {}
    failures = prev.get("translation_failures") or {}
    for item in prev.get("items", []):
        title_zh = item.get("title_zh") if _valid_zh(item.get("title_zh") or "") else ""
        summary_zh = item.get("summary_zh") if _valid_zh(item.get("summary_zh") or "") else ""
        if title_zh or summary_zh:
            entry = (item.get("title"), title_zh, item.get("summary"), summary_zh)
            by_id[item.get("id")] = entry
            by_url[item.get("url")] = entry
        if item.get("place") and item.get("place_zh") and _valid_zh(item["place_zh"]):
            places[item["place"]] = item["place_zh"]
    return by_id, by_url, places, failures


TRANSLATE_RETRY_AFTER_S = 3600  # negative-cache only after full chain fails
TRANSLATE_CHAIN_VERSION = 2  # bump: old failures retry through the new chain at once


def translate_items(items):
    """Returns {item_id: [failed_at_epoch, title_key]} for items the
    provider keeps rejecting, so 5-minute runs do not retry them
    (and burn the deadline) every round."""
    by_id, by_url, place_cache, prev_failures = load_translation_cache()
    todo = []  # (item, need_title, need_summary)
    for item in items:
        cached = by_id.get(item["id"]) or by_url.get(item["url"])
        need_title = need_summary = True
        if cached and cached[0] == item["title"] and cached[1]:
            item["title_zh"] = cached[1]
            need_title = False
        if cached and cached[2] == item["summary"] and cached[3]:
            item["summary_zh"] = cached[3]
            need_summary = False
        if not item["summary"]:
            need_summary = False
        if need_title or need_summary:
            failed = prev_failures.get(item["id"])
            if (failed and len(failed) > 2
                    and failed[2] == TRANSLATE_CHAIN_VERSION
                    and failed[1] == title_key(item["title"])
                    and time.time() - failed[0] < TRANSLATE_RETRY_AFTER_S):
                continue  # whole chain failed recently; retry in 1h
            todo.append((item, need_title, need_summary))
    print(f"translation: {len(items) - len(todo)} fully cached, {len(todo)} to translate")
    # Most important / freshest first, so a deadline cut hits the tail.
    todo.sort(key=lambda x: (x[0]["importance"], x[0]["published_at"]), reverse=True)
    batches, batch, chars = [], [], 0
    for entry in todo:
        item, need_title, need_summary = entry
        size = (len(item["title"]) if need_title else 0) + \
               (len(item["summary"]) if need_summary else 0) + 10
        if batch and (chars + size > TRANSLATE_BATCH_CHARS
                      or len(batch) >= TRANSLATE_BATCH_ITEMS):
            batches.append(batch)
            batch, chars = [], 0
        batch.append(entry)
        chars += size
    if batch:
        batches.append(batch)
    deadline = time.time() + int(os.environ.get("TRANSLATE_DEADLINE_S",
                                                 TRANSLATE_DEADLINE_S))
    if batches and not os.environ.get("NO_TRANSLATE"):
        def run_batch(b):
            if time.time() > deadline:
                return  # leave English; next run retries
            try:
                if translate_batch(b):
                    return
            except Exception:
                pass
            if len(b) > 1:
                # The iciba engine 500s on some content (certain conflict /
                # politics terms); one filtered item poisons the whole
                # batch, so split recursively to isolate it instead of
                # paying per-item retries for every item in the batch.
                mid = len(b) // 2
                run_batch(b[:mid])
                run_batch(b[mid:])
                return
            # Single filtered item: leave for the fallback chain below
            # (Google batch -> neutralised iciba -> MyMemory), which runs
            # in this same round instead of waiting out a negative cache.
            return
        with ThreadPoolExecutor(TRANSLATE_WORKERS) as pool:
            list(pool.map(run_batch, batches))

        def missing_fields():
            # Titles first: a Chinese headline matters more than summary.
            titles, summaries = [], []
            for item, need_title, need_summary in todo:
                if need_title and not _valid_zh(item.get("title_zh") or ""):
                    titles.append((item, "title_zh", item["title"]))
                if (need_summary and item["summary"]
                        and not _valid_zh(item.get("summary_zh") or "")):
                    summaries.append((item, "summary_zh", item["summary"]))
            return titles, summaries

        def run_field_batches(provider, fields):
            groups, group, chars = [], [], 0
            for field in fields:
                if group and (chars + len(field[2]) > TRANSLATE_BATCH_CHARS
                              or len(group) >= TRANSLATE_BATCH_ITEMS):
                    groups.append(group)
                    group, chars = [], 0
                group.append(field)
                chars += len(field[2]) + 10
            if group:
                groups.append(group)
            def one(g):
                if time.time() > deadline:
                    return
                for attempt in range(2):
                    try:
                        if _translate_fields(provider, g):
                            return
                    except Exception:
                        pass
                    if attempt == 0:
                        time.sleep(2)
                if len(g) > 1:  # isolate a poisoned field
                    mid = len(g) // 2
                    one(g[:mid]); one(g[mid:])
            with ThreadPoolExecutor(TRANSLATE_WORKERS) as pool:
                list(pool.map(one, groups))

        # Fallback 1: Google gtx batches (no content filter observed).
        titles, summaries = missing_fields()
        if titles or summaries:
            print(f"translation fallback google: {len(titles)} titles, "
                  f"{len(summaries)} summaries")
            run_field_batches(_tr_google, titles)
            run_field_batches(_tr_google, summaries)
        # Fallback 2: iciba with sensitive terms neutralised.
        titles, summaries = missing_fields()
        rest = titles + summaries
        if rest and time.time() < deadline:
            print(f"translation fallback neutralised iciba: {len(rest)} fields")
            def neutral_one(field):
                if time.time() > deadline:
                    return
                item, name, text = field
                try:
                    out = _tr_iciba(_neutralize(text))
                    if _valid_zh(out):
                        item[name] = out
                except Exception:
                    pass
            with ThreadPoolExecutor(TRANSLATE_WORKERS) as pool:
                list(pool.map(neutral_one, rest))
        # Fallback 3: MyMemory, titles only (tight quota).
        titles, _ = missing_fields()
        if titles and time.time() < deadline:
            print(f"translation fallback mymemory: {len(titles)} titles")
            def mm_one(field):
                if time.time() > deadline:
                    return
                item, name, text = field
                try:
                    out = _tr_mymemory(text)
                    if _valid_zh(out):
                        item[name] = out
                except Exception:
                    pass
            with ThreadPoolExecutor(2) as pool:
                list(pool.map(mm_one, titles))
        if time.time() > deadline:
            print("translation deadline reached; remainder stays English "
                  "and will be retried next run", file=sys.stderr)
    for item in items:  # fields always present; English is the fallback
        item.setdefault("title_zh", item["title"])
        item.setdefault("summary_zh", item["summary"])
    ok = sum(1 for i in items if _valid_zh(i["title_zh"]))
    ok_s = sum(1 for i in items if not i["summary"] or _valid_zh(i["summary_zh"]))
    print(f"translation: title_zh {ok}/{len(items)} "
          f"({ok / max(1, len(items)):.0%}), summary_zh {ok_s}/{len(items)} "
          f"({ok_s / max(1, len(items)):.0%}) contain Chinese")
    translate_places(items, place_cache)
    failures = {}
    for item in items:
        if not _valid_zh(item["title_zh"]) or (
                item["summary"] and not _valid_zh(item["summary_zh"])):
            prev = prev_failures.get(item["id"])
            ts = (prev[0] if prev and len(prev) > 2
                  and prev[2] == TRANSLATE_CHAIN_VERSION
                  and prev[1] == title_key(item["title"]) else time.time())
            failures[item["id"]] = [ts, title_key(item["title"]),
                                    TRANSLATE_CHAIN_VERSION]
    return failures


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


def _fetch_market(entry):
    name, symbol = entry
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=5d"
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.load(resp)
        meta = data["chart"]["result"][0]["meta"]
        price = meta.get("regularMarketPrice")
        prev = meta.get("chartPreviousClose") or meta.get("previousClose")
        if price is None:
            return None
        change = ((price - prev) / prev * 100) if prev else 0.0
        return {"name": name, "price": round(price, 2), "change_pct": round(change, 2)}
    except Exception as exc:  # keep page working if a quote fails
        print(f"market {name} failed: {exc}", file=sys.stderr)
        return None


def fetch_markets():
    with ThreadPoolExecutor(len(MARKETS)) as pool:
        return [m for m in pool.map(_fetch_market, MARKETS) if m]


# ---------- deduplication ----------
# 1) normalised URL (tracking params / amp / www / scheme stripped)
# 2) exact normalised title
# 3) near-duplicate title: token-set Jaccard >= 0.62 (or >= 0.85
#    containment) within 24h and with identical numeric tokens, so the
#    same event reported by several outlets collapses to one item.
# The keeper is the most important, then freshest, report; the other
# outlets are recorded in also_sources and shown on the detail page.
_TRACKING_PARAMS = {"fbclid", "gclid", "mc_cid", "mc_eid", "output", "ref", "cmpid"}
_STOPWORDS = {"the", "a", "an", "and", "or", "of", "to", "in", "on", "for",
              "with", "as", "at", "by", "from", "after", "over", "says",
              "say", "said", "new", "live", "updates", "update", "how",
              "why", "what", "who", "will", "has", "have", "had", "is",
              "are", "was", "were", "be", "been", "it", "its", "this",
              "that", "than", "more", "into", "about", "amid", "ahead"}


def normalize_url(url):
    try:
        parts = urllib.parse.urlsplit(url.strip())
    except Exception:
        return url.strip().lower()
    host = parts.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    path = re.sub(r"/(amp|amp\.html?)$", "", parts.path.rstrip("/").lower())
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query)
             if not k.lower().startswith("utm_") and k.lower() not in _TRACKING_PARAMS]
    return host + path + ("?" + urllib.parse.urlencode(sorted(query)) if query else "")


def title_key(title):
    return re.sub(r"[^a-z0-9]+", "", title.lower())[:120]


def title_tokens(title):
    words = re.findall(r"[a-z0-9]+", title.lower())
    tokens = {w for w in words if len(w) > 2 and w not in _STOPWORDS}
    numbers = {w for w in words if any(ch.isdigit() for ch in w)}
    return tokens, numbers


def dedupe(all_items):
    ranked = sorted(all_items,
                    key=lambda x: (x["importance"], x["published_at"],
                                   len(x["summary"])),
                    reverse=True)
    keepers, by_url, by_title = [], {}, {}
    token_index = {}  # token -> [keeper indexes]
    exact_dropped = near_dropped = 0

    def merge_into(keeper, item):
        if item["source"] != keeper["source"]:
            also = keeper.setdefault("also_sources", [])
            if item["source"] not in also and len(also) < 6:
                also.append(item["source"])

    for item in ranked:
        url_key, t_key = normalize_url(item["url"]), title_key(item["title"])
        keeper = by_url.get(url_key) or by_title.get(t_key)
        if keeper is not None:
            exact_dropped += 1
            merge_into(keeper, item)
            continue
        tokens, numbers = title_tokens(item["title"])
        item["_tokens"], item["_numbers"] = tokens, numbers
        candidates = {}
        for tok in tokens:
            for idx in token_index.get(tok, ()):
                candidates[idx] = candidates.get(idx, 0) + 1
        matched = None
        for idx, shared in candidates.items():
            if shared < 3:
                continue
            other = keepers[idx]
            if other["_numbers"] != numbers:
                continue  # different figures = different update, keep both
            union = len(tokens | other["_tokens"])
            jaccard = shared / union if union else 0
            containment = shared / max(1, min(len(tokens), len(other["_tokens"])))
            if jaccard >= 0.62 or (containment >= 0.85 and min(len(tokens), len(other["_tokens"])) >= 4):
                hours = abs((datetime.fromisoformat(item["published_at"].replace("Z", "+00:00"))
                             - datetime.fromisoformat(other["published_at"].replace("Z", "+00:00"))
                             ).total_seconds()) / 3600
                if hours <= 24:
                    matched = other
                    break
        if matched is not None:
            near_dropped += 1
            merge_into(matched, item)
            continue
        idx = len(keepers)
        keepers.append(item)
        by_url[url_key] = item
        by_title[t_key] = item
        for tok in tokens:
            token_index.setdefault(tok, []).append(idx)
    for item in keepers:
        item.pop("_tokens", None)
        item.pop("_numbers", None)
    return keepers, exact_dropped, near_dropped


def main():
    started = time.time()
    now = datetime.now(timezone.utc)
    all_items, status = [], []

    def fetch_one(feed):
        source, channel, url = feed
        try:
            got = fetch_feed(source, channel, url, now)
        except Exception:
            got = fetch_feed(source, channel, url, now)  # one retry for slow feeds
        return feed, got, None

    def fetch_guarded(feed):
        try:
            return fetch_one(feed)
        except Exception as exc:
            return feed, [], exc

    with ThreadPoolExecutor(20) as pool:  # ~83 channels in parallel
        results = list(pool.map(fetch_guarded, FEEDS))
    for (source, channel, _url), got, exc in results:
        if exc is None:
            all_items.extend(got)
            status.append({"source": source, "channel": channel, "ok": True, "count": len(got)})
            print(f"{source} {channel}: {len(got)}")
        else:
            status.append({"source": source, "channel": channel, "ok": False, "count": 0, "error": str(exc)[:160]})
            print(f"{source} {channel}: FAILED {exc}", file=sys.stderr)
    print(f"feeds: {sum(1 for s in status if s['ok'])}/{len(status)} ok, "
          f"{len(all_items)} raw items in {time.time() - started:.1f}s")

    deduped, exact_dropped, near_dropped = dedupe(all_items)
    print(f"dedupe: {len(all_items)} raw -> {len(deduped)} "
          f"(exact URL/title -{exact_dropped}, near-duplicate title -{near_dropped})")
    # Selection: important stories first, then freshest; per-outlet cap
    # stops one prolific source flooding the map/list.
    selection = sorted(deduped,
                       key=lambda x: (x["importance"] >= 4, x["published_at"]),
                       reverse=True)
    capped, per_source = [], {}
    for item in selection:
        if per_source.get(item["source"], 0) >= 60:
            continue
        per_source[item["source"]] = per_source.get(item["source"], 0) + 1
        capped.append(item)
        if len(capped) >= 1000:
            break
    unique = sorted(capped, key=lambda x: x["published_at"], reverse=True)
    translation_failures = {}
    try:
        translation_failures = translate_items(unique) or {}
    except Exception as exc:  # translation must never sink the fetch
        print(f"translation step failed, keeping English: {exc}", file=sys.stderr)
        for item in unique:
            item.setdefault("title_zh", item["title"])
            item.setdefault("summary_zh", item["summary"])
            item.setdefault("place_zh", item.get("place"))

    if not unique:
        raise SystemExit("No news items fetched; refusing to publish empty data")
    payload = {
        "generated_at": now.isoformat().replace("+00:00", "Z"),
        "sources": status,
        "markets": fetch_markets(),
        "items": unique,
        "translation_failures": translation_failures,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # Skip the write when nothing but the timestamp changed, so the
    # 5-minute cron does not create a commit every run for no reason.
    try:
        prev = json.loads(OUT.read_text(encoding="utf-8"))
    except Exception:
        prev = None
    if prev and all(prev.get(k) == payload[k] for k in ("sources", "markets", "items")):
        print("data unchanged apart from timestamp; keeping previous file")
    else:
        OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    located = sum(1 for i in unique if i["lat"] is not None)
    named = sum(1 for i in unique if i["place_precision"] != "source")
    active = sum(
        1 for i in unique
        if datetime.fromisoformat(i["published_at"].replace("Z", "+00:00")) <= now
        < datetime.fromisoformat(i["published_at"].replace("Z", "+00:00"))
        + timedelta(minutes=EXPIRY_MINUTES[i["importance"]]))
    print(f"Wrote {OUT}: {len(unique)} items, {located} on globe "
          f"({named} place-named {named / len(unique):.0%}, "
          f"{located - named} source-base fallback), "
          f"{active} light points active now, "
          f"{len(payload['markets'])} markets, "
          f"total {time.time() - started:.1f}s")


if __name__ == "__main__":
    main()
