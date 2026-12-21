"""The complete spring sample walk of Atlas.html, in the lab build only (lab/build/muestra/): slope profile, riverbank,
meadow and beech wood stops, a visit, the opening interval, the campaign and «¿Dónde faltan visitas?».
Every figure is computed from the shared fictitious Viriditas cases (terra/viriditas/casos) with the same engine as the
platform; the page says it is fictitious on every screen, and none of it reaches docs/.
"""
from __future__ import annotations

import collections
from html import escape

from terra import territory_web as tw
from terra.platform.today import _valley
from terra.viriditas.engine import intervals_from_csv, read

from .build import CASES

BAND = '<p class="band-inline">Demostración · Datos ficticios · Escenario de primavera</p>'


def render() -> str:
    series = read(CASES / "FICTICIO_series.csv")
    visits = read(CASES / "FICTICIO_visitas.csv")
    iv = intervals_from_csv(CASES / "FICTICIO_visitas.csv", CASES / "FICTICIO_turnos.csv")
    pas = [s for s in series if s["region"] == "PAS"]
    by_band = collections.OrderedDict((b, [s for s in pas if s["franja"] == b]) for b in ("baja", "media", "alta"))
    rows, total, bounded = [], 0, 0
    for band, ss in by_band.items():
        n = len(ss)
        ok = sum(iv[s["serie_id"]]["tipo"] == "completo" and iv[s["serie_id"]]["retenida"] == "no" for s in ss)
        rows.append(f"<tr><td>{band.capitalize()}</td><td>{n}</td><td>{ok}</td></tr>")
        total, bounded = total + n, bounded + ok
    weakest = min(by_band, key=lambda b: sum(iv[s["serie_id"]]["tipo"] == "completo" and iv[s["serie_id"]]["retenida"] == "no"
                                              for s in by_band[b]) / max(1, len(by_band[b])))
    b01 = [v for v in visits if v["serie_id"] == "F-PAS-B01"]
    vis_rows = "".join(f"<tr><td>{escape(v['fecha'])}</td><td>{escape(v['minutos'])} min</td><td>{escape(v['estado'])}</td></tr>" for v in b01)
    i01 = iv["F-PAS-B01"]
    q = "¿Hasta dónde ha subido la primavera?"
    body = f"""<main class="platform muestra" id="main">
{BAND}
<section id="hoy" class="agrid"><div class="lead"><p class="eyebrow">Cantabria / Valle del Pas · escenario ficticio</p>
<h1 class="q">{q}</h1><p class="lede">En el fondo del valle hay hojas abiertas. A media ladera faltan visitas para saberlo.</p>
{_valley(q, ["Escenario ficticio"], "es")}
<p class="row"><a class="btn" href="#ruta">Preparar un paseo</a></p></div>
<aside class="lat"><p class="eyebrow">Desde tu última visita</p><h2>Una pregunta para el camino</h2>
<p>¿Ha abierto la primera hoja la rama de referencia?</p><p><a href="#campo">Ver qué fotografiar →</a></p></aside></section>
<section id="ruta"><p class="eyebrow">Itinera · paseo ilustrativo sin trazado real</p><h1>Del río al hayedo</h1><div class="agrid"><div>
<article class="card"><p class="eyebrow">01 · Ribera</p><h3>Escucha antes de buscar</h3><p class="small">Minutos de escucha; sin reclamos.</p></article>
<article class="card"><p class="eyebrow">02 · Prado</p><h3>¿Quién visita las flores?</h3><p class="small">Si llueve, parada omitida.</p></article>
<article class="card"><p class="eyebrow">03 · Hayedo</p><h3>Vuelve a la misma rama</h3><p class="small"><a href="#campo">Abrir ficha →</a></p></article></div>
<aside class="lat"><p class="eyebrow">Antes de salir</p><p>Trazado, permisos, accesibilidad y cierres sin verificar: no se ofrece navegación.</p></aside></div></section>
<section id="campo"><p class="eyebrow">Observar · visita ficticia</p><h1>¿Se ha abierto la hoja?</h1>
<p>Serie F-PAS-B01. Elige el estado más avanzado de la rama de referencia: A, B, C, D o I (indeterminada).</p></section>
<section id="resultado"><p class="eyebrow">Visitas ficticias · F-PAS-B01</p><h1>La hoja se abrió entre dos visitas</h1>
<div class="tbl"><table class="data"><thead><tr><th>Fecha</th><th>Esfuerzo</th><th>Estado</th></tr></thead><tbody>{vis_rows}</tbody></table></div>
<p data-sample-interval>Intervalo de D: ({escape(i01["ultimo_sin_d"])}, {escape(i01["primero_con_d"])}] · {escape(i01["tipo"])}. La fecha real está entre ambas visitas.</p></section>
<section id="campana"><p class="eyebrow">Quaestiones · campaña del laboratorio</p><h1>Viriditas</h1>
<p>Visitas repetidas a las mismas ramas. Una yema cerrada es tan útil como una hoja abierta. Puedes observar sin participar.</p>
<p><a class="btn" href="../participar/">Abrir la pasarela del laboratorio</a></p></section>
<section id="analisis"><p class="eyebrow">Análisis · datos ficticios</p><h1>¿Dónde faltan visitas?</h1>
<div class="tbl"><table class="data" data-gaps><thead><tr><th>Franja</th><th>Series</th><th>Intervalos completos</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
<p data-gaps-summary>Solo {bounded} de {total} series acotan la apertura por ambos lados. Priorizar la franja {weakest}.</p></section>
<section id="mundo"><p class="eyebrow">Mi mundo · selección de ejemplo</p><h1>Mis lugares</h1>
<p><a href="../lugares/es-pas/">Valle del Pas</a> · <a href="../fr/lieux/fr-saint-germain/">Saint-Germain-en-Laye</a></p></section>
</main>"""
    return tw._shell("es", "muestra/", "muestra/", "muestra", "Muestra de primavera · Terra Aperta", body)
