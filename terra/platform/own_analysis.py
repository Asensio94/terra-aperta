"""Análisis: the section about the person's own visits (coverage, where visits are missing, export).

The page carries the words; docs/analisis.js does the work on the device. Nothing here is data about a place.
"""
from __future__ import annotations

import json

from ..places import PLACES
from . import catalog, protocols

L = {
    "es": {
        "h": "Mis visitas: cobertura y huecos",
        "lede": "Tus visitas cerradas, por lugar y por mes. Sirve para decidir dónde volver, no para decir qué hay: "
                "un mes sin visita es esfuerzo que falta, nunca una ausencia.",
        "nojs": "Esta sección trabaja con las visitas guardadas en este dispositivo y necesita JavaScript.",
        "t": {
            "months": "ene feb mar abr may jun jul ago sep oct nov dic", "year": "Año", "place": "Lugar", "all": "Todos",
            "visit": "visita cerrada", "visits": "visitas cerradas", "only_here": "Solo lo que hay en este dispositivo.",
            "cov_caption": "Visitas cerradas por lugar y mes, {y}", "effort": "Esfuerzo",
            "gaps_h": "¿Dónde faltan visitas?",
            "gaps_lede": "Meses del año, hasta el actual incluido, sin ninguna visita cerrada tuya, en tus lugares guardados y en los que has "
                         "visitado. No es un mapa de esfuerzo colectivo.",
            "missing": "faltan {n} de {of} meses:", "no_gap": "ningún mes sin visita.", "future": "el año aún no ha empezado.",
            "empty": "Aún no hay visitas cerradas ni lugares guardados con esta identidad. Guarda un lugar o registra una visita en Observar.",
            "export_h": "Exportar mis visitas",
            "export_lede": "Una tabla y su manifiesto: ámbito, periodo, protocolos y versiones, esfuerzo, cobertura por meses, "
                           "exclusiones y suma de comprobación.",
            "in_table": "Lleva: fecha, lugar (un territorio, no un punto), protocolo y versión, minutos, condiciones, completitud, paradas y resultados.",
            "not_in_table": "No lleva nunca: posiciones, notas libres, fotos, cuenta ni los campos de cada registro.",
            "confirm": "He revisado qué lleva la tabla y quiero descargarla.", "download": "Descargar tabla y manifiesto",
            "nothing": "No hay visitas cerradas en esta selección: no hay nada que exportar.",
            "done": "Descargadas {n} filas. Suma de la tabla: {h}…",
            "protocol": "Protocolo", "all_versions": "todas las versiones", "no_version": "sin versión",
            "cmp_h": "Comparar dos periodos", "cmp_lede": "El mismo protocolo, en la misma versión, en el lugar elegido arriba. Se cuentan paradas por resultado: ninguna es prueba de ausencia.",
            "per_a": "Periodo A", "per_b": "Periodo B", "from": "desde", "to": "hasta", "cmp_go": "Comparar", "period": "Periodo", "dates": "Fechas",
            "visits_h": "Visitas", "complete_h": "Completas", "months_h": "Meses con visita", "detected_h": "Detectado / paradas buscadas",
            "share_h": "Proporción con detección",
            "cmp_ok": "Comparables: mismo protocolo y versión. La proporción solo cuenta paradas buscadas (detectado o busqué y no detecté).",
            "cmp_effort": "Ojo: el esfuerzo no es el mismo (B dedicó {x} veces los minutos de A); una proporción distinta puede deberse a eso.",
            "cmp_c_places": "Los lugares no son los mismos en los dos periodos: la mezcla de lugares puede explicar la diferencia.",
            "cmp_c_zero_effort": "Un periodo no tiene minutos anotados: no se puede comparar el esfuerzo.",
            "cmp_c_ecology": "Mismo protocolo y versión no garantizan que los periodos sean comparables en lo ecológico (tiempo, estación, origen de cada visita).",
            "cmp_empty": "Uno de los dos periodos no tiene visitas cerradas con ese protocolo: no hay comparación.",
            "cmp_mixed_protocols": "Hay más de un protocolo o versión en un periodo: no se comparan.",
            "cmp_different_protocols": "Los periodos usan protocolos o versiones distintos: no se comparan.",
            "cmp_no_version": "Las visitas no llevan versión del protocolo: no se puede asegurar que sean comparables.",
            "cmp_bad_dates": "Revisa las fechas: cada periodo necesita un inicio y un final, y el inicio no puede ser posterior.",
        },
    },
    "fr": {
        "h": "Mes visites : couverture et manques",
        "lede": "Tes visites closes, par lieu et par mois. Cela sert à décider où revenir, pas à dire ce qu’il y a : "
                "un mois sans visite est un effort qui manque, jamais une absence.",
        "nojs": "Cette section travaille avec les visites gardées sur cet appareil et a besoin de JavaScript.",
        "t": {
            "months": "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.", "year": "Année", "place": "Lieu", "all": "Tous",
            "visit": "visite close", "visits": "visites closes", "only_here": "Seulement ce qui se trouve sur cet appareil.",
            "cov_caption": "Visites closes par lieu et par mois, {y}", "effort": "Effort",
            "gaps_h": "Où manque-t-il des visites ?",
            "gaps_lede": "Mois de l’année, jusqu’au mois en cours inclus, sans aucune visite close de ta part, dans tes lieux enregistrés et ceux que tu as "
                         "visités. Ce n’est pas une carte de l’effort collectif.",
            "missing": "il manque {n} mois sur {of} :", "no_gap": "aucun mois sans visite.", "future": "l’année n’a pas encore commencé.",
            "empty": "Pas encore de visite close ni de lieu enregistré avec cette identité. Enregistre un lieu ou note une visite dans Observer.",
            "export_h": "Exporter mes visites",
            "export_lede": "Un tableau et son manifeste : portée, période, protocoles et versions, effort, couverture par mois, "
                           "exclusions et somme de contrôle.",
            "in_table": "Il contient : date, lieu (un territoire, pas un point), protocole et version, minutes, conditions, complétude, arrêts et résultats.",
            "not_in_table": "Il ne contient jamais : positions, notes libres, photos, compte ni les champs de chaque relevé.",
            "confirm": "J’ai vérifié ce que contient le tableau et je veux le télécharger.", "download": "Télécharger tableau et manifeste",
            "nothing": "Aucune visite close dans cette sélection : rien à exporter.",
            "done": "{n} lignes téléchargées. Somme du tableau : {h}…",
            "protocol": "Protocole", "all_versions": "toutes les versions", "no_version": "sans version",
            "cmp_h": "Comparer deux périodes", "cmp_lede": "Le même protocole, dans la même version, au lieu choisi plus haut. On compte des arrêts par résultat : aucun n’est une preuve d’absence.",
            "per_a": "Période A", "per_b": "Période B", "from": "du", "to": "au", "cmp_go": "Comparer", "period": "Période", "dates": "Dates",
            "visits_h": "Visites", "complete_h": "Complètes", "months_h": "Mois avec visite", "detected_h": "Détecté / arrêts cherchés",
            "share_h": "Proportion avec détection",
            "cmp_ok": "Comparables : même protocole et même version. La proportion ne compte que les arrêts cherchés (détecté ou cherché sans détecter).",
            "cmp_effort": "Attention : l’effort n’est pas le même (B a consacré {x} fois les minutes de A) ; une proportion différente peut en venir.",
            "cmp_c_places": "Les lieux ne sont pas les mêmes sur les deux périodes : le mélange de lieux peut expliquer la différence.",
            "cmp_c_zero_effort": "Une période n’a aucune minute notée : l’effort ne peut pas être comparé.",
            "cmp_c_ecology": "Même protocole et même version ne garantissent pas que les périodes soient comparables sur le plan écologique (météo, saison, origine de chaque visite).",
            "cmp_empty": "L’une des deux périodes n’a aucune visite close avec ce protocole : pas de comparaison.",
            "cmp_mixed_protocols": "Une période mélange plusieurs protocoles ou versions : pas de comparaison.",
            "cmp_different_protocols": "Les périodes utilisent des protocoles ou des versions différents : pas de comparaison.",
            "cmp_no_version": "Les visites ne portent pas de version du protocole : impossible d’assurer qu’elles sont comparables.",
            "cmp_bad_dates": "Vérifie les dates : chaque période a besoin d’un début et d’une fin, et le début ne peut pas être postérieur.",
        },
    },
}


def html(lang: str) -> str:
    T = L[lang]
    data = {"schema": "terra-aperta/analisis-propio/1", "lang": lang, "catalog": catalog.CATALOG_VERSION,
            "places": {p.id: p.name[lang] for p in PLACES}, "t": T["t"],
            "protocols": {x["id"]: x["name"][lang] for x in protocols.PROTOCOLS}}
    return (f'<section id="mis-visitas" aria-labelledby="h-own"><h2 id="h-own">{T["h"]}</h2><p class="small">{T["lede"]}</p>'
            f'<div data-own-analysis><p class="state" data-own-nojs>{T["nojs"]}</p></div>'
            '<script type="application/json" id="own-analysis-data">'
            + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script></section>")
