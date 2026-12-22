"""Static pages of the platform, in Spanish and French, on the same shell as the place pages (territory_web._shell).

Every page reads without scripts: lists, tables and real links. docs/plataforma.js adds the filters, the route
planner, the protocol forms, the local record and Mi mundo; whatever needs it is written `hidden` and shown by it.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from datetime import datetime
from html import escape
from pathlib import Path

from .. import projects, territory_web as tw
from ..i18n import day, moment
from ..places import BY_ID, PLACES
from . import atlas, catalog, monitoring, own_analysis
from .protocols import CUSTODY_CHANNELS, OUTCOMES, PROTOCOLS

ROUTES = {
    "es": {"explore": "explorar/", "observe": "observar/", "participate": "participar/", "analysis": "analisis/",
           "health": "estado-servicio/", "sources": "fuentes/"},
    "fr": {"explore": "fr/explorer/", "observe": "fr/observer/", "participate": "fr/participer/", "analysis": "fr/analyse/",
           "health": "fr/etat-du-service/", "sources": "fr/sources/"},
}

L = {
    "es": {
        "explore_t": "Explorar · Terra Aperta", "explore_h": "¿Qué merece una visita?",
        "explore_lede": "El mapa con sus capas y su fecha; debajo, el calendario natural, las salidas y la biblioteca.",
        "jump": "Sigue en esta página", "jump_map": "Mapa", "jump_cal": "Calendario", "jump_out": "Salidas",
        "jump_lib": "Biblioteca", "jump_ser": "Series",
        "documented": "Itinerarios documentados por un organismo",
        "documented_lede": "Terra Aperta no dibuja su trazado ni acredita su estado: consulta la fuente antes de salir.",
        "length": "Longitud según la fuente", "consulted": "Consultado el {d}",
        "filters": "Filtrar", "date": "Fecha de la salida", "duration": "Tiempo disponible", "mobility": "Movilidad",
        "habitat": "Hábitat", "group": "Grupo", "any": "Cualquiera", "place": "Lugar", "principal_opt": "Mi lugar principal",
        "mob": {"any": "Cualquiera", "flat": "Sin desnivel conocido", "reduced": "Movilidad reducida"},
        "min": "{n} min", "other_week": "Explorar otra semana", "prev_week": "← Semana anterior", "next_week": "Semana siguiente →",
        "atlas": "Atlas", "layers": "Capas", "reset": "Reiniciar capas", "legend": "Leyenda", "list": "Lista equivalente",
        "entity": "Entidad", "kind": "Tipo", "layer": "Capa", "source": "Fuente", "date_col": "Fecha", "open": "Abrir",
        "no_geom": "Sin geometría acreditada: selección manual, no se dibuja",
        "scale": "{km} km", "map_note": "Geometrías propias verificadas (Instituto Geográfico Nacional, IGN; Sandre, referencial francés del agua; según fuentes.json). Sin teselas ni navegación.",
        "calendar": "Calendario natural", "library": "Biblioteca del paisaje", "routes": "Salidas", "series": "Series",
        "status_v": "Fuente verificada", "status_t": "Por verificar", "reviewed": "Revisado el {d}",
        "rights": "Derechos", "scope": "Ámbito", "author": "Autoría",
        "plan": "Planificar una salida", "plan_lede": "Primero se descartan restricciones, accesos dudosos y requisitos "
                "incompatibles. Después se ordena por tiempo, intereses y temporada, con el motivo a la vista. "
                "Ninguna sugerencia promete un avistamiento.",
        "plan_btn": "Proponer salidas", "discarded": "Descartadas", "why": "Motivo",
        "no_trace": "Sin trazado verificado", "nojs_routes": "Catálogo de recorridos y su verificación:",
        "series_pas": "Serie de 30 días de Carandía", "series_mine": "Mis series (en este dispositivo)",
        "analysis_link": "Análisis profesional →", "window": "Ventana", "rule": "Regla", "evidence": "Evidencia",
        "none_evidence": "Sin evidencia específica verificada", "traits": "Rasgos", "confusions": "Confusiones",
        "photo": "Fotografía útil", "fallback": "Si no aparece",
        "observe_t": "Observar · Terra Aperta", "observe_h": "¿Cómo lo documento?",
        "observe_lede": "Una nota, una foto repetida o un protocolo. Todo se guarda en este dispositivo y puedes cancelar.",
        "free": "Nota libre", "free_lede": "Solo para ti. Nunca se sincroniza ni se envía.",
        "repeat": "Repetir una visita", "repeat_lede": "Vuelve al mismo punto con el mismo encuadre.",
        "protocol": "Seguir un protocolo", "where": "Dónde guardarlo",
        "cuaderno": "Abrir el Cuaderno de Campo ↗", "cuaderno_note": "Se abre su dirección fija, sin datos ni procedencia.",
        "ref_label": "Referencia para el Cuaderno:", "ref_copy": "Copiar referencia", "catalog_short": "catálogo",
        "sheet": "Ficha imprimible", "local": "Empezar un registro", "formal": "Protocolo formal",
        "practice": "Práctica (sin protocolo formal)", "version": "Versión", "effort": "Esfuerzo", "outcomes": "Resultados posibles",
        "exclusions": "Exclusiones", "review": "Revisión", "custody": "Hallazgo casual", "viriditas": "Viriditas",
        "viriditas_lede": "Seguimiento fotográfico de una rama de haya. Abre tu campaña o empieza una.",
        "viriditas_sheet": "Ficha de campo bilingüe (PDF)",
        "participate_t": "Participar · Terra Aperta", "participate_h": "¿Qué pregunta necesita ayuda?",
        "participate_eyebrow": "Preguntas abiertas", "participate_lede": "Lee el protocolo y el destino antes de comprometerte. Puedes aceptar, declinar y cambiar de idea.",
        "closed": "La participación real no está abierta. Este sitio público no envía nada: puedes preparar y "
                  "revisar una copia local, pero no entregarla.",
        "why_q": "Por qué importa", "q_where": "Dónde", "q_when": "Cuándo", "q_zones": "Zonas agregadas", "q_zones_note": "etiquetas de campaña sin trazado: la campaña, cuando se abra, dirá qué abarca cada una", "q_each": "Cada visita", "q_all_year": "todo el año",
        "q_own": "Lo que llevas tú", "q_own_nojs": "Se calcula en este dispositivo.",
        "q_sent": "Qué se enviaría", "q_sent_text": "Hoy, nada: este sitio no envía. Con una campaña abierta, solo la copia que tú revises de cada visita cerrada: fecha, lugar como territorio (no un punto), protocolo y versión, minutos, condiciones y resultados, también «no detectado» y «no buscado». Nunca posiciones, notas libres ni fotos.",
        "review_h": "Qué pasaría con una aportación",
        "review_lede": "La participación real no está abierta. Este es el recorrido diseñado y ensayado solo con datos ficticios, para que sepas a qué te comprometerías.",
        "review_steps": [
            "<b>Recibida.</b> Recibes un justificante. Enviar dos veces lo mismo no crea dos aportaciones.",
            "<b>En revisión.</b> Dos personas la revisan por separado contra el protocolo y su versión; ninguna ve el veredicto de la otra.",
            "<b>Aceptada o no usable.</b> Si las dos coinciden, ese es el resultado. Si discrepan, queda en discrepancia y decide la coordinación.",
            "<b>Publicación.</b> Solo entra en un agregado lo aceptado y con tu permiso vigente; los grupos pequeños se suprimen y nunca se publica una posición.",
            "<b>Retirada.</b> Puedes retirar una aportación o el permiso cuando quieras; deja de contar en lo que se calcule después.",
        ], "zone": "Zona agregada", "pending": "Esfuerzo pendiente", "results": "Resultados",
        "no_results": "Sin resultados publicados", "dest": "Destino", "dest_none": "Ninguno: sin campaña abierta",
        "accept": "Aceptar", "decline": "Declinar",
        "analysis_t": "Análisis · Terra Aperta", "analysis_eyebrow": "Análisis", "revision": "revisión", "analysis_h": "Cobertura del agua",
        "analysis_lede": "Elige fecha de conocimiento y ámbito. Cada cifra abre su origen; la exportación lleva manifiesto reproducible.",
        "knowledge": "Fecha de conocimiento", "mode": "Modo", "mode_pub": "Publicado hasta entonces",
        "mode_obs": "Observado en ese periodo", "basin": "Ámbito", "evaluated": "Evaluadas", "no_data": "Sin datos",
        "excluded": "Excluidas", "total": "Total", "with_signal": "Con señal", "check": "Comprobación",
        "check_ok": "La suma de categorías coincide con el total", "origin": "Origen", "export": "Descargar tablas y manifiesto",
        "export_what": "Solo agregados publicados por cuenca y por masa de agua subterránea: ninguna observación, posición ni persona. El manifiesto dice ámbito, periodo, método, exclusiones, sumas de comprobación y la orden que lo reproduce.",
        "sensitive": "Consulta sensible", "sensitive_btn": "Pedir localizaciones de especies",
        "sensitive_block": "Bloqueada: Terra Aperta no guarda ni publica localizaciones de especies.",
        "hg": "Masa de agua subterránea Champigny (HG103, código del referencial francés)", "points": "Puntos", "classified": "Clasificados", "unclassified": "Sin clase",
        "low": "Bajos", "very_low": "Muy bajos", "edition": "Edición", "period": "Periodo",
        "health_t": "Estado del servicio · Terra Aperta", "health_h": "Estado del servicio",
        "health_lede": "Lo que esta página puede ver: el contenido servido por cada productor y su edad. La ejecución y "
                       "el envío de cada robot no son observables desde aquí.",
        "producer": "Productor", "updated": "Actualizado", "age": "Edad", "state": "Estado", "cause": "Causa",
        "stale": "Caducado", "fresh": "Vigente", "days": "{n} d", "generated": "Lectura de Terra Aperta: {t}",
        "worker": "Versión instalada del lector",
        "errs": {"readme": "No se pudo leer la ficha del proyecto", "signals": "No se pudieron leer las señales del proyecto",
                 "repo": "No se pudo consultar el repositorio"},
        "origins": {"signals": "señales", "repo": "repositorio"}, "sources_t": "Fuentes · Terra Aperta", "sources_h": "Fuentes y derechos",
        "verified": "verificada", "to_verify": "por verificar", "catalogue": "Catálogo del {v}",
    },
    "fr": {
        "explore_t": "Explorer · Terra Aperta", "explore_h": "Qu’est-ce qui mérite une visite ?",
        "explore_lede": "La carte avec ses couches et sa date ; plus bas, le calendrier naturel, les sorties et la bibliothèque.",
        "jump": "Suite de cette page", "jump_map": "Carte", "jump_cal": "Calendrier", "jump_out": "Sorties",
        "jump_lib": "Bibliothèque", "jump_ser": "Séries",
        "documented": "Itinéraires documentés par un organisme",
        "documented_lede": "Terra Aperta ne dessine pas leur tracé et n’atteste pas leur état : consulte la source avant de partir.",
        "length": "Longueur selon la source", "consulted": "Consulté le {d}",
        "filters": "Filtrer", "date": "Date de la sortie", "duration": "Temps disponible", "mobility": "Mobilité",
        "habitat": "Habitat", "group": "Groupe", "any": "Indifférent", "place": "Lieu", "principal_opt": "Mon lieu principal",
        "mob": {"any": "Indifférent", "flat": "Sans dénivelé connu", "reduced": "Mobilité réduite"},
        "min": "{n} min", "other_week": "Explorer une autre semaine", "prev_week": "← Semaine précédente", "next_week": "Semaine suivante →",
        "atlas": "Atlas", "layers": "Couches", "reset": "Réinitialiser les couches", "legend": "Légende", "list": "Liste équivalente",
        "entity": "Entité", "kind": "Type", "layer": "Couche", "source": "Source", "date_col": "Date", "open": "Ouvrir",
        "no_geom": "Sans géométrie accréditée : sélection manuelle, rien n’est dessiné",
        "scale": "{km} km", "map_note": "Géométries propres vérifiées (Institut géographique national espagnol, IGN ; Sandre, référentiel français de l’eau ; selon fuentes.json). Ni tuiles ni navigation.",
        "calendar": "Calendrier naturel", "library": "Bibliothèque du paysage", "routes": "Sorties", "series": "Séries",
        "status_v": "Source vérifiée", "status_t": "À vérifier", "reviewed": "Revu le {d}",
        "rights": "Droits", "scope": "Portée", "author": "Auteur",
        "plan": "Préparer une sortie", "plan_lede": "On écarte d’abord restrictions, accès douteux et exigences incompatibles. "
                "Puis on classe selon le temps, les intérêts et la saison, avec le motif visible. "
                "Aucune suggestion ne promet une observation.",
        "plan_btn": "Proposer des sorties", "discarded": "Écartées", "why": "Motif",
        "no_trace": "Sans tracé vérifié", "nojs_routes": "Catalogue des parcours et de leur vérification :",
        "series_pas": "Série de 30 jours de Carandía", "series_mine": "Mes séries (sur cet appareil)",
        "analysis_link": "Analyse professionnelle →", "window": "Fenêtre", "rule": "Règle", "evidence": "Preuve",
        "none_evidence": "Aucune preuve spécifique vérifiée", "traits": "Caractères", "confusions": "Confusions",
        "photo": "Photo utile", "fallback": "Si rien n’apparaît",
        "observe_t": "Observer · Terra Aperta", "observe_h": "Comment le documenter ?",
        "observe_lede": "Une note, une photo répétée ou un protocole. Tout reste sur cet appareil et tu peux annuler.",
        "free": "Note libre", "free_lede": "Pour toi seul. Jamais synchronisée ni envoyée.",
        "repeat": "Refaire une visite", "repeat_lede": "Reviens au même point avec le même cadrage.",
        "protocol": "Suivre un protocole", "where": "Où l’enregistrer",
        "cuaderno": "Ouvrir le Carnet de terrain ↗", "cuaderno_note": "Son adresse fixe s’ouvre, sans données ni provenance.",
        "ref_label": "Référence pour le Carnet :", "ref_copy": "Copier la référence", "catalog_short": "catalogue",
        "sheet": "Fiche imprimable", "local": "Commencer un relevé", "formal": "Protocole formel",
        "practice": "Pratique (sans protocole formel)", "version": "Version", "effort": "Effort", "outcomes": "Résultats possibles",
        "exclusions": "Exclusions", "review": "Révision", "custody": "Découverte fortuite", "viriditas": "Viriditas",
        "viriditas_lede": "Suivi photographique d’un rameau de hêtre. Ouvre ta campagne ou commence-la.",
        "viriditas_sheet": "Fiche de terrain bilingue (PDF)",
        "participate_t": "Participer · Terra Aperta", "participate_h": "Quelle question a besoin d’aide ?",
        "participate_eyebrow": "Questions ouvertes", "participate_lede": "Lis le protocole et la destination avant de t’engager. Tu peux accepter, refuser et changer d’avis.",
        "closed": "La participation réelle n’est pas ouverte. Cette version publique n’envoie rien : tu peux préparer et "
                  "relire une copie locale, sans la remettre.",
        "why_q": "Pourquoi c’est utile", "q_where": "Où", "q_when": "Quand", "q_zones": "Zones agrégées", "q_zones_note": "étiquettes de campagne sans tracé : la campagne, à son ouverture, dira ce que couvre chacune", "q_each": "Chaque visite", "q_all_year": "toute l’année",
        "q_own": "Ce que tu as déjà", "q_own_nojs": "Calculé sur cet appareil.",
        "q_sent": "Ce qui serait envoyé", "q_sent_text": "Aujourd’hui, rien : ce site n’envoie rien. Avec une campagne ouverte, seulement la copie que tu auras relue de chaque visite close : date, lieu comme territoire (pas un point), protocole et version, minutes, conditions et résultats, y compris « non détecté » et « non cherché ». Jamais de positions, de notes libres ni de photos.",
        "review_h": "Ce qu’il adviendrait d’une contribution",
        "review_lede": "La participation réelle n’est pas ouverte. Voici le parcours conçu et essayé uniquement avec des données fictives, pour savoir à quoi tu t’engagerais.",
        "review_steps": [
            "<b>Reçue.</b> Tu reçois un justificatif. Envoyer deux fois la même chose ne crée pas deux contributions.",
            "<b>En relecture.</b> Deux personnes la relisent séparément selon le protocole et sa version ; aucune ne voit le verdict de l’autre.",
            "<b>Acceptée ou non utilisable.</b> Si les deux concordent, c’est le résultat. Sinon elle reste en désaccord et la coordination tranche.",
            "<b>Publication.</b> Seul ce qui est accepté, avec ton accord en vigueur, entre dans un agrégat ; les petits groupes sont supprimés et aucune position n’est publiée.",
            "<b>Retrait.</b> Tu peux retirer une contribution ou ton accord quand tu veux ; elle cesse de compter dans ce qui est calculé ensuite.",
        ], "zone": "Zone agrégée", "pending": "Effort restant", "results": "Résultats",
        "no_results": "Aucun résultat publié", "dest": "Destination", "dest_none": "Aucune : pas de campagne ouverte",
        "accept": "Accepter", "decline": "Refuser",
        "analysis_t": "Analyse · Terra Aperta", "analysis_eyebrow": "Analyse", "revision": "révision", "analysis_h": "Couverture de l’eau",
        "analysis_lede": "Choisis la date de connaissance et la portée. Chaque chiffre ouvre son origine ; l’export porte un manifeste reproductible.",
        "knowledge": "Date de connaissance", "mode": "Mode", "mode_pub": "Publié jusqu’alors",
        "mode_obs": "Observé sur cette période", "basin": "Portée", "evaluated": "Évaluées", "no_data": "Sans données",
        "excluded": "Exclues", "total": "Total", "with_signal": "Avec signal", "check": "Contrôle",
        "check_ok": "La somme des catégories égale le total", "origin": "Origine", "export": "Télécharger tableaux et manifeste",
        "export_what": "Uniquement des agrégats publiés par bassin et par masse d’eau souterraine : aucune observation, position ni personne. Le manifeste indique portée, période, méthode, exclusions, sommes de contrôle et la commande qui le reproduit.",
        "sensitive": "Requête sensible", "sensitive_btn": "Demander des localisations d’espèces",
        "sensitive_block": "Bloquée : Terra Aperta ne garde ni ne publie de localisations d’espèces.",
        "hg": "Masse d’eau souterraine Champigny (HG103, code du référentiel français)", "points": "Points", "classified": "Classés", "unclassified": "Sans classe",
        "low": "Bas", "very_low": "Très bas", "edition": "Édition", "period": "Période",
        "health_t": "État du service · Terra Aperta", "health_h": "État du service",
        "health_lede": "Ce que cette page peut voir : le contenu servi par chaque producteur et son âge. L’exécution et "
                       "l’envoi de chaque robot ne sont pas observables d’ici.",
        "producer": "Producteur", "updated": "Mis à jour", "age": "Âge", "state": "État", "cause": "Cause",
        "stale": "Périmé", "fresh": "En vigueur", "days": "{n} j", "generated": "Lecture de Terra Aperta : {t}",
        "worker": "Version installée du lecteur",
        "errs": {"readme": "La fiche du projet n’a pas pu être lue", "signals": "Les signaux du projet n’ont pas pu être lus",
                 "repo": "Le dépôt n’a pas pu être consulté"},
        "origins": {"signals": "signaux", "repo": "dépôt"}, "sources_t": "Sources · Terra Aperta", "sources_h": "Sources et droits",
        "verified": "vérifiée", "to_verify": "à vérifier", "catalogue": "Catalogue du {v}",
    },
}


def col(lang: str) -> str:
    """French sets a space before «:»."""
    return " :" if lang == "fr" else ":"


def path_of(kind: str, lang: str) -> str:
    return ROUTES[lang][kind]


def other(kind: str, lang: str) -> str:
    return ROUTES["fr" if lang == "es" else "es"][kind]


def tr(d: dict | None, lang: str) -> str:
    return escape((d or {}).get(lang, ""))


def src_link(key: str | None, lang: str, up: str) -> str:
    if not key:
        return "—"
    s = catalog.SOURCES[key]
    url = s["url"] if s["url"].startswith("http") else up + s["url"]
    rel = ' rel="noopener noreferrer"' if url.startswith("http") else ""
    flag = L[lang]["verified"] if s["verified"] else L[lang]["to_verify"]
    return f'<a href="{escape(url)}"{rel}>{tr(s["name"], lang)}</a> <span class="small">({flag})</span>'


# The atlas (map, layers, time, equivalent list) and the natural calendar live in atlas.py.


def guide_html(pid: str, lang: str, up: str) -> str:
    """The landscape library of one place (also inserted in its Hoy)."""
    T = L[lang]
    items = []
    for g in catalog.GUIDES:
        if g["place"] != pid:
            continue
        st = T["status_v"] if g["status"] == "verified" else T["status_t"]
        items.append(f'<details class="guide" data-guide="{g["id"]}"><summary>{tr(catalog.TOPICS[g["topic"]], lang)} '
                     f'<span class="tag st-{g["status"]}">{st}</span></summary><p>{tr(g["text"], lang)}</p>'
                     f'<p class="small">{T["source"]}{col(lang)} {src_link(g["source"], lang, up)} · {T["scope"]}{col(lang)} {tr(g["scope"], lang)} · '
                     f'{T["author"]}{col(lang)} {escape(g["author"])} · {T["reviewed"].format(d=day(g["reviewed"], lang))} · '
                     f'{T["rights"]}{col(lang)} {escape(catalog.rights(g["rights"], lang))}</p></details>')
    return "".join(items)


def _routes_nojs(lang: str, up: str) -> str:
    T = L[lang]
    rows = []
    for r in catalog.ROUTES:
        ok = r["access"] != "unknown" and r["trace_source"] and r["reviewed"]
        rows.append(f'<li data-route="{r["id"]}"><b>{tr(r["name"], lang)}</b> · {escape(BY_ID[r["place"]].name[lang])} · '
                    f'{T["min"].format(n=r["minutes"])}<br><span class="small">{"" if ok else T["no_trace"] + ". "}'
                    f'{tr(r["note"], lang)}</span></li>')
    return f'<p class="small">{T["nojs_routes"]}</p><ul class="plain">{"".join(rows)}</ul>'


def _select(name: str, label: str, options: dict, lang: str, default: str | None = None) -> str:
    opts = "".join(f'<option value="{k}"{" selected" if k == default else ""}>{escape(v if isinstance(v, str) else v[lang])}</option>'
                   for k, v in options.items())
    return f'<label class="fld"><span>{label}</span><select name="{name}">{opts}</select></label>'


def render_explore(lang: str, docs: Path, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("explore", lang)
    up = tw._up(page)
    durations = {str(m): T["min"].format(n=m) for m in (10, 20, 45, 60, 120, 180, 240)}
    hab = {"any": T["any"], **{k: v[lang] for k, v in catalog.HABITATS.items()}}
    grp = {"any": T["any"], **{k: v[lang] for k, v in catalog.GROUPS.items()}}
    places = {"principal": T["principal_opt"], **{p.id: p.name[lang] for p in PLACES if p.id in ("es-pas", "es-luena", "fr-saint-germain")}}
    form = (f'<form class="filters-form" data-plan hidden>'
            f'<label class="fld"><span>{T["date"]}</span><input type="date" name="date"></label>'
            f'{_select("place", T["place"], places, lang)}{_select("minutes", T["duration"], durations, lang, "60")}'
            f'{_select("mobility", T["mobility"], T["mob"], lang)}{_select("habitat", T["habitat"], hab, lang)}'
            f'{_select("group", T["group"], grp, lang)}'
            f'<p class="row"><button type="button" class="btn ghost" data-week="-7">{T["prev_week"]}</button>'
            f'<button type="button" class="btn ghost" data-week="7">{T["next_week"]}</button>'
            f'<button type="submit" class="btn" data-plan-go>{T["plan_btn"]}</button></p></form>')
    documented = ""
    if catalog.DOCUMENTED_ROUTES:
        items = []
        for r in catalog.DOCUMENTED_ROUTES:
            extra = f' · {T["length"]}{col(lang)} {escape(r["length"])}' if r.get("length") else ""
            items.append(f'<li data-documented="{r["id"]}"><b>{tr(r["name"], lang)}</b> · {escape(BY_ID[r["place"]].name[lang])}{extra}<br>'
                         f'<span class="small">{tr(r["note"], lang)} {T["source"]}{col(lang)} {src_link(r["source"], lang, up)} · '
                         f'{T["consulted"].format(d=day(r["reviewed"], lang))}</span></li>')
        documented = (f'<h3>{T["documented"]}</h3><p class="small">{T["documented_lede"]}</p>'
                      f'<ul class="plain">{"".join(items)}</ul>')
    library = "".join(f'<h3>{escape(p.name[lang])}</h3>{guide_html(p.id, lang, up)}' for p in PLACES
                      if any(g["place"] == p.id for g in catalog.GUIDES))
    body = f"""<main class="platform explore" id="main">
<div class="title"><div><p class="eyebrow">Terra Aperta <span>/</span> {T["atlas"]}</p><h1>{T["explore_h"]}</h1></div>
<p class="lede">{T["explore_lede"]}</p></div>
{atlas.atlas_html(lang, docs, up, src_link)}
<nav class="jump" aria-label="{T["jump"]}"><span class="small">{T["jump"]}{col(lang)}</span><a href="#calendario">{T["jump_cal"]}</a>
<a href="#salidas">{T["jump_out"]}</a><a href="#biblioteca">{T["jump_lib"]}</a><a href="#series">{T["jump_ser"]}</a></nav>
{atlas.calendar_html(lang, up, src_link)}
<section id="salidas" aria-labelledby="h-plan"><h2 id="h-plan">{T["plan"]}</h2><p class="small">{T["plan_lede"]}</p>
{form}<div class="cards" data-plan-out aria-live="polite"></div><noscript>{_routes_nojs(lang, up)}</noscript><div data-plan-nojs>{_routes_nojs(lang, up)}</div>
{documented}</section>
<section id="biblioteca" aria-labelledby="h-lib"><h2 id="h-lib">{T["library"]}</h2>
{library}
</section>
<section id="series" aria-labelledby="h-ser"><h2 id="h-ser">{T["series"]}</h2><ul class="plain">
<li><a href="{up}{tw.path_of("place", lang, "es-pas")}#serie">{T["series_pas"]}</a></li>
<li><a href="{up}{path_of("observe", lang)}#viriditas">{T["series_mine"]}</a></li></ul>
<p><a class="btn ghost" href="{up}{path_of("analysis", lang)}">{T["analysis_link"]}</a></p></section>
</main>"""
    return tw._shell(lang, page, other("explore", lang), "explore", T["explore_t"], body, tw._edition_foot(lang, up, ed),
                     scripts=("atlas.js", "beta-mapa.js"), styles=("beta-mapa.css",))


def _protocol_card(p: dict, lang: str, up: str) -> str:
    T = L[lang]
    kind = T["formal"] if p["formal"] else T["practice"]
    fields = "".join(f'<li>{tr(f["label"], lang)}{" (" + escape(monitoring.unit(f, lang)) + ")" if f.get("unit") else ""}</li>'
                     for f in p["fields"])
    effort = ", ".join(tr(f["label"], lang) for f in p["effort"]) or "—"
    ref = f'Terra Aperta · {tr(p["name"], lang)} ({p["id"]}) · v{p["version"]} · {T["catalog_short"]} {catalog.CATALOG_VERSION}'
    return (f'<article class="card proto" id="p-{p["id"]}" data-protocol="{p["id"]}">'
            f'<p class="eyebrow">{kind} <span>/</span> {T["version"]} {escape(p["version"])}</p><h3>{tr(p["name"], lang)}</h3>'
            f'<p>{tr(p["instructions"], lang)}</p><ul class="plain small">{fields}</ul>'
            f'<p class="small"><b>{T["effort"]}{col(lang)}</b> {effort}</p><p class="small"><b>{T["exclusions"]}{col(lang)}</b> {tr(p["exclusions"], lang)}</p>'
            f'<p class="row"><button type="button" class="btn" data-start="{p["id"]}" hidden>{T["local"]}</button>'
            f'<button type="button" class="btn ghost" data-print="{p["id"]}" hidden>{T["sheet"]}</button></p>'
            # What to write in the Cuaderno next to an observation made with this protocol: public identifiers only
            # (protocol, version, catalogue edition and, when known, the public place); never a note or a position.
            f'<p class="small cuaderno-ref">{T["ref_label"]} <code id="ref-{p["id"]}" data-ref-base="{escape(ref)}">{escape(ref)}</code> '
            f'<button type="button" class="btn ghost" data-copy="ref-{p["id"]}" hidden>{T["ref_copy"]}</button>'
            f' <span class="small" role="status" data-ref-state></span></p>'
            f'<div data-form="{p["id"]}"></div></article>')


def render_observe(lang: str, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("observe", lang)
    up = tw._up(page)
    # Until a territory's wildlife channel is verified the task is not offered as a tile (it would end in «to verify»);
    # the section and its 112 stay reachable by its address.
    custody_flag = ' data-custody-unverified' if all(v["status"] != "verified" for v in CUSTODY_CHANNELS.values()) else ""
    custody = "".join(f'<li><b>{tr(v["name"], lang)}</b>{" :" if lang == "fr" else ":"} {tr(v["note"], lang)}</li>' for v in CUSTODY_CHANNELS.values())
    protos = "".join(_protocol_card(p, lang, up) for p in PROTOCOLS)
    outcomes = ", ".join(tr(v, lang) for v in OUTCOMES.values())
    body = f"""<main class="platform observe" id="main">
<div class="title"><div><p class="eyebrow">Terra Aperta <span>/</span> {T["protocol"]}</p><h1>{T["observe_h"]}</h1></div>
<p class="lede">{T["observe_lede"]}</p></div>
{monitoring.jump_html(lang)}
<div class="blocks three" id="anotar">
<div class="block"><p class="eyebrow">01</p><h3>{T["free"]}</h3><p class="small">{T["free_lede"]}</p>
<div data-free-note></div></div>
<div class="block"><p class="eyebrow">02</p><h3>{T["repeat"]}</h3><p class="small">{T["repeat_lede"]}</p><div data-repeat></div></div>
<div class="block"><p class="eyebrow">03</p><h3>{T["where"]}</h3>
<p class="links"><a href="{tw.CUADERNO}" target="_blank" rel="noopener noreferrer">{T["cuaderno"]}</a></p>
<p class="small">{T["cuaderno_note"]}</p>
<p class="links"><a href="{up}plataforma/viriditas-2027-ficha.pdf">{T["viriditas_sheet"]}</a></p></div>
</div>
{monitoring.photos_html(lang)}
<section id="viriditas" aria-labelledby="h-vir"><h2 id="h-vir">{T["viriditas"]}</h2><p class="small">{T["viriditas_lede"]}</p>
{monitoring.stages_html(lang)}
<div data-viriditas></div></section>
<section id="protocolos" aria-labelledby="h-pro"><h2 id="h-pro">{T["protocol"]}</h2><p class="small">{T["outcomes"]}{col(lang)} {outcomes}</p>
<div class="cards">{protos}</div></section>
{monitoring.compare_html(lang)}
<section id="hallazgo" aria-labelledby="h-cus"{custody_flag}><h2 id="h-cus">{T["custody"]}</h2><ul class="plain small">{custody}</ul></section>
{monitoring.data_html(lang)}
</main>"""
    return tw._shell(lang, page, other("observe", lang), "observe", T["observe_t"], body, tw._edition_foot(lang, up, ed),
                     scripts=("seguimiento.js", "beta-observar.js"), styles=("beta-observar.css",))


def _window(w: dict, lang: str, T: dict) -> str:
    """'02-01'..'06-15' -> «del 1 de febrero al 15 de junio»; the whole year says so."""
    if (w["from"], w["to"]) == ("01-01", "12-31"):
        return T["q_all_year"]
    a, b = day("2000-" + w["from"], lang, year=False), day("2000-" + w["to"], lang, year=False)
    return f"du {a} au {b}" if lang == "fr" else f"del {a} al {b}"


def render_participate(lang: str, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("participate", lang)
    up = tw._up(page)
    qs = []
    for q in catalog.QUESTIONS:
        proto = next(p for p in PROTOCOLS if p["id"] == q["protocol"])
        qs.append(f'<article class="card q" data-question="{q["id"]}"><p class="eyebrow">{tr(proto["name"], lang)}</p>'
                  f'<h3>{tr(q["text"], lang)}</h3><dl class="facts"><dt>{T["why_q"]}</dt><dd>{tr(q["why"], lang)}</dd>'
                  f'<dt>{T["q_where"]}</dt><dd>{", ".join(BY_ID[p].name[lang] for p in q["places"])}</dd>'
                  f'<dt>{T["q_when"]}</dt><dd>{_window(q["window"], lang, T)}</dd>'
                  f'<dt>{T["q_each"]}</dt><dd>{q["minutes"]} min</dd>'
                  f'<dt>{T["q_zones"]}</dt><dd data-zones="{q["id"]}">{", ".join(q["zones"])} · {T["q_zones_note"]}</dd>'
                  f'<dt>{T["q_own"]}</dt><dd data-own-effort="{proto["id"]}">{T["q_own_nojs"]}</dd>'
                  f'<dt>{T["q_sent"]}</dt><dd data-q-sent>{T["q_sent_text"]}</dd>'
                  f'<dt>{T["dest"]}</dt><dd>{T["dest_none"]}</dd><dt>{T["results"]}</dt><dd>{T["no_results"]}</dd></dl>'
                  f'<p><a href="{up}{path_of("observe", lang)}#p-{proto["id"]}">{tr(proto["name"], lang)} · {T["version"]} {proto["version"]}</a></p>'
                  f'<p class="row" data-commit="{q["id"]}" hidden><button type="button" class="btn" data-answer="accept">{T["accept"]}</button>'
                  f'<button type="button" class="btn ghost" data-answer="decline">{T["decline"]}</button>'
                  f'<span class="small" data-commit-state role="status"></span></p></article>')
    body = f"""<main class="platform participate" id="main">
<div class="title"><div><p class="eyebrow">Terra Aperta <span>/</span> {T["participate_eyebrow"]}</p><h1>{T["participate_h"]}</h1></div></div>
<p class="lede">{T["participate_lede"]}</p>
<p class="state" data-public-closed>{T["closed"]}</p>
<div data-lab-gateway hidden></div>
<div class="cards">{"".join(qs)}</div>
<section aria-labelledby="h-review"><h2 id="h-review">{T["review_h"]}</h2><p class="small">{T["review_lede"]}</p>
<ol class="steps">{"".join(f"<li>{s}</li>" for s in T["review_steps"])}</ol></section>
</main>"""
    return tw._shell(lang, page, other("participate", lang), "participate", T["participate_t"], body,
                     tw._edition_foot(lang, up, ed))


def analysis_data(docs: Path) -> dict:
    """Coverage of water at each published revision: the knowledge date is a revision, never a later correction."""
    root = docs / "ediciones"
    index = json.loads((root / "index.json").read_text(encoding="utf-8"))
    out = []
    for d in sorted(index["editions"]):
        for r in index["editions"][d]["revisions"]:
            f = root / d / f"r{r['revision']}" / "edicion.json"
            ed = json.loads(f.read_text(encoding="utf-8"))
            raw = f.read_bytes()
            item = {"date": d, "revision": r["revision"], "emitted": r["emitted"], "file": f"ediciones/{d}/r{r['revision']}/edicion.json",
                    "sha256": hashlib.sha256(raw).hexdigest(), "coverage": None, "hg103": None}
            cov = tw.evidence_for(ed, "caudal-ecologico/coverage")
            if cov and cov.get("magnitude"):
                item["coverage"] = {"by_basin": cov["magnitude"]["by_basin"], "period": [cov["time"]["period_start"], cov["time"]["period_end"]],
                                    "provenance": cov["provenance"]}
            hg = tw.evidence_for(ed, "acuiferos-francia/HG103")
            if hg and hg.get("magnitude"):
                item["hg103"] = {**hg["magnitude"], "month": hg["time"].get("month"), "provenance": hg["provenance"]}
            out.append(item)
    return {"schema": "terra-aperta/analisis/1", "revisions": out}


# The confederations that publish the figures; the tables and the manifest keep the identifiers.
BASIN_NAMES = {"cantabrico": "Cantábrico", "guadalquivir": "Guadalquivir", "guadiana": "Guadiana", "jucar": "Júcar"}


def render_analysis(lang: str, docs: Path, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("analysis", lang)
    up = tw._up(page)
    data = analysis_data(docs)
    latest = data["revisions"][-1]
    colon = " :" if lang == "fr" else ":"
    rows = []
    for basin, c in (latest["coverage"] or {}).get("by_basin", {}).items():
        tot = c["evaluated"] + c["no_data"] + c["excluded"]
        rows.append(f'<tr><th scope="row">{escape(BASIN_NAMES.get(basin, basin))}</th><td>{c["evaluated"]}</td><td>{c["no_data"]}</td>'
                    f'<td>{c["excluded"]}</td><td>{tot}</td><td>{c["with_signal"]}</td></tr>')
    opts = "".join(f'<option value="{i}"{" selected" if i == len(data["revisions"]) - 1 else ""}>{day(r["date"], lang)} · {T["revision"]} {r["revision"]}</option>' for i, r in enumerate(data["revisions"]))
    blob = json.dumps({**data, "names": BASIN_NAMES, "t": {"revision": T["revision"], "period": T["period"]}}, ensure_ascii=False).replace("</", "<\\/")
    body = f"""<main class="platform analysis" id="main">
<div class="title"><div><p class="eyebrow">{T["analysis_eyebrow"]} <span>/</span> {T["edition"]}</p><h1>{T["analysis_h"]}</h1></div></div>
<p class="lede">{T["analysis_lede"]}</p>
<form class="filters-form" data-analysis>
<label class="fld"><span>{T["knowledge"]}</span><select name="rev">{opts}</select></label>
<label class="fld"><span>{T["mode"]}</span><select name="mode"><option value="published">{T["mode_pub"]}</option>
<option value="observed">{T["mode_obs"]}</option></select></label></form>
<p class="small" data-analysis-meta></p>
<div class="tbl"><table class="data" data-coverage><caption>{T["analysis_h"]} · {T["evaluated"]} + {T["no_data"]} + {T["excluded"]} = {T["total"]}</caption>
<thead><tr><th>{T["basin"]}</th><th>{T["evaluated"]}</th><th>{T["no_data"]}</th><th>{T["excluded"]}</th><th>{T["total"]}</th><th>{T["with_signal"]}</th></tr></thead>
<tbody>{"".join(rows)}</tbody></table></div>
<p class="small" data-check>{T["check"]}{colon} {T["check_ok"]}</p>
<div class="tbl"><table class="data" data-hg><caption>{T["hg"]}</caption><thead><tr><th>{T["points"]}</th><th>{T["classified"]}</th>
<th>{T["unclassified"]}</th><th>{T["low"]}</th><th>{T["very_low"]}</th></tr></thead><tbody></tbody></table></div>
<p class="small origin" data-origin><a href="{up}{latest["file"]}">{T["origin"]}{colon} {latest["file"]}</a> · sha256 <code>{latest["sha256"][:16]}…</code></p>
<p class="row"><button type="button" class="btn" data-export hidden>{T["export"]}</button></p>
<p class="small">{T["export_what"]}</p><p class="small" role="status" data-export-say></p>
{own_analysis.html(lang)}
<section aria-labelledby="h-sens"><h2 id="h-sens">{T["sensitive"]}</h2>
<p class="row"><button type="button" class="btn ghost" data-sensitive hidden>{T["sensitive_btn"]}</button></p>
<p class="state" data-sensitive-out role="status" hidden>{T["sensitive_block"]}</p></section>
<script type="application/json" id="analysis-data">{blob}</script>
</main>"""
    return tw._shell(lang, page, other("analysis", lang), "analysis", T["analysis_t"], body, tw._edition_foot(lang, up, ed), scripts=("analisis.js",))


_SHORT = {"es": ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
          "fr": ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]}


def _stamp(iso: str, lang: str) -> str:
    """'2026-12-19T10:58:00+00:00' -> «19 dic 2026, 10:58» / «19 déc. 2026, 10 h 58» (UTC), as a <time> element."""
    t = datetime.fromisoformat(iso)
    mon = _SHORT[lang][t.month - 1]
    text = f"{t.day} {mon} {t.year}, " + (f"{t.hour} h {t:%M}" if lang == "fr" else f"{t:%H:%M}")
    return f'<time datetime="{escape(iso)}">{text}</time>'


PROJECT_NAMES = {p.slug: p.name for p in projects.PROJECTS}


def render_health(lang: str, docs: Path, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("health", lang)
    up = tw._up(page)
    st = json.loads((docs / "estado.json").read_text(encoding="utf-8"))
    gen = datetime.strptime(st["generated"], "%Y-%m-%dT%H:%MZ")
    rows = []
    for p in st["projects"]:
        upd = p.get("updated")
        age = "—"
        if upd:
            age = T["days"].format(n=(gen - datetime.fromisoformat(upd).replace(tzinfo=None)).days)
        state = T["stale"] if p.get("stale") else T["fresh"]
        cause = ", ".join(T["errs"].get(e, e) for e in p.get("errors") or []) or "—"
        name = (PROJECT_NAMES.get(p["slug"]) or {}).get(lang) or p["slug"]
        origin = T["origins"].get(p.get("updated_from"), p.get("updated_from")) or "—"
        rows.append(f'<tr><th scope="row">{escape(name)}</th><td>{_stamp(upd, lang) if upd else "—"}</td><td>{age}</td>'
                    f'<td>{state}</td><td>{escape(cause)}</td><td>{escape(origin)}</td></tr>')
    sw = (docs / "sw.js").read_text(encoding="utf-8")
    rel = re.search(r"terra-aperta-release-([0-9a-f?]+)", sw)
    body = f"""<main class="platform health" id="main">
<div class="title"><div><p class="eyebrow">Terra Aperta</p><h1>{T["health_h"]}</h1></div></div>
<p class="lede">{T["health_lede"]}</p><p class="small">{T["generated"].format(t=moment(gen, lang))} · {T["worker"]}{col(lang)} <code data-release>{escape(rel.group(1) if rel else "—")}</code></p>
<div class="tbl"><table class="data"><thead><tr><th>{T["producer"]}</th><th>{T["updated"]}</th><th>{T["age"]}</th><th>{T["state"]}</th>
<th>{T["cause"]}</th><th>{T["source"]}</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
</main>"""
    return tw._shell(lang, page, other("health", lang), "health", T["health_t"], body, tw._edition_foot(lang, up, ed))


def render_sources(lang: str, ed: dict | None) -> str:
    T = L[lang]
    page = path_of("sources", lang)
    up = tw._up(page)
    rows = "".join(f'<tr><th scope="row">{src_link(k, lang, up)}</th><td>{escape(catalog.rights(s["rights"], lang))}</td>'
                   f'<td>{T["verified"] if s["verified"] else T["to_verify"]}</td></tr>' for k, s in catalog.SOURCES.items())
    body = f"""<main class="platform sources" id="main">
<div class="title"><div><p class="eyebrow">{T["catalogue"].format(v=day(catalog.CATALOG_VERSION[:10], lang))}</p><h1>{T["sources_h"]}</h1></div></div>
<div class="tbl"><table class="data"><thead><tr><th>{T["source"]}</th><th>{T["rights"]}</th><th>{T["state"]}</th></tr></thead>
<tbody>{rows}</tbody></table></div>
<p class="links"><a href="{up}territorios/fuentes.json">territorios/fuentes.json</a> · <a href="{up}plataforma/catalogo.json">plataforma/catalogo.json</a></p>
</main>"""
    return tw._shell(lang, page, other("sources", lang), "sources", T["sources_t"], body, tw._edition_foot(lang, up, ed))


def _latest_edition(docs: Path) -> dict | None:
    index_file = docs / "ediciones" / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {"editions": {}}
    cur = tw.latest(index)
    return json.loads((docs / "ediciones" / cur[0] / f"r{cur[1]}" / "edicion.json").read_text(encoding="utf-8")) if cur else None


def write(docs: Path) -> list[Path]:
    """Platform pages and the public catalogue. Deterministic for fixed inputs (catalogue, edition, estado.json)."""
    ed = _latest_edition(docs)
    out = []

    def put(rel: str, html: str) -> None:
        f = docs / rel / "index.html"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(html.encode("utf-8"))
        out.append(f)

    (docs / "plataforma").mkdir(exist_ok=True)
    cat = docs / "plataforma" / "catalogo.json"
    cat.write_bytes(json.dumps(catalog.public_catalog(), ensure_ascii=False, indent=1, sort_keys=True).encode("utf-8"))
    out.append(cat)
    # The plates of the calendar cards (own schematic drawings) and the documented traces, for the pages that show a
    # stop or draw a walk without carrying every drawing in their own HTML.
    from .illustrations import CARD_ART
    plates = docs / "plataforma" / "laminas.json"
    plates.write_bytes(json.dumps(CARD_ART, ensure_ascii=False, indent=0, sort_keys=True).encode("utf-8"))
    out.append(plates)
    traces = docs / "plataforma" / "trazados.json"
    traces.write_bytes(json.dumps(json.loads((Path(__file__).with_name("traces.json")).read_text(encoding="utf-8")),
                                  ensure_ascii=False, sort_keys=True).encode("utf-8"))
    out.append(traces)
    # What each project of the portfolio knows about each place (terra/platform/portfolio.json: read from the
    # projects' own published files, with the day it was read). Only aggregates by municipality, station or department.
    pf = Path(__file__).with_name("portfolio.json")
    data = json.loads(pf.read_text(encoding="utf-8")) if pf.exists() else {"read_on": None, "places": {}}
    from ..projects import PROJECTS
    meta = {p.slug: {"name": p.name, "url": p.url} for p in PROJECTS}
    for rows in data["places"].values():
        for r in rows:
            r.update(meta.get(r["project"], {}))
    port = docs / "plataforma" / "cartera.json"        # always written: the worker keeps it with the shell
    port.write_bytes(json.dumps(data, ensure_ascii=False, sort_keys=True).encode("utf-8"))
    out.append(port)
    from .sync_contract import contract
    sc = docs / "plataforma" / "contrato-sincronizacion.json"
    sc.write_bytes(json.dumps(contract(), ensure_ascii=False, indent=1, sort_keys=True).encode("utf-8"))
    out.append(sc)
    # Public service configuration: off unless terra/platform/servicio.json names a project. A refused one stops here.
    from . import service
    out.append(service.write(docs))
    for lang in ("es", "fr"):
        put(path_of("explore", lang), render_explore(lang, docs, ed))
        put(path_of("observe", lang), render_observe(lang, ed))
        put(path_of("participate", lang), render_participate(lang, ed))
        put(path_of("analysis", lang), render_analysis(lang, docs, ed))
        put(path_of("health", lang), render_health(lang, docs, ed))
        put(path_of("sources", lang), render_sources(lang, ed))
    return out
