"""A still map of one place for its «Hoy» page, written at build time: no script, no request.

Same drawing as the Explore map: the place outline from docs/territorios/*.dibujo.json, projected like its region in
atlas.py, over the context geometry that informe/beta-geo/build.py embeds in docs/beta-mapa.js (official open sources,
licences in docs/beta-geo/fuentes.json). A place without an accredited drawing gets no map: nothing is invented.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from html import escape
from pathlib import Path

from . import atlas

RATIO = 1.5            # frame width / height
AIR = 2.4              # the frame is this many times the place, so the surroundings say where it is
ATTR = {"cantabria": "BDLJE Continua CC-BY 4.0 ign.es · IGR_HIDROGRAFIA v1 2023 CC-BY 4.0 scne.es",
        "idf": "IGN – ADMIN EXPRESS COG 2026 · IGN – BD TOPO® (Licence Ouverte 2.0)"}
_NUM = re.compile(r"-?\d+(?:\.\d+)?")


@lru_cache(maxsize=4)
def _geo(docs: str) -> dict:
    src = (Path(docs) / "beta-mapa.js").read_text(encoding="utf-8")
    start = src.index("/*GEO*/") + len("/*GEO*/")
    return json.JSONDecoder().raw_decode(src[start:])[0]


def _box(d: str) -> tuple[float, float, float, float]:
    n = [float(x) for x in _NUM.findall(d)]
    xs, ys = n[0::2], n[1::2]
    return min(xs), min(ys), max(xs), max(ys)


def _touches(d: str, x: float, y: float, w: float, h: float) -> bool:
    x0, y0, x1, y1 = _box(d)
    return x1 >= x and x0 <= x + w and y1 >= y and y0 <= y + h


def place_map(place, lang: str, docs: Path, up: str) -> str:
    """<figure> with the map, or "" when the place has no accredited drawing or its region has no context."""
    if place.id not in atlas.DRAWN:
        return ""
    region = next((r for r in atlas.REGIONS if place.id in r["places"]), None)
    geo = _geo(str(docs)).get(region["id"]) if region else None
    name, layer = atlas.DRAWN[place.id]
    frame = (geo or {}).get("frames", {}).get(name)
    if not geo or not frame:
        return ""
    feats = [atlas.load_drawing(docs, atlas.DRAWN[p][0]) for p in region["places"] if p in atlas.DRAWN]
    feats = [f for f in feats if f]
    mine = atlas.load_drawing(docs, name)
    if not mine:
        return ""
    p, _ = atlas.project(feats)                      # the region's own projection, as in the Explore map
    s, tx, ty = geo["tr"]
    fx, fy, fw, fh = frame
    w = max(fw * AIR, fh * AIR * RATIO)
    w = min(w, atlas.W)
    h = w / RATIO
    x = min(max(0.0, fx + fw / 2 - w / 2), atlas.W - w)
    y = min(max(0.0, fy + fh / 2 - h / 2), atlas.H - h)
    u = w / 600                                       # one screen pixel at 600 px wide, in drawing units
    ctx = "".join(f'<path class="mm-{l["k"]}" d="{l["d"]}"/>' for l in geo["layers"] if _touches(l["d"], x, y, w, h))
    cls = "mm-water" if layer == "water" else "mm-place"
    outline = (f'<g transform="matrix({s} 0 0 {s} {tx} {ty})"><path class="{cls}" d="{atlas.svg_paths(mine, p)}"/></g>')
    # A few names to say where this is, not a gazetteer: each name once, nearest the place first, none over another.
    cx0, cy0 = fx + fw / 2, fy + fh / 2
    kinds = ("dept", "river") if w > 250 else ("muni", "river", "forest")   # a wide frame names départements, not villages
    cand = sorted((lab for lab in geo.get("labels", []) if lab["k"] in kinds
                   and x + 4 * u < lab["x"] < x + w - 4 * u and y + 14 * u < lab["y"] < y + h - 22 * u),
                  key=lambda lab: (lab["x"] - cx0) ** 2 + (lab["y"] - cy0) ** 2)
    labels, seen = [], set()
    for lab in cand:
        half = len(lab["t"]) * 4.1 * u
        if lab["t"] in seen or lab["x"] - half < x or lab["x"] + half > x + w:
            continue
        if any(abs(lab["x"] - lx) < half + len(t) * 4.1 * u + 4 * u and abs(lab["y"] - ly) < 18 * u for _, lx, ly, t in labels):
            continue
        seen.add(lab["t"])
        labels.append((lab["k"], lab["x"], lab["y"], lab["t"]))
        if len(labels) == 9:
            break
    text = "".join(f'<text class="mm-l mm-l-{k}" x="{lx:.2f}" y="{ly:.2f}" font-size="{14 * u:.3f}" text-anchor="middle">{escape(t)}</text>'
                   for k, lx, ly, t in labels)
    km = next(k for k in (50, 20, 10, 5, 2, 1) if k / geo["kmpx"] <= w * 0.3)
    bar = km / geo["kmpx"]
    scale = (f'<g class="mm-scale"><line x1="{x + 10 * u:.2f}" y1="{y + h - 10 * u:.2f}" x2="{x + 10 * u + bar:.2f}" y2="{y + h - 10 * u:.2f}" '
             f'stroke-width="{2 * u:.3f}"/><text x="{x + 10 * u:.2f}" y="{y + h - 15 * u:.2f}" font-size="{11 * u:.3f}">{km} km</text></g>')
    T = {"es": ("Mapa de {n}", "Fondo", "fuentes y licencias", "Abrir en el mapa"),
         "fr": ("Carte de {n}", "Fond", "sources et licences", "Ouvrir sur la carte")}[lang]
    explore = "fr/explorer/" if lang == "fr" else "explorar/"
    return (f'<figure class="hoy-map"><svg viewBox="{x:.2f} {y:.2f} {w:.2f} {h:.2f}" role="img" '
            f'aria-label="{escape(T[0].format(n=place.name[lang]))}"><g class="mm-ctx">{ctx}</g>{outline}{text}{scale}</svg>'
            f'<figcaption class="small">{T[1]}: {escape(ATTR[region["id"]])} · <a href="{up}beta-geo/fuentes.json">{T[2]}</a> · '
            f'<a href="{up}{explore}#map-{place.id}">{T[3]} →</a></figcaption></figure>')
