"""Explorar's atlas and natural calendar.

The map is drawn from the project's own verified geometries (docs/territorios/*.dibujo.json), one figure per region,
with layers, a time control and an equivalent list. There are no tiles, no third-party resources and no position:
a place without accredited geometry is listed, never drawn. docs/atlas.js adds zoom, pan, the time control and the
layers that live on the device (visits and effort, by place); every figure and table reads without it.

Two readings of time, never mixed (ATLAS-ARQUITECTURA §3):
- «published until then»: the latest revision of the edition emitted on or before the chosen day;
- «observed in that period»: the latest revision that describes the period containing the chosen day, later
  corrections included.
Numbers come from the editions in docs/ediciones, read at generation time; nothing is written here by hand.
"""
from __future__ import annotations

import json
import math
from html import escape
from pathlib import Path

from .. import territory_web as tw
from ..i18n import MONTHS, day
from ..places import BY_ID, PLACES
from . import catalog
from .illustrations import CARD_ART

T = lambda es, fr: {"es": es, "fr": fr}  # noqa: E731

W, H, PAD = 420, 300, 18

# Which drawing and which layer each place has. A place that is not here has no accredited geometry.
DRAWN = {"es-luena": ("luena", "territory"), "fr-saint-germain": ("saint-germain", "territory"), "fr-hg103": ("hg103", "water")}
REGIONS = [
    {"id": "cantabria", "name": T("Cantabria", "Cantabrie"), "places": ["es-pas", "es-pisuena", "es-luena"]},
    {"id": "idf", "name": T("Île-de-France", "Île-de-France"), "places": ["fr-saint-germain", "fr-hg103"]},
]
WATER_KEY = {"es-pas": "caudal-ecologico/cantabrico-1216", "fr-hg103": "acuiferos-francia/HG103"}

L = {
    "es": {
        "map": "Mapa", "map_of": "Mapa de {r}", "zoom_in": "Acercar", "zoom_out": "Alejar", "zoom_reset": "Vista completa",
        "keys": "Con el teclado: flechas para desplazar, + y − para el zum, 0 para la vista completa.",
        "unmapped": "{names}: sin geometría acreditada. No se dibuja; está en la lista.",
        "unmapped_pl": "{names}: sin geometría acreditada. No se dibujan; están en la lista.",
        "north": "N", "layers": "Capas", "reset": "Capas iniciales", "selection": "Selección",
        "selection_none": "Elige un lugar en el mapa o en la lista.",
        "source": "Fuente", "date": "Fecha", "edition_date": "la de la edición elegida",
        "time": "Tiempo", "published": "Publicado hasta entonces", "observed": "Observado en ese periodo",
        "day": "Día", "span": "Periodo", "span_opts": {"7": "7 días", "30": "30 días", "365": "12 meses"},
        "prev": "← Edición anterior", "next": "Edición siguiente →", "now": "Hoy", "slider": "Mover el día",
        "nojs_time": "Edición vigente: {d}, revisión {r}.",
        "time_note": "Las ediciones cuentan desde su día de emisión, en hora peninsular. Tus visitas cuentan por la fecha de la salida, no por el día en que las anotaste: una visita apuntada más tarde también aparece.",
        "list": "Lista equivalente", "list_note": "La misma información que el mapa, legible sin él.",
        "entity": "Lugar", "kind": "Tipo", "geometry": "Geometría", "water": "Agua", "visits": "Mis visitas",
        "effort": "Mi esfuerzo", "open": "Abrir",
        "drawn": {"territory": "Límite verificado", "water": "Masa de agua verificada"},
        "not_drawn": "Sin geometría acreditada",
        "no_water": "Sin medida propia en la edición",
        "pas_last": "Carandía, {d}: {v} m³/s de media diaria (mínimo de referencia {m})",
        "pas_days": "Carandía: {v} de {of} días bajo el umbral del proyecto entre el {a} y el {b}",
        "hg": "{low} bajos y {vlow} muy bajos de {c} piezómetros clasificados ({p} puntos), {m}",
        "state": {"no_data": "Sin datos en esta edición", "source_failed": "La fuente no respondió en esta edición",
                  "out_of_season": "Fuera de temporada", "carried": "Dato arrastrado de la edición anterior"},
        "calendar": "Calendario natural", "cal_lede": "Cada franja es una ventana general con su regla y su fuente. "
                    "No promete nada para un día ni para un lugar.",
        "cal_what": "Fenómeno", "cal_year": "El año", "all_year": "Todo el año", "window": "Ventana", "rule": "Regla",
        "evidence": "Evidencia", "none_evidence": "Sin evidencia específica verificada", "traits": "Qué mirar",
        "walks": "Paseos documentados (línea granate; toca uno para prepararlo)",
        "where": "Dónde", "ethics": "Sin molestar", "src_pending": "localizada, pendiente de leer entera",
        "confusions": "Confusiones", "photo": "Qué fotografiar", "fallback": "Si no aparece", "place": "Lugar",
        "art": "Ilustración propia, esquemática",
        "months": "E F M A M J J A S O N D",
        "t": {"published_say": "Lo publicado hasta el {d}.", "edition": "Edición del {e}.",
              "no_rev": "Ninguna edición publicada hasta ese día.",
              "observed_say": "Lo observado {p}: la última revisión que describe ese día y tus visitas de ese periodo.",
              "no_period": "Ninguna edición describe ese día.", "no_day": "La edición que cubre ese día no da su valor.", "visit": "visita", "visits": "visitas",
              "none_local": "Ninguna visita cerrada en este dispositivo para ese tiempo.",
              "mine": "Mis visitas", "here_only": "Solo en este dispositivo, por lugar, sin posición.",
              "open_place": "Abrir {p}", "in_window": "en su ventana", "out_window": "fuera de ventana",
              "elsewhere": "no descrito para este lugar", "week": "Semana {p}", "phenomenon": "fenómeno",
              "phenomena": "fenómenos", "in_its_window": "dentro de su ventana general"},
    },
    "fr": {
        "map": "Carte", "map_of": "Carte de {r}", "zoom_in": "Zoom avant", "zoom_out": "Zoom arrière", "zoom_reset": "Vue d’ensemble",
        "keys": "Au clavier : flèches pour déplacer, + et − pour le zoom, 0 pour la vue d’ensemble.",
        "unmapped": "{names} : sans géométrie accréditée. Non dessiné ; il figure dans la liste.",
        "unmapped_pl": "{names} : sans géométrie accréditée. Non dessinés ; ils figurent dans la liste.",
        "north": "N", "layers": "Couches", "reset": "Couches initiales", "selection": "Sélection",
        "selection_none": "Choisis un lieu sur la carte ou dans la liste.",
        "source": "Source", "date": "Date", "edition_date": "celle de l’édition choisie",
        "time": "Temps", "published": "Publié jusqu’alors", "observed": "Observé sur cette période",
        "day": "Jour", "span": "Période", "span_opts": {"7": "7 jours", "30": "30 jours", "365": "12 mois"},
        "prev": "← Édition précédente", "next": "Édition suivante →", "now": "Aujourd’hui", "slider": "Déplacer le jour",
        "nojs_time": "Édition en vigueur : {d}, révision {r}.",
        "time_note": "Les éditions comptent à partir de leur jour d’émission, à l’heure de Paris. Tes visites comptent selon la date de la sortie, non selon le jour où tu les as notées : une visite notée plus tard apparaît aussi.",
        "list": "Liste équivalente", "list_note": "La même information que la carte, lisible sans elle.",
        "entity": "Lieu", "kind": "Type", "geometry": "Géométrie", "water": "Eau", "visits": "Mes visites",
        "effort": "Mon effort", "open": "Ouvrir",
        "drawn": {"territory": "Limite vérifiée", "water": "Masse d’eau vérifiée"},
        "not_drawn": "Sans géométrie accréditée",
        "no_water": "Pas de mesure propre dans l’édition",
        "pas_last": "Carandía, {d} : {v} m³/s de moyenne journalière (minimum de référence {m})",
        "pas_days": "Carandía : {v} jours sur {of} sous le seuil du projet entre le {a} et le {b}",
        "hg": "{low} bas et {vlow} très bas sur {c} piézomètres classés ({p} points), {m}",
        "state": {"no_data": "Pas de données dans cette édition", "source_failed": "La source n’a pas répondu pour cette édition",
                  "out_of_season": "Hors saison", "carried": "Donnée reportée de l’édition précédente"},
        "calendar": "Calendrier naturel", "cal_lede": "Chaque bande est une fenêtre générale, avec sa règle et sa source. "
                    "Elle ne promet rien pour un jour ni pour un lieu.",
        "cal_what": "Phénomène", "cal_year": "L’année", "all_year": "Toute l’année", "window": "Fenêtre", "rule": "Règle",
        "evidence": "Preuve", "none_evidence": "Aucune preuve spécifique vérifiée", "traits": "Quoi regarder",
        "walks": "Promenades documentées (ligne grenat ; touche-en une pour la préparer)",
        "where": "Où", "ethics": "Sans déranger", "src_pending": "repérée, pas encore lue en entier",
        "confusions": "Confusions", "photo": "Quoi photographier", "fallback": "Si rien n’apparaît", "place": "Lieu",
        "art": "Illustration propre, schématique",
        "months": "J F M A M J J A S O N D",
        "t": {"published_say": "Ce qui était publié au {d}.", "edition": "Édition du {e}.",
              "no_rev": "Aucune édition publiée à cette date.",
              "observed_say": "Ce qui a été observé {p} : la dernière révision qui décrit ce jour et tes visites de la période.",
              "no_period": "Aucune édition ne décrit ce jour.", "no_day": "L’édition qui couvre ce jour n’en donne pas la valeur.", "visit": "visite", "visits": "visites",
              "none_local": "Aucune visite close sur cet appareil pour cette période.",
              "mine": "Mes visites", "here_only": "Seulement sur cet appareil, par lieu, sans position.",
              "open_place": "Ouvrir {p}", "in_window": "dans sa fenêtre", "out_window": "hors fenêtre",
              "elsewhere": "non décrit pour ce lieu", "week": "Semaine {p}", "phenomenon": "phénomène",
              "phenomena": "phénomènes", "in_its_window": "dans la fenêtre générale"},
    },
}


def tr(d: dict | None, lang: str) -> str:
    return escape((d or {}).get(lang, ""))


# --- dates a person reads -----------------------------------------------------------------------------------------

def window_text(w: dict, lang: str) -> str:
    """{'from': '03-15', 'to': '05-31'} -> «15 de marzo – 31 de mayo» / «15 mars – 31 mai»."""
    if w["from"] == "01-01" and w["to"] == "12-31":
        return L[lang]["all_year"]
    return f'{day("2001-" + w["from"], lang, year=False)} – {day("2001-" + w["to"], lang, year=False)}'


def _doy(mmdd: str) -> int:
    """Day of a non-leap year, 1..365."""
    m, d = int(mmdd[:2]), int(mmdd[3:5])
    return sum((31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[:m - 1]) + d


def _num(x: float, d: int = 2) -> str:
    return f"{x:.{d}f}".replace(".", ",")


def _month(ym: str, lang: str) -> str:
    y, m = ym.split("-")
    return f"{MONTHS[lang][int(m) - 1]} {'de ' if lang == 'es' else ''}{y}"


# --- geometry: equirectangular with the cosine of the mean latitude -----------------------------------------------

def load_drawing(docs: Path, name: str) -> dict | None:
    f = docs / "territorios" / f"{name}.dibujo.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


def project(features: list[dict], w: int = W, h: int = H, pad: int = PAD):
    """A projection for these features and its scale in km per drawing unit."""
    xs = [b for f in features for b in (f["bbox"][0], f["bbox"][2])]
    ys = [b for f in features for b in (f["bbox"][1], f["bbox"][3])]
    lon0, lon1, lat0, lat1 = min(xs), max(xs), min(ys), max(ys)
    k = math.cos(math.radians((lat0 + lat1) / 2))
    s = min((w - 2 * pad) / ((lon1 - lon0) * k), (h - 2 * pad) / (lat1 - lat0))
    ox = (w - (lon1 - lon0) * k * s) / 2          # centred in the frame
    oy = (h - (lat1 - lat0) * s) / 2

    def p(lon, lat):
        return ox + (lon - lon0) * k * s, h - oy - (lat - lat0) * s
    return p, 111.32 / s                           # one degree of latitude ≈ 111.32 km


def svg_paths(feature: dict, p) -> str:
    out = []
    for poly in feature["geometry"]["coordinates"]:
        for ring in poly:
            out.append("M" + " ".join(f"{x:.1f},{y:.1f}" for x, y in (p(*c) for c in ring)) + "Z")
    return " ".join(out)


def centroid(feature: dict, p) -> tuple[float, float]:
    """Centroid of the largest outer ring, in drawing units: where the symbols «by place, without position» go."""
    best, best_area = None, -1.0
    for poly in feature["geometry"]["coordinates"]:
        ring = [p(*c) for c in poly[0]]
        a = cx = cy = 0.0
        for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
            cross = x0 * y1 - x1 * y0
            a += cross
            cx += (x0 + x1) * cross
            cy += (y0 + y1) * cross
        if abs(a) > best_area and a:
            best_area, best = abs(a), (cx / (3 * a), cy / (3 * a))
    if best is None:
        x0, y0 = p(feature["bbox"][0], feature["bbox"][1])
        x1, y1 = p(feature["bbox"][2], feature["bbox"][3])
        best = ((x0 + x1) / 2, (y0 + y1) / 2)
    return best


def _nice_km(kmpx: float, target: float = 90) -> int:
    """A round length whose bar is at most `target` drawing units."""
    for km in (200, 100, 50, 20, 10, 5, 2, 1):
        if km / kmpx <= target:
            return km
    return 1


def map_figure(lang: str, region: dict, docs: Path) -> str:
    """One region: its drawn places, a scale, the north, zoom buttons for the script and what is not drawn."""
    A = L[lang]
    feats = [(pid, load_drawing(docs, DRAWN[pid][0]), DRAWN[pid][1]) for pid in region["places"] if pid in DRAWN]
    feats = [(pid, f, lay) for pid, f, lay in feats if f]
    if not feats:
        return ""
    feats.sort(key=lambda t: -(t[1]["bbox"][2] - t[1]["bbox"][0]))       # the largest first, so the small one stays on top
    p, kmpx = project([f for _, f, _ in feats])
    groups: dict[str, list[str]] = {"territory": [], "water": []}
    labels = []
    for pid, f, layer in feats:
        name = BY_ID[pid].name[lang]
        cx, cy = centroid(f, p)
        cls = "w" if layer == "water" else "t"
        groups[layer].append(f'<a href="#ent-{pid}" data-entity="{pid}" data-cx="{cx:.1f}" data-cy="{cy:.1f}">'
                             f'<title>{escape(name)}</title><path class="{cls}" d="{svg_paths(f, p)}"/></a>')
        half = len(name) * 3.4                      # half the label at 12 px: kept inside the frame at full view
        anchor, lx = ("start", 4.0) if cx < half + 4 else ("end", W - 4.0) if cx > W - half - 4 else ("middle", cx)
        labels.append(f'<text class="lab" data-label="{pid}" data-layer="{layer}" x="{lx:.1f}" y="{cy:.1f}" '
                      f'text-anchor="{anchor}">{escape(name)}</text>')
    # Documented walks whose trace may be reused (terra/platform/traces.json): the line as its source publishes it,
    # simplified, with its start. A walk without a reusable trace is not drawn at all.
    walks, credits = [], []
    traces = json.loads(Path(__file__).with_name("traces.json").read_text(encoding="utf-8"))["traces"]
    for r in catalog.ROUTES:
        t = traces.get(r["id"])
        if not t or r["place"] not in region["places"]:
            continue
        d = " ".join("M" + " ".join(f"{x:.2f},{y:.2f}" for x, y in (p(*c) for c in line)) for line in t["lines"])
        sx, sy = p(*t["start"])
        title = f'{tr(r["name"], lang)} · {str(t["km_geometry"]).replace(".", ",")} km · {t["license"]}'
        walks.append(f'<a href="#salidas" data-walk="{r["id"]}" data-walk-place="{r["place"]}" data-walk-minutes="{r["minutes"]}">'
                     f'<title>{escape(title)}</title><path class="walk" d="{d}"/><path class="walk-start" d="M{sx:.2f},{sy:.2f}h0"/><path class="walk-start in" d="M{sx:.2f},{sy:.2f}h0"/></a>')
        if t["license"] not in credits:
            credits.append(t["license"])
    walk_note = (f'<p class="small walk-credit" data-walk-credit>{A["walks"]}: {escape(" · ".join(credits))}</p>' if walks else "")
    km = _nice_km(kmpx)
    rname = region["name"][lang]
    unm = [BY_ID[pid].name[lang] for pid in region["places"] if pid not in DRAWN]
    note = ""
    if unm:
        key = "unmapped_pl" if len(unm) > 1 else "unmapped"
        note = f'<p class="small unmapped">{escape(A[key].format(names=(" y " if lang == "es" else " et ").join(unm)))}</p>'
    tools = (f'<p class="map-tools" data-map-tools hidden>'
             f'<button type="button" class="btn ghost sq" data-zoom="in" aria-label="{A["zoom_in"]}">+</button>'
             f'<button type="button" class="btn ghost sq" data-zoom="out" aria-label="{A["zoom_out"]}">−</button>'
             f'<button type="button" class="btn ghost" data-zoom="reset">{A["zoom_reset"]}</button></p>')
    return (f'<figure class="map" data-map="{region["id"]}" data-kmpx="{kmpx:.5f}">'
            f'<figcaption><b>{escape(rname)}</b>{tools}</figcaption>'
            f'<div class="map-frame"><svg class="map-draw" viewBox="0 0 {W} {H}" role="group" tabindex="0" '
            f'aria-label="{escape(A["map_of"].format(r=rname))}" aria-describedby="map-keys">'
            f'<g data-layer="water">{"".join(groups["water"])}</g><g data-layer="territory">{"".join(groups["territory"])}</g>'
            f'<g data-layer="walks">{"".join(walks)}</g>'
            f'<g class="labels">{"".join(labels)}</g>'
            f'<g data-layer="effort" data-symbols="effort"></g><g data-layer="visits" data-symbols="visits"></g></svg>'
            f'<svg class="map-over" viewBox="0 0 {W} {H}" aria-hidden="true"><g class="scale" data-scale>'
            f'<line x1="{PAD}" y1="{H - 14}" x2="{PAD + km / kmpx:.1f}" y2="{H - 14}"/>'
            f'<text x="{PAD}" y="{H - 20}">{km} km</text></g>'
            f'<g class="north"><path d="M{W - 24} 30 l6 -18 l6 18 l-6 -5z"/><text x="{W - 18}" y="44" text-anchor="middle">{A["north"]}</text></g>'
            f'</svg></div>{note}{walk_note}</figure>')


# --- time: what each revision says about each place ----------------------------------------------------------------

def _water(rec: dict | None, pid: str, lang: str) -> dict | None:
    A = L[lang]
    if not rec:
        return None
    mag, tm, st = rec.get("magnitude") or {}, rec.get("time") or {}, rec.get("state")
    period = [tm.get("period_start"), tm.get("period_end")] if tm.get("period_start") and tm.get("period_end") else None
    text = days = None
    if st == "measured" and pid == "es-pas":
        last = mag.get("last")
        if isinstance(last, dict) and isinstance(last.get("value"), (int, float)) and isinstance(last.get("minimum"), (int, float)):
            text = A["pas_last"].format(d=day(last["date"], lang), v=_num(last["value"]), m=_num(last["minimum"]))
            # «Observed» asks for one day: its own figure, never the last one of the edition that covers it.
            series = (rec.get("series") or {}).get("days") or []
            days = {d["date"]: A["pas_last"].format(d=day(d["date"], lang), v=_num(d["q"]), m=_num(d["minimum"])) for d in series
                    if isinstance(d.get("q"), (int, float)) and isinstance(d.get("minimum"), (int, float))}
            days[last["date"]] = text
        elif isinstance(mag.get("value"), int) and isinstance(mag.get("of"), int) and period:
            text = A["pas_days"].format(v=mag["value"], of=mag["of"], a=day(period[0], lang), b=day(period[1], lang))
    if st == "measured" and pid == "fr-hg103" and all(isinstance(mag.get(k), int) for k in ("low", "very_low", "classified", "points")) and tm.get("month"):
        text = A["hg"].format(low=mag["low"], vlow=mag["very_low"], c=mag["classified"], p=mag["points"], m=_month(tm["month"], lang))
    if text is None:
        text = A["state"].get(st, A["no_water"])
    return {"text": text, "period": period, "state": st, **({"days": days} if days else {})}


def timeline(docs: Path, lang: str) -> list[dict]:
    """Every published revision, oldest first, with what it says of each place that has its own evidence."""
    root = docs / "ediciones"
    f = root / "index.json"
    index = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"editions": {}}
    out = []
    for d in sorted(index["editions"]):
        for r in sorted(index["editions"][d]["revisions"], key=lambda x: x["revision"]):
            ed = json.loads((root / d / f"r{r['revision']}" / "edicion.json").read_text(encoding="utf-8"))
            water = {pid: w for pid, key in WATER_KEY.items() if (w := _water(tw.evidence_for(ed, key), pid, lang))}
            out.append({"date": d, "revision": r["revision"], "emitted": r["emitted"], "water": water,
                        "label": T(f"{day(d, 'es')}, revisión {r['revision']}", f"{day(d, 'fr')}, révision {r['revision']}")[lang]})
    # Only the latest revision that covers a day answers for it: earlier ones do not carry that day (one text per day).
    later: dict[str, list] = {}
    for r in reversed(out):
        for pid, w in r["water"].items():
            if "days" in w:
                w["days"] = {d: t for d, t in w["days"].items() if not any(a <= d <= b for a, b in later.get(pid, []))}
            if w["period"]:
                later.setdefault(pid, []).append(w["period"])
    return out


def atlas_data(docs: Path, lang: str) -> dict:
    places = []
    for reg in REGIONS:
        for pid in reg["places"]:
            pl = BY_ID[pid]
            places.append({"id": pid, "name": pl.name[lang], "kind": pl.kind[lang], "region": reg["id"],
                           "drawn": pid in DRAWN, "layer": DRAWN[pid][1] if pid in DRAWN else None,
                           "href": tw.path_of("place", lang, pid), "water": pid in WATER_KEY})
    return {"schema": "terra-aperta/atlas/1", "lang": lang, "places": places, "revisions": timeline(docs, lang),
            "no_water": L[lang]["no_water"],
            "t": {**L[lang]["t"], "geometry": L[lang]["geometry"], "water": L[lang]["water"], "drawn": L[lang]["drawn"],
                  "not_drawn": L[lang]["not_drawn"]}}


# --- the page blocks ----------------------------------------------------------------------------------------------

def _layers(lang: str, up: str, src_link) -> str:
    A = L[lang]
    items = []
    for lay in catalog.LAYERS:
        off = lay["kind"] == "none"
        checked = " checked" if lay["kind"] in ("geometry", "evidence") else ""
        date = day(lay["date"], lang) if lay["date"] else (A["edition_date"] if lay["kind"] == "evidence" else "—")
        meta = tr(lay["legend"], lang)
        if lay["source"]:
            meta += f' · {A["source"]}: {src_link(lay["source"], lang, up)}'
        if lay["kind"] in ("geometry", "evidence"):
            meta += f' · {A["date"]}: {date}'
        items.append(f'<li class="lay-{lay["id"]}{" off" if off else ""}"><label><input type="checkbox" data-layer-toggle="{lay["id"]}"'
                     f'{checked}{" disabled" if off else ""}><i class="sw sw-{lay["id"]}" aria-hidden="true"></i> '
                     f'{tr(lay["name"], lang)}</label><span class="small">{meta}</span></li>')
    return f'<ul class="lay">{"".join(items)}</ul>'


def _time(lang: str, revs: list[dict]) -> str:
    A = L[lang]
    last = revs[-1] if revs else None
    nojs = f'<p class="small" data-time-nojs>{escape(A["nojs_time"].format(d=day(last["date"], lang), r=last["revision"]))}</p>' if last else ""
    spans = "".join(f'<option value="{k}"{" selected" if k == "30" else ""}>{v}</option>' for k, v in A["span_opts"].items())
    first = revs[0]["date"] if revs else ""
    return (f'{nojs}<form class="timebar" data-time hidden><fieldset><legend>{A["time"]}</legend>'
            f'<div class="modes" role="radiogroup" aria-label="{A["time"]}">'
            f'<label class="chk"><input type="radio" name="tmode" value="published" checked> {A["published"]}</label>'
            f'<label class="chk"><input type="radio" name="tmode" value="observed"> {A["observed"]}</label></div>'
            f'<div class="when-row"><label class="fld"><span>{A["day"]}</span><input type="date" name="tdate" data-first="{first}"></label>'
            f'<label class="fld" data-span hidden><span>{A["span"]}</span><select name="tspan">{spans}</select></label></div>'
            f'<label class="fld slider"><span class="vh">{A["slider"]}</span><input type="range" name="tday" min="0" max="364" value="364"></label>'
            f'<p class="row tight"><button type="button" class="btn ghost" data-tstep="-1">{A["prev"]}</button>'
            f'<button type="button" class="btn ghost" data-tstep="1">{A["next"]}</button>'
            f'<button type="button" class="btn ghost" data-tnow>{A["now"]}</button></p></fieldset>'
            f'<p class="small" data-time-say role="status" aria-live="polite"></p><p class="small" data-time-note>{A["time_note"]}</p></form>')


def _list(lang: str, up: str, revs: list[dict]) -> str:
    A = L[lang]
    last = revs[-1] if revs else {"water": {}}
    rows = []
    for reg in REGIONS:
        for pid in reg["places"]:
            pl = BY_ID[pid]
            geom = A["drawn"][DRAWN[pid][1]] if pid in DRAWN else A["not_drawn"]
            w = (last["water"].get(pid) or {}).get("text") or A["no_water"]
            rows.append(f'<tr id="ent-{pid}" data-entity-row="{pid}" tabindex="-1"><th scope="row">{escape(pl.name[lang])}'
                        f'<span class="small"> · {escape(reg["name"][lang])}</span></th><td data-label="{A["kind"]}">{escape(pl.kind[lang])}</td>'
                        f'<td data-label="{A["geometry"]}">{geom}</td>'
                        f'<td data-label="{A["water"]}" data-water-cell="{pid}">{escape(w)}</td>'
                        f'<td data-label="{A["visits"]}" data-visits-cell="{pid}">—</td>'
                        f'<td data-label="{A["effort"]}" data-effort-cell="{pid}">—</td>'
                        f'<td><a href="{up}{tw.path_of("place", lang, pid)}">{A["open"]}</a></td></tr>')
    return (f'<h3 id="h-list">{A["list"]}</h3><p class="small">{A["list_note"]}</p><div class="tbl"><table class="data atlas-list" aria-labelledby="h-list">'
            f'<thead><tr><th scope="col">{A["entity"]}</th><th scope="col">{A["kind"]}</th><th scope="col">{A["geometry"]}</th>'
            f'<th scope="col">{A["water"]}</th><th scope="col">{A["visits"]}</th><th scope="col">{A["effort"]}</th><th scope="col"><span class="vh">{A["open"]}</span></th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div>')


def atlas_html(lang: str, docs: Path, up: str, src_link) -> str:
    """Map (lead column) and layers, time and selection (lateral), 1.6 : 1 on a desk and one column on a phone."""
    A = L[lang]
    data = atlas_data(docs, lang)
    figs = [(r, map_figure(lang, r, docs)) for r in REGIONS]
    tabs = "".join(f'<a class="tabbtn" href="#map-{r["id"]}" data-region-tab="{r["id"]}">{escape(r["name"][lang])}</a>' for r, f in figs if f)
    panels = "".join(f'<div class="region" id="map-{r["id"]}" data-region="{r["id"]}">{f}</div>' for r, f in figs if f)
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return (f'<section class="atl" id="atlas" aria-labelledby="h-atlas"><h2 id="h-atlas" class="vh">{A["map"]}</h2>'
            f'<div class="agrid"><div class="lead"><nav class="tabs region-tabs" aria-label="{A["map"]}" data-region-tabs hidden>{tabs}</nav>'
            f'{panels}<p class="small" id="map-keys" data-map-keys hidden>{A["keys"]}</p>'
            f'{_time(lang, data["revisions"])}</div>'
            f'<aside class="lat layers"><details class="fold" open data-layers-fold><summary>{A["layers"]}</summary>{_layers(lang, up, src_link)}'
            f'<p><button type="button" class="btn ghost" data-layers-reset hidden>{A["reset"]}</button></p></details>'
            f'<h3>{A["selection"]}</h3><div class="sel" data-selection role="status" aria-live="polite"><p class="small">{A["selection_none"]}</p></div>'
            f'</aside></div>{_list(lang, up, data["revisions"])}'
            f'<script type="application/json" id="atlas-data">{blob}</script></section>')


def _ribbon(c: dict) -> str:
    a, b = _doy(c["window"]["from"]), _doy(c["window"]["to"])
    spans = [(a, b)] if a <= b else [(a, 365), (1, b)]
    rects = "".join(f'<rect class="win st-{c["status"]}" x="{x0 - 1}" y="3" width="{x1 - x0 + 1}" height="10" rx="2"/>' for x0, x1 in spans)
    ticks = "".join(f'<line class="tick" x1="{x}" y1="0" x2="{x}" y2="16"/>' for x in (31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334))
    return f'<svg class="ribbon" viewBox="0 0 365 16" preserveAspectRatio="none" aria-hidden="true">{ticks}{rects}<line class="mark" data-cal-mark x1="-9" y1="0" x2="-9" y2="16"/></svg>'


def calendar_html(lang: str, up: str, src_link) -> str:
    """The year as a ribbon (one row per phenomenon) and one folding card per phenomenon with its rule and source."""
    A = L[lang]
    months = "".join(f"<span>{m}</span>" for m in A["months"].split())
    rows, cards = [], []
    for c in catalog.CARDS:
        win = window_text(c["window"], lang)
        status = tr(catalog.STATUS[c["status"]], lang)
        attrs = (f'data-group="{c["group"]}" data-habitat="{c["habitat"]}" data-from="{c["window"]["from"]}" '
                 f'data-to="{c["window"]["to"]}" data-places="{" ".join(c["places"])}"')
        rows.append(f'<tr data-cal-row="{c["id"]}" {attrs}><th scope="row"><a href="#card-{c["id"]}">{tr(c["name"], lang)}</a>'
                    f'<span class="tag st-{c["status"]}">{status}</span><span class="small win-text">{escape(win)}</span></th>'
                    f'<td>{_ribbon(c)}</td></tr>')
        ev = src_link(c["evidence"], lang, up) if c["evidence"] else A["none_evidence"]
        if c.get("sources"):
            ev = " · ".join(f'<a href="{escape(s["url"])}" rel="noopener">{escape(s["body"])}</a>'
                            + ("" if s.get("opened") else f' <span class="small">({A["src_pending"]})</span>') for s in c["sources"])
        sci = f' <i class="sci">{escape(c["scientific"])}</i>' if c.get("scientific") else ""
        lead = (f'<p class="what">{tr(c["what"], lang)}</p>' if c.get("what") else "")
        where = (f'<dt>{A["where"]}</dt><dd>{tr(c["where"], lang)}</dd>' if c.get("where") else "")
        ethics = (f'<dt>{A["ethics"]}</dt><dd>{tr(c["ethics"], lang)}</dd>' if c.get("ethics") else "")
        places = ", ".join(escape(BY_ID[p].name[lang]) for p in c["places"])
        art = CARD_ART.get(c["id"], "")
        fig = f'<figure class="art">{art}<figcaption class="small">{A["art"]}</figcaption></figure>' if art else ""
        cards.append(f'<details class="card cal" id="card-{c["id"]}" data-card="{c["id"]}" {attrs}>'
                     f'<summary><span class="eyebrow">{tr(catalog.GROUPS[c["group"]], lang)} <span>/</span> {tr(catalog.HABITATS[c["habitat"]], lang)}</span>'
                     f'<h3>{tr(c["name"], lang)}{sci}</h3><span class="tag st-{c["status"]}">{status}</span> <span class="small">{escape(win)}</span></summary>'
                     f'{fig}{lead}<dl class="facts">{where}<dt>{A["rule"]}</dt><dd>{tr(c["rule"], lang)}</dd><dt>{A["evidence"]}</dt><dd>{ev}</dd>'
                     f'<dt>{A["traits"]}</dt><dd>{tr(c["traits"], lang)}</dd><dt>{A["confusions"]}</dt><dd>{tr(c["confusions"], lang)}</dd>'
                     f'<dt>{A["photo"]}</dt><dd>{tr(c["photo"], lang)}</dd><dt>{A["fallback"]}</dt><dd>{tr(c["fallback"], lang)}</dd>{ethics}'
                     f'<dt>{A["place"]}</dt><dd>{places}</dd></dl></details>')
    return (f'<section id="calendario" aria-labelledby="h-cal"><h2 id="h-cal">{A["calendar"]}</h2><p class="small">{A["cal_lede"]}</p>'
            f'<p class="state" data-cal-week role="status"></p>'
            f'<table class="cal-year"><thead><tr><th scope="col">{A["cal_what"]}</th>'
            f'<th scope="col"><span class="vh">{A["cal_year"]}</span><span class="months" aria-hidden="true">{months}</span></th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table>'
            f'<div class="cards cal-cards">{"".join(cards)}</div></section>')
