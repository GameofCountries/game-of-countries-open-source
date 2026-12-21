"""World map geometry for the game's map view and the round-end neighbour map.

Natural Earth 1:50m Admin 0 countries (public domain), projected with Equal Earth
(Šavrič, Patterson and Jenny 2018) to a 1000-unit-wide plane, simplified with
Douglas-Peucker. Antarctica is dropped. The 1:50m set includes the very small
states (Singapore, Malta, Monaco, Vatican City and others) that 1:110m lacks.

Output, keyed by the game's ISO alpha-3 code (or Natural Earth's ADM0_A3 for
features outside the country list):
  d   SVG path in projected units, all rings (draw with fill-rule evenodd)
  bb  bounding box of the main territory: rings within MAIN_KM of the label point
  lp  projected label point
  n   display name (the game's name where the feature is a game country)
  lr  Natural Earth LABELRANK, used to thin labels by zoom level
  g   true when the feature is in the game's country list
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from .config import NATURAL_EARTH_URLS
from .download import cached_file
from .geo import distance_km
from .sources.natural_earth import NE_CODE_FIXES

WIDTH = 1000.0
TOLERANCE = 0.2  # projected units; 1 unit is about 40 km at the equator
MAIN_KM = 2000.0

# Map names for areas outside the country list: Natural Earth's NAME, with its abbreviations spelled out and a
# few long names shortened, so the labels on the profile's neighbour map stay readable and about as long as
# before. Natural Earth's de facto units keep their names.
NE_LABELS = {
    "Ashmore and Cartier Is.": "Ashmore and Cartier Islands",
    "Br. Indian Ocean Ter.": "British Indian Ocean Territory",
    "British Virgin Is.": "British Virgin Islands",
    "Cayman Is.": "Cayman Islands",
    "Cook Is.": "Cook Islands",
    "Faeroe Is.": "Faroe Islands",
    "Falkland Is.": "Falkland Islands",
    "Fr. Polynesia": "French Polynesia",
    "Fr. S. Antarctic Lands": "French Southern Lands",
    "Heard I. and McDonald Is.": "Heard and McDonald Islands",
    "Indian Ocean Ter.": "Indian Ocean Territories",
    "N. Cyprus": "Northern Cyprus",
    "N. Mariana Is.": "Northern Mariana Islands",
    "Pitcairn Is.": "Pitcairn Islands",
    "S. Geo. and the Is.": "South Georgia",
    "St. Pierre and Miquelon": "Saint Pierre and Miquelon",
    "Turks and Caicos Is.": "Turks and Caicos",
    "U.S. Virgin Is.": "US Virgin Islands",
    "W. Sahara": "Western Sahara",
    "Wallis and Futuna Is.": "Wallis and Futuna",
}
_A1, _A2, _A3, _A4 = 1.340264, -0.081106, 0.000893, 0.003796
_M = math.sqrt(3) / 2


def _equal_earth(lon: float, lat: float) -> tuple[float, float]:
    lam, phi = math.radians(lon), math.radians(lat)
    t = math.asin(_M * math.sin(phi))
    t2 = t * t
    t6 = t2 * t2 * t2
    x = 2 * math.sqrt(3) * lam * math.cos(t) / (3 * (_A1 + 3 * _A2 * t2 + t6 * (7 * _A3 + 9 * _A4 * t2)))
    y = t * (_A1 + _A2 * t2 + t6 * (_A3 + _A4 * t2))
    return x, y


_XMAX = _equal_earth(180, 0)[0]
_YMAX = _equal_earth(0, 90)[1]
SCALE = WIDTH / (2 * _XMAX)
HEIGHT = 2 * _YMAX * SCALE


def project(lon: float, lat: float) -> tuple[float, float]:
    """Longitude and latitude to map units: x from 0 (180°W) to WIDTH, y from 0 (north pole) down."""
    x, y = _equal_earth(lon, lat)
    return (x + _XMAX) * SCALE, (_YMAX - y) * SCALE


def simplify(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    """Douglas-Peucker, iterative."""
    if len(pts) < 4:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i0, i1 = stack.pop()
        ax, ay = pts[i0]
        bx, by = pts[i1]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        dmax, idx = 0.0, -1
        for i in range(i0 + 1, i1):
            px, py = pts[i]
            d = math.hypot(px - ax, py - ay) if norm == 0 else abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > dmax:
                dmax, idx = d, i
        if dmax > eps and idx > 0:
            keep[idx] = True
            stack.append((i0, idx))
            stack.append((idx, i1))
    return [p for p, k in zip(pts, keep, strict=True) if k]


def _fmt(v: float, nd: int) -> str:
    s = f"{v:.{nd}f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def _ring_path(pts: list[tuple[float, float]], nd: int) -> str:
    return "M" + "L".join(f"{_fmt(x, nd)} {_fmt(y, nd)}" for x, y in pts) + "Z"


def _rings(polys, small: bool, lx, ly) -> tuple[list[str], list[float]]:
    nd, eps = (2, TOLERANCE / 10) if small else (1, TOLERANCE)
    parts: list[str] = []
    bb = [math.inf, math.inf, -math.inf, -math.inf]
    for poly in polys:
        for k, ring in enumerate(poly):
            pts = [project(x, y) for x, y in ring]
            simp = simplify(pts, eps)
            if len(simp) < 4:
                if k > 0 or not small or len(pts) < 4:
                    continue
                simp = pts
            parts.append(_ring_path(simp, nd))
            if k == 0:
                cx = sum(x for x, _ in ring) / len(ring)
                cy = sum(y for _, y in ring) / len(ring)
                if lx is None or distance_km(ly, lx, cy, cx) < MAIN_KM:
                    for x, y in simp:
                        bb = [min(bb[0], x), min(bb[1], y), max(bb[2], x), max(bb[3], y)]
    return parts, bb


def build_world(geojson: dict, game_codes: dict[str, str]) -> dict:
    """`game_codes` maps the game's ISO alpha-3 codes to display names."""
    feats = []
    for f in geojson["features"]:
        p = f["properties"]
        adm0 = NE_CODE_FIXES.get(p.get("ADM0_A3"), p.get("ADM0_A3"))
        if adm0 == "ATA":
            continue
        feats.append((adm0, p, f["geometry"]))
    # Same rule as natural_earth.match: ADM0_A3 first, then ISO_A3_EH.
    key_of: dict[int, str] = {}
    taken: set[str] = set()
    for i, (adm0, _p, _g) in enumerate(feats):
        if adm0 in game_codes:
            key_of[i] = adm0
            taken.add(adm0)
    for i, (_adm0, p, _g) in enumerate(feats):
        eh = p.get("ISO_A3_EH")
        if i not in key_of and eh in game_codes and eh not in taken:
            key_of[i] = eh
            taken.add(eh)

    out: dict[str, dict] = {}
    for i, (adm0, p, geom) in enumerate(feats):
        if not geom:
            continue
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        lx, ly = p.get("LABEL_X"), p.get("LABEL_Y")
        rings_ll = [ring for poly in polys for ring in poly]
        # Tiny features keep two decimals so they do not collapse to a point.
        xs = [project(x, y)[0] for ring in rings_ll for x, y in ring]
        ys = [project(x, y)[1] for ring in rings_ll for x, y in ring]
        small = (max(xs) - min(xs)) < 3 and (max(ys) - min(ys)) < 3
        parts, bb = _rings(polys, small, lx, ly)
        if not parts and not small:
            # Scattered islets (for example the Maldives): keep them at full detail.
            parts, bb = _rings(polys, True, lx, ly)
        if not parts:
            continue
        if math.isinf(bb[0]):
            bb = [min(xs), min(ys), max(xs), max(ys)]
        lp = project(lx, ly) if lx is not None else ((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)
        key = key_of.get(i, adm0)
        in_game = i in key_of
        out[key] = {
            "d": "".join(parts),
            "bb": [round(v, 2) for v in bb],
            "lp": [round(lp[0], 2), round(lp[1], 2)],
            "n": game_codes[key] if in_game else NE_LABELS.get(p.get("NAME"), p.get("NAME")),
            "lr": int(p.get("LABELRANK") or 9),
            "g": in_game,
        }
    return {
        "src": "natural_earth",
        "scale": "1:50m",
        "projection": "Equal Earth",
        "w": WIDTH,
        "h": round(HEIGHT, 2),
        "c": dict(sorted(out.items())),
    }


def load_geojson(path: Path | None = None) -> dict:
    path = path or cached_file("natural_earth", "ne_50m_admin_0_countries.geojson", NATURAL_EARTH_URLS)
    return json.loads(Path(path).read_text(encoding="utf-8"))
