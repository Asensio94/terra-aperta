"""Hoy as in Atlas.html: the territorial question and its illustration lead; the evidence (curve, table, citation)
stays below, collapsible.

Selection rule (documented, also in INFORME-TERRA-APERTA.md):
1. If the place has its own evidence in the current edition and its state is «measured», the question and the
   graphic come from that evidence, with its figures read from the edition at generation time.
2. Otherwise, a landscape question from a guide of the catalogue, with its source, and an outline drawn from the
   place's verified geometry (or a labelled schematic profile when there is none).
Never an invented relation: Saint-Germain is not related to Champigny (HG103), and Luena does not inherit Carandía.
"""
from __future__ import annotations

import json
from html import escape
from pathlib import Path

from ..i18n import day

T = lambda es, fr: {"es": es, "fr": fr}  # noqa: E731

RULE = T("Pregunta elegida por regla: evidencia propia medida en la edición vigente; si no la hay, pregunta de paisaje con fuente.",
         "Question choisie par règle : preuve propre mesurée dans l’édition en vigueur ; sinon, question de paysage avec source.")

LANDSCAPE = {
    "es-luena": (T("¿Qué parte de Luena vierte al Pas?", "Quelle part de Luena s’écoule vers le Pas ?"),
                 T("El límite del municipio está verificado; su reparto entre cuencas, no. Por eso aquí no se muestra el caudal de Carandía.",
                   "La limite de la commune est vérifiée ; son partage entre bassins, non. C’est pourquoi le débit de Carandía n’est pas montré ici."),
                 "luena-relation"),
    "es-pisuena": (T("¿Cómo se lee el valle del Pisueña desde un camino?", "Comment lire la vallée du Pisueña depuis un chemin ?"),
                   T("Sin evidencia propia en esta edición. Mira la vertiente, el fondo de valle y los setos; el modelo del terreno del IGN permite contrastarlo.",
                     "Pas de preuve propre dans cette édition. Regarde le versant, le fond de vallée et les haies ; le modèle de terrain de l’IGN espagnol permet de vérifier."),
                   "pas-relief"),
    # Saint-Germain: its own story, written in French first; nothing borrowed from the fictitious spring or from HG103.
    "fr-saint-germain": (T("¿Se pueden seguir las mismas hayas cada semana desde un camino abierto?",
                           "Peut-on suivre les mêmes hêtres chaque semaine depuis un chemin ouvert ?"),
                         T("Antes de proponer una salida hay que comprobar los árboles, los accesos y la capacidad de volver dos veces por semana. "
                           "Hasta entonces, Viriditas no abre trabajo real aquí.",
                           "Avant de proposer une sortie, il faut vérifier les arbres, les accès et la possibilité de revenir deux fois par semaine. "
                           "D’ici là, Viriditas n’ouvre pas de travail réel ici."),
                         "sgl-questions"),
}
DRAWINGS = {"es-luena": "luena", "fr-saint-germain": "saint-germain", "fr-hg103": "hg103"}


def _num(x: float, lang: str, d: int = 2) -> str:
    s = f"{x:.{d}f}"
    return s.replace(".", ",") if lang in ("es", "fr") else s


def _valley(label_q: str, notes: list[str], lang: str) -> str:
    """Valley cross-section (slope, meadow, riverbank) after Atlas.html; the labels name habitats, not data."""
    lo, mid, hi = (("Ribera", "Prado", "Ladera") if lang == "es" else ("Rive", "Prairie", "Versant"))
    extra = "".join(f'<text x="14" y="{24 + 22 * i}" class="note">{escape(n)}</text>' for i, n in enumerate(notes))
    return (f'<svg class="illus" viewBox="0 0 600 205" role="img" aria-label="{escape(label_q)}">'
            '<path fill="#dbe4d1" d="M0 126Q99 70 180 106T351 63L520 9L600 22V205H0Z"/>'
            '<path fill="#76967f" d="M0 170Q149 154 253 120T441 87L600 25V205H0Z"/>'
            '<path fill="#163d34" d="M0 199Q116 154 197 172T392 135L600 62V205H0Z"/>'
            '<path fill="none" stroke="#7fb3c8" stroke-width="5" d="M0 196Q60 190 120 194"/>'
            f'<g font-family="Georgia" font-size="19" fill="#163d34"><text x="130" y="186" fill="#faf9f2">{lo}</text>'
            f'<text x="250" y="108">{mid}</text><text x="440" y="60">{hi}</text></g>{extra}</svg>')


_SHORT_M = {"es": "ene feb mar abr may jun jul ago sep oct nov dic".split(),
            "fr": "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.".split()}


def _dm(d: str, lang: str) -> str:
    return f"{int(d[8:10])} {_SHORT_M[lang][int(d[5:7]) - 1]}"


def _valley_series(label_q: str, days: list[dict], last: dict, lang: str) -> str:
    """The Pas question answered in the drawing: the valley of Atlas.html below (habitats named, no data in it) and,
    in its sky, the daily means of the last days at the Carandía gauge, read from the edition: the day asked about is
    marked with its figure, the plan's minimum is the dashed line. A day without a reading leaves a gap in the line;
    nothing is interpolated. The figure is the station's, said in its title: no boundary of the valley is drawn."""
    lo, mid, hi = (("Ribera", "Prado", "Ladera") if lang == "es" else ("Rive", "Prairie", "Versant"))
    pts = [d for d in days if isinstance(d.get("date"), str)][-10:]
    vals = [d["q"] for d in pts if _number(d.get("q"))]
    top = max(vals + [last["value"], last["minimum"]]) * 1.12 or 1.0
    x0, x1, y0, y1 = 14.0, 300.0, 112.0, 46.0
    X = lambda i: x0 + (x1 - x0) * (i / max(1, len(pts) - 1))      # noqa: E731
    Y = lambda v: y0 - (y0 - y1) * (v / top)                       # noqa: E731
    runs, run = [], []
    for i, d in enumerate(pts):
        if _number(d.get("q")):
            run.append(f"{X(i):.1f},{Y(d['q']):.1f}")
        elif run:
            runs.append(run)
            run = []
    if run:
        runs.append(run)
    line = "".join(f'<polyline fill="none" stroke="#163d34" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="{" ".join(r)}"/>'
                   for r in runs if len(r) > 1)
    li = next((i for i, d in enumerate(pts) if d["date"] == last["date"]), len(pts) - 1)
    lx, ly = (X(li), Y(last["value"])) if pts else (x1, Y(last["value"]))
    ym = Y(last["minimum"])
    title = T("Carandía · media diaria de los últimos días", "Carandía · moyenne journalière des derniers jours")[lang]
    mn = T("mínimo del plan", "minimum du plan")[lang]
    first = f'<text x="{x0:.0f}" y="134" class="ax">{escape(_dm(pts[0]["date"], lang))}</text>' if pts else ""
    lastl = f'<text x="{lx:.0f}" y="134" class="ax" text-anchor="middle">{escape(_dm(last["date"], lang))}</text>'
    note = f"Carandía · {_num(last['value'], lang)} m³/s"
    return (f'<svg class="illus illus-answer" viewBox="0 0 600 280" role="img" aria-label="{escape(label_q)} {escape(note)}; '
            f'{escape(mn)} {_num(last["minimum"], lang)} m³/s.">'
            '<g transform="translate(0 75)">'
            '<path fill="#dbe4d1" d="M0 126Q99 70 180 106T351 63L520 9L600 22V205H0Z"/>'
            '<path fill="#76967f" d="M0 170Q149 154 253 120T441 87L600 25V205H0Z"/>'
            '<path fill="#163d34" d="M0 199Q116 154 197 172T392 135L600 62V205H0Z"/>'
            '<path fill="none" stroke="#7fb3c8" stroke-width="5" d="M0 196Q60 190 120 194"/>'
            f'<g font-family="Georgia" font-size="19" fill="#163d34"><text x="130" y="186" fill="#faf9f2">{lo}</text>'
            f'<text x="250" y="108">{mid}</text><text x="440" y="60">{hi}</text></g></g>'
            f'<text x="{x0:.0f}" y="22" class="cap">{escape(title)}</text>'
            f'<line x1="{x0:.0f}" x2="{x1 + 8:.0f}" y1="{ym:.1f}" y2="{ym:.1f}" stroke="#a44021" stroke-width="1.5" stroke-dasharray="5 4"/>'
            f'<text x="{x1 + 14:.0f}" y="{(ym + 6 if abs(ly - ym) > 24 else ym + 26):.1f}" class="ax" fill="#a44021">{escape(mn)} {_num(last["minimum"], lang)}</text>'
            f'{line}<circle cx="{lx:.1f}" cy="{ly:.1f}" r="7.5" fill="#ffd18d" stroke="#163d34" stroke-width="2"/>'
            f'<text x="{lx + 14:.1f}" y="{ly + 7:.1f}" class="note">{escape(note)}</text>{first}{lastl}</svg>')


def _outline(docs: Path, pid: str, label: str) -> str:
    f = docs / "territorios" / f"{DRAWINGS[pid]}.dibujo.json"
    if not f.exists():
        return ""
    feat = json.loads(f.read_text(encoding="utf-8"))
    import math
    x0, y0, x1, y1 = feat["bbox"]
    k = math.cos(math.radians((y0 + y1) / 2))
    s = min(560 / ((x1 - x0) * k), 180 / (y1 - y0))
    P = lambda lon, lat: (20 + (lon - x0) * k * s, 195 - (lat - y0) * s)  # noqa: E731
    d = " ".join("M" + " ".join(f"{a:.1f},{b:.1f}" for a, b in (P(*c) for c in ring)) + "Z"
                 for poly in feat["geometry"]["coordinates"] for ring in poly)
    return (f'<svg class="illus" viewBox="0 0 600 205" role="img" aria-label="{escape(label)}">'
            f'<path d="{d}" fill="#dbe4d1" stroke="#163d34" stroke-width="1.5"/></svg>')


def _dots(mag: dict, lang: str, q: str) -> str:
    """HG103: one dot per piezometer of the edition, by class. Counts come from the edition."""
    n, low, vlow, uncl = mag["points"], mag["low"], mag["very_low"], mag["unclassified"]
    cls = ["vlow"] * vlow + ["low"] * low + ["ok"] * (n - uncl - low - vlow) + ["un"] * uncl
    fill = {"vlow": "#a44021", "low": "#e0a080", "ok": "#76967f", "un": "#faf9f2"}
    dots = "".join(f'<circle cx="{30 + (i % 11) * 50}" cy="{50 + (i // 11) * 60}" r="16" fill="{fill[c]}" stroke="#163d34" stroke-width="2"/>'
                   for i, c in enumerate(cls))
    leg = (("muy bajo", "bajo", "otro nivel", "sin clase") if lang == "es" else ("très bas", "bas", "autre niveau", "sans classe"))
    legend = "".join(f'<circle cx="{20 + i * 150}" cy="190" r="7" fill="{fill[c]}" stroke="#163d34"/>'
                     f'<text x="{32 + i * 150}" y="196" font-size="15" font-family="system-ui">{leg[i]}</text>'
                     for i, c in enumerate(("vlow", "low", "ok", "un")))
    return f'<svg class="illus" viewBox="0 0 600 205" role="img" aria-label="{escape(q)}">{dots}{legend}</svg>'


MONTHS = {"es": "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(),
          "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()}


def _month(ym: str, lang: str) -> str:
    y, m = ym.split("-")
    return f"{MONTHS[lang][int(m) - 1]} {'de ' if lang == 'es' else ''}{y}"


def _evidence_link(lang: str) -> str:
    return f'<a href="#evidencia">{T("Ver la evidencia", "Voir la preuve")[lang]}</a>'


def _number(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and x == x


def _pas(rec: dict, lang: str) -> dict | None:
    """The question names the day it is about. Two accredited shapes: a last daily mean (the day before the edition),
    or, when the period was evaluated without a last reading to show, the count of days of the period under the
    project's own rule (Caudal Ecológico counts a day when its mean is under the plan's minimum less a margin for
    measurement error; the margin is terra.series.TOLERANCE and the question says it).
    Anything else: None, and the landscape question is used. Never an exception in the daily build: the reading and
    the minimum must both be numbers (a null minimum, R2, is not a reading to print)."""
    from ..series import TOLERANCE
    mag, tm = rec.get("magnitude") or {}, rec.get("time") or {}
    last = mag.get("last")
    if isinstance(last, dict) and isinstance(last.get("date"), str) and _number(last.get("value")) and _number(last.get("minimum")):
        q = T(f"¿Cuánta agua bajó por el Pas en Carandía el {day(last['date'], 'es')}?",
              f"Combien d’eau a descendu le Pas à Carandía le {day(last['date'], 'fr')} ?")[lang]
        lede = T(f"Media diaria: {_num(last['value'], 'es')} m³/s, con un mínimo de referencia de {_num(last['minimum'], 'es')}. "
                 "Es la estación, no cada arroyo del valle.",
                 f"Moyenne journalière : {_num(last['value'], 'fr')} m³/s, pour un minimum de référence de {_num(last['minimum'], 'fr')}. "
                 "C’est la station, pas chaque ruisseau de la vallée.")[lang]
        days = (rec.get("series") or {}).get("days") or []
        return {"question": q, "lede": lede, "svg": _valley_series(q, days, last, lang), "kind": "evidence", "source": _evidence_link(lang)}
    if (isinstance(mag.get("value"), int) and isinstance(mag.get("of"), int) and not isinstance(mag.get("value"), bool)
            and isinstance(tm.get("period_start"), str) and isinstance(tm.get("period_end"), str)):
        a, b = tm["period_start"], tm["period_end"]
        pct, margin = round((1 - TOLERANCE) * 100), round(TOLERANCE * 100)
        q = T(f"¿Cuántos días bajó el Pas en Carandía por debajo del {pct} % del caudal mínimo entre el {day(a, 'es')} y el {day(b, 'es')}?",
              f"Combien de jours le Pas à Carandía est-il passé sous {pct} % du débit minimum entre le {day(a, 'fr')} et le {day(b, 'fr')} ?")[lang]
        lede = T(f"{mag['value']} de {mag['of']} días evaluados, con el margen del {margin} % por error de medida que aplica Caudal Ecológico. "
                 "Sin lectura diaria que mostrar en esta edición.",
                 f"{mag['value']} sur {mag['of']} jours évalués, avec la marge de {margin} % pour erreur de mesure qu’applique Caudal Ecológico. "
                 "Pas de lecture journalière à montrer dans cette édition.")[lang]
        note = f"Carandía · {mag['value']}/{mag['of']}"
        return {"question": q, "lede": lede, "svg": _valley(q, [note], lang), "kind": "evidence", "source": _evidence_link(lang)}
    return None


def _hg(rec: dict, lang: str) -> dict | None:
    m, tm = rec.get("magnitude") or {}, rec.get("time") or {}
    if not all(isinstance(m.get(k), int) for k in ("points", "classified", "unclassified", "low", "very_low")) or not tm.get("month"):
        return None
    when = _month(tm["month"], lang)
    q = T(f"¿Cuántos piezómetros de Champigny estaban bajos en {when}?",
          f"Combien de piézomètres de Champigny étaient bas en {when} ?")[lang]
    lede = T(f"{m['points']} puntos en la edición: {m['classified']} clasificados, {m['low']} bajos y {m['very_low']} muy bajos. "
             "Describe la masa de agua entera, no una vivienda ni un río.",
             f"{m['points']} points dans l’édition : {m['classified']} classés, {m['low']} bas et {m['very_low']} très bas. "
             "Cela décrit la masse d’eau entière, ni une habitation ni une rivière.")[lang]
    return {"question": q, "lede": lede, "svg": _dots(m, lang, q), "kind": "evidence", "source": _evidence_link(lang)}


def lead(place, ed: dict | None, lang: str, docs: Path, evidence_for, up: str = "") -> dict:
    """{question, lede, svg, source (html), kind: evidence|landscape}"""
    from . import catalog
    from .pages import src_link
    if place.id == "es-pas":
        rec = evidence_for(ed, "caudal-ecologico/cantabrico-1216")
        r = _pas(rec, lang) if rec and rec.get("state") == "measured" else None
        if r:
            return r
    if place.id == "fr-hg103":
        rec = evidence_for(ed, "acuiferos-francia/HG103")
        r = _hg(rec, lang) if rec and rec.get("state") == "measured" else None
        if r:
            return r
    qd, ld, gid = LANDSCAPE.get(place.id, (T("¿Qué se ve hoy desde el camino?", "Que voit-on aujourd’hui depuis le chemin ?"),
                                           T("Sin evidencia propia en esta edición.", "Pas de preuve propre dans cette édition."), "pas-relief"))
    g = next(x for x in catalog.GUIDES if x["id"] == gid)
    q = qd[lang]
    svg = (_outline(docs, place.id, q) if place.id in DRAWINGS else "") or _valley(q, [T("Esquema, sin datos", "Schéma, sans données")[lang]], lang)
    return {"question": q, "lede": ld[lang], "svg": svg, "kind": "landscape", "source": src_link(g["source"], lang, up)}
