"""The edition pages, drawn from the edition's JSON alone, in Spanish and French.

Nothing here reads the clock or the network: the same JSON always gives the same bytes, so
`python -m terra.archive reproduce` can rebuild any published page and compare. The only
input besides the JSON is whether a later revision replaces it, which adds a notice.
Every state is said in words, never only with a colour, and a missing value is never a 0.
"""
from __future__ import annotations

from datetime import datetime
from html import escape

from .i18n import day, moment
from .logo import LOGO_SVG, favicon_link
from .web import ACCENT, ACCENT_DARK, COMMON_CSS

SITE = "https://asensio94.github.io/terra-aperta/"
BASIN_NAMES = {"cantabrico": "Cantábrico", "guadalquivir": "Guadalquivir", "guadiana": "Guadiana", "jucar": "Júcar"}
LEVEL = {"es": {"very high": "muy alta", "high": "alta", "moderate": "moderada", "low": "baja"},
         "fr": {"very high": "très forte", "high": "forte", "moderate": "modérée", "low": "faible"}}

TX = {
    "es": {
        "title": "Edición del {d} · Revisión {r} · Terra Aperta",
        "issue": "Edición citable", "rev": "Revisión {r}", "emitted": "Emitida el {t}.",
        "archive": "Archivo de ediciones", "home": "Portada", "switch": "Français",
        "superseded": "Esta edición se ha corregido. Se conserva tal como se publicó; la vigente es la "
                      "<a href=\"{href}\">revisión {r}</a>.",
        "replaces": "Sustituye a la <a href=\"{href}\">revisión {r}</a>. Motivo: {why}",
        "river_h": "El río · Cuenca del Pas-Pisueña",
        "river_where": "Carandía es la estación de aforo que recoge el agua de {c} de los {b} km² de la cuenca "
                       "(delimitación: cuencas vertientes de masa del plan hidrológico del Cantábrico Occidental "
                       "2022–2027). La cifra describe la estación, no cada arroyo de la cuenca.",
        "measured": "En Carandía, la media diaria quedó por debajo del caudal ecológico mínimo <b>{v} de {of} días</b> "
                    "(del {s} al {e}).",
        "measured_zero": "En Carandía, la media diaria no quedó por debajo del caudal ecológico mínimo ningún día: "
                         "<b>0 de {of} días</b> (del {s} al {e}). Es un cero medido.",
        "last": "Última media diaria, del {d}: {v} m³/s, frente a un mínimo de {m} m³/s.",
        "no_data": "Sin lectura válida en este periodo.",
        "no_coverage": "Esta fuente no cubre el lugar.",
        "failed": "No se pudo consultar la fuente.",
        "carried": "Último dato válido, de la <a href=\"{href}\">edición del {d}</a>; no es de hoy:",
        "no_carry": "No hay ningún dato anterior archivado.",
        "caveat": "Datos provisionales del SAIH, que los corrige durante una semana. Un día por debajo es un indicio, "
                  "no un incumplimiento.",
        "rule": "Regla: {rule}.",
        "cov_h": "Qué estaciones se han mirado",
        "cov_lede": "Del {s} al {e}, en las cuatro cuencas que compara Caudal Ecológico. Una estación sin observación "
                    "válida no cuenta como cero.",
        "cov_cols": ("Cuenca", "Evaluadas", "Sin observación válida", "Excluidas", "Con algún día bajo el mínimo"),
        "cov_none": "Ninguna estación con lectura válida: sin observación, no cero.",
        "cov_failed": "No se pudo consultar el conjunto evaluado. Sin él no se distingue una estación sin incidencias "
                      "de una estación sin lectura, así que esta edición no da ceros de la red.",
        "birds_h": "Las aves · Noche del {d}",
        "forecast": "Migración nocturna prevista en las ciudades con radar de España:",
        "out_of_season": "Fuera de las temporadas de paso (del 15 de febrero al 31 de mayo y del 15 de agosto al "
                         "30 de noviembre), Sub Nocte no clasifica ninguna noche: no hay umbral con el que comparar. "
                         "No es un cero ni una noche sin aves.",
        "unrated": "Sin previsión clasificada para esta noche.",
        "valid": "Válida solo para la noche del {d}, en las ciudades con radar; no se traslada a una cuenca. "
                 "Leída después, es un histórico.",
        "gw_h": "Las aguas subterráneas · Champigny (HG103)",
        "gw": "En {m}, <b>{v} de {of} piezómetros clasificados</b> de la masa estaban bajos o muy bajos ({lo} bajos y "
              "{vl} muy bajos). La masa tiene {pts} piezómetros: {of} clasificados y {u} sin clasificación, que no "
              "cuentan como normales.",
        "gw_points": "Alrededores de Saint-Germain-en-Laye, cada uno con su masa: {items}.",
        "gw_state": {"no_data": "sin clasificación", "no_coverage": "sin cobertura", "source_failed": "fuente no disponible"},
        "read_h": "Cómo se lee",
        "read": ["Un cero solo aparece cuando hay una medida que da cero.",
                 "«Sin lectura válida», «la fuente no cubre el lugar», «no se pudo consultar» y «fuera de temporada» "
                 "son estados distintos, y ninguno es un cero.",
                 "Esta edición no cambia nunca. Si se corrige, se publica una revisión nueva que la enlaza y dice por qué."],
        "cite_h": "Cómo citarla",
        "cite": "Terra Aperta · Edición del {d} · Revisión {r} · Emitida el {t} · {url}",
        "sources_h": "Ficheros leídos",
        "generated": "generado el {g}",
        "data": "Datos de la edición",
        "footer": "Hecha con datos públicos por un particular. Código y método en "
                  "<a href=\"https://github.com/Asensio94/terra-aperta\">GitHub</a>.",
        "list_title": "Archivo de ediciones · Terra Aperta",
        "list_h": "Archivo de ediciones",
        "list_lede": "Cada edición se publica una vez y no cambia. Si se corrige, se añade una revisión.",
        "list_first": "El archivo empieza el {d}.",
        "list_rev": "revisión {r}", "list_current": "vigente", "list_corrected": "corregida",
    },
    "fr": {
        "title": "Édition du {d} · Révision {r} · Terra Aperta",
        "issue": "Édition citable", "rev": "Révision {r}", "emitted": "Émise le {t}.",
        "archive": "Archives des éditions", "home": "Accueil", "switch": "Español",
        "superseded": "Cette édition a été corrigée. Elle est conservée telle que publiée ; la version en vigueur est "
                      "la <a href=\"{href}\">révision {r}</a>.",
        "replaces": "Remplace la <a href=\"{href}\">révision {r}</a>. Motif : {why}",
        "river_h": "La rivière · Bassin du Pas-Pisueña",
        "river_where": "Carandía est la station hydrométrique qui reçoit l’eau de {c} des {b} km² du bassin "
                       "(délimitation : bassins versants des masses d’eau du plan hydrologique du Cantábrico Occidental "
                       "2022–2027). Le chiffre décrit la station, pas chaque ruisseau du bassin.",
        "measured": "À Carandía, la moyenne journalière est restée sous le débit écologique minimal <b>{v} jours sur {of}</b> "
                    "(du {s} au {e}).",
        "measured_zero": "À Carandía, la moyenne journalière n’est jamais passée sous le débit écologique minimal : "
                         "<b>0 jour sur {of}</b> (du {s} au {e}). C’est un zéro mesuré.",
        "last": "Dernière moyenne journalière, du {d} : {v} m³/s, pour un minimum de {m} m³/s.",
        "no_data": "Aucun relevé valide sur cette période.",
        "no_coverage": "Cette source ne couvre pas ce territoire.",
        "failed": "La source n’a pas pu être consultée.",
        "carried": "Dernière donnée valide, de l’<a href=\"{href}\">édition du {d}</a> ; elle n’est pas d’aujourd’hui :",
        "no_carry": "Aucune donnée antérieure archivée.",
        "caveat": "Données provisoires du SAIH, corrigées pendant une semaine. Un jour sous le minimum est un indice, "
                  "pas une infraction.",
        "rule": "Règle : {rule}.",
        "cov_h": "Quelles stations ont été examinées",
        "cov_lede": "Du {s} au {e}, dans les quatre bassins que compare Caudal Ecológico. Une station sans relevé valide "
                    "ne compte pas comme un zéro.",
        "cov_cols": ("Bassin", "Évaluées", "Sans relevé valide", "Exclues", "Avec au moins un jour sous le minimum"),
        "cov_none": "Aucune station avec un relevé valide : pas d’observation, pas un zéro.",
        "cov_failed": "L’ensemble évalué n’a pas pu être consulté. Sans lui, une station sans incident ne se distingue "
                      "pas d’une station sans relevé : cette édition ne donne donc aucun zéro pour le réseau.",
        "birds_h": "Les oiseaux · Nuit du {d}",
        "forecast": "Migration nocturne prévue dans les villes espagnoles équipées d’un radar :",
        "out_of_season": "En dehors des saisons de passage (du 15 février au 31 mai et du 15 août au 30 novembre), "
                         "Sub Nocte ne classe aucune nuit : il n’y a pas de seuil de comparaison. Ce n’est ni un zéro "
                         "ni une nuit sans oiseaux.",
        "unrated": "Aucune prévision classée pour cette nuit.",
        "valid": "Valable uniquement pour la nuit du {d}, dans les villes équipées d’un radar ; elle ne s’applique pas "
                 "à un bassin. Lue plus tard, c’est une archive.",
        "gw_h": "Les eaux souterraines · Champigny (HG103)",
        "gw": "En {m}, <b>{v} piézomètres classés sur {of}</b> de la masse étaient bas ou très bas ({lo} bas et "
              "{vl} très bas). La masse compte {pts} piézomètres : {of} classés et {u} sans classe, qui ne comptent "
              "pas comme normaux.",
        "gw_points": "Alentours de Saint-Germain-en-Laye, chacun avec sa masse : {items}.",
        "gw_state": {"no_data": "sans classe", "no_coverage": "hors couverture", "source_failed": "source indisponible"},
        "read_h": "Comment la lire",
        "read": ["Un zéro n’apparaît que lorsqu’une mesure donne zéro.",
                 "« Aucun relevé valide », « la source ne couvre pas ce territoire », « la source n’a pas pu être "
                 "consultée » et « hors saison » sont des états distincts, et aucun n’est un zéro.",
                 "Cette édition ne change jamais. Si elle est corrigée, une nouvelle révision la cite et dit pourquoi."],
        "cite_h": "Comment la citer",
        "cite": "Terra Aperta · Édition du {d} · Révision {r} · Émise le {t} · {url}",
        "sources_h": "Fichiers lus",
        "generated": "généré le {g}",
        "data": "Données de l’édition",
        "footer": "Faite avec des données publiques par un particulier. Code et méthode sur "
                  "<a href=\"https://github.com/Asensio94/terra-aperta\">GitHub</a>.",
        "list_title": "Archives des éditions · Terra Aperta",
        "list_h": "Archives des éditions",
        "list_lede": "Chaque édition est publiée une fois et ne change pas. Si elle est corrigée, une révision s’ajoute.",
        "list_first": "Les archives commencent le {d}.",
        "list_rev": "révision {r}", "list_current": "en vigueur", "list_corrected": "corrigée",
    },
}

CSS = """
.bar{background:#221d1a;color:#efe7df;font:600 15px/1 var(--font-title);text-transform:uppercase;letter-spacing:.06em}
.bar .in{max-width:900px;margin:0 auto;padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center}
.bar a{color:inherit;text-decoration:none}.bar a:hover{text-decoration:underline}
.bar .brand{display:flex;gap:6px;align-items:center;font-weight:700}.bar .brand span{color:%(dark)s}
.bar .logo{width:20px;height:20px;margin:0;color:#efe7df}.bar .logo .logo-breast{fill:%(dark)s}
.bar .lang{margin-left:auto}
main.ed{max-width:900px;margin:0 auto;padding:0 16px 24px}
.ed .issue{font:600 14px/1.4 var(--font-title);text-transform:uppercase;letter-spacing:.11em;color:var(--accent);margin:26px 0 0}
.ed h1{margin:4px 0 6px}.ed h2{margin:30px 0 8px}
.ed .note{padding:10px 14px;border-left:4px solid var(--accent);background:var(--panel, transparent)}
.ed .state{font-weight:600}
.ed table{border-collapse:collapse;width:100%%;font-size:15px}
.ed th,.ed td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.ed td.num{font-family:var(--font-data);font-variant-numeric:tabular-nums}
.ed .cite{font-family:var(--font-data);font-size:14px;word-break:break-word}
.ed .small{color:var(--muted);font-size:14px}
.ed ul.files{font-size:14px}
""" % {"dark": ACCENT_DARK}


def rev_url(date: str, rev: int, lang: str) -> str:
    return f"{SITE}ediciones/{date}/r{rev}/" + ("fr/" if lang == "fr" else "")


def _t(t: str) -> datetime:
    return datetime.strptime(t, "%Y-%m-%dT%H:%MZ")


def _page(lang: str, title: str, links: dict, body: str) -> str:
    L = TX[lang]
    other = "fr" if lang == "es" else "es"
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#221d1a">
<meta name="referrer" content="no-referrer">
<title>{escape(title)}</title>
<link rel="alternate" hreflang="{other}" href="{links['other']}">
{favicon_link(ACCENT, ACCENT_DARK)}
<style>
{COMMON_CSS}
:root{{--accent:{ACCENT};--accent-dark:{ACCENT_DARK}}}
{CSS}
</style>
</head>
<body>
<nav class="bar"><div class="in"><a class="brand" href="{links['home']}">{LOGO_SVG}Terra <span>Aperta</span></a>
<a href="{links['archive']}">{L['archive']}</a>
<a class="lang" href="{links['other']}" hreflang="{other}" lang="{other}">{L['switch']}</a></div></nav>
{body}
<footer class="site-footer"><p>{L['footer']}</p></footer>
</body>
</html>
"""


def _gauge(rec: dict, lang: str, links: dict) -> str:
    L = TX[lang]
    terr, tm, mag = rec["territory"], rec["time"], rec.get("magnitude")
    out = [f'<p>{L["river_where"].format(c=terr["catchment_km2"], b=terr["basin_km2"])}</p>']
    state = rec["state"]
    head = ""
    if state == "source_failed":
        head = f'<p class="state">{L["failed"]}</p>'
        if not rec.get("carried_from"):
            return "".join(out) + head + f'<p>{L["no_carry"]}</p>'
        c = rec["carried_from"]
        head += f'<p>{L["carried"].format(href=links["rev"](c["date"], c["revision"]), d=day(c["date"], lang))}</p>'
        state = c["state"]
    if state == "measured":
        s, e = day(tm["period_start"], lang), day(tm["period_end"], lang)
        key = "measured_zero" if mag["value"] == 0 else "measured"
        out.append(head + f'<p>{L[key].format(v=mag["value"], of=mag["of"], s=s, e=e)}</p>')
        if mag.get("last"):
            last = mag["last"]
            fmt = lambda x: f"{x:.2f}".replace(".", ",")  # decimal comma in both languages
            out.append(f'<p>{L["last"].format(d=day(last["date"], lang), v=fmt(last["value"]), m=fmt(last["minimum"]))}</p>')
        rule = rec["provenance"].get("rule")
        out.append(f'<p class="small">{L["caveat"]}' + (f' {L["rule"].format(rule=escape(rule))}' if rule else "") + "</p>")
    else:
        out.append(head + f'<p class="state">{L[state]}</p>')
    return "".join(out)


def _coverage(rec: dict, lang: str) -> str:
    L = TX[lang]
    if rec["state"] != "measured":
        return f'<h3>{L["cov_h"]}</h3><p class="state">{L["cov_failed"]}</p>'
    tm = rec["time"]
    cols = "".join(f"<th>{c}</th>" for c in L["cov_cols"])
    rows = []
    for b, c in rec["magnitude"]["by_basin"].items():
        note = f'<br><span class="small">{L["cov_none"]}</span>' if c["evaluated"] == 0 and c["no_data"] else ""
        rows.append(f'<tr><td>{BASIN_NAMES[b]}{note}</td><td class="num">{c["evaluated"]}</td>'
                    f'<td class="num">{c["no_data"]}</td><td class="num">{c["excluded"]}</td>'
                    f'<td class="num">{c["with_signal"]}</td></tr>')
    return (f'<h3>{L["cov_h"]}</h3><p>{L["cov_lede"].format(s=day(tm["period_start"], lang), e=day(tm["period_end"], lang))}</p>'
            f'<table><thead><tr>{cols}</tr></thead><tbody>{"".join(rows)}</tbody></table>')


def _birds(rec: dict, lang: str) -> str:
    L = TX[lang]
    night = rec["time"]["valid_for_night"]
    out = [f'<h2>{L["birds_h"].format(d=day(night, lang))}</h2>']
    if rec["state"] == "forecast":
        items = "".join(f'<li>{escape(c["city"])}: {LEVEL[lang][c["level"]]}</li>' for c in rec["magnitude"]["cities"])
        out.append(f'<p>{L["forecast"]}</p><ul>{items}</ul>')
    elif rec["state"] == "source_failed":
        out.append(f'<p class="state">{L["failed"]}</p>')
    else:
        out.append(f'<p class="state">{L[rec["state"]]}</p>')
    out.append(f'<p class="small">{L["valid"].format(d=day(night, lang))}</p>')
    return "".join(out)


def _groundwater(ed: dict, lang: str) -> str:
    """French groundwater, only in editions that carry it: older pages keep their bytes."""
    from .i18n import MONTHS
    L = TX[lang]
    body = next((r for r in ed["evidence"] if r["key"] == "acuiferos-francia/HG103"), None)
    if body is None:
        return ""
    out = [f'<section><h2>{L["gw_h"]}</h2>']
    if body["state"] == "measured":
        m, ym = body["magnitude"], body["time"]["month"]
        month = MONTHS[lang][int(ym[5:7]) - 1] + (" de " if lang == "es" else " ") + ym[:4]
        out.append(f'<p>{L["gw"].format(m=month, v=m["value"], of=m["of"], lo=m["low"], vl=m["very_low"], pts=m["points"], u=m["unclassified"])}</p>')
        if body["provenance"].get("rule"):
            out.append(f'<p class="small">{L["rule"].format(rule=escape(body["provenance"]["rule"]))}</p>')
    else:
        out.append(f'<p class="state">{L["failed"] if body["state"] == "source_failed" else L[body["state"]]}</p>')
    points = [r for r in ed["evidence"] if r["project"] == "acuiferos-francia" and r["territory"]["type"] == "piezometer"]
    if points:
        items = "; ".join(f'{r["source_id"]} ({escape(r["territory"].get("code") or "—")}): '
                          f'{L["gw_state"].get(r["state"], r["state"])}' for r in points)
        out.append(f'<p>{L["gw_points"].format(items=items)}</p>')
    return "".join(out) + "</section>"


def render(ed: dict, lang: str, superseded_by: int | None = None) -> str:
    """One edition page. Lives at ediciones/<date>/r<n>/ (es) or .../fr/ (fr)."""
    L = TX[lang]
    up = "../" if lang == "fr" else ""
    date, rev = ed["date"], ed["revision"]
    links = {
        "home": up + "../../../" + ("fr/" if lang == "fr" else ""),
        "archive": up + "../../" + ("fr/" if lang == "fr" else ""),
        "other": "../" if lang == "fr" else "fr/",
        "rev": lambda d, r: (up + f"../../{d}/r{r}/" + ("fr/" if lang == "fr" else "")),
    }
    emitted = moment(_t(ed["emitted"]), lang)
    notes = []
    if superseded_by:
        notes.append(f'<p class="note">{L["superseded"].format(href=links["rev"](date, superseded_by), r=superseded_by)}</p>')
    if ed.get("supersedes"):
        prev = ed["supersedes"]["revision"]
        notes.append(f'<p class="note">{L["replaces"].format(href=links["rev"](date, prev), r=prev, why=escape(ed["reason"][lang]))}</p>')
    by_key = {r["key"]: r for r in ed["evidence"]}
    gauge = next(r for r in ed["evidence"] if r["project"] == "caudal-ecologico" and r["nature"] == "observation")
    coverage = by_key.get("caudal-ecologico/coverage")
    bird = next(r for r in ed["evidence"] if r["project"] == "sub-nocte")
    files = []
    for r in ed["evidence"]:
        for f in r["provenance"].get("files", []):
            g = r["time"].get("source_generated")
            item = f'<li><a href="{escape(f["url"])}">{escape(f["url"])}</a>' + (
                f' · {L["generated"].format(g=moment(_t(g), lang))}' if g else "") + f' · sha256 <code>{f["sha256"][:12]}</code></li>'
            if item not in files:
                files.append(item)
    url = rev_url(date, rev, lang)
    body = f"""<main class="ed">
<p class="issue">{L["issue"]} · {L["rev"].format(r=rev)}</p>
<h1>{day(date, lang)}</h1>
<p class="small">{L["emitted"].format(t=emitted)}</p>
{"".join(notes)}
<section><h2>{L["river_h"]}</h2>{_gauge(gauge, lang, links)}{_coverage(coverage, lang) if coverage else ""}</section>
<section>{_birds(bird, lang)}</section>
{_groundwater(ed, lang)}<section><h2>{L["read_h"]}</h2><ul>{"".join(f"<li>{x}</li>" for x in L["read"])}</ul></section>
<section><h2>{L["cite_h"]}</h2><p class="cite">{escape(L["cite"].format(d=day(date, lang), r=rev, t=emitted, url=url))}</p></section>
<section><h2>{L["sources_h"]}</h2><ul class="files">{"".join(files)}</ul>
<p class="small"><a href="{up}edicion.json">{L["data"]}</a> (JSON)</p></section>
</main>"""
    return _page(lang, L["title"].format(d=day(date, lang), r=rev), links, body)


def render_index(index: dict, lang: str) -> str:
    """The archive: every edition and revision, newest first. Lives at ediciones/ (es) or ediciones/fr/."""
    L = TX[lang]
    up = "../" if lang == "fr" else ""
    links = {"home": up + "../" + ("fr/" if lang == "fr" else ""), "archive": "./",
             "other": "../" if lang == "fr" else "fr/"}
    rows = []
    for d in sorted(index["editions"], reverse=True):
        revs = index["editions"][d]["revisions"]
        current = max(r["revision"] for r in revs)
        parts = []
        for r in sorted(revs, key=lambda r: -r["revision"]):
            tag = L["list_current"] if r["revision"] == current else L["list_corrected"]
            href = up + f"{d}/r{r['revision']}/" + ("fr/" if lang == "fr" else "")
            parts.append(f'<a href="{href}">{L["list_rev"].format(r=r["revision"])}</a> ({tag})')
        rows.append(f"<li><b>{day(d, lang)}</b> · {' · '.join(parts)}</li>")
    first = min(index["editions"]) if index["editions"] else None
    body = f"""<main class="ed">
<h1>{L["list_h"]}</h1>
<p>{L["list_lede"]}</p>
{f'<p class="small">{L["list_first"].format(d=day(first, lang))}</p>' if first else ""}
<ul>{"".join(rows)}</ul>
</main>"""
    return _page(lang, L["list_title"], links, body)
