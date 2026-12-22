"""Terra Aperta by places (design/07-lugares.md): Hoy per place, Mis lugares, Atlas and Estoy aquí.

Every page is drawn from the latest citable edition (docs/ediciones) and the closed catalogue
(places.py), in Spanish and French, and works without scripts: real links, native <details>,
no button that does nothing. docs/lugares.js adds the saved places, the search and the copy
button; whatever needs a script is written `hidden` and only shown by it.

What this delivery does not draw, and why, is said on the page: no daily curve without a
traceable series in the edition, no map without verified rights and geometry, no position
without verified boundaries.
"""
from __future__ import annotations

import json
from datetime import datetime
from html import escape
from pathlib import Path

from .edition_web import rev_url
from .i18n import MONTHS, day
from .logo import favicon_link
from .places import BY_ID, PLACES, RIVERS, STORAGE_KEY, Place, haystack
from .web import ACCENT, ACCENT_DARK

CUADERNO = "https://asensio94.github.io/cuaderno-campo/"

ROUTES = {
    "es": {"home": "", "places": "lugares/", "place": "lugares/{id}/", "atlas": "atlas/", "here": "aqui/",
           "archive": "ediciones/", "method": "metodo.html", "saved": "#guardados",
           "explore": "explorar/", "observe": "observar/", "participate": "participar/", "analysis": "analisis/",
           "health": "estado-servicio/", "sources": "fuentes/"},
    "fr": {"home": "fr/", "places": "fr/lieux/", "place": "fr/lieux/{id}/", "atlas": "fr/atlas/", "here": "fr/ici/",
           "archive": "ediciones/fr/", "method": "fr/methode.html", "saved": "fr/#guardados",
           "explore": "fr/explorer/", "observe": "fr/observer/", "participate": "fr/participer/", "analysis": "fr/analyse/",
           "health": "fr/etat-du-service/", "sources": "fr/sources/"},
}

TX = {
    "es": {
        "nav": ("Hoy", "Atlas", "Estoy aquí", "Cuaderno de Campo ↗"), "atlas_fr": "Atlas",
        "dest": ("Hoy", "Explorar", "Observar", "Participar", "Mi mundo"), "participate": "Participar",
        "sub2": ("Directorio", "Fuentes", "Estado del servicio", "Análisis", "Atlas del Pas"),
        "nav_aria": "Navegación principal", "skip": "Saltar al contenido", "sub_aria": "Accesos secundarios", "more": "Más",
        "mine": "Mis lugares", "sub": ("Ediciones", "Guardados", "Método"), "switch": "Français",
        "search": "Buscar un lugar", "search_ph": "Vejorís, Saint-Germain, Champigny…",
        "add": "Añadir lugar", "change": "Cambiar lugar",
        "save": "Guardar lugar", "principal_btn": "Hacer principal", "remove": "Quitar",
        "principal": "Lugar principal", "saved_tag": "Guardado",
        "empty": "Aún no has guardado ningún lugar", "session": "Solo durante esta visita",
        "general": "Ver edición general", "outside": "Lugar fuera del piloto",
        "back": "Volver a {p}", "follow": "Seguir el agua", "secondary": "Red secundaria", "atlas_pas": "Atlas del Pas",
        "around": "Alrededores", "covers": "¿Qué cubren estos datos?",
        "no_data": "Sin dato", "no_coverage": "Sin cobertura", "short": "Serie insuficiente",
        "provisional": "Dato provisional", "last_valid": "Último dato válido", "failed": "Fuente no disponible",
        "copy": "Copiar cita", "copied": "Cita copiada", "no_cite": "Sin edición citable",
        "outing": "Para la salida", "mount": "El monte", "veg": "Vegetación",
        "since": "¿Qué ha cambiado desde tu última visita?",
        "welcome_q": "¿Qué lugar quieres", "welcome_q2": "conocer mejor?",
        "welcome_lede": "Tu primera elección será tu lugar principal. Podrás cambiarlo cuando quieras.",
        "first_steps": "Primeros pasos", "yours": "Tus territorios",
        "mine_lede": "Pulsa Hoy para volver al principal. Explorar otro lugar no sustituye al tuyo.",
        "catalog": "Lugares del piloto", "stored": "Guardados en este navegador",
        "your_principal": "Tu lugar principal", "open": "Abrir edición →",
        "stored_note": "Favoritos guardados en este navegador. Los favoritos de proyectos de la portada no cambian.",
        "how_general": "Para volver a la edición general sin borrar tus lugares, usa «Ver edición general» o el "
                       "logotipo: los lugares guardados se conservan.",
        "edition": "Edición del {d} · Revisión {r}", "rev": "Revisión {r}", "emitted": "Emitida a las {t} UTC",
        "river": "El río", "nappe": "El acuífero", "place": "Este lugar",
        "rise_h": "El Pas vuelve a subir tras {n} días de descenso",
        "change_lede": "El caudal medio pasó de {a} a {b} m³/s entre el {d1} y el {d2}.",
        "keeps_above": "Sigue por encima del mínimo ecológico de {m} m³/s.",
        "is_above": "Está por encima del mínimo ecológico de {m} m³/s.",
        "is_below": "Está por debajo del mínimo ecológico de {m} m³/s.",
        "counts": "En 30 días, el caudal medio quedó {a} días bajo el mínimo y {b} si se aplica el margen del 5 %.",
        "gaps": "{g} y {p} en la serie: no se interpolan.",
        "gap_missing": ("día sin dato", "días sin dato"), "gap_partial": ("parcial", "parciales"),
        "series_link": "Ver la serie de 30 días",
        "th": ("Día", "Media (m³/s)", "Lecturas", "Mínimo (m³/s)", "Estado"),
        "states": {"complete": "Completo", "partial": "Parcial", "missing": "Sin dato"},
        "min_label": "Mínimo · {m}", "margin_label": "Margen del proyecto (−5 %) · {m}",
        "curve_alt": "Medias diarias en Carandía del {s} al {e}. La serie de 30 días da cada valor.",
        "series_src": "Serie: {a}. Revisión {c} del repositorio, huella SHA-256 {h}…",
        "series_attr": {},
        "license": "Licencia de los datos derivados", "permalink": "Fichero en esa revisión",
        "no_series": "Serie diaria de Carandía (cantabrico-1216) no disponible en esta revisión.",
        "bars_cap": "Carandía · Caudal medio diario del {s} al {e}",
        "prev_day": "{v} m³/s de media el {d}. El día anterior registró {p} m³/s.",
        "num": ("cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"),
        "flow_h_above": "El Pas en Carandía, por encima del caudal mínimo",
        "flow_h_below": "El Pas en Carandía, por debajo del caudal mínimo",
        "flow_lede": "La media diaria del {d} fue de {v} m³/s. El caudal ecológico mínimo es de {m} m³/s.",
        "daily": "Media diaria · {d}",
        "no_curve": "Esta edición no incluye la serie diaria de la estación. Sin una serie trazable no se dibuja "
                    "curva ni se calcula tendencia.",
        "days": "Del {s} al {e}, la media diaria quedó por debajo del mínimo {v} de {of} días según la regla de "
                "Caudal Ecológico.",
        "days_zero": "Del {s} al {e}, la media diaria no quedó por debajo del mínimo ningún día (0 de {of}): un cero "
                     "medido.",
        "rule": "Regla: {r}.",
        "hint": "Un día por debajo es un indicio, no un incumplimiento. Datos provisionales del SAIH.",
        "carried": "La fuente no respondió en esta edición. Último dato válido, de la edición del {d}:",
        "source": "Fuente y método ↗", "cited": "Edición citable →",
        "hg_h": "{v} de {of} piezómetros clasificados, bajos o muy bajos en {m}",
        "hg_lede": "Nivel de {m} frente al mismo mes de los demás años, en toda la masa HG103.",
        "hg_rows": ("Piezómetros de la masa", "Clasificados", "Sin clasificación", "Bajos", "Muy bajos"),
        "hg_note": "Los {u} piezómetros sin clasificación no cuentan como normales ni como bajos: quedan fuera de la "
                   "proporción.",
        "around_lede": "Piezómetros en otros municipios y otras masas de agua. No describen {p}.",
        "around_cols": ("Municipio", "Piezómetro", "Masa", "Estado"),
        "class": {"very_low": "Muy bajo", "low": "Bajo", "mod_low": "Moderadamente bajo", "normal": "Normal",
                  "mod_high": "Moderadamente alto", "high": "Alto", "very_high": "Muy alto"},
        "fr_source": "Acuíferos de Francia ↗",
        "not_in_edition": "La edición vigente no incluye esta evidencia.",
        "cuaderno": "Abrir el Cuaderno de Campo ↗", "field": "Una invitación a observar, no una tarea.",
        "atlas_lede": "Elige un río. La ficha dice qué se mide en él y qué no.",
        "atlas_map": "Cartografía pendiente: la red de cauces 1:25 000 de la Confederación Hidrográfica del Cantábrico "
                     "no se dibuja hasta verificar su procedencia, fecha y licencia. Mientras tanto, el selector es "
                     "textual.",
        "explore": "Explorar {p} →", "rivers": {"pas": "Pas", "pisuena": "Pisueña", "luena": "Luena"},
        "here_crumb": "Excursión", "here_h": "Estoy aquí",
        "here_lede": "Si lo pides, esta página usa tu posición una sola vez, en este dispositivo, para ver qué lugar del "
                     "piloto la contiene. La posición no se envía ni se guarda.",
        "here_reason": "Sin JavaScript no se pide la posición. Elige el lugar a mano.",
        "bounds_src": "Límites usados en este dispositivo: {a}. Coordenadas redondeadas a 6 decimales; el dibujo usa una "
                      "copia simplificada. Valle del Pas sin límite publicado: elección manual.",
        "bounds_link": "Procedencia y huellas",
        "cite": "Terra Aperta · {p} · {scope} · Edición del {d}, revisión {r} · Periodo: {per} · {url}",
        "period": "del {s} al {e}", "footer": "Hecha con datos públicos por un particular. Código y método en "
                                              "<a href=\"https://github.com/Asensio94/terra-aperta\">GitHub</a>.",
        "offline": "Sin conexión · Se muestra la copia guardada de esta página.",
        "copy_error": "Copia guardada · No se ha podido actualizar esta ficha",
        "copy_saved": "guardada el {d}",
        "removed": "Quitado. Tu lugar principal es ahora {p}.", "removed_last": "Quitado. No queda ningún lugar guardado.",
        "removed_one": "Quitado de tus lugares.", "added": "Guardado en tus lugares.", "made": "Ahora es tu lugar principal.",
        "title_place": "{p} · Terra Aperta", "title_places": "Mis lugares · Terra Aperta",
        "title_atlas": "Atlas del Pas · Terra Aperta", "title_here": "Estoy aquí · Terra Aperta",
        "results": "{n} lugares", "result": "1 lugar",
    },
    "fr": {
        "nav": ("Aujourd’hui", "Atlas du Pas", "Je suis ici", "Carnet de terrain ↗"), "atlas_fr": "Atlas du Pas",
        "dest": ("Aujourd’hui", "Explorer", "Observer", "Participer", "Mon monde"), "participate": "Participer",
        "sub2": ("Répertoire", "Sources", "État du service", "Analyse", "Atlas du Pas"),
        "nav_aria": "Navigation principale", "skip": "Aller au contenu", "sub_aria": "Accès secondaires", "more": "Plus",
        "mine": "Mes lieux", "sub": ("Éditions", "Favoris", "Méthode"), "switch": "Español",
        "search": "Rechercher un lieu", "search_ph": "Vejorís, Saint-Germain, Champigny…",
        "add": "Ajouter un lieu", "change": "Changer de lieu",
        "save": "Enregistrer ce lieu", "principal_btn": "Définir comme lieu principal", "remove": "Retirer",
        "principal": "Lieu principal", "saved_tag": "Enregistré",
        "empty": "Aucun lieu enregistré", "session": "Pour cette visite uniquement",
        "general": "Voir l’édition générale", "outside": "Lieu hors de la zone pilote",
        "back": "Retour à {p}", "follow": "Au fil de l’eau", "secondary": "Réseau secondaire", "atlas_pas": "Atlas du Pas",
        "around": "Alentours", "covers": "Que couvrent ces données ?",
        "no_data": "Donnée manquante", "no_coverage": "Hors couverture", "short": "Série insuffisante",
        "provisional": "Donnée provisoire", "last_valid": "Dernière donnée valide", "failed": "Source indisponible",
        "copy": "Copier la référence", "copied": "Référence copiée", "no_cite": "Aucune édition à citer",
        "outing": "Sur le terrain", "mount": "Milieux naturels", "veg": "Végétation",
        "since": "Qu’est-ce qui a changé depuis ta dernière visite ?",
        "welcome_q": "Quel lieu veux-tu", "welcome_q2": "mieux connaître ?",
        "welcome_lede": "Ton premier choix sera ton lieu principal. Tu pourras le modifier à tout moment.",
        "first_steps": "Premiers pas", "yours": "Tes territoires",
        "mine_lede": "« Aujourd’hui » ramène à ton lieu principal. Explorer un autre lieu ne le remplace pas.",
        "catalog": "Lieux de la zone pilote", "stored": "Enregistrés dans ce navigateur",
        "your_principal": "Ton lieu principal", "open": "Ouvrir l’édition →",
        "stored_note": "Favoris enregistrés dans ce navigateur. Les favoris de projets de l’accueil ne changent pas.",
        "how_general": "Pour revenir à l’édition générale sans effacer tes lieux, utilise « Voir l’édition générale » "
                       "ou le logo : les lieux enregistrés sont conservés.",
        "edition": "Édition du {d} · Révision {r}", "rev": "Révision {r}", "emitted": "Émise à {t} UTC",
        "river": "La rivière", "nappe": "La nappe", "place": "Ce lieu",
        "rise_h": "Le Pas remonte après {n} jours de baisse",
        "change_lede": "Le débit moyen est passé de {a} à {b} m³/s entre le {d1} et le {d2}.",
        "keeps_above": "Il reste au-dessus du débit écologique minimal de {m} m³/s.",
        "is_above": "Il est au-dessus du débit écologique minimal de {m} m³/s.",
        "is_below": "Il est en dessous du débit écologique minimal de {m} m³/s.",
        "counts": "Sur 30 jours, le débit moyen est resté {a} jours sous le minimum et {b} en appliquant la marge de 5 %.",
        "gaps": "{g} et {p} dans la série : ils ne sont pas interpolés.",
        "gap_missing": ("jour sans donnée", "jours sans donnée"), "gap_partial": ("partiel", "partiels"),
        "series_link": "Voir la série sur 30 jours",
        "th": ("Jour", "Moyenne (m³/s)", "Relevés", "Minimum (m³/s)", "État"),
        "states": {"complete": "Complet", "partial": "Partiel", "missing": "Donnée manquante"},
        "min_label": "Minimum · {m}", "margin_label": "Marge du projet (−5 %) · {m}",
        "curve_alt": "Moyennes journalières à Carandía du {s} au {e}. La série sur 30 jours donne chaque valeur.",
        "series_src": "Série : {a}. Révision {c} du dépôt, empreinte SHA-256 {h}…",
        "series_attr": {"Caudal Ecológico, a partir de los datos provisionales del SAIH de la Confederación Hidrográfica del Cantábrico":
                        "Caudal Ecológico, à partir des données provisoires du SAIH (système automatique d’information "
                        "hydrologique) de la Confédération hydrographique du Cantábrico"},
        "license": "Licence des données dérivées", "permalink": "Fichier à cette révision",
        "no_series": "Série journalière de Carandía (cantabrico-1216) indisponible dans cette révision.",
        "bars_cap": "Carandía · Débit moyen journalier du {s} au {e}",
        "prev_day": "{v} m³/s en moyenne le {d}. La veille, {p} m³/s.",
        "num": ("zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"),
        "flow_h_above": "Le Pas à Carandía, au-dessus du débit minimal",
        "flow_h_below": "Le Pas à Carandía, en dessous du débit minimal",
        "flow_lede": "La moyenne journalière du {d} était de {v} m³/s. Le débit écologique minimal est de {m} m³/s.",
        "daily": "Moyenne journalière · {d}",
        "no_curve": "Cette édition ne contient pas la série journalière de la station. Sans série traçable, aucune "
                    "courbe n’est tracée et aucune tendance n’est calculée.",
        "days": "Du {s} au {e}, la moyenne journalière est restée sous le minimum {v} jours sur {of} selon la règle de "
                "Caudal Ecológico.",
        "days_zero": "Du {s} au {e}, la moyenne journalière n’est jamais passée sous le minimum (0 jour sur {of}) : "
                     "un zéro mesuré.",
        "rule": "Règle : {r}.",
        "hint": "Un jour sous le minimum est un indice, pas une infraction. Données provisoires du SAIH.",
        "carried": "La source n’a pas répondu pour cette édition. Dernière donnée valide, de l’édition du {d} :",
        "source": "Source et méthode ↗", "cited": "Édition citable →",
        "hg_h": "{v} piézomètres classés sur {of}, bas ou très bas en {m}",
        "hg_lede": "Niveau de {m} comparé au même mois des autres années, sur toute la masse HG103.",
        "hg_rows": ("Piézomètres de la masse", "Classés", "Sans classe", "Bas", "Très bas"),
        "hg_note": "Les {u} piézomètres sans classe ne comptent ni comme normaux ni comme bas : ils sont hors de la "
                   "proportion.",
        "around_lede": "Piézomètres situés dans d’autres communes et d’autres masses d’eau. Ils ne décrivent pas {p}.",
        "around_cols": ("Commune", "Piézomètre", "Masse", "État"),
        "class": {"very_low": "Très bas", "low": "Bas", "mod_low": "Modérément bas", "normal": "Normal",
                  "mod_high": "Modérément haut", "high": "Haut", "very_high": "Très haut"},
        "fr_source": "Acuíferos de Francia ↗",
        "not_in_edition": "L’édition en vigueur ne contient pas cette donnée.",
        "cuaderno": "Ouvrir le Carnet de terrain ↗", "field": "Une invitation à observer, pas une consigne.",
        "atlas_lede": "Choisis une rivière. La fiche dit ce qui y est mesuré et ce qui ne l’est pas.",
        "atlas_map": "Cartographie en attente : le réseau hydrographique au 1/25 000 de la Confédération hydrographique "
                     "du Cantábrico n’est pas tracé tant que sa provenance, sa date et sa licence ne sont pas vérifiées. "
                     "En attendant, le sélecteur est textuel.",
        "explore": "Explorer {p} →", "rivers": {"pas": "Pas", "pisuena": "Pisueña", "luena": "Luena"},
        "here_crumb": "Sortie", "here_h": "Je suis ici",
        "here_lede": "Si tu le demandes, cette page utilise ta position une seule fois, sur cet appareil, pour "
                     "voir quel lieu de la zone pilote la contient. La position n’est ni envoyée ni enregistrée.",
        "here_reason": "Sans JavaScript, la position n’est pas demandée. Choisis le lieu à la main.",
        "bounds_src": "Limites utilisées sur cet appareil : {a}. Coordonnées arrondies à 6 décimales ; le dessin utilise "
                      "une copie simplifiée. Vallée du Pas sans limite publiée : choix manuel.",
        "bounds_link": "Provenance et empreintes",
        "cite": "Terra Aperta · {p} · {scope} · Édition du {d}, révision {r} · Période : {per} · {url}",
        "period": "du {s} au {e}", "footer": "Faite avec des données publiques par un particulier. Code et méthode sur "
                                             "<a href=\"https://github.com/Asensio94/terra-aperta\">GitHub</a>.",
        "offline": "Hors ligne · Copie enregistrée de cette page.",
        "copy_error": "Copie enregistrée · Impossible de mettre à jour cette fiche",
        "copy_saved": "enregistrée le {d}",
        "removed": "Retiré. Ton lieu principal est désormais {p}.", "removed_last": "Retiré. Aucun lieu enregistré.",
        "removed_one": "Retiré de tes lieux.", "added": "Enregistré dans tes lieux.", "made": "C’est désormais ton lieu principal.",
        "title_place": "{p} · Terra Aperta", "title_places": "Mes lieux · Terra Aperta",
        "title_atlas": "Atlas du Pas · Terra Aperta", "title_here": "Je suis ici · Terra Aperta",
        "results": "{n} lieux", "result": "1 lieu",
    },
}

CSS = (Path(__file__).with_name("lugares.css")).read_text(encoding="utf-8")


# --- helpers -----------------------------------------------------------------------------------

def _dec(x: float, digits: int = 2) -> str:
    return f"{x:.{digits}f}".replace(".", ",")


def _month(ym: str, lang: str) -> str:
    y, m = int(ym[:4]), int(ym[5:7])
    return f"{MONTHS[lang][m - 1]} de {y}" if lang == "es" else f"{MONTHS[lang][m - 1]} {y}"


def _short(d: str, lang: str) -> str:
    months = {"es": "ene feb mar abr may jun jul ago sep oct nov dic", "fr": "janv. févr. mars avr. mai juin juil. "
              "août sept. oct. nov. déc."}[lang].split()
    return f"{int(d[8:10])} {months[int(d[5:7]) - 1]}"


def path_of(kind: str, lang: str, pid: str = "") -> str:
    return ROUTES[lang][kind].format(id=pid)


def _up(page: str) -> str:
    """Relative prefix from a page path ('lugares/es-pas/') back to docs/."""
    return "../" * page.count("/")


def latest(index: dict) -> tuple[str, int] | None:
    if not index.get("editions"):
        return None
    d = max(index["editions"])
    return d, max(r["revision"] for r in index["editions"][d]["revisions"])


def evidence_for(ed: dict | None, key: str) -> dict | None:
    return next((r for r in (ed or {}).get("evidence", []) if r["key"] == key), None)


def catalogue_json(lang: str) -> str:
    """What lugares.js needs: identifiers, names, routes and the words the search reads. No data."""
    items = [{"id": p.id, "name": p.name[lang], "kind": p.kind[lang], "region": p.region[lang],
              "href": path_of("place", lang, p.id), "words": haystack(p)} for p in PLACES]
    return json.dumps({"key": STORAGE_KEY, "lang": lang, "places": items,
                       "routes": {k: path_of(k, lang) for k in ("home", "places", "here")}},
                      ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


# --- page shell --------------------------------------------------------------------------------

def _csp() -> str:
    """Content security policy of the platform pages (review 5, M-e): scripts only from the site, no inline script
    or handler, connections only to the site and to the sync service configured at build time (servicio.json). A
    trial that points a copy of the pages at another service rewrites this policy in its copy as well."""
    from urllib.parse import urlsplit
    from .edition_web import SITE
    from .platform import service
    try:
        cfg = service.load()
    except Exception:
        cfg = {"engine": "none"}
    # The published site by its own name: on the web it is 'self'; in the Android app, which serves these pages from
    # its package under another origin, it is where a newer edition is looked for (android-edicion.js).
    published = urlsplit(SITE)
    conn = ["'self'", f"{published.scheme}://{published.netloc}"]
    if cfg.get("engine") == "supabase" and cfg.get("url"):
        u = urlsplit(cfg["url"])
        conn += [f"{u.scheme}://{u.netloc}", f"{'wss' if u.scheme == 'https' else 'ws'}://{u.netloc}"]
    return ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
            f"connect-src {' '.join(dict.fromkeys(conn))}; font-src 'self'; object-src 'none'; base-uri 'self'; "
            "form-action 'self'; manifest-src 'self'; worker-src 'self'")


def _shell(lang: str, page: str, other: str, here: str, title: str, body: str, foot: str = "",
           scripts: tuple[str, ...] = (), styles: tuple[str, ...] = ()) -> str:
    """`page` and `other` are paths under docs/ of this page and of its other-language twin; `scripts` are the
    page's own modules, loaded after plataforma.js; `styles` are its own sheets, linked after the common one."""
    L = TX[lang]
    up = _up(page)
    o = "fr" if lang == "es" else "es"
    hoy, atlas, aqui, cuaderno = L["nav"]
    cur = lambda k: ' aria-current="page"' if here == k else ""
    # The five destinations of the Atlas (Atlas.html, ENCARGO-TERRA-APERTA §1), with the same words on the phone and
    # on the desktop: Hoy, Explorar, Observar, Participar, Mi mundo. Map, list, calendar and outings are views of ONE
    # Explorar, not destinations of their own. Everything else (directory, method, sources, service) is secondary.
    d_hoy, d_exp, d_obs, d_part, d_mine = L["dest"]
    nav = (f'<a data-nav="hoy" href="{up}{path_of("places", lang)}"{cur("hoy")}>{d_hoy}</a>'
           f'<a data-nav="explore" href="{up}{path_of("explore", lang)}"{cur("explore")}>{d_exp}</a>'
           f'<a data-nav="observe" href="{up}{path_of("observe", lang)}"{cur("observe")}>{d_obs}</a>'
           f'<a data-nav="participate" href="{up}{path_of("participate", lang)}"{cur("participate")}>{d_part}</a>'
           f'<a data-nav="mine" href="{up}{path_of("places", lang)}#mundo"{cur("places")}>{d_mine}</a>')
    # lugares.js stays last of the common modules; a page's enhancement layer (beta-*.js) comes after every other.
    late = "".join(f'<script defer src="{up}{x}"></script>\n' for x in scripts if x.startswith("beta-"))
    extra = "".join(f'<script defer src="{up}{x}"></script>\n' for x in scripts if not x.startswith("beta-"))
    sheets = "".join(f'<link rel="stylesheet" href="{up}{x}">\n' for x in styles)
    ed_l, saved_l, method_l = L["sub"]
    dir_l, src_l, health_l, an_l, pas_l = L["sub2"]
    sub = (f'<a href="{up}{path_of("archive", lang)}">{ed_l}</a>'
           f'<a href="{up}{path_of("home", lang)}?general">{dir_l}</a>'
           f'<a href="{up}{path_of("method", lang)}">{method_l}</a>'
           f'<a href="{up}{path_of("sources", lang)}"{cur("sources")}>{src_l}</a>'
           f'<a href="{up}{path_of("health", lang)}"{cur("health")}>{health_l}</a>'
           f'<a href="{up}{path_of("analysis", lang)}"{cur("analysis")}>{an_l}</a>'
           f'<a href="{up}{path_of("atlas", lang)}"{cur("atlas")}>{pas_l}</a>'
           f'<a href="{up}{path_of("here", lang)}"{cur("here")}>{aqui}</a>'
           f'<a href="{CUADERNO}" target="_blank" rel="noopener noreferrer">{cuaderno}</a>'
           f'<a href="{up}{other}" hreflang="{o}" lang="{o}" data-switch>{L["switch"]}</a>')
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#faf9f2">
<meta name="referrer" content="same-origin">
<meta http-equiv="Content-Security-Policy" content="{_csp()}">
<link rel="manifest" href="{up}app.webmanifest">
<link rel="apple-touch-icon" href="{up}icon-192.png">
<title>{escape(title)}</title>
<link rel="alternate" hreflang="{o}" href="{up}{other}">
{favicon_link(ACCENT, ACCENT_DARK)}
<style>
{CSS}
</style>
{sheets}<script defer src="{up}app.js"></script>
{f'<script defer src="{up}aqui.js"></script>' if here == "here" else ""}
<script defer src="{up}plataforma.js"></script>
{extra}<script defer src="{up}lugares.js"></script>
{late}</head>
<body class="terr" data-page="{here}">
<a class="skip" href="#main">{L["skip"]}</a>
<div class="wrap">
<header class="th">
<a class="brand" href="{up}{path_of("home", lang)}?general"><b>Terra</b> <i>Aperta</i></a>
<nav class="main" aria-label="{L["nav_aria"]}">{nav}</nav>
<button class="more" type="button" aria-expanded="false" aria-controls="subnav" data-more hidden>{L["more"]}</button>
</header>
<nav class="sub" id="subnav" aria-label="{L["sub_aria"]}">{sub}</nav>
<p id="offline" class="notice" role="status" data-offline="{L["offline"]}" data-error="{L["copy_error"]}"
   data-saved="{L["copy_saved"]}" hidden>{L["offline"]}</p>
<p id="session" class="notice" role="status" hidden>{L["session"]}</p>
{body}
</div>
<footer class="tf"><div class="wrap">{foot}<p>{L["footer"]}</p></div></footer>
<script type="application/json" id="catalogue">{catalogue_json(lang)}</script>
</body>
</html>
"""


def _edition_foot(lang: str, up: str, ed: dict | None) -> str:
    L = TX[lang]
    general = f'<a href="{up}{path_of("home", lang)}?general">{L["general"]}</a>'
    if not ed:
        return f'<p>{L["no_cite"]} · {general}</p>'
    href = f'{up}ediciones/{ed["date"]}/r{ed["revision"]}/' + ("fr/" if lang == "fr" else "")
    return (f'<p><a href="{href}">{L["edition"].format(d=day(ed["date"], lang), r=ed["revision"])}</a> · {general}</p>'
            f'<p class="small">{L["how_general"]}</p>')


def _place_list(lang: str, up: str, first_choice: bool, label: str) -> str:
    L = TX[lang]
    items = []
    for p in PLACES:
        attr = ' data-first' if first_choice else ""
        items.append(f'<li data-id="{p.id}"><a href="{up}{path_of("place", lang, p.id)}"{attr}>'
                     f'<span class="pn">{escape(p.name[lang])}</span>'
                     f'<span class="pk">{escape(p.kind[lang])} · {escape(p.region[lang])}</span></a></li>')
    return (f'<p class="lbl" id="cat-{int(first_choice)}">{label}</p>'
            f'<ul class="places" data-catalogue aria-labelledby="cat-{int(first_choice)}">{"".join(items)}</ul>'
            f'<p class="outside" data-outside hidden>{L["outside"]} · '
            f'<a href="{up}{path_of("home", lang)}?general">{L["general"]}</a></p>')


def _search(lang: str, n: int) -> str:
    L = TX[lang]
    return (f'<form class="search" role="search" data-search hidden>'
            f'<label for="q{n}" class="vh">{L["search"]}</label>'
            f'<input id="q{n}" type="search" autocomplete="off" spellcheck="false" placeholder="{L["search_ph"]}">'
            f'<p class="vh" aria-live="polite" data-count></p></form>')


# --- Hoy, one place ----------------------------------------------------------------------------


# --- The Pas series (series.py): curve of the last ten days, table of thirty, bars for Mis lugares.
def _dm(d: str, lang: str) -> str:
    m = MONTHS[lang][int(d[5:7]) - 1]
    return f"{int(d[8:10])} de {m}" if lang == "es" else f"{int(d[8:10])} {m}"


def _between(d1: str, d2: str, lang: str) -> tuple[str, str]:
    """('16', '17 de diciembre') within a month, both in full otherwise."""
    return (str(int(d1[8:10])) if d1[:7] == d2[:7] else _dm(d1, lang)), _dm(d2, lang)


def _n(n: int, lang: str) -> str:
    words = TX[lang]["num"]
    return words[n] if 0 <= n < len(words) else str(n)


def _series_lede(ser: dict, last: dict, lang: str) -> tuple[str | None, str | None]:
    """(headline, lede) from the descents across consecutive complete days, or (None, None)."""
    L, dz = TX[lang], ser.get("descents")
    days = ser["days"]
    if not dz or days[-1]["minimum"] is None:
        return None, None
    m = days[-1]["minimum"]
    d1, d2 = _between(days[-2]["date"], days[-1]["date"], lang)
    above_now, above_before = dz["to"] >= m, dz["from"] >= m
    tail = L["keeps_above"] if above_now and above_before else (L["is_above"] if above_now else L["is_below"])
    lede = L["change_lede"].format(a=_dec(dz["from"]), b=_dec(dz["to"]), d1=d1, d2=d2) + " " + tail.format(m=_dec(m))
    head = L["rise_h"].format(n=_n(dz["falls_before"], lang)) if dz["rising"] and dz["falls_before"] >= 2 else None
    return head, lede


def _curve(ser: dict, lang: str) -> str:
    """The last ten daily means. Gaps break the line, partial days are hollow, the regulatory minimum
    and the project's margin are two separate lines. The 30-day table is its text equivalent."""
    L = TX[lang]
    days = ser["days"][-10:]
    W, H, l, r, t, b = 620, 220, 14, 14, 26, 34
    qs = [d["q"] for d in days if d["q"] is not None] + [d["minimum"] for d in days if d["minimum"]]
    top = max(qs) * 1.12 if qs else 1
    x = lambda i: l + i * (W - l - r) / (len(days) - 1)
    y = lambda v: t + (H - t - b) * (1 - v / top)
    out = [f'<svg class="curve" viewBox="0 0 {W} {H}" role="img" aria-label="'
           f'{escape(L["curve_alt"].format(s=_dm(days[0]["date"], lang), e=_dm(days[-1]["date"], lang)))}">']
    seg, segs = [], []
    for i, d in enumerate(days):
        if d["q"] is None:
            if seg:
                segs.append(seg)
            seg = []
        else:
            seg.append((x(i), y(d["q"])))
    if seg:
        segs.append(seg)
    base = y(0)
    for sg in segs:
        pts = " ".join(f"{a:.1f},{c:.1f}" for a, c in sg)
        if len(sg) > 1:
            out.append(f'<polygon class="area" points="{sg[0][0]:.1f},{base:.1f} {pts} {sg[-1][0]:.1f},{base:.1f}"/>')
            out.append(f'<polyline class="line" points="{pts}"/>')
    mins = [(x(i), d["minimum"]) for i, d in enumerate(days) if d["minimum"]]
    if mins:
        m = days[-1]["minimum"] or mins[-1][1]
        out.append('<polyline class="minline" points="' + " ".join(f"{a:.1f},{y(v):.1f}" for a, v in mins) + '"/>')
        out.append('<polyline class="marginline" points="'
                   + " ".join(f"{a:.1f},{y(v * 0.95):.1f}" for a, v in mins) + '"/>')
        out.append(f'<text class="minlab" x="{W - r}" y="{y(m) - 6:.1f}" text-anchor="end">'
                   f'{escape(L["min_label"].format(m=_dec(m)))}</text>')
        out.append(f'<text class="marginlab" x="{W - r}" y="{y(m * 0.95) + 14:.1f}" text-anchor="end">'
                   f'{escape(L["margin_label"].format(m=_dec(m * 0.95)))}</text>')
    peak = max((i for i, d in enumerate(days) if d["q"] is not None), key=lambda i: days[i]["q"], default=None)
    for i, d in enumerate(days):
        if d["q"] is None:
            out.append(f'<text class="gap" x="{x(i):.1f}" y="{base - 4:.1f}" text-anchor="middle">×</text>')
            continue
        cls = "pt" + (" below" if d["minimum"] and d["q"] < d["minimum"] else "") + (" partial" if d["state"] == "partial" else "")
        rad = 6 if i == len(days) - 1 else 3.5
        out.append(f'<circle class="{cls}" cx="{x(i):.1f}" cy="{y(d["q"]):.1f}" r="{rad}"/>')
    if peak is not None and peak != len(days) - 1:
        out.append(f'<text class="peak" x="{x(peak) + 8:.1f}" y="{y(days[peak]["q"]) + 4:.1f}">{_dec(days[peak]["q"])}</text>')
    for i in sorted({0, 3, 6, len(days) - 1}):
        anchor = "start" if i == 0 else ("end" if i == len(days) - 1 else "middle")
        out.append(f'<text class="xlab" x="{x(i):.1f}" y="{H - 8}" text-anchor="{anchor}">{_short(days[i]["date"], lang)}</text>')
    out.append("</svg>")
    return "".join(out)


def _series_table(ser: dict, rec: dict, lang: str) -> str:
    L = TX[lang]
    rows = []
    for d in reversed(ser["days"]):
        q = _dec(d["q"], 4) if d["q"] is not None else "—"
        mn = _dec(d["minimum"]) if d["minimum"] is not None else "—"
        rd = f'{d["readings"]} / {d["expected"]}' if d["expected"] else "—"
        rows.append(f'<tr><th scope="row">{_short(d["date"], lang)}</th><td class="num">{q}</td>'
                    f'<td class="num">{rd}</td><td class="num">{mn}</td><td>{L["states"][d["state"]]}</td></tr>')
    head = "".join(f'<th scope="col">{h}</th>' for h in L["th"])
    files = [f for f in rec["provenance"].get("files", []) if f.get("commit")]
    src = ""
    if files:
        f = files[0]
        who = L["series_attr"].get(ser["attribution"], ser["attribution"])
        src = (f'<p class="small">{escape(L["series_src"].format(a=who, c=f["commit"][:7], h=f["sha256"][:12]))} '
               f'<a href="{escape(f["url"])}">{L["permalink"]}</a> · <a href="{escape(ser["license"])}">{L["license"]}</a></p>')
    return (f'<details class="series"><summary>{L["series_link"]}</summary>'
            f'<table class="tab days"><thead><tr>{head}</tr></thead><tbody>{"".join(rows)}</tbody></table>{src}</details>')


def _bars(ser: dict, lang: str) -> str:
    L = TX[lang]
    days = ser["days"][-10:]
    W, H, gap = 470, 118, 6
    qs = [d["q"] for d in days if d["q"] is not None]
    if not qs:
        return ""
    top, w = max(qs), (W - gap * 9) / 10
    bars = []
    for i, d in enumerate(days):
        if d["q"] is None:
            continue
        h = max(2, (H - 6) * d["q"] / top)
        cls = "bar last" if i == len(days) - 1 else "bar"
        bars.append(f'<rect class="{cls}" x="{i * (w + gap):.1f}" y="{H - h:.1f}" width="{w:.1f}" height="{h:.1f}"/>')
    cap = L["bars_cap"].format(s=_dm(days[0]["date"], lang), e=_dm(days[-1]["date"], lang))
    return (f'<figure class="bars"><svg viewBox="0 0 {W} {H}" role="img" aria-label="{escape(cap)}">{"".join(bars)}</svg>'
            f'<figcaption>{escape(cap)}</figcaption></figure>')

def _gauge_card(rec: dict | None, lang: str, place: Place) -> str:
    L = TX[lang]
    head = f'<div class="ch"><p class="crumbs">{L["river"]} <span>/</span> Carandía</p>'
    if rec is None:
        return head + f'</div><p class="state">{L["no_cite"]}</p><p>{L["not_in_edition"]}</p>'
    state, mag, tm = rec["state"], rec.get("magnitude"), rec["time"]
    carried = ""
    if state == "source_failed":
        c = rec.get("carried_from")
        if not c:
            return head + f'</div><p class="state">{L["failed"]}</p>'
        carried = f'<p class="state">{L["failed"]}</p><p>{L["carried"].format(d=day(c["date"], lang))}</p>'
        state = c["state"]
    if state != "measured" or not mag:
        word = {"no_data": L["no_data"], "no_coverage": L["no_coverage"]}.get(state, L["no_data"])
        return head + f'</div>{carried}<p class="state">{word}</p>'
    badge = f'<span class="badge">{L["provisional"]}</span>' if rec["quality"].get("provisional") else ""
    out = [head + badge + "</div>", carried]
    last = mag.get("last")
    ser = rec.get("series")
    if last:
        d = day(last["date"], lang)
        head, lede = _series_lede(ser, last, lang) if ser else (None, None)
        key = "flow_h_below" if last.get("below_now") else "flow_h_above"
        out.append(f'<h2 class="headline">{head or L[key]}</h2>')
        out.append(f'<p class="lede">{lede or L["flow_lede"].format(d=d, v=_dec(last["value"]), m=_dec(last["minimum"]))}</p>')
        lv = L["last_valid"] if carried else L["daily"].format(d=_short(last["date"], lang))
        out.append(f'<p class="figure"><span class="big">{_dec(last["value"])}</span> <span class="u">m³/s</span>'
                   f'<span class="fl">{lv}</span></p>')
    rule = rec["provenance"].get("rule")
    rule_txt = f' {L["rule"].format(r=escape(rule))}' if rule and lang == "es" else ""
    if ser:
        out.append(_curve(ser, lang))
        c = ser.get("counts")
        gaps = sum(x["state"] == "missing" for x in ser["days"]), sum(x["state"] == "partial" for x in ser["days"])
        note = L["counts"].format(a=c["below_minimum"], b=c["below_margin"]) if c else ""
        if any(gaps):
            count = lambda n, forms: f"{n} {forms[0] if n == 1 else forms[1]}"
            note += " " + L["gaps"].format(g=count(gaps[0], L["gap_missing"]), p=count(gaps[1], L["gap_partial"]))
        if not c:
            s, e = day(tm["period_start"], lang), day(tm["period_end"], lang)
            note += " " + L["days"].format(s=s, e=e, v=mag["value"], of=mag["of"])
        out.append(f'<p class="note">{note.strip()}{rule_txt} {L["hint"]}</p>')
        out.append(_series_table(ser, rec, lang))
        return "".join(out)
    out.append(f'<p class="small">{L["no_curve"]}' + (f' {L["no_series"]}' if "series" in rec else "") + "</p>")
    s, e = day(tm["period_start"], lang), day(tm["period_end"], lang)
    key = "days_zero" if mag["value"] == 0 else "days"
    out.append(f'<p class="note">{L[key].format(s=s, e=e, v=mag["value"], of=mag["of"])}{rule_txt} {L["hint"]}</p>')
    return "".join(out)


def _hg_card(rec: dict | None, lang: str) -> str:
    L = TX[lang]
    head = f'<div class="ch"><p class="crumbs">{L["nappe"]} <span>/</span> HG103</p></div>'
    if rec is None:
        return head + f'<p class="state">{L["no_cite"]}</p><p>{L["not_in_edition"]}</p>'
    if rec["state"] == "source_failed" and rec.get("carried_from"):
        c = rec["carried_from"]
        head += f'<p class="state">{L["failed"]}</p><p>{L["carried"].format(d=day(c["date"], lang))}</p>'
    elif rec["state"] != "measured":
        word = {"no_coverage": L["no_coverage"], "source_failed": L["failed"]}.get(rec["state"], L["no_data"])
        return head + f'<p class="state">{word}</p>'
    m, month = rec["magnitude"], _month(rec["time"]["month"], lang)
    rows = zip(L["hg_rows"], (m["points"], m["classified"], m["unclassified"], m["low"], m["very_low"]))
    table = "".join(f'<tr><th scope="row">{k}</th><td class="num">{v}</td></tr>' for k, v in rows)
    rule = rec["provenance"].get("rule")
    return (head + f'<h2 class="headline">{L["hg_h"].format(v=m["value"], of=m["of"], m=month)}</h2>'
            f'<p class="lede">{L["hg_lede"].format(m=month)}</p>'
            f'<table class="tab"><tbody>{table}</tbody></table>'
            f'<p class="note">{L["hg_note"].format(u=m["unclassified"])}'
            + (f' {L["rule"].format(r=escape(rule))}' if rule and lang == "es" else "") + "</p>")


def _absent_card(place: Place, lang: str) -> str:
    L = TX[lang]
    label = L["river"] if place.river and place.id != "es-luena" else L["place"]
    word = L["no_coverage"] if place.country == "ES" else L["no_data"]
    return (f'<div class="ch"><p class="crumbs">{label}</p></div>'
            f'<p class="state">{word}</p><p class="lede">{escape(place.absent[lang])}</p>')


def _around(place: Place, ed: dict | None, lang: str) -> str:
    if not place.neighbours:
        return ""
    L = TX[lang]
    rows = []
    for nb in place.neighbours:
        rec = evidence_for(ed, nb.key)
        if rec is None:
            state, body = L["no_cite"], ""
        elif rec["state"] == "measured":
            state = L["class"].get(rec["magnitude"].get("class"), L["no_data"])
        elif rec["state"] == "no_data":
            state = L["short"] if rec["quality"].get("reason") == "short_record" else L["no_data"]
        elif rec["state"] == "no_coverage":
            state = L["no_coverage"]
        else:
            state = L["failed"]
        code = (rec or {}).get("territory", {}).get("code") or "—"
        rows.append(f'<tr><td>{escape(nb.municipality)}</td><td>{nb.code}</td><td>{escape(code)}</td><td>{state}</td></tr>')
    cols = "".join(f'<th scope="col">{c}</th>' for c in L["around_cols"])
    month = next((evidence_for(ed, nb.key)["time"].get("month") for nb in place.neighbours
                  if evidence_for(ed, nb.key) and evidence_for(ed, nb.key)["time"].get("month")), None)
    when = f' · {_month(month, lang)}' if month else ""
    return (f'<section class="around"><p class="eyebrow">{L["around"]}{when}</p>'
            f'<p>{L["around_lede"].format(p=escape(place.name[lang]))}</p>'
            f'<div class="tab-wrap"><table class="tab"><thead><tr>{cols}</tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div>'
            f'<p class="links"><a href="https://asensio94.github.io/acuiferos-francia/fr/">{L["fr_source"]}</a></p></section>')


def _citation(place: Place, ed: dict | None, lang: str) -> str:
    L = TX[lang]
    recs = [r for r in (evidence_for(ed, k) for k in place.evidence) if r and r["state"] == "measured"]
    if not ed or not recs:
        return f'<div class="cite"><p class="state">{L["no_cite"]}</p></div>'
    r = recs[0]
    terr = r["territory"]
    scope = f'{r["label"].get("name", "")} ({r["source_id"]})' if r["project"] == "caudal-ecologico" else terr.get("code", "")
    per = L["period"].format(s=day(r["time"]["period_start"], lang), e=day(r["time"]["period_end"], lang))
    text = L["cite"].format(p=place.name[lang], scope=scope, d=day(ed["date"], lang), r=ed["revision"], per=per,
                            url=rev_url(ed["date"], ed["revision"], lang))
    return (f'<div class="cite"><p class="citetext" id="cite">{escape(text)}</p>'
            f'<button type="button" class="btn ghost" data-copy="cite" hidden>{L["copy"]}</button>'
            f'<span class="small" data-copied role="status"></span></div>')


def _since_values(place: Place, ed: dict | None) -> str:
    """What «since your last visit» may compare: for each archived edition and revision («date/rN», as the page stores
    the edition seen) and the current one,
    the figures of this place's own evidence keys, with what makes two of them compatible (unit, base, threshold,
    period). Read at generation time from docs/ediciones; the page compares on the device, also offline."""
    def pick(e: dict) -> dict:
        out = {}
        for key in place.evidence:
            r = evidence_for(e, key)
            if not r:
                continue
            m, t = r.get("magnitude") or {}, r.get("time") or {}
            last = m.get("last") or {}
            out[key] = {"label": (r.get("label") or {}).get("name") or key, "state": r.get("state"), "value": m.get("value"), "of": m.get("of"), "unit": m.get("unit"),
                        "period_start": t.get("period_start"), "period_end": t.get("period_end"), "month": t.get("month"),
                        "provisional": bool((r.get("quality") or {}).get("provisional")),
                        "last": {k: last.get(k) for k in ("date", "value", "unit", "minimum")} if last else None}
        return out
    eds: dict[str, dict] = {}
    root = Path(__file__).resolve().parents[1] / "docs" / "ediciones"
    try:
        index = json.loads((root / "index.json").read_text(encoding="utf-8"))
        for date, info in sorted(index.get("editions", {}).items()):
            for rev in sorted(r["revision"] for r in info.get("revisions", [])):
                f = root / date / f"r{rev}" / "edicion.json"
                if f.exists():
                    eds[f"{date}/r{rev}"] = pick(json.loads(f.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError):
        pass
    if ed:
        eds[f'{ed["date"]}/r{ed["revision"]}'] = pick(ed)
    data = {"schema": "terra-aperta/desde-tu-visita/1", "place": place.id, "editions": eds}
    return ('<script type="application/json" id="since-data">'
            + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + "</script>")


def render_place(place: Place, ed: dict | None, lang: str) -> str:
    L = TX[lang]
    page = path_of("place", lang, place.id)
    other = path_of("place", "fr" if lang == "es" else "es", place.id)
    up = _up(page)
    c1, c2 = place.crumbs[lang]
    when = ""
    if ed:
        t = datetime.strptime(ed["emitted"], "%Y-%m-%dT%H:%MZ")
        when = (f'<span class="when"><time datetime="{ed["date"]}">{day(ed["date"], lang)}</time>'
                f'<span class="when-ed"> · {L["emitted"].format(t=t.strftime("%H:%M"))} · {L["rev"].format(r=ed["revision"])}</span></span>')
    if place.id == "es-pas":
        card = _gauge_card(evidence_for(ed, "caudal-ecologico/cantabrico-1216"), lang, place)
        rec_src = evidence_for(ed, "caudal-ecologico/cantabrico-1216")
        source_url = (rec_src or {}).get("provenance", {}).get("url", "https://asensio94.github.io/caudal-ecologico/")
    elif place.id == "fr-hg103":
        card = _hg_card(evidence_for(ed, "acuiferos-francia/HG103"), lang)
        source_url = "https://asensio94.github.io/acuiferos-francia/fr/"
    else:
        card, source_url = _absent_card(place, lang), None
    links = []
    if source_url:
        links.append(f'<a href="{escape(source_url)}">{L["source"]}</a>')
    if ed and place.evidence:
        links.append(f'<a href="{up}ediciones/{ed["date"]}/r{ed["revision"]}/{"fr/" if lang == "fr" else ""}">{L["cited"]}</a>')
    link_row = f'<p class="links">{"".join(links)}</p>' if links else ""
    actions = (f'<div class="actions" data-actions="{place.id}" hidden>'
               f'<button type="button" class="btn" data-act="save">{L["save"]}</button>'
               f'<button type="button" class="btn ghost" data-act="principal">{L["principal_btn"]}</button>'
               f'<button type="button" class="btn ghost" data-act="remove">{L["remove"]}</button>'
               f'<span class="tag" data-tag></span><span class="small" data-result role="status"></span></div>')
    from .platform.today import RULE, lead
    from .platform import pages as _pp
    from .platform.minimap import place_map
    docs_dir = Path(__file__).resolve().parents[1] / "docs"
    ld = lead(place, ed, lang, docs_dir, evidence_for, up)
    W = {"es": ("Desde tu última visita", "Una pregunta para el camino", "Preparar una salida", "Evidencia · curva, tabla y cita",
                "Biblioteca del paisaje", "Primera visita: aún no hay con qué comparar.", "Observar aquí", "Dónde está · mapa",
                "Este lugar no tiene contorno acreditado y su límite no se dibuja. La evidencia es de la escala que se nombra, no de un polígono.",
                "Tu salida aquí", "Esta semana cabe buscar", "Esquema del paisaje, sin datos."),
         "fr": ("Depuis ta dernière visite", "Une question pour le chemin", "Préparer une sortie", "Preuve · courbe, tableau et citation",
                "Bibliothèque du paysage", "Première visite : rien à comparer pour l’instant.", "Observer ici", "Où c’est · carte",
                "Ce lieu n’a pas de contour accrédité et sa limite n’est pas dessinée. La preuve est à l’échelle nommée, pas celle d’un polygone.",
                "Ta sortie ici", "Cette semaine, on peut chercher", "Schéma du paysage, sans données.")}[lang]
    observe = f'{up}{path_of("observe", lang)}?lugar={place.id}'
    plan = f'{up}{path_of("explore", lang)}?lugar={place.id}#salidas'
    # Atlas.html (ATLAS-ARQUITECTURA §1): the territorial question and its illustration lead, 1.6 to 1 beside «since your
    # last visit». The figure answers the question when the place has evidence of its own; otherwise it is the place's
    # map, drawn from its accredited outline, or the landscape schematic. A place without an accredited outline keeps
    # its landscape and its evidence, at the scale named, and says the limit: no boundary is invented.
    pmap = place_map(place, lang, docs_dir, up)
    if ld["kind"] == "evidence":
        figure, where = ld["svg"], pmap
    elif pmap:
        figure, where = pmap, ""
    else:
        figure, where = ld["svg"], ""
    limit = "" if pmap else f'<span data-hoy-limit>{W[8]}</span>'
    schematic = f'{W[11]} ' if ld["kind"] != "evidence" and not pmap else ""
    qcls = "q long" if len(ld["question"]) > 58 else "q"
    body = f"""<main class="hoy atlas-hoy" id="main" data-place="{place.id}">
<section class="hoy-resume" data-hoy-next data-title="{W[9]}" hidden></section>
<div class="agrid">
<div class="lead">
<p class="eyebrow">{escape(c1)} <span>/</span> {escape(c2)}</p>
<p class="placeline"><b class="placename" data-place-name>{escape(place.name[lang])}</b>{when}</p>
<h1 class="{qcls}">{escape(ld["question"])}</h1>
<p class="lede">{escape(ld["lede"])}</p>
<div class="hoy-fig" data-hoy-figure>{figure}</div>
<p class="small hoy-src">{schematic}{ld["source"]}{" · " if limit else ""}{limit}</p>
<p class="hoy-cta"><a class="btn" href="{plan}" data-prepare>{W[2]}</a>
<a class="btn ghost" href="{observe}" data-observe-here>{W[6]}</a></p>
</div>
<aside class="lat">
<p class="eyebrow">{W[0]}</p><p data-since>{W[5]}</p>
<h2>{W[1]}</h2><div data-question><p class="small">—</p></div>
<div class="hoy-week" data-hoy-week data-title="{W[10]}" hidden></div>
{actions}
</aside>
</div>
<details class="evidence" id="evidencia"><summary>{W[3]}</summary>
<p class="small rule">{escape(RULE[lang])}</p>
<div class="grid">
<article class="card">{card}{link_row}</article>
<aside class="side">
<details open><summary>{L["covers"]}</summary><p>{escape(place.scope[lang])}</p></details>
{_citation(place, ed, lang)}
</aside>
</div>
{_around(place, ed, lang)}
</details>
{f'<details class="evidence" id="donde"><summary>{W[7]}</summary>{where}</details>' if where else ""}
<details class="evidence"><summary>{W[4]}</summary>{_pp.guide_html(place.id, lang, up)}</details>
{_since_values(place, ed)}
</main>"""
    return _shell(lang, page, other, "hoy", L["title_place"].format(p=place.name[lang]), body, _edition_foot(lang, up, ed))


# --- Mis lugares and the welcome ---------------------------------------------------------------

TX["es"].update({
    "w_eyebrow": "Terra Aperta · atlas de historia natural", "w_title": "Un atlas que aprende de las salidas al campo",
    "w_lede": "Elige un lugar y verás qué ha cambiado, qué merece la pena observar esta semana y cómo anotarlo para poder repetirlo.",
    "w_noloc": "Sin cuenta y sin dar tu ubicación.", "w_explore": "Explorar el mapa sin elegir", "w_here": "Estoy aquí (opcional)",
    "w_three": "Tres maneras de usarlo",
    "w_people": (("Por curiosidad", "Qué merece la pena observar, dónde y por qué ahora."),
                 ("Como naturalista", "Repetir la misma visita, con su esfuerzo anotado, otra semana u otro año."),
                 ("Como profesional", "Saber dónde faltan datos y cuánto valen los que hay.")),
    "w_private": "Lo que anotes se queda en este dispositivo. Nada se envía si no lo decides tú.",
    "w_directory": "Directorio de proyectos", "w_art": "Esquema de un valle: ribera, prado y ladera. Sin datos.",
})
TX["fr"].update({
    "w_eyebrow": "Terra Aperta · atlas d’histoire naturelle", "w_title": "Un atlas qui apprend des sorties sur le terrain",
    "w_lede": "Choisis un lieu : tu verras ce qui a changé, ce qui vaut d’être observé cette semaine et comment le noter pour pouvoir le refaire.",
    "w_noloc": "Sans compte et sans donner ta position.", "w_explore": "Explorer la carte sans choisir", "w_here": "Je suis ici (facultatif)",
    "w_three": "Trois façons de s’en servir",
    "w_people": (("Par curiosité", "Ce qui vaut d’être observé, où, et pourquoi maintenant."),
                 ("En naturaliste", "Refaire la même visite, avec son effort noté, une autre semaine ou une autre année."),
                 ("En professionnel", "Savoir où les données manquent et ce que valent celles qui existent.")),
    "w_private": "Ce que tu notes reste sur cet appareil. Rien n’est envoyé sans ta décision.",
    "w_directory": "Répertoire des projets", "w_art": "Schéma d’une vallée : rive, prairie et versant. Sans données.",
})


def _welcome_art(lang: str) -> str:
    from .platform.today import _valley
    return _valley(TX[lang]["w_art"], [], lang)


def summary(place: Place, ed: dict | None, lang: str) -> str:
    """One line for Mis lugares, from the edition alone."""
    L = TX[lang]
    if place.id == "es-pas":
        rec = evidence_for(ed, "caudal-ecologico/cantabrico-1216")
        last = ((rec or {}).get("magnitude") or {}).get("last")
        if rec and rec["state"] == "measured" and last:
            days = (rec.get("series") or {}).get("days") or []
            if len(days) >= 2 and days[-2]["q"] is not None and days[-1]["date"] == last["date"]:
                return L["prev_day"].format(v=_dec(last["value"]), d=_dm(last["date"], lang), p=_dec(days[-2]["q"]))
            return L["daily"].format(d=day(last["date"], lang)) + f": {_dec(last['value'])} m³/s · Carandía"
    if place.id == "fr-hg103":
        rec = evidence_for(ed, "acuiferos-francia/HG103")
        if rec and rec["state"] == "measured":
            m = rec["magnitude"]
            return L["hg_h"].format(v=m["value"], of=m["of"], m=_month(rec["time"]["month"], lang))
    if place.absent:
        return place.absent[lang]
    return L["no_cite"]


def render_places(ed: dict | None, lang: str) -> str:
    L = TX[lang]
    page = path_of("places", lang)
    other = path_of("places", "fr" if lang == "es" else "es")
    up = _up(page)
    sums = json.dumps({p.id: summary(p, ed, lang) for p in PLACES}, ensure_ascii=False).replace("</", "<\\/")
    pas = evidence_for(ed, "caudal-ecologico/cantabrico-1216")
    ser = (pas or {}).get("series") if (pas or {}).get("state") == "measured" else None
    charts = f'<div data-chart="es-pas" hidden>{_bars(ser, lang)}</div>' if ser else ""
    body = f"""<main class="lugares" id="main">
<section class="welcome atlas-hoy" data-welcome hidden>
<div class="agrid">
<div class="lead">
<p class="eyebrow">{L["w_eyebrow"]}</p>
<h1 class="q">{L["w_title"]}</h1>
<p class="lede">{L["w_lede"]}</p>
{_welcome_art(lang)}
<h2 class="wq" id="elige">{L["welcome_q"]} <em>{L["welcome_q2"]}</em></h2>
<p class="small">{L["welcome_lede"]} {L["w_noloc"]}</p>
{_search(lang, 1)}
{_place_list(lang, up, True, L["catalog"])}
<p class="row"><a class="btn ghost" href="{up}{path_of("explore", lang)}">{L["w_explore"]}</a>
<a class="btn ghost" href="{up}{path_of("here", lang)}">{L["w_here"]}</a></p>
</div>
<aside class="lat">
<p class="eyebrow">{L["w_three"]}</p>
<dl class="w-three">{"".join(f"<dt>{a}</dt><dd>{b}</dd>" for a, b in L["w_people"])}</dl>
<p class="small">{L["w_private"]}</p>
<p class="small"><a href="{up}{path_of("home", lang)}?general">{L["w_directory"]}</a> · <a href="{up}{path_of("method", lang)}">{L["sub"][2]}</a></p>
</aside>
</div>
</section>
<section class="mine-view" data-mine>
<div class="two">
<div>
<p class="eyebrow">{L["yours"]}</p>
<h1>{L["mine"]}</h1>
<p class="lede" data-js-only hidden>{L["mine_lede"]}</p>
<div data-saved hidden>
<p class="lbl">{L["stored"]}</p>
<ul class="places" data-saved-list></ul>
<p class="state" data-empty hidden>{L["empty"]}</p>
<p class="row"><a class="btn" href="{up}{path_of("here", lang)}">{L["nav"][2]}</a>
<button type="button" class="btn ghost" data-add>{L["add"]} +</button></p>
</div>
<div data-addzone>
{_search(lang, 2)}
{_place_list(lang, up, False, L["catalog"])}
</div>
</div>
<aside class="panel" data-principal hidden>
<p class="eyebrow">{L["your_principal"]}</p>
<h2 data-pname></h2>
<p data-psum></p>
{charts}
<p><a class="btn" data-popen href="#">{L["open"]}</a></p>
<p class="small">{L["stored_note"]}</p>
</aside>
</div>
<p class="small"><a href="{up}{path_of("home", lang)}?general">{L["general"]}</a></p>
</section>
<script type="application/json" id="summaries">{sums}</script>
</main>"""
    return _shell(lang, page, other, "places", L["title_places"], body, _edition_foot(lang, up, ed))


# --- Atlas -------------------------------------------------------------------------------------

def render_atlas(ed: dict | None, lang: str) -> str:
    L = TX[lang]
    page = path_of("atlas", lang)
    other = path_of("atlas", "fr" if lang == "es" else "es")
    up = _up(page)
    by_river = {p.river: p for p in PLACES if p.river}
    tabs, panels = [], []
    for r in RIVERS:
        p = by_river[r]
        tabs.append(f'<a class="tabbtn" href="#rio-{r}" data-tab="{r}" id="tab-{r}">{L["rivers"][r]}</a>')
        panels.append(f'<section class="rio" id="rio-{r}" data-panel="{r}" aria-labelledby="tab-{r}">'
                      f'<p class="eyebrow">{escape(p.kind[lang])} · {escape(p.region[lang])}</p>'
                      f'<h2>{escape(p.name[lang])}</h2><p class="lede">{escape(summary(p, ed, lang))}</p>'
                      f'<details><summary>{L["covers"]}</summary><p>{escape(p.scope[lang])}</p></details>'
                      f'<p><a class="btn" href="{up}{path_of("place", lang, p.id)}">'
                      f'{L["explore"].format(p=escape(p.name[lang]))}</a></p></section>')
    body = f"""<main class="atlas" id="main">
<div class="title">
<div><p class="eyebrow">{"Cantabrie" if lang == "fr" else "Cantabria"} <span>/</span> {L["atlas_pas"]}</p><h1>{L["follow"]}</h1></div>
<nav class="tabs" aria-label="{L["atlas_pas"]}" data-tabs>{"".join(tabs)}</nav>
</div>
<p class="lede">{L["atlas_lede"]}</p>
<div class="panels">{"".join(panels)}</div>
<p class="pending">{L["atlas_map"]}</p>
</main>"""
    return _shell(lang, page, other, "atlas", L["title_atlas"], body, _edition_foot(lang, up, ed))


# --- Estoy aquí --------------------------------------------------------------------------------

def _bounds_attribution() -> str:
    """Each verified boundary with its producer's attribution, as the licences ask (terra/boundaries.py)."""
    from . import boundaries
    label = {"fr-hg103": "Champigny (HG103)"}
    return " · ".join(f'{label.get(a, boundaries.SOURCES[a]["name"])}: {boundaries.SOURCES[a]["attribution"]}'
                      for a in boundaries.ORDER)


def render_here(ed: dict | None, lang: str) -> str:
    L = TX[lang]
    page = path_of("here", lang)
    other = path_of("here", "fr" if lang == "es" else "es")
    up = _up(page)
    body = f"""<main class="here" id="main">
<div class="two">
<div>
<p class="eyebrow">{L["here_crumb"]}</p>
<h1>{L["here_h"]}</h1>
<p class="lede">{L["here_lede"]}</p>
<p class="state" data-noscript-reason>{L["here_reason"]}</p>
<div class="aqui" data-aqui hidden></div>
{_search(lang, 3)}
{_place_list(lang, up, False, L["catalog"])}
<p class="row"><a class="btn ghost" data-back href="{up}{path_of("places", lang)}">← {L["mine"]}</a></p>
<p class="small">{escape(L["bounds_src"].format(a=_bounds_attribution()))}
<a href="{up}territorios/fuentes.json">{L["bounds_link"]}</a></p>
</div>
</div>
</main>"""
    return _shell(lang, page, other, "here", L["title_here"], body, _edition_foot(lang, up, ed))


# --- writing -----------------------------------------------------------------------------------

def write(docs: Path) -> list[Path]:
    """Every territorial page, from the latest edition in docs/ediciones. Returns the files written."""
    root = docs / "ediciones"
    index_file = root / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {"editions": {}}
    cur = latest(index)
    ed = json.loads((root / cur[0] / f"r{cur[1]}" / "edicion.json").read_text(encoding="utf-8")) if cur else None
    out = []

    def put(rel: str, html: str) -> None:
        f = docs / rel / "index.html"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(html.encode("utf-8"))
        out.append(f)

    for lang in ("es", "fr"):
        put(path_of("places", lang), render_places(ed, lang))
        put(path_of("atlas", lang), render_atlas(ed, lang))
        put(path_of("here", lang), render_here(ed, lang))
        for p in PLACES:
            put(path_of("place", lang, p.id), render_place(p, ed, lang))
    return out
