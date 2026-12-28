#!/usr/bin/env python3
"""Build assets/world-countries.json: simplified country polygons for the globe.

Source data: Natural Earth 50m country boundaries (public domain,
https://www.naturalearthdata.com/about/terms-of-use/) as packaged by the
world-atlas project (https://github.com/topojson/world-atlas). The TopoJSON
is decoded, each ring is simplified with Douglas-Peucker (~0.06 degrees,
finer for small countries), coordinates are rounded to 2 decimals and stored
as flat [lon, lat, lon, lat, ...] arrays so the page can load it locally
with no third-party CDN at runtime.

Usage: python3 scripts/build_world.py [path-or-url-to-countries-50m.json]
"""
import json
import math
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "world-countries.json"
DEFAULT_SRC = "https://unpkg.com/world-atlas@2/countries-50m.json"
TOL = 0.08        # simplification tolerance, degrees
TOL_SMALL = 0.012  # finer tolerance so small countries keep their shape


def load_source(arg):
    if arg.startswith("http"):
        req = urllib.request.Request(arg, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.load(resp)
    return json.loads(Path(arg).read_text(encoding="utf-8"))


def decode_arcs(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:  # delta-encoded quantized coordinates
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return arcs


def ring_points(arcs, indexes):
    pts = []
    for i in indexes:
        arc = arcs[i] if i >= 0 else list(reversed(arcs[~i]))
        pts.extend(arc[1:] if pts else arc)
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]  # closing point is implicit when filling
    return pts


def simplify(pts, tol):
    """Iterative Douglas-Peucker in lon/lat space."""
    if len(pts) <= 2:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy) or 1e-9
        best, best_i = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            dist = abs(dy * px - dx * py + bx * ay - by * ax) / length
            if dist > best:
                best, best_i = dist, i
        if best > tol:
            keep[best_i] = True
            stack.append((a, best_i))
            stack.append((best_i, b))
    return [p for p, k in zip(pts, keep) if k]


def main():
    topo = load_source(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC)
    arcs = decode_arcs(topo)
    countries, total_points = [], 0
    for geom in topo["objects"]["countries"]["geometries"]:
        polys = geom["arcs"] if geom["type"] == "MultiPolygon" else [geom["arcs"]]
        rings = []
        for poly in polys:
            for ring_idx in poly:
                pts = ring_points(arcs, ring_idx)
                if len(pts) < 3:
                    continue
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                small = (max(xs) - min(xs) < 2.5) and (max(ys) - min(ys) < 2.5)
                pts = simplify(pts, TOL_SMALL if small else TOL)
                if len(pts) < 3:
                    continue
                flat = []
                for lon, lat in pts:
                    flat += [round(lon, 2), round(lat, 2)]
                rings.append(flat)
                total_points += len(pts)
        if rings:
            countries.append({"n": geom["properties"]["name"], "r": rings})
    payload = {
        "source": "Natural Earth 50m country boundaries (public domain), "
                  "via world-atlas; simplified for web use",
        "countries": countries,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    OUT.write_text(text, encoding="utf-8")
    print(f"Wrote {OUT}: {len(countries)} countries, {total_points} points, "
          f"{len(text.encode())} bytes")


if __name__ == "__main__":
    main()
