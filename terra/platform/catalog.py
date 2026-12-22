"""The versioned local catalogue of the platform: landscape guides, seasonal cards (Calendarium), routes (Itinera),
questions (Quaestiones), protocols and map layers.

Rules kept here, not in the interface:
- Every piece carries source, scope, author, review date, rights and a status. «verified» means the source was read
  on the review date and says what the text says; «to_verify» means the text only proposes what to look at.
- A seasonal guide never accredits recent presence. Without a specific base, a card describes an observable change
  of the habitat instead of an organism. No species locations anywhere.
- A route whose trace, access or review is unknown is never ordered: unknown is not accessible.
- Numbers on the pages come from the edition (docs/ediciones), never from here.
"""
from __future__ import annotations

CATALOG_VERSION = "2026-12-20.1"
REVIEWED = "2026-12-19"
AUTHOR = "Terra Aperta"

# --- sources: only what was read on the review date is «verified» -----------------------------------------------
SOURCES = {
    "edition": {"name": {"es": "Edición citable de Terra Aperta", "fr": "Édition citable de Terra Aperta"},
                "url": "ediciones/", "verified": True, "rights": "CC BY 4.0"},
    "chc": {"name": {"es": "Confederación Hidrográfica del Cantábrico", "fr": "Confédération hydrographique du Cantábrico"},
            "url": "https://www.chcantabrico.es/", "verified": True, "rights": "Ver aviso legal del organismo"},
    "cnig": {"name": {"es": "Instituto Geográfico Nacional (IGN) · Centro de Descargas del Centro Nacional de Información Geográfica (CNIG)", "fr": "Institut géographique national espagnol (IGN) · Centre de téléchargement du Centre national d’information géographique (CNIG)"},
             "url": "https://centrodedescargas.cnig.es/CentroDescargas/home", "verified": True, "rights": "CC BY 4.0"},
    "ign-bounds": {"name": {"es": "Instituto Geográfico Nacional (IGN) · Unidades administrativas (límite de Luena)", "fr": "Institut géographique national espagnol (IGN) · Unités administratives (limite de Luena)"},
                   "url": "territorios/fuentes.json", "verified": True, "rights": "CC BY 4.0"},
    "crea": {"name": {"es": "Centre de Recherches sur les Écosystèmes d’Altitude (CREA) Mont-Blanc · Ficha del haya (Phénoclim)", "fr": "Centre de recherches sur les écosystèmes d’altitude (CREA) Mont-Blanc · Fiche hêtre (Phénoclim)"},
             "url": "https://spot.creamontblanc.org/fiches-especes/hetre-fagus-sylvatica", "verified": True,
             "rights": "Consulta; sin reutilización de imágenes"},
    "natura-pas": {"name": {"es": "Natura 2000 · ES1300010 (sin verificar)", "fr": "Natura 2000 · ES1300010 (non vérifié)"},
                   "url": "https://natura2000.eea.europa.eu/Natura2000/SDF.aspx?site=ES1300010", "verified": False,
                   "rights": "Por verificar"},
    "onf-sgl": {"name": {"es": "Office national des forêts (ONF) · Bosque domanial de Saint-Germain (sin verificar)", "fr": "Office national des forêts (ONF) · Forêt domaniale de Saint-Germain (non vérifié)"},
                "url": "https://www.onf.fr/", "verified": False, "rights": "Por verificar"},
}

# Sources read on 20-12-2026 (informe/fuentes/PROPUESTA-CATALOGO.md): each address was opened that day. A PDF is
# «verified» as the named official document; what a piece takes from it carries its own status.
SOURCES.update({
    # --- España ---
    # Nota: sustituye la URL caída de la Agencia Europea (HTTP 503) por la copia de 2012 del Gobierno de Cantabria.
    # Si se prefiere mantener la clave "natura-pas" ligada a la fuente europea, renombrar esta clave a "natura-pas-fnd".
    "natura-pas": {
        "name": {"es": "Natura 2000 · ES1300010 Río Pas · formulario normalizado (09-2012, copia del Gobierno de Cantabria)",
                 "fr": "Natura 2000 · ES1300010 Río Pas · formulaire standard (09-2012, copie du Gouvernement de Cantabrie)"},
        "url": "https://rednatura2000cantabria.ihcantabria.com/ESPACIOS/9_FLUVIALES/FORMULARIOS%20OFICIALES%20FLUVIALES/ES1300010_PAs.pdf",
        "verified": True, "rights": "Sin licencia declarada; citar Gobierno de Cantabria"},
    "natura-pas-plan": {
        "name": {"es": "Gobierno de Cantabria · Anejo VII-D, Lugar de Importancia Comunitaria (LIC) Río Pas",
                 "fr": "Gouvernement de Cantabrie · Annexe VII-D, Site d’importance communautaire (SIC) Río Pas"},
        "url": "https://rednatura2000cantabria.ihcantabria.com/ESPACIOS/9_FLUVIALES/PLANES%20DE%20CADA%20LIC/Anejo%20VII_PAS.pdf",
        "verified": True, "rights": "Sin licencia declarada; citar Gobierno de Cantabria"},
    "natura-escudo": {
        "name": {"es": "Gobierno de Cantabria · Anejo VII, LIC Sierra del Escudo (ES1300016)",
                 "fr": "Gouvernement de Cantabrie · Annexe VII, SIC Sierra del Escudo (ES1300016)"},
        "url": "https://rednatura2000cantabria.ihcantabria.com/ESPACIOS/7_TERRRESTRES/PLANES%20DE%20CADA%20LIC/ANEJO%20VII_3_SIERRA%20DEL%20ESCUDO.pdf",
        "verified": True, "rights": "Sin licencia declarada; citar Gobierno de Cantabria"},
    "natura-montana-oriental": {
        "name": {"es": "Gobierno de Cantabria · Anejo VII, LIC Montaña Oriental (ES1300002)",
                 "fr": "Gouvernement de Cantabrie · Annexe VII, SIC Montaña Oriental (ES1300002)"},
        "url": "https://rednatura2000cantabria.ihcantabria.com/ESPACIOS/7_TERRRESTRES/PLANES%20DE%20CADA%20LIC/ANEJO%20VII_4_MONTANA_ORIENTAL.pdf",
        "verified": True, "rights": "Sin licencia declarada; citar Gobierno de Cantabria"},
    "chc-plan-2022": {
        "name": {"es": "Confederación Hidrográfica del Cantábrico · Normativa del Plan Hidrológico 2022-2027 (RD 35/2023)",
                 "fr": "Confédération hydrographique du Cantábrico · Dispositions du plan hydrologique 2022-2027 (décret royal 35/2023)"},
        "url": "https://www.chcantabrico.es/documents/d/guest/normativa-1-",
        "verified": True, "rights": "Reutilización citando la fuente (nota legal de la Confederación Hidrográfica del Cantábrico, CHC)"},
    "igme-magna-84": {
        "name": {"es": "Instituto Geológico y Minero de España (IGME) · Mapa Geológico Nacional 1:50.000, hoja 84 Espinosa de los Monteros, memoria (1978)",
                 "fr": "Institut géologique et minier d’Espagne (IGME) · Carte géologique 1:50 000, feuille 84 Espinosa de los Monteros, notice (1978)"},
        "url": "https://info.igme.es/cartografiadigital/datos/magna50/memorias/MMagna0084.pdf",
        "verified": True, "rights": "Condiciones de uso del Instituto Geológico y Minero de España (IGME) por verificar"},
    "igme-magna-83": {
        "name": {"es": "Instituto Geológico y Minero de España (IGME) · Mapa Geológico Nacional 1:50.000, hoja 83 Reinosa, memoria (1978)",
                 "fr": "Institut géologique et minier d’Espagne (IGME) · Carte géologique 1:50 000, feuille 83 Reinosa, notice (1978)"},
        "url": "https://info.igme.es/cartografiadigital/datos/magna50/memorias/MMagna0083.pdf",
        "verified": True, "rights": "Condiciones de uso del Instituto Geológico y Minero de España (IGME) por verificar"},
    "igme-magna-59": {
        "name": {"es": "Instituto Geológico y Minero de España (IGME) · Mapa Geológico Nacional 1:50.000, hoja 59 Villacarriedo, memoria",
                 "fr": "Institut géologique et minier d’Espagne (IGME) · Carte géologique 1:50 000, feuille 59 Villacarriedo, notice"},
        "url": "https://info.igme.es/cartografiadigital/datos/magna50/memorias/MMagna0059.pdf",
        "verified": True, "rights": "Condiciones de uso del Instituto Geológico y Minero de España (IGME) por verificar"},
    "cyg-somo-2023": {
        "name": {"es": "Santos-González (2023), Cuaternario y Geomorfología 37 (1-2): glaciación en los Montes del Somo",
                 "fr": "Santos-González (2023), Cuaternario y Geomorfología 37 (1-2) : glaciation des Montes del Somo"},
        "url": "https://recyt.fecyt.es/index.php/CUGEO/article/view/96902/72968",
        "verified": True, "rights": "Creative Commons 3.0 según el artículo (variante por confirmar)"},
    "aemet-feno": {
        "name": {"es": "Agencia Estatal de Meteorología (AEMET) · Datos fenológicos abiertos (generalidades, 07-03-2024)",
                 "fr": "Agence météorologique espagnole (AEMET) · Données phénologiques ouvertes (généralités, 07-03-2024)"},
        "url": "https://www.aemet.es/documentos/es/datos_abiertos/Estadisticas/Estadisticas_meteorofenologicas/evmf_generalidades.pdf",
        "verified": True, "rights": "Uso autorizado citando a la Agencia Estatal de Meteorología (AEMET)"},
    "seo-aves-clima": {
        "name": {"es": "Sociedad Española de Ornitología (SEO/BirdLife) · Programa Aves y Clima", "fr": "Société espagnole d’ornithologie (SEO/BirdLife) · Programme Aves y Clima"},
        "url": "https://seo.org/aves-y-clima/",
        "verified": True, "rights": "Sin licencia declarada; solo consulta"},
    "fcdme": {
        "name": {"es": "Federación Cántabra de Deportes de Montaña y Escalada · Buscador de senderos homologados",
                 "fr": "Fédération cantabre de montagne et d’escalade · Répertoire des sentiers homologués"},
        "url": "https://www.fcdme.es/senderos",
        "verified": True, "rights": "Sin licencia declarada; solo consulta"},
    "cantabria-fauna": {
        "name": {"es": "Gobierno de Cantabria · nota de 14-03-2021 sobre fauna recuperada (112 y agentes del medio natural)",
                 "fr": "Gouvernement de Cantabrie · communiqué du 14-03-2021 sur la faune recueillie (112 et agents du milieu naturel)"},
        "url": "https://www.cantabria.es/detalle/-/journal_content/56_INSTANCE_DETALLE/16413/13314362",
        "verified": True, "rights": "Sin licencia declarada; solo consulta"},
    "miteco-rn2000": {
        "name": {"es": "Ministerio para la Transición Ecológica · Cartografía de la red Natura 2000 (diciembre de 2025)",
                 "fr": "Ministère espagnol de la Transition écologique · Cartographie Natura 2000 (décembre 2025)"},
        "url": "https://www.miteco.gob.es/es/biodiversidad/servicios/banco-datos-naturaleza/informacion-disponible/rednatura_2000_desc.html",
        "verified": True, "rights": "Sin licencia declarada en la página; por verificar en metadatos"},

    # --- Francia ---
    # Nota: sustituye la entrada sin verificar "onf-sgl". Las cifras viven en el PDF de síntesis enlazado (++zfiles++5c353840).
    "onf-sgl": {
        "name": {"es": "Office national des forêts (ONF) · Ordenación del bosque domanial de Saint-Germain (ficha de síntesis, 08-01-2025)",
                 "fr": "Office national des forêts (ONF) · Aménagement de la forêt domaniale de Saint-Germain (fiche de synthèse, 08/01/2025)"},
        "url": "https://www.onf.fr/vivre-la-foret/documents-de-gestion-durable/++amgt++A000530J::amenagement-de-la-foret-domaniale-de-saint-germain.html",
        "verified": True, "rights": "Consulta; sin licencia de reutilización declarada"},
    "decree-sgl-2019": {
        "name": {"es": "Decreto n.º 2019-1136, de 5 de noviembre de 2019 (forêt de protection)",
                 "fr": "Décret n° 2019-1136 du 5 novembre 2019 (forêt de protection)"},
        "url": "https://aida.ineris.fr/reglementation/decret-ndeg-2019-1136-051119-portant-classement-comme-foret-protection-massif-saint",
        "verified": True, "rights": "Texto oficial; reproducción en el portal AIDA del Instituto Nacional del Entorno Industrial y de los Riesgos (INERIS)"},
    "maa-sgl-2019": {
        "name": {"es": "Ministerio de Agricultura de Francia · comunicado del 8-11-2019",
                 "fr": "Ministère de l’Agriculture · communiqué du 8 novembre 2019"},
        "url": "https://agriculture.gouv.fr/le-massif-de-la-foret-de-saint-germain-en-laye-classe-en-foret-de-protection",
        "verified": True, "rights": "Consulta"},
    "onf-sgl-silviculture": {
        "name": {"es": "Office national des forêts (ONF) · Selvicultura irregular en Saint-Germain (28-10-2021)",
                 "fr": "Office national des forêts (ONF) · Sylviculture irrégulière en forêt de Saint-Germain (28/10/2021)"},
        "url": "https://www.onf.fr/produits-services/actualites/+/1246::la-sylviculture-en-foret-domaniale-de-saint-germain.html",
        "verified": True, "rights": "Consulta; sin licencia de reutilización declarada"},
    "onf-sgl-hunt": {
        "name": {"es": "Office national des forêts (ONF) · Días de caza en el bosque domanial de Saint-Germain (2026-2027)",
                 "fr": "Office national des forêts (ONF) · Jours chassés en forêt domaniale de Saint-Germain (2026-2027)"},
        "url": "https://www.onf.fr/vivre-la-foret/foret-domaniale-pres-de-chez-moi/++cc++f10482d::jours-chasses-en-foret-domaniale-de-saint-germain.html",
        "verified": True, "rights": "Consulta; fechas indicativas"},
    "lemesnil-hunt-2026": {
        "name": {"es": "Ayuntamiento de Le Mesnil-le-Roi · Calendario de caza 2026-2027",
                 "fr": "Mairie du Mesnil-le-Roi · Calendrier de chasse 2026-2027"},
        "url": "https://www.ville-lemesnilleroi.fr/actualite/calendrier-de-chasse-2026-2027/",
        "verified": True, "rights": "Consulta"},
    "hubeau-piezo": {
        "name": {"es": "Hub’Eau · Estaciones piezométricas (Eaufrance)",
                 "fr": "Hub’Eau · Stations piézométriques (Eaufrance)"},
        "url": "https://hubeau.eaufrance.fr/api/v1/niveaux_nappes/stations?code_commune=78551&format=json",
        "verified": True, "rights": "Por verificar"},
    "siges-sn-meso": {
        "name": {"es": "SIGES Seine-Normandie · Fichas de masas de agua subterránea",
                 "fr": "SIGES Seine-Normandie · Fiches des masses d’eau souterraine"},
        "url": "https://www.siges.fr/fr/mon-territoire/seine-normandie/fiches-meso",
        "verified": True, "rights": "Por verificar"},
    "oti-sgbs-oratoires": {
        "name": {"es": "Oficina de turismo Saint Germain Boucles de Seine · Sentier des Oratoires",
                 "fr": "Office de tourisme Saint Germain Boucles de Seine · Le sentier des oratoires"},
        "url": "https://www.seine-saintgermain.fr/les-belles-echappees/un-joli-moment-de-foret/le-sentier-des-oratoires/",
        "verified": True, "rights": "Consulta; sin traza reutilizable"},
    "mte-wildlife-care": {
        "name": {"es": "Ministerio de Transición Ecológica de Francia · Fauna silvestre cautiva (centros de cuidados)",
                 "fr": "Ministère de la Transition écologique · Faune sauvage captive (centres de soins)"},
        "url": "https://www.ecologie.gouv.fr/politiques-publiques/faune-sauvage-captive",
        "verified": True, "rights": "Consulta"},
    "ofb-contact": {
        "name": {"es": "Office français de la biodiversité (OFB) · Contacto (Yvelines y Val-d’Oise)",
                 "fr": "Office français de la biodiversité (OFB) · Comment contacter l’OFB (Yvelines et Val d’Oise)"},
        "url": "https://ofb.gouv.fr/comment-contacter-ofb",
        "verified": True, "rights": "Consulta"},
    "ofb-avian-flu": {
        "name": {"es": "OFB · Información sobre la gripe aviar",
                 "fr": "OFB · Ce qu’il faut savoir sur l’influenza aviaire"},
        "url": "https://ofb.gouv.fr/ce-qu'il-faut-savoir-sur-influenza-aviaire",
        "verified": True, "rights": "Consulta"},
    "vigienature-stoc": {
        "name": {"es": "Vigie-Nature · Seguimiento temporal de aves comunes (STOC)",
                 "fr": "Vigie-Nature · Suivi temporel des oiseaux communs (STOC)"},
        "url": "https://www.vigienature.fr/fr/suivi-temporel-des-oiseaux-communs-stoc",
        "verified": True, "rights": "Consulta"},
    "vigienature-spipoll": {
        "name": {"es": "Vigie-Nature · Spipoll", "fr": "Vigie-Nature · Spipoll"},
        "url": "https://www.vigienature.fr/fr/spipoll-0",
        "verified": True, "rights": "Consulta"},
    # Sin verificar (INPN devolvió HTTP 500; noticia BRGM sin leer).
    "inpn-znieff-sgl": {
        "name": {"es": "INPN · ZNIEFF 110001359 (sin verificar)", "fr": "INPN · ZNIEFF 110001359 (non vérifié)"},
        "url": "https://inpn.mnhn.fr/zone/znieff/110001359",
        "verified": False, "rights": "Por verificar"},
    "brgm-geol-182": {
        "name": {"es": "Bureau de recherches géologiques et minières (BRGM) · Carta geológica 1/50 000, hoja 182 Versailles (noticia sin leer)",
                 "fr": "Bureau de recherches géologiques et minières (BRGM) · Carte géologique à 1/50 000, feuille 182 Versailles (notice non lue)"},
        "url": "https://boutique.brgm.fr/cartes-1-50-000/carte-geologique-versailles-1-50-000",
        "verified": False, "rights": "Por verificar"},
})

# Read on 21-12-2026 (aportes-gemini/cartografia, checked again against the data.gouv.fr API): the licence is the one
# the dataset page states, not the one a deliverable assumed.
SOURCES.update({
    "sie-topage": {
        "name": {"es": "Sistema de Información sobre el Agua de Francia (SIE) · BD Topage® (Oficina Francesa de la Biodiversidad, Instituto Geográfico Nacional francés y Sandre)",
                 "fr": "Système d’information sur l’eau (SIE) · BD Topage® (Office français de la biodiversité, Institut national de l’information géographique et forestière et Sandre)"},
        "url": "https://www.data.gouv.fr/datasets/bd-topage-r",
        "verified": True, "rights": "Licence Ouverte / Open Licence 2.0 (según data.gouv.fr)"},
    "sie-meso-2019": {
        "name": {"es": "Sistema de Información sobre el Agua de Francia (SIE) · Masas de agua subterránea, Francia metropolitana, versión estado de lugares 2019 (BRGM y Sandre)",
                 "fr": "Système d’information sur l’eau (SIE) · Masses d’eau souterraines, métropole, version état des lieux 2019 (BRGM et Sandre)"},
        "url": "https://www.data.gouv.fr/datasets/masses-deau-souterraines-metropole-version-etat-des-lieux-2019",
        "verified": True, "rights": "Licence Ouverte / Open Licence (la ficha no indica la versión 2.0)"},
    "onf-forets-publiques": {
        "name": {"es": "Office national des forêts (ONF) · Bosques públicos (difusión pública), datos abiertos",
                 "fr": "Office national des forêts (ONF) · Forêts publiques (diffusion publique), données ouvertes"},
        "url": "https://www.data.gouv.fr/datasets/forets-publiques-diffusion-publique",
        "verified": True, "rights": "Licence Ouverte / Open Licence 2.0 (según data.gouv.fr)"},
})

T = lambda es, fr: {"es": es, "fr": fr}  # noqa: E731

# `rights` is Spanish text on every source and guide; the French pages read it through this table
# (tests/test_bilingue.py fails if a distinct `rights` string has no entry here).
RIGHTS_FR = {
    "CC BY 4.0": "CC BY 4.0",
    "Condiciones de uso del Instituto Geológico y Minero de España (IGME) por verificar": "Conditions d’utilisation de l’Institut géologique et minier d’Espagne (IGME) à vérifier",
    "Consulta": "Consultation",
    "Consulta; fechas indicativas": "Consultation ; dates indicatives",
    "Consulta; sin licencia de reutilización declarada": "Consultation ; aucune licence de réutilisation déclarée",
    "Consulta; sin reutilización de imágenes": "Consultation ; pas de réutilisation des images",
    "Consulta; sin traza reutilizable": "Consultation ; aucun tracé réutilisable",
    "Creative Commons 3.0 según el artículo (variante por confirmar)": "Creative Commons 3.0 selon l’article (variante à confirmer)",
    "Licence Ouverte / Open Licence (la ficha no indica la versión 2.0)": "Licence Ouverte / Open Licence (la fiche n’indique pas la version 2.0)",
    "Licence Ouverte / Open Licence 2.0 (según data.gouv.fr)": "Licence Ouverte / Open Licence 2.0 (d’après data.gouv.fr)",
    "Por verificar": "À vérifier",
    "Reutilización citando la fuente (nota legal de la Confederación Hidrográfica del Cantábrico, CHC)": "Réutilisation avec mention de la source (mentions légales de la Confédération hydrographique du Cantábrico, CHC)",
    "Sin licencia declarada en la página; por verificar en metadatos": "Aucune licence déclarée sur la page ; à vérifier dans les métadonnées",
    "Sin licencia declarada; citar Gobierno de Cantabria": "Aucune licence déclarée ; citer le Gouvernement de Cantabrie",
    "Sin licencia declarada; solo consulta": "Aucune licence déclarée ; consultation seulement",
    "Texto oficial; reproducción en el portal AIDA del Instituto Nacional del Entorno Industrial y de los Riesgos (INERIS)": "Texte officiel ; reproduction sur le portail AIDA de l’Institut national de l’environnement industriel et des risques (INERIS)",
    "Uso autorizado citando a la Agencia Estatal de Meteorología (AEMET)": "Usage autorisé avec mention de l’Agence météorologique espagnole (AEMET)",
    "Ver aviso legal del organismo": "Voir les mentions légales de l’organisme",
}


def rights(text: str, lang: str) -> str:
    """The rights line of a source or guide in the language of the page."""
    return text if lang == "es" else RIGHTS_FR[text]


def piece(pid, place, topic, text, source, scope, status, rights=None):
    return {"id": pid, "version": 1, "place": place, "topic": topic, "text": text, "source": source,
            "scope": scope, "author": AUTHOR, "reviewed": REVIEWED, "status": status,
            "rights": rights or SOURCES[source]["rights"]}


TOPICS = {
    "relief": T("Relieve", "Relief"), "water": T("Agua", "Eau"), "habitats": T("Hábitats", "Habitats"),
    "history": T("Historia del paisaje", "Histoire du paysage"), "season": T("Cambio estacional", "Changement saisonnier"),
    "questions": T("Preguntas de campo", "Questions de terrain"), "relation": T("Relación espacial", "Relation spatiale"),
}

GUIDES = [
    # --- Valle del Pas ---
    piece("pas-water", "es-pas", "water",
          T("La estación de aforo de Carandía recoge el agua de 562 de los 619 km² de la cuenca vertiente hasta Pas IV. "
            "Su cifra describe la estación, no cada arroyo: no es el caudal de Vejorís. Hay dos delimitaciones distintas: "
            "la de la Confederación (masa de agua del plan 2022–2027) y la capa de cauces que usa Flumina; no se mezclan.",
            "La station de Carandía reçoit l’eau de 562 des 619 km² du bassin jusqu’à Pas IV. Son chiffre décrit la "
            "station, pas chaque ruisseau : ce n’est pas le débit à Vejorís. Deux délimitations coexistent : celle de la "
            "Confédération (masse d’eau du plan 2022–2027) et la couche de cours d’eau utilisée par Flumina ; elles ne se mélangent pas."),
          "edition", T("Estación cantabrico-1216 y su masa de agua", "Station cantabrico-1216 et sa masse d’eau"), "verified"),
    piece("pas-relief", "es-pas", "relief",
          T("Lectura propuesta, sin afirmación verificada: desde un camino, identifica la vertiente, el fondo de valle y las "
            "cabeceras. El modelo digital del terreno del Instituto Geográfico Nacional (IGN) permite contrastarlo en casa.",
            "Lecture proposée, sans affirmation vérifiée : depuis un chemin, repère le versant, le fond de vallée et les têtes "
            "de bassin. Le modèle numérique de terrain de l’Institut géographique national espagnol (IGN) permet de le vérifier chez soi."),
          "cnig", T("Valle del Pas, escala de paseo", "Vallée du Pas, à l’échelle d’une promenade"), "to_verify"),
    piece("pas-habitats", "es-pas", "habitats",
          T("Ficha Natura 2000 del río pendiente de verificación (el servicio no respondió el 19-12-2026). Mientras tanto, "
            "observa sin atribuir: bosque de ribera, prados con setos y manchas de bosque en las laderas.",
            "Fiche Natura 2000 de la rivière en attente de vérification (le service n’a pas répondu le 19-12-2026). En "
            "attendant, observe sans attribuer : ripisylve, prés bordés de haies et taches de forêt sur les versants."),
          "natura-pas", T("Tramo visible desde caminos públicos", "Tronçon visible depuis des chemins publics"), "to_verify"),
    piece("pas-history", "es-pas", "history",
          T("Los vuelos fotogramétricos históricos y la ortofoto actual del Centro Nacional de Información Geográfica (CNIG) permiten comparar setos y prados. La "
            "comparación exige medir antes el error de alineación (línea Palimpsesto, en cartera).",
            "Les vols photogrammétriques historiques et l’orthophoto actuelle du Centre national d’information géographique espagnol (CNIG) permettent de comparer haies et prés. "
            "La comparaison exige d’abord de mesurer l’erreur de calage (piste Palimpsesto, en portefeuille)."),
          "cnig", T("Fotointerpretación, no medida", "Photo-interprétation, pas une mesure"), "to_verify"),
    piece("pas-season", "es-pas", "season",
          T("En primavera, el reverdecimiento sube por la ladera. Viriditas propone seguir una rama fija de haya desde un "
            "camino permitido. Una guía general no fecha la brotación local.",
            "Au printemps, le reverdissement monte le long du versant. Viriditas propose de suivre un rameau fixe de hêtre "
            "depuis un chemin autorisé. Un guide général ne date pas le débourrement local."),
          "crea", T("Rama de referencia, no copa ni rodal", "Rameau de référence, ni houppier ni peuplement"), "verified"),
    piece("pas-questions", "es-pas", "questions",
          T("¿Ha abierto la primera hoja la rama que viste? ¿Se ve continuidad de agua en el tramo de siempre? Anota también "
            "«miré y no vi» y el tiempo que miraste.",
            "La première feuille du rameau observé s’est-elle ouverte ? L’eau paraît-elle continue sur le tronçon habituel ? "
            "Note aussi « j’ai cherché sans voir » et le temps passé."),
          "edition", T("Preguntas abiertas del piloto", "Questions ouvertes du pilote"), "verified"),
    # --- Luena ---
    piece("luena-relation", "es-luena", "relation",
          T("Luena es un municipio (39039) con límite del Instituto Geográfico Nacional (IGN) verificado. No se ha comprobado qué parte de su superficie drena "
            "hacia el Pas: por eso la cifra de Carandía no se le traslada, y el río de Luena no es el municipio.",
            "Luena est une commune (39039) dont la limite de l’Institut géographique national espagnol (IGN) est vérifiée. La part de sa surface qui draine vers le Pas n’a "
            "pas été établie : le chiffre de Carandía ne lui est donc pas transféré, et la rivière de Luena n’est pas la commune."),
          "ign-bounds", T("Municipio completo", "Commune entière"), "verified"),
    piece("luena-season", "es-luena", "season",
          T("Ladera con hayas visibles desde caminos: candidata para una serie Viriditas, pendiente de reconocimiento.",
            "Versants avec des hêtres visibles depuis les chemins : candidate pour une série Viriditas, reconnaissance à faire."),
          "crea", T("Reconocimiento pendiente", "Reconnaissance à faire"), "to_verify"),
    # --- Saint-Germain-en-Laye ---
    piece("sgl-water", "fr-saint-germain", "water",
          T("No hay medida municipal identificada en esta muestra. Los piezómetros cercanos (Bois-d’Arcy, Beynes) pertenecen "
            "a otras masas de agua subterránea (HG102, HG218: códigos del referencial francés) y en noviembre no tenían serie suficiente.",
            "Aucune mesure communale identifiée dans cet échantillon. Les piézomètres proches (Bois-d’Arcy, Beynes) relèvent "
            "d’autres masses d’eau souterraine (HG102, HG218 : codes du référentiel français) et n’avaient pas d’historique suffisant en novembre."),
          "edition", T("Escala municipal", "Échelle communale"), "verified"),
    piece("sgl-habitats", "fr-saint-germain", "habitats",
          T("Bosque domanial junto al municipio: superficie, especies dominantes y presencia de hayas sin verificar (fuente "
            "del gestor no legible el 19-12-2026). La réplica Viriditas depende de confirmarlas en febrero.",
            "Forêt domaniale voisine : surface, essences dominantes et présence de hêtres non vérifiées (source du gestionnaire "
            "illisible le 19-12-2026). La réplique Viriditas dépend de leur confirmation en février."),
          "onf-sgl", T("Bosque domanial, desde caminos abiertos", "Forêt domaniale, depuis les chemins ouverts"), "to_verify"),
    piece("sgl-season", "fr-saint-germain", "season",
          T("La ficha del haya de Phénoclim da periodos generales de apertura de yemas y foliación en Francia, por "
            "proporción del árbol. No fecha Saint-Germain y no equivale a la rama de Viriditas.",
            "La fiche hêtre de Phénoclim donne des périodes générales de débourrement et de feuillaison en France, en "
            "proportion de l’arbre. Elle ne date pas Saint-Germain et n’équivaut pas au rameau de Viriditas."),
          "crea", T("Guía general, no local", "Guide général, pas local"), "verified"),
    piece("sgl-questions", "fr-saint-germain", "questions",
          T("¿Hay hayas reconocibles desde un camino abierto al público? ¿Podrían visitarse dos veces por semana?",
            "Y a-t-il des hêtres reconnaissables depuis un chemin ouvert au public ? Pourrait-on y passer deux fois par semaine ?"),
          "edition", T("Viabilidad de la réplica", "Faisabilité de la réplique"), "verified"),
    # --- Champigny ---
    piece("hg103-relation", "fr-hg103", "relation",
          T("La masa de agua subterránea HG103 (código del referencial francés) es una masa completa, con sus piezómetros también fuera de Île-de-France. No describe "
            "Saint-Germain ni ninguna vivienda o río: Saint-Germain se consulta a escala municipal y sus vecinos están en otras masas.",
            "La masse d’eau souterraine HG103 (code du référentiel français) est une masse entière, avec ses piézomètres y compris hors d’Île-de-France. Elle ne décrit "
            "ni Saint-Germain ni une habitation ou une rivière : Saint-Germain se lit à l’échelle communale et ses voisins "
            "relèvent d’autres masses."),
          "edition", T("Masa HG103", "Masse HG103"), "verified"),
]

# --- Calendarium: status is a rule with dates and evidence, never an impression -----------------------------------
# Pieces revised or added on 20-12-2026: a revised piece replaces the one with its id and takes the next version.
_GUIDES_2026_12_20 = [
    # --- Valle del Pas (sustituye "pas-habitats"; las demás son altas) ---
    piece("pas-habitats", "es-pas", "habitats",
          T("El río Pas es el espacio Natura 2000 ES1300010: una banda de 25 m a cada lado del cauce, 957 ha según su "
            "formulario oficial de 2012. Ese formulario lista seis hábitats de interés europeo, entre ellos el bosque de "
            "ribera de alisos y fresnos (91E0). La lista describe el espacio entero: no dice qué hay en cada orilla.",
            "Le Pas est le site Natura 2000 ES1300010 : une bande de 25 m de chaque côté du lit, 957 ha selon son "
            "formulaire officiel de 2012. Ce formulaire cite six habitats d’intérêt européen, dont la forêt riveraine "
            "d’aulnes et de frênes (91E0). La liste décrit le site entier : elle ne dit pas ce qu’il y a sur chaque rive."),
          "natura-pas", T("Espacio ES1300010 completo, datos de 2012", "Site ES1300010 entier, données de 2012"), "verified"),
    piece("pas-habitats-map", "es-pas", "habitats",
          T("La cartografía del plan de gestión identifica 18 hábitats de interés europeo en el espacio del río Pas; el "
            "mayor es la aliseda-fresneda de ribera, con unas 178 ha. El resto de lo cartografiado son sobre todo prados "
            "de siega, cauce y robledales no incluidos en la directiva. Este documento da 978 ha y el formulario, 957.",
            "La cartographie du plan de gestion identifie 18 habitats d’intérêt européen dans le site du Pas ; le plus "
            "étendu est l’aulnaie-frênaie riveraine, avec environ 178 ha. Le reste est surtout fait de prés de fauche, de "
            "lit et de chênaies hors directive. Ce document donne 978 ha et le formulaire, 957."),
          "natura-pas-plan", T("Espacio ES1300010 completo; sin fecha en el documento", "Site ES1300010 entier ; document non daté"),
          "verified"),
    piece("pas-relief-glacial", "es-pas", "relief",
          T("La memoria de la hoja geológica 84 (Espinosa de los Monteros, 1978) describe morrenas glaciares a 1.000–1.300 m "
            "y cita otras más antiguas a 550–600 m en la hoja vecina de Villacarriedo. Son edades e interpretaciones de 1978 "
            "y hablan de la hoja, no de una ladera concreta del valle.",
            "La notice de la feuille géologique 84 (Espinosa de los Monteros, 1978) décrit des moraines glaciaires entre "
            "1 000 et 1 300 m et en cite de plus anciennes vers 550–600 m sur la feuille voisine de Villacarriedo. Ce sont "
            "des âges et des interprétations de 1978, valables pour la feuille, pas pour un versant précis de la vallée."),
          "igme-magna-84", T("Hojas 84 y 59 del mapa geológico, no el valle entero", "Feuilles 84 et 59 de la carte géologique, pas toute la vallée"),
          "verified"),
    piece("pas-water-flows", "es-pas", "water",
          T("El plan hidrológico 2022-2027 divide el Pas en cuatro masas de agua (Pas I a Pas IV) y fija un caudal ecológico "
            "mínimo para cada una. En Pas IV, con 619 km² de cuenca, son 3,77 m³/s de enero a abril y 1,78 m³/s de julio a "
            "octubre. Es un mínimo legal en el extremo de la masa, no una medida del día.",
            "Le plan hydrologique 2022-2027 divise le Pas en quatre masses d’eau (Pas I à Pas IV) et fixe pour chacune un "
            "débit écologique minimal. Pour Pas IV, avec 619 km² de bassin, il est de 3,77 m³/s de janvier à avril et de "
            "1,78 m³/s de juillet à octobre. C’est un minimum légal à l’extrémité de la masse, pas une mesure du jour."),
          "chc-plan-2022", T("Masa de agua Río Pas IV; cifras reconstruidas del PDF, pendientes de cotejo con el Boletín Oficial del Estado (BOE)",
                             "Masse d’eau Río Pas IV ; chiffres reconstruits du PDF, à recouper avec le Journal officiel espagnol (BOE)"), "to_verify"),
    piece("pas-season-scope", "es-pas", "season",
          T("La Agencia Estatal de Meteorología (AEMET) cifra las fases de las plantas con la escala fenológica estándar (código BBCH) y las de las aves "
            "como llegada y partida. Ninguna de sus seis estaciones fenológicas seleccionadas está en Cantabria, y el "
            "calendario de Aves y Clima de la Sociedad Española de Ornitología (SEO/BirdLife) es un agregado de España. Sirven para aprender qué mirar, no para fechar el valle.",
            "L’agence météorologique espagnole (AEMET) code les stades des plantes avec l’échelle phénologique standard (code BBCH) et ceux des oiseaux "
            "comme arrivée et départ. Aucune de ses six stations phénologiques sélectionnées n’est en Cantabrie, et le "
            "calendrier Aves y Clima de la Société espagnole d’ornithologie (SEO/BirdLife) est un agrégat national. Ils apprennent quoi regarder, pas à dater la vallée."),
          "aemet-feno", T("España; sin datos locales", "Espagne ; sans données locales"), "verified"),

    # --- Luena (altas) ---
    piece("luena-natura", "es-luena", "relation",
          T("Dos documentos oficiales nombran Luena. El del río Pas lo cita entre los municipios con más superficie del "
            "espacio. El de la Sierra del Escudo (ES1300016, 3.198 ha) describe su límite siguiendo los límites municipales "
            "de Luena. Ninguno dice qué parte del municipio queda dentro.",
            "Deux documents officiels nomment Luena. Celui du Pas la cite parmi les communes les plus étendues du site. "
            "Celui de la Sierra del Escudo (ES1300016, 3 198 ha) décrit sa limite en suivant les limites communales de "
            "Luena. Aucun n’indique quelle part de la commune se trouve à l’intérieur."),
          "natura-escudo", T("Espacios Natura 2000 completos, no el municipio", "Sites Natura 2000 entiers, pas la commune"), "verified"),
    piece("luena-meadows", "es-luena", "habitats",
          T("En la Sierra del Escudo, la cartografía oficial reparte el 37 % de la superficie entre brezales secos y "
            "prados de siega de baja altitud (654 ha de prados). La cifra es del espacio protegido entero: no describe cada "
            "prado de Luena.",
            "Dans la Sierra del Escudo, la cartographie officielle attribue 37 % de la surface aux landes sèches et "
            "aux prés de fauche de basse altitude (654 ha de prés). Le chiffre vaut pour le site protégé entier : il ne "
            "décrit pas chaque pré de Luena."),
          "natura-escudo", T("Espacio ES1300016 completo", "Site ES1300016 entier"), "verified"),

    # --- Saint-Germain-en-Laye (altas sin conflicto; "sgl-habitats" y "sgl-water" se tratan en §4) ---
    piece("sgl-protection", "fr-saint-germain", "history",
          T("El macizo está clasificado como «forêt de protection» por el decreto n.º 2019-1136, de 5 de noviembre de 2019: "
            "unas 3 494 ha en Saint-Germain-en-Laye y Le Mesnil-le-Roi. Según el ministerio, las partes clasificadas quedan a "
            "salvo de roturación y de nuevas infraestructuras o urbanización que dañen su integridad.",
            "Le massif est classé forêt de protection par le décret n° 2019-1136 du 5 novembre 2019 : environ 3 494 ha sur "
            "Saint-Germain-en-Laye et Le Mesnil-le-Roi. Selon le ministère, les parties classées sont préservées du "
            "défrichement et de toute nouvelle infrastructure ou urbanisation qui porterait atteinte à leur intégrité."),
          "decree-sgl-2019", T("Partes clasificadas de los dos municipios", "Parties classées des deux communes"), "verified"),
    piece("sgl-forestry-calendar", "fr-saint-germain", "season",
          T("Calendario de gestión, no de especies: el Office national des forêts (ONF, organismo forestal público de Francia) indica que el señalamiento de árboles (martelage) se hace cada año "
            "entre octubre y mayo, y que una parcela se corta de media cada siete u ocho años.",
            "Calendrier de gestion, pas d’espèces : l’Office national des forêts (ONF) indique que le martelage a lieu chaque année entre octobre et mai, "
            "et qu’une parcelle passe en coupe tous les sept à huit ans en moyenne."),
          "onf-sgl-silviculture", T("Bosque domanial, gestión forestal", "Forêt domaniale, gestion forestière"), "verified"),
    piece("sgl-hunting-days", "fr-saint-germain", "season",
          T("Temporada 2026-2027: caza prevista trece martes, del 17 de noviembre al 23 de marzo. Las fechas son indicativas "
            "y la zona cambia según el día: consulta el calendario del Office national des forêts (ONF) antes de salir y respeta la señalización.",
            "Saison 2026-2027 : chasse prévue treize mardis, du 17 novembre au 23 mars. Les dates sont indicatives et la zone "
            "change selon le jour : consulte le calendrier de l’Office national des forêts (ONF) avant de sortir et respecte la signalisation."),
          "lemesnil-hunt-2026", T("Bosque domanial, temporada 2026-2027", "Forêt domaniale, saison 2026-2027"), "verified"),
    piece("sgl-relief", "fr-saint-germain", "relief",
          T("Lectura propuesta, sin afirmación verificada: la hoja 182 «Versailles» de la carta geológica a 1/50 000 del Bureau de recherches géologiques et minières (BRGM) "
            "tiene noticia explicativa, que aún no se ha leído. Hasta entonces no se nombran formaciones ni terrazas.",
            "Lecture proposée, sans affirmation vérifiée : la feuille 182 « Versailles » de la carte géologique à 1/50 000 du "
            "Bureau de recherches géologiques et minières (BRGM) possède une notice explicative, pas encore lue. D’ici là, aucune formation ni terrasse n’est nommée."),
          "brgm-geol-182", T("Hoja geológica, por confirmar su cobertura", "Feuille géologique, couverture à confirmer"), "to_verify"),

    # --- Champigny (sustituye "hg103-relation") ---
    piece("hg103-relation", "fr-hg103", "relation",
          T("HG103 (código europeo FRHG103) se llama oficialmente «Tertiaire - Champigny - en Brie et Soissonnais» y figura "
            "entre las masas de la cuenca Seine-Normandie. Ninguna fuente consultada la relaciona con Saint-Germain-en-Laye, y "
            "las envolventes de las dos geometrías oficiales no se tocan: la masa empieza al menos unos 15 km al este del "
            "municipio (cálculo propio). No describe ninguna vivienda ni río.",
            "HG103 (code européen FRHG103) s’appelle officiellement « Tertiaire - Champigny - en Brie et Soissonnais » et figure "
            "parmi les masses du bassin Seine-Normandie. Aucune source consultée ne la relie à Saint-Germain-en-Laye, et les "
            "emprises des deux géométries officielles ne se touchent pas : la masse commence à au moins 15 km environ à l’est "
            "de la commune (calcul maison). Elle ne décrit ni une habitation ni une rivière."),
          "siges-sn-meso", T("Masa HG103", "Masse HG103"), "verified"),
    # --- Saint-Germain-en-Laye: the two pieces the forest manager's sheet and the national database now support ---
    piece("sgl-habitats", "fr-saint-germain", "habitats",
          T("Bosque domanial, propiedad del Estado y gestionado por el Office national des forêts (ONF): 3 531 ha de gestión. Según la ficha de síntesis "
            "del ONF (edición del 8-1-2025), el roble autóctono ocupa el 67 % de la superficie arbolada, el haya el 9 % y el "
            "castaño el 2 %; el resto son otras frondosas (16 %) y resinosas (6 %). La ficha señala problemas sanitarios "
            "graves en 2 126 ha y cerezo tardío (Prunus serotina) en 3 188 ha. Son cifras del bosque entero, no de un rodal.",
            "Forêt domaniale, propriété de l’État et gérée par l’Office national des forêts (ONF) : 3 531 ha retenus pour la gestion. D’après la fiche de "
            "synthèse de l’ONF (édition du 08/01/2025), le chêne indigène occupe 67 % de la surface boisée, le hêtre 9 % et le "
            "châtaignier 2 % ; le reste se partage entre autres feuillus (16 %) et résineux (6 %). La fiche signale des "
            "problèmes sanitaires graves sur 2 126 ha et la présence du cerisier tardif (Prunus serotina) sur 3 188 ha. Ces "
            "chiffres décrivent la forêt entière, pas un peuplement."),
          "onf-sgl", T("Bosque domanial completo", "Forêt domaniale entière"), "verified"),
    piece("sgl-water", "fr-saint-germain", "water",
          T("No hay serie de nivel en el municipio. El único punto con medida de nivel que la base nacional sitúa en "
            "Saint-Germain (BSS000MVKQ) tiene una sola lectura, de 1992, y el productor lo adscribe a la masa HG102. Los "
            "piezómetros de Alrededores están en Bois-d’Arcy (HG102) y Beynes (HG218). Ninguno describe el bosque ni un pozo concreto.",
            "Pas de chronique de niveau dans la commune. Le seul point avec mesure de niveau que la banque nationale situe à "
            "Saint-Germain (BSS000MVKQ) n’a qu’un relevé, en 1992, et le producteur le rattache à la masse HG102. Les "
            "piézomètres des Alentours se trouvent à Bois-d’Arcy (HG102) et à Beynes (HG218). Aucun ne décrit la forêt ni un "
            "puits particulier."),
          "hubeau-piezo", T("Puntos de la base nacional, no el municipio", "Points de la banque nationale, pas la commune"), "verified"),
]
_at = {g["id"]: i for i, g in enumerate(GUIDES)}
for _g in _GUIDES_2026_12_20:
    _g["reviewed"] = "2026-12-20"
    if _g["id"] in _at:
        _g["version"] = GUIDES[_at[_g["id"]]]["version"] + 1
        GUIDES[_at[_g["id"]]] = _g
    else:
        GUIDES.append(_g)

STATUS = {
    "habitual": T("Habitual", "Habituel"), "expected": T("Previsto", "Prévu"),
    "recent": T("Observado recientemente", "Observé récemment"), "to_confirm": T("Por confirmar", "À confirmer"),
}
GROUPS = {"birds": T("Aves", "Oiseaux"), "plants": T("Plantas", "Plantes"), "insects": T("Insectos", "Insectes"),
          "fungi": T("Hongos y líquenes", "Champignons et lichens"), "habitat": T("Hábitat", "Habitat")}

CARDS = [
    {"id": "beech-budburst", "version": 1, "minutes": 10, "group": "plants", "habitat": "forest", "places": ["es-pas", "es-luena", "fr-saint-germain"],
     "window": {"from": "03-15", "to": "05-31"}, "status": "expected",
     "rule": T("Previsto solo como guía general: la ficha del haya de Phénoclim sitúa la apertura de yemas entre finales de marzo "
               "y comienzos de mayo y la foliación entre abril y mayo, sin ámbito local.",
               "Prévu seulement comme guide général : la fiche hêtre de Phénoclim situe le débourrement de fin mars à début mai "
               "et la feuillaison d’avril à mai, sans portée locale."),
     "evidence": "crea", "name": T("Brotación del haya", "Débourrement du hêtre"),
     "traits": T("Yemas largas, pardas y puntiagudas; hojas jóvenes con pelos en el borde.",
                 "Bourgeons longs, bruns et pointus ; jeunes feuilles ciliées."),
     "confusions": T("Carpe y olmos: hojas con borde dentado.", "Charme et ormes : feuilles à bord denté."),
     "photo": T("Misma rama, mismo encuadre, una general y un detalle.", "Même rameau, même cadrage, une vue générale et un détail."),
     "fallback": T("Si no ves la rama, fotografía el cambio de color de la ladera y anótalo como paisaje.",
                   "Si le rameau est invisible, photographie le changement de couleur du versant et note-le comme paysage.")},
    {"id": "riparian-song", "version": 1, "minutes": 10, "group": "birds", "habitat": "riparian", "places": ["es-pas", "es-luena", "es-pisuena", "fr-saint-germain", "fr-hg103"],
     "window": {"from": "03-01", "to": "06-30"}, "status": "to_confirm",
     "rule": T("Sin fuente específica verificada para este lugar y semana: se propone escuchar, no se promete especie.",
               "Pas de source spécifique vérifiée pour ce lieu et cette semaine : on propose d’écouter, sans promettre d’espèce."),
     "evidence": None, "name": T("Cantos en la ribera", "Chants en ripisylve"),
     "traits": T("Cuenta minutos de escucha y número de cantos distintos.", "Compte les minutes d’écoute et le nombre de chants distincts."),
     "confusions": T("Imitaciones y grabaciones: no reproduzcas reclamos.", "Imitations et enregistrements : ne diffuse pas d’appels."),
     "photo": T("Sin fotografía: anota tiempo y condiciones.", "Pas de photo : note durée et conditions."),
     "fallback": T("Si no oyes nada, registra «escuché y no detecté» con los minutos.", "Si tu n’entends rien, note « écouté sans détecter » avec la durée.")},
    {"id": "flower-visitors", "version": 1, "minutes": 10, "group": "insects", "habitat": "meadow", "places": ["es-pas", "fr-saint-germain"],
     "window": {"from": "04-15", "to": "09-15"}, "status": "to_confirm",
     "rule": T("Depende del tiempo y de la floración; sin base local verificada.", "Dépend de la météo et de la floraison ; pas de base locale vérifiée."),
     "evidence": None, "name": T("Visitantes de flores", "Visiteurs des fleurs"),
     "traits": T("Elige una flor visible desde el camino y cuenta visitas en tiempo fijo.", "Choisis une fleur visible depuis le chemin et compte les visites en temps fixe."),
     "confusions": T("Moscas que imitan abejas.", "Mouches qui imitent des abeilles."),
     "photo": T("De lado, sin tocar ni capturar.", "De profil, sans toucher ni capturer."),
     "fallback": T("Con lluvia o viento, anota la parada omitida.", "Par pluie ou vent, note l’arrêt omis.")},
    {"id": "winter-water", "version": 1, "minutes": 5, "group": "habitat", "habitat": "riparian", "places": ["es-pas", "es-luena", "es-pisuena"],
     "window": {"from": "11-01", "to": "03-15"}, "status": "habitual",
     "rule": T("Cambio del hábitat, no organismo: el tramo de siempre se puede fotografiar cualquier semana.",
               "Changement d’habitat, pas d’organisme : le tronçon habituel peut être photographié n’importe quelle semaine."),
     "evidence": "edition", "name": T("El agua del tramo", "L’eau du tronçon"),
     "traits": T("Continuidad aparente, color y restos en las ramas bajas tras una crecida.", "Continuité apparente, couleur et débris dans les branches basses après une crue."),
     "confusions": T("Lo que ves no es un caudal: una foto no sustituye a la estación de aforo.", "Ce que tu vois n’est pas un débit : une photo ne remplace pas la station de mesure."),
     "photo": T("Mismo punto del camino, mismo encuadre.", "Même point du chemin, même cadrage."),
     "fallback": T("Si no hay acceso permitido, no te acerques al cauce.", "Sans accès autorisé, ne t’approche pas du cours d’eau.")},
    {"id": "forest-floor", "version": 1, "minutes": 5, "group": "habitat", "habitat": "forest", "places": ["fr-saint-germain", "es-pas"],
     "window": {"from": "01-01", "to": "12-31"}, "status": "habitual",
     "rule": T("Rasgo del hábitat observable todo el año, sin promesa de organismo.", "Trait d’habitat observable toute l’année, sans promesse d’organisme."),
     "evidence": None, "name": T("El suelo del bosque", "Le sol forestier"),
     "traits": T("Hojarasca, claros y regeneración visibles desde el camino.", "Litière, clairières et régénération visibles depuis le chemin."),
     "confusions": T("Un claro no es por sí mismo un daño.", "Une clairière n’est pas en soi un dégât."),
     "photo": T("Encuadre amplio, sin personas.", "Cadrage large, sans personnes."),
     "fallback": T("Si llueve, quédate en el camino principal.", "S’il pleut, reste sur le chemin principal.")},
]

# --- Itinera: unknown is not accessible -----------------------------------------------------------------------------
_CARDS_2026_12_20 = [
    {"id": "tree-marking", "version": 1, "minutes": 5, "group": "habitat", "habitat": "forest", "places": ["fr-saint-germain"],
     "window": {"from": "10-01", "to": "05-31"}, "status": "expected",
     "rule": T("Previsto por una fuente local del gestor: el Office national des forêts (ONF) sitúa el señalamiento de árboles entre octubre y mayo en este "
               "bosque. No fecha ninguna corta concreta.",
               "Prévu d’après une source locale du gestionnaire : l’Office national des forêts (ONF) situe le martelage entre octobre et mai dans cette "
               "forêt. Aucune coupe précise n’est datée."),
     "evidence": "onf-sgl-silviculture", "name": T("Señalamiento de árboles", "Martelage"),
     "traits": T("Anota si ves árboles señalados desde el camino, sin interpretar la marca.",
                 "Note si tu vois des arbres désignés depuis le chemin, sans interpréter la marque."),
     "confusions": T("Una señal no indica por sí sola qué se va a cortar ni cuándo.",
                     "Une marque n’indique pas à elle seule ce qui sera coupé ni quand."),
     "photo": T("Encuadre amplio desde el camino, sin personas.", "Cadrage large depuis le chemin, sans personnes."),
     "fallback": T("Si hay obras o caza señalizadas, no entres en la zona.", "Si un chantier ou une chasse est signalé, n’entre pas dans la zone.")},
]
CARDS.extend(_CARDS_2026_12_20)

# The naturalist calendar researched on 21-12-2026 (terra/platform/calendar_cards.json): what to look for, in which kind
# of habitat, when, how to tell it and how to photograph it, each card with the sources that were read. Only cards
# whose sources were opened keep a status other than «to confirm»; species of Community interest are not proposed.
import json as _json
from pathlib import Path as _Path
_CALENDAR = _json.loads((_Path(__file__).with_name("calendar_cards.json")).read_text(encoding="utf-8"))
CARDS.extend(_CALENDAR["cards"])
CALENDAR_SKIPPED = _CALENDAR["skipped"]

ROUTES = [
    {"id": "pas-river-forest", "version": 1, "place": "es-pas", "kind": "walk",
     "name": T("Del río al hayedo", "De la rivière à la hêtraie"),
     "trace_source": None, "license": None, "access": "unknown", "reviewed": None, "expires": None,
     "climb_m": None, "surface": None, "minutes": 60, "barriers": None, "return": None, "closures": None,
     "habitats": ["riparian", "meadow", "forest"], "groups": ["birds", "plants", "insects"],
     "stops": ["riparian-song", "flower-visitors", "beech-budburst"],
     "note": T("Trazado, permisos y accesibilidad sin verificar: no se ofrece navegación. A 20-12-2026, el buscador de la "
               "federación cántabra de montaña no muestra ningún sendero homologado en los Valles Pasiegos.",
               "Tracé, autorisations et accessibilité non vérifiés : aucune navigation proposée. Au 20-12-2026, le répertoire "
               "de la fédération cantabre de montagne n’affiche aucun sentier homologué dans les Valles Pasiegos.")},
    {"id": "pas-fixed-point", "version": 1, "place": "es-pas", "kind": "fixed", "auto_stops": True,
     "name": T("Observación fija junto a un camino público", "Observation fixe au bord d’un chemin public"),
     "trace_source": "none-needed", "license": "n/a", "access": "public_path_chosen_by_you", "reviewed": REVIEWED,
     "expires": "2027-06-30", "climb_m": 0, "surface": None, "minutes": 20, "barriers": [], "return": "same_point",
     "closures": [], "habitats": ["riparian", "forest"], "groups": ["birds", "plants", "habitat"],
     "stops": ["winter-water", "riparian-song", "beech-budburst"],
     "note": T("Sin trazado: eliges tú un punto de un camino público que ya conoces. No guiamos hasta él.",
               "Sans tracé : tu choisis un point d’un chemin public que tu connais déjà. Nous n’y guidons pas.")},
    {"id": "sgl-forest-walk", "version": 1, "place": "fr-saint-germain", "kind": "walk",
     "name": T("Lindero del bosque domanial", "Lisière de la forêt domaniale"),
     "trace_source": None, "license": None, "access": "unknown", "reviewed": None, "expires": None,
     "climb_m": None, "surface": None, "minutes": 45, "barriers": None, "return": None, "closures": None,
     "habitats": ["forest", "meadow"], "groups": ["birds", "plants", "insects"],
     "stops": ["forest-floor", "beech-budburst", "flower-visitors"],
     "note": T("Trazado sin verificar: no se ofrece navegación.", "Tracé non vérifié : aucune navigation proposée.")},
    {"id": "sgl-fixed-point", "version": 1, "place": "fr-saint-germain", "kind": "fixed", "auto_stops": True,
     "name": T("Observación fija en un camino abierto", "Observation fixe sur un chemin ouvert"),
     "trace_source": "none-needed", "license": "n/a", "access": "public_path_chosen_by_you", "reviewed": REVIEWED,
     "expires": "2027-06-30", "climb_m": 0, "surface": None, "minutes": 20, "barriers": [], "return": "same_point",
     # The thirteen announced hunting Tuesdays of the 2026-2027 season, as the catalogued municipal calendar lists them
     # (lemesnil-hunt-2026, read on 2026-12-21); the zone changes each day and is not listed, so the whole route is
     # discarded on those dates. The Office national des forêts (ONF) page shows them only as an interactive calendar.
     "closures": [{"date": d, "reason": "hunt", "zone": "variable", "source": "lemesnil-hunt-2026"} for d in (
         "2026-11-17", "2026-11-24", "2026-12-08", "2026-12-15", "2027-01-12", "2027-01-19", "2027-01-26",
         "2027-02-02", "2027-02-23", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-23")],
     "habitats": ["forest"], "groups": ["birds", "plants", "habitat"],
     "stops": ["forest-floor", "riparian-song", "beech-budburst"],
     "note": T("Sin trazado: un punto de un camino abierto que tú eliges. De noviembre a marzo hay martes de caza con zona "
               "variable: consulta antes el calendario del Office national des forêts (ONF) y respeta la señalización.",
               "Sans tracé : un point d’un chemin ouvert que tu choisis. De novembre à mars, certains mardis sont chassés, "
               "avec une zone variable : consulte d’abord le calendrier de l’Office national des forêts (ONF) et respecte la signalisation.")},
    # A fixed observation for the places without a documented walk (review of 21-12-2026): access, effort, calendar
    # and what the place's own evidence is, never the neighbour's.
    {"id": "luena-fixed-point", "version": 1, "place": "es-luena", "kind": "fixed", "auto_stops": True,
     "name": T("Observación fija junto a un camino público de Luena", "Observation fixe au bord d’un chemin public de Luena"),
     "trace_source": "none-needed", "license": "n/a", "access": "public_path_chosen_by_you", "reviewed": REVIEWED,
     "expires": "2027-06-30", "climb_m": 0, "surface": None, "minutes": 20, "barriers": [], "return": "same_point",
     "closures": [], "habitats": ["riparian", "forest"], "groups": ["birds", "plants", "habitat"],
     "stops": ["winter-water", "riparian-song", "beech-budburst"],
     "note": T("Sin trazado: eliges tú un punto de un camino público que ya conoces. Luena es cabecera: en invierno puede "
               "haber nieve o hielo en los accesos altos; si dudas, quédate en el fondo del valle.",
               "Sans tracé : tu choisis un point d’un chemin public que tu connais déjà. Luena est en tête de bassin : en hiver, "
               "neige ou verglas possibles sur les accès hauts ; dans le doute, reste au fond de la vallée.")},
    {"id": "pisuena-fixed-point", "version": 1, "place": "es-pisuena", "kind": "fixed", "auto_stops": True,
     "name": T("Observación fija junto al Pisueña, desde un camino público", "Observation fixe près du Pisueña, depuis un chemin public"),
     "trace_source": "none-needed", "license": "n/a", "access": "public_path_chosen_by_you", "reviewed": REVIEWED,
     "expires": "2027-06-30", "climb_m": 0, "surface": None, "minutes": 15, "barriers": [], "return": "same_point",
     "closures": [], "habitats": ["riparian"], "groups": ["birds", "habitat"],
     "stops": ["winter-water", "riparian-song"],
     "note": T("Sin trazado: un punto de un camino o puente público que ya conoces, sin bajar al cauce. Este lugar no tiene "
               "estación de aforo propia en esta edición: lo que anotes es lo que ves, no una medida.",
               "Sans tracé : un point d’un chemin ou d’un pont public que tu connais déjà, sans descendre au lit. Ce lieu n’a pas "
               "de station de mesure propre dans cette édition : ce que tu notes est ce que tu vois, pas une mesure.")},
    {"id": "hg103-fixed-point", "version": 1, "place": "fr-hg103", "kind": "fixed", "auto_stops": True,
     "name": T("Observación fija sobre el acuífero, desde un camino abierto", "Observation fixe au-dessus de la nappe, depuis un chemin ouvert"),
     "trace_source": "none-needed", "license": "n/a", "access": "public_path_chosen_by_you", "reviewed": REVIEWED,
     "expires": "2027-06-30", "climb_m": 0, "surface": None, "minutes": 10, "barriers": [], "return": "same_point",
     "closures": [], "habitats": ["riparian"], "groups": ["birds", "habitat"],
     "stops": ["riparian-song"],
     "note": T("Sin trazado: un punto de un camino abierto que tú eliges. El acuífero no se ve: una fuente, un arroyo o una "
               "charca no indican por sí solos el nivel de la masa de agua subterránea.",
               "Sans tracé : un point d’un chemin ouvert que tu choisis. La nappe ne se voit pas : une source, un ruisseau ou "
               "une mare n’indiquent pas à eux seuls le niveau de la masse d’eau souterraine.")},
    # Documented walks (read on 21-12-2026). What a body publishes is quoted as its own statement; the line on the map,
    # when drawn, comes from OpenStreetMap (ODbL) and says so. `walk_minutes` is the time on foot: the source's own
    # figure, or 4 km/h over the published length when the source's figure includes reading the panels (basis says which).
    {"id": "sgl-beaumont-trail", "version": 1, "place": "fr-saint-germain", "kind": "walk",
     "name": T("Sendero de descubrimiento de la Étoile de Beaumont", "Sentier découverte de l’Étoile de Beaumont"),
     "trace_source": "osm-relation-17380325", "osm_relation": 17380325, "license": "ODbL 1.0 · © OpenStreetMap",
     "source_body": "Office de Tourisme Intercommunal Saint Germain Boucles de Seine",
     "source_url": "https://www.seine-saintgermain.fr/en/touristic_sheet/le-sentier-de-letoile-de-beaumont-en-foret-de-saint-germain-saint-germain-en-laye-en-5356902",
     "read_on": "2026-12-21", "auto_stops": True, "access": "public_forest_path", "reviewed": "2026-12-21", "expires": "2027-06-30",
     "km": 2.4, "climb_m": 8, "surface": None, "minutes": 90, "walk_minutes": 36, "walk_minutes_basis": "estimated_4kmh",
     "barriers": None, "return": "loop", "start": T("Étoile de Beaumont, route des Princesses", "Étoile de Beaumont, route des Princesses"),
     "closures": [{"date": d, "reason": "hunt", "zone": "variable", "source": "lemesnil-hunt-2026"} for d in (
         "2026-11-17", "2026-11-24", "2026-12-08", "2026-12-15", "2027-01-12", "2027-01-19", "2027-01-26",
         "2027-02-02", "2027-02-23", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-23")],
     "habitats": ["forest"], "groups": ["birds", "plants", "habitat"],
     "stops": ["forest-floor", "tree-marking", "beech-budburst"],
     "access_notes": T("La oficina de turismo lo publica como bucle de 2,4 km, 8 m de desnivel y 1 h 30 con sus paneles, «adaptado a "
                       "personas con movilidad reducida y con deficiencia visual». No publica anchura, firme ni pendiente: aquí no se "
                       "da por accesible en silla hasta comprobarlo. Trece martes de caza de noviembre a marzo, de 9 a 18 h, con zona variable.",
                       "L’office de tourisme le publie comme une boucle de 2,4 km, 8 m de dénivelé et 1 h 30 avec ses panneaux, « adapté pour les "
                       "personnes à mobilité réduite et déficients visuels ». Ni largeur, ni revêtement, ni pente ne sont publiés : ici il n’est "
                       "pas tenu pour accessible en fauteuil avant vérification. Treize mardis de chasse de novembre à mars, de 9 h à 18 h, zone variable."),
     "note": T("Bucle señalizado en el bosque domanial, con paneles sobre la vida del bosque. Sigue la señalización del propio sendero.",
               "Boucle balisée en forêt domaniale, avec des panneaux sur la vie de la forêt. Suis le balisage du sentier.")},
    {"id": "sgl-val-trail", "version": 1, "place": "fr-saint-germain", "kind": "walk",
     "name": T("Sendero del Val, llamado de la Salamandra", "Sentier du Val, dit de la Salamandre"),
     "trace_source": "osm-relation-15509775", "osm_relation": 15509775, "license": "ODbL 1.0 · © OpenStreetMap",
     "source_body": "Office de Tourisme Intercommunal Saint Germain Boucles de Seine",
     "source_url": "https://www.seine-saintgermain.fr/en/touristic_sheet/sentier-du-val-discovery-trail-known-as-the-sentier-de-la-salamandre-saint-germain-en-laye-en-5356652/",
     "read_on": "2026-12-21", "auto_stops": True, "access": "public_forest_path", "reviewed": "2026-12-21", "expires": "2027-06-30",
     "km": 3.0, "climb_m": None, "surface": None, "minutes": 40, "walk_minutes": 40, "walk_minutes_basis": "source",
     "barriers": None, "return": "loop", "start": T("Aparcamiento del Château du Val", "Parking du Château du Val"),
     "closures": [{"date": d, "reason": "hunt", "zone": "variable", "source": "lemesnil-hunt-2026"} for d in (
         "2026-11-17", "2026-11-24", "2026-12-08", "2026-12-15", "2027-01-12", "2027-01-19", "2027-01-26",
         "2027-02-02", "2027-02-23", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-23")],
     "habitats": ["forest"], "groups": ["birds", "plants", "habitat"],
     "stops": ["forest-floor", "tree-marking", "beech-budburst"],
     "access_notes": T("La oficina de turismo lo publica como bucle de 3 km y 40 minutos en nueve etapas, desde el panel del aparcamiento. "
                       "Otra fuente regional dice 2,5 km. No declara accesibilidad ni desnivel. Mismos martes de caza.",
                       "L’office de tourisme le publie comme une boucle de 3 km et 40 minutes en neuf étapes, depuis le panneau du parking. "
                       "Une autre source régionale indique 2,5 km. Ni accessibilité ni dénivelé déclarés. Mêmes mardis de chasse."),
     "note": T("Bucle señalizado con una salamandra. Sus etapas hablan del árbol muerto y del cultivo del bosque.",
               "Boucle balisée d’une salamandre. Ses étapes parlent de l’arbre mort et de la culture de la forêt.")},
    # Valle del Pas and Pisueña, read on 21-12-2026. The two sheets of the regional network of protected areas give
    # length, time, climb and start; they publish no reusable trace, so no line is drawn. The national programme of
    # Caminos Naturales publishes its trace for free use with attribution.
    {"id": "pas-ruyemas-beechwood", "version": 1, "place": "es-pas", "kind": "walk", "auto_stops": True,
     "name": T("Praderas de Ruyemas y hayedo del monte Las Garmas", "Prairies de Ruyemas et hêtraie du mont Las Garmas"),
     "trace_source": "official-sheet", "license": "Ficha oficial; sin traza reutilizable: no se dibuja la línea",
     "source_body": "Gobierno de Cantabria · Naturea Cantabria (Red Cántabra de Desarrollo Rural), sendero PR-S 076",
     "source_url": "https://redcantabrarural.com/wp-content/uploads/RUYEMAS_EN.pdf",
     "read_on": "2026-12-21", "access": "signposted_path", "reviewed": "2026-12-21", "expires": "2027-06-30",
     "km": 4.84, "climb_m": 280, "surface": "path_and_track", "minutes": 180, "walk_minutes": 180, "walk_minutes_basis": "source",
     "barriers": None, "return": "loop", "start": T("Barrio de Pandillo (Vega de Pas), a 525 m", "Hameau de Pandillo (Vega de Pas), à 525 m"),
     "closures": [], "habitats": ["forest", "meadow"], "groups": ["birds", "plants", "insects", "habitat"],
     "stops": ["beech-budburst", "forest-floor"],
     "access_notes": T("La ficha oficial da 4,84 km, 3 horas, 280 m de desnivel y recorrido circular por senda y pista, con nieve y frío en invierno. "
                       "Remite a un teléfono de información y reservas (942 049 438): no hemos confirmado si hoy hace falta reservar, llama antes. " + 'En Cantabria hay batidas de jabalí del 1 de septiembre al 28 de febrero en martes, jueves, sábados, domingos y festivos (Orden DES/07/2026, leída en una copia y pendiente de contrastar en el boletín oficial): si ves una batida señalizada, da la vuelta.',
                       "La fiche officielle indique 4,84 km, 3 heures, 280 m de dénivelé et une boucle sur sentier et piste, avec neige et froid en hiver. "
                       "Elle renvoie à un téléphone d’information et de réservation (942 049 438) : nous n’avons pas confirmé si une réservation est requise aujourd’hui, appelle avant. " + 'En Cantabrie, des battues au sanglier ont lieu du 1er septembre au 28 février les mardis, jeudis, samedis, dimanches et jours fériés (arrêté DES/07/2026, lu sur une copie et à vérifier au bulletin officiel) : si une battue est signalée, fais demi-tour.'),
     "note": T("Del barrio a las praderas de siega con cabañas pasiegas, y de ahí al hayedo. Sigue las marcas blancas y amarillas del sendero.",
               "Du hameau aux prairies de fauche avec leurs cabanes, puis à la hêtraie. Suis le balisage blanc et jaune du sentier.")},
    {"id": "pisuena-la-garma", "version": 1, "place": "es-pisuena", "kind": "walk", "auto_stops": True,
     "name": T("La Garma, nacimiento del Pisueña", "La Garma, source du Pisueña"),
     "trace_source": "official-sheet", "license": "Ficha oficial; sin traza reutilizable: no se dibuja la línea",
     "source_body": "Gobierno de Cantabria · Naturea Cantabria (Red Cántabra de Desarrollo Rural), sendero PR-S 069",
     "source_url": "https://redcantabrarural.com/wp-content/uploads/LA_GARMA_EN.pdf",
     "read_on": "2026-12-21", "access": "signposted_path", "reviewed": "2026-12-21", "expires": "2027-06-30",
     "km": 5.45, "climb_m": 165, "surface": "path_and_track", "minutes": 150, "walk_minutes": 150, "walk_minutes_basis": "source",
     "barriers": None, "return": "loop", "start": T("Plaza de Pisueña, a 380 m", "Place de Pisueña, à 380 m"),
     "closures": [], "habitats": ["riparian", "meadow"], "groups": ["birds", "plants", "insects", "habitat"],
     "stops": ["winter-water", "dipper-river", "riparian-song"],
     "access_notes": T("La ficha oficial da 5,45 km, 2 horas y media, 165 m de desnivel y recorrido circular, por el camino del Tujo hasta el nacimiento "
                       "y vuelta por el puente de Guzmazán. Mismo teléfono de información y reservas (942 049 438): llama antes. " + 'En Cantabria hay batidas de jabalí del 1 de septiembre al 28 de febrero en martes, jueves, sábados, domingos y festivos (Orden DES/07/2026, leída en una copia y pendiente de contrastar en el boletín oficial): si ves una batida señalizada, da la vuelta.',
                       "La fiche officielle indique 5,45 km, 2 heures et demie, 165 m de dénivelé et une boucle, par le chemin du Tujo jusqu’à la source "
                       "et retour par le pont de Guzmazán. Même téléphone d’information et de réservation (942 049 438) : appelle avant. " + 'En Cantabrie, des battues au sanglier ont lieu du 1er septembre au 28 février les mardis, jeudis, samedis, dimanches et jours fériés (arrêté DES/07/2026, lu sur une copie et à vérifier au bulletin officiel) : si une battue est signalée, fais demi-tour.'),
     "note": T("Ribera de sauces, fresnos, avellanos y alisos hasta donde nace el río. La ficha cita el mirlo acuático entre sus aves.",
               "Ripisylve de saules, frênes, noisetiers et aulnes jusqu’à la source. La fiche cite le cincle plongeur parmi ses oiseaux.")},
    {"id": "pas-toranzo-corvera", "version": 1, "place": "es-pas", "kind": "walk", "auto_stops": True,
     "name": T("Camino Natural del Valle de Toranzo, ruta de Corvera", "Chemin naturel de la vallée de Toranzo, boucle de Corvera"),
     "trace_source": "mapa-ccnn-etapas-011302", "license": "Uso libre y gratuito · © Ministerio de Agricultura, Pesca y Alimentación",
     "source_body": "Ministerio de Agricultura, Pesca y Alimentación · Programa de Caminos Naturales",
     "source_url": "https://www.mapa.gob.es/es/desarrollo-rural/temas/caminos-naturales/",
     "read_on": "2026-12-21", "access": "public_natural_way", "reviewed": "2026-12-21", "expires": "2027-06-30",
     "km": 7.24, "climb_m": None, "surface": None, "minutes": 109, "walk_minutes": 109, "walk_minutes_basis": "estimated_4kmh",
     "barriers": None, "return": "loop", "start": T("Prases (Corvera de Toranzo)", "Prases (Corvera de Toranzo)"),
     "closures": [], "habitats": ["riparian", "meadow"], "groups": ["birds", "plants", "insects", "habitat"],
     "stops": ["winter-water", "riparian-song"],
     "access_notes": T("La capa oficial del programa da 7,24 km. No publica duración: los 109 minutos son una estimación a 4 km/h. La ficha "
                       "descriptiva no pudo releerse el 21-12-2026, así que el punto de inicio y el firme quedan por confirmar. Junto al río, "
                       "no bajes al cauce con el agua alta. " + 'En Cantabria hay batidas de jabalí del 1 de septiembre al 28 de febrero en martes, jueves, sábados, domingos y festivos (Orden DES/07/2026, leída en una copia y pendiente de contrastar en el boletín oficial): si ves una batida señalizada, da la vuelta.',
                       "La couche officielle du programme indique 7,24 km. Aucune durée publiée : les 109 minutes sont une estimation à 4 km/h. La fiche "
                       "descriptive n’a pas pu être relue le 21-12-2026 : départ et revêtement restent à confirmer. Près de la rivière, "
                       "ne descends pas au lit en hautes eaux. " + 'En Cantabrie, des battues au sanglier ont lieu du 1er septembre au 28 février les mardis, jeudis, samedis, dimanches et jours fériés (arrêté DES/07/2026, lu sur une copie et à vérifier au bulletin officiel) : si une battue est signalée, fais demi-tour.'),
     "note": T("Por la vega del Pas y las turberas de Corvera, que el programa señala como punto de interés.",
               "Par la plaine du Pas et les tourbières de Corvera, que le programme signale comme point d’intérêt.")},
]

# Itineraries that an official body documents: a link and what the source states, never a trace of ours. Terra
# Aperta does not accredit their state or accessibility; the entry says when the source was read.
DOCUMENTED_ROUTES: list[dict] = []

STOP_GUIDE = {  # what to look at, photograph, avoid, and when to give up, per card
    "look": T("Qué mirar", "Quoi regarder"), "shoot": T("Qué fotografiar", "Quoi photographier"),
    "avoid": T("Qué evitar", "Quoi éviter"), "quit": T("Cuándo desistir", "Quand renoncer"),
    "avoid_text": T("Salir del camino, nidos, fauna muerta, instalaciones y personas en el encuadre.",
                    "Quitter le chemin, nids, animaux morts, installations et personnes dans le cadre."),
    "quit_text": T("Si el acceso no es seguro, si hay que salir del camino o si cambia el tiempo.",
                   "Si l’accès n’est pas sûr, s’il faut quitter le chemin ou si le temps change."),
}

# --- Quaestiones -------------------------------------------------------------------------------------------------
QUESTIONS = [
    {"id": "q-viriditas", "version": 1, "protocol": "viriditas", "places": ["es-pas", "es-luena"],
     "window": {"from": "02-01", "to": "06-15"}, "minutes": 10, "review_capacity": 40, "zones": ["Z-A", "Z-B", "Z-C"],
     "why": T("Saber si distintas personas reconocen la misma rama y la describen igual.",
              "Savoir si plusieurs personnes reconnaissent le même rameau et le décrivent de la même façon."),
     "text": T("¿Ha abierto la primera hoja de la rama de referencia?", "La première feuille du rameau de référence s’est-elle ouverte ?")},
    {"id": "q-birds-timed", "version": 1, "protocol": "birds-timed", "places": ["es-pas", "es-luena", "fr-saint-germain"],
     "window": {"from": "01-01", "to": "12-31"}, "minutes": 10, "review_capacity": 60, "zones": ["Z-A", "Z-B", "Z-C", "Z-D"],
     "why": T("Comparar detecciones con el esfuerzo conocido.", "Comparer les détections avec un effort connu."),
     "text": T("¿Qué oyes en diez minutos de escucha?", "Qu’entends-tu en dix minutes d’écoute ?")},
    {"id": "q-water-photo", "version": 1, "protocol": "water-photo", "places": ["es-pas", "es-luena"],
     "window": {"from": "01-01", "to": "12-31"}, "minutes": 5, "review_capacity": 30, "zones": ["Z-A", "Z-B"],
     "why": T("Contrastar lo visible con la serie pública, sin confundirlo con el caudal.",
              "Confronter le visible à la série publique, sans le confondre avec le débit."),
     "text": T("¿Cómo se ve hoy el tramo de siempre?", "À quoi ressemble aujourd’hui le tronçon habituel ?")},
    {"id": "q-flowers", "version": 1, "protocol": "flower-visits", "places": ["es-pas", "fr-saint-germain"],
     "window": {"from": "04-15", "to": "09-15"}, "minutes": 10, "review_capacity": 20, "zones": ["Z-A", "Z-C"],
     "why": T("Registrar visitas con duración conocida, incluidos los ceros.", "Enregistrer des visites de durée connue, zéros compris."),
     "text": T("¿Cuántas visitas recibe una flor en diez minutos?", "Combien de visites reçoit une fleur en dix minutes ?")},
]

# --- Atlas layers: legend, scale, date and source per layer; a layer without verified data says so ----------------
LAYERS = [
    {"id": "territory", "name": T("Territorio", "Territoire"), "kind": "geometry", "source": "ign-bounds",
     "date": "2026-11-26", "legend": T("Límites verificados (Luena, Saint-Germain, HG103). El Pas sin geometría acreditada.",
                                        "Limites vérifiées (Luena, Saint-Germain, HG103). Le Pas sans géométrie accréditée.")},
    {"id": "water", "name": T("Agua", "Eau"), "kind": "evidence", "source": "edition", "date": None,
     "legend": T("Estación de Carandía y masa HG103, desde la edición vigente.", "Station de Carandía et masse HG103, d’après l’édition en vigueur.")},
    {"id": "habitat", "name": T("Hábitat", "Habitat"), "kind": "none", "source": "natura-pas", "date": None,
     "legend": T("Sin capa: la página oficial de la cartografía Natura 2000 no declara licencia de reutilización; no se dibuja.",
                 "Pas de couche : la page officielle de la cartographie Natura 2000 ne déclare pas de licence de réutilisation ; rien n’est dessiné.")},
    {"id": "pressures", "name": T("Presiones", "Pressions"), "kind": "none", "source": None, "date": None,
     "legend": T("Sin capa verificada: Vigía y Centinela se integrarán con evidencia versionada.",
                 "Pas de couche vérifiée : Vigía et Centinela seront intégrés avec une évidence versionnée.")},
    # Sources with an open licence read on 21-12-2026. None carries geometry in this edition (kind «none»): the atlas lists
    # them, switched off, and says what each one does not allow to conclude. No remote tile or service is ever loaded.
    {"id": "pnoa-orto", "name": T("Ortoimágenes aéreas (PNOA)", "Ortho-images aériennes (PNOA)"), "kind": "none", "source": "cnig", "date": "2026-12-21",
     "legend": T("Fuente verificada, sin dibujar: ortoimágenes del Plan Nacional de Ortofotografía Aérea (PNOA) del Instituto Geográfico Nacional (IGN), "
                 "en CC BY 4.0. Esta edición no carga teselas externas. Una imagen aérea no acredita presencia de especies ni acceso a los caminos que se ven.",
                 "Source vérifiée, non dessinée : ortho-images du Plan national d’orthophotographie aérienne espagnol (PNOA), de l’Institut géographique national espagnol (IGN), "
                 "en CC BY 4.0. Cette édition ne charge aucune tuile externe. Une image aérienne n’accrédite ni présence d’espèces ni accès aux chemins visibles.")},
    {"id": "topage", "name": T("Red hidrográfica (BD Topage)", "Réseau hydrographique (BD Topage)"), "kind": "none", "source": "sie-topage", "date": "2026-12-21",
     "legend": T("Fuente verificada, sin dibujar: referencial hidrográfico francés con cursos y láminas de agua, en Licence Ouverte 2.0. "
                 "No indica caudal instantáneo ni calidad del agua.",
                 "Source vérifiée, non dessinée : référentiel hydrographique français avec cours d’eau et plans d’eau, en Licence Ouverte 2.0. "
                 "Elle n’indique ni débit instantané ni qualité de l’eau.")},
    {"id": "meso-2019", "name": T("Masas de agua subterránea (2019)", "Masses d’eau souterraines (2019)"), "kind": "none", "source": "sie-meso-2019", "date": "2026-12-21",
     "legend": T("Fuente verificada, sin dibujar: masas de agua subterránea de Francia metropolitana (diagnóstico de situación de 2019), en Licence Ouverte. "
                 "Cada masa es una unidad de evaluación de la directiva marco del agua, no un pozo; no se atribuye HG103 a Saint-Germain.",
                 "Source vérifiée, non dessinée : masses d’eau souterraines de la France métropolitaine (état des lieux 2019), en Licence Ouverte. "
                 "Chaque masse est une unité d’évaluation de la directive-cadre sur l’eau, pas un puits ; HG103 n’est pas attribuée à Saint-Germain.")},
    {"id": "onf-forets", "name": T("Bosques públicos (ONF)", "Forêts publiques (ONF)"), "kind": "none", "source": "onf-forets-publiques", "date": "2026-12-21",
     "legend": T("Fuente verificada, sin dibujar: datos abiertos de los bosques públicos del Office national des forêts (ONF), en Licence Ouverte 2.0. "
                 "No indica qué caminos están abiertos hoy ni sustituye el calendario de caza.",
                 "Source vérifiée, non dessinée : données ouvertes des forêts publiques de l’Office national des forêts (ONF), en Licence Ouverte 2.0. "
                 "Elle n’indique pas quels chemins sont ouverts aujourd’hui et ne remplace pas le calendrier de chasse.")},
    {"id": "visits", "name": T("Mis visitas", "Mes visites"), "kind": "local", "source": None, "date": None,
     "legend": T("Solo en este dispositivo, por lugar, sin posición.", "Seulement sur cet appareil, par lieu, sans position.")},
    {"id": "effort", "name": T("Esfuerzo", "Effort"), "kind": "local", "source": None, "date": None,
     "legend": T("Minutos registrados en este dispositivo, por lugar.", "Minutes enregistrées sur cet appareil, par lieu.")},
]

HABITATS = {"riparian": T("Ribera", "Ripisylve"), "meadow": T("Prado", "Prairie"), "forest": T("Bosque", "Forêt"),
            "village": T("Pueblo y huertas", "Village et jardins"), "sky": T("Cielo", "Ciel")}


def public_catalog() -> dict:
    """What docs/plataforma/catalogo.json carries: content and rules, no personal or synthetic data."""
    from ..places import PLACES
    from .protocols import OUTCOMES, PROTOCOLS
    return {"schema": "terra-aperta/catalogo/1", "version": CATALOG_VERSION, "reviewed": REVIEWED,
            "sources": SOURCES, "topics": TOPICS, "guides": GUIDES, "status": STATUS, "groups": GROUPS,
            "habitats": HABITATS, "cards": CARDS, "routes": ROUTES, "stop_guide": STOP_GUIDE,
            "rights_fr": RIGHTS_FR, "documented_routes": DOCUMENTED_ROUTES, "questions": QUESTIONS, "layers": LAYERS, "protocols": PROTOCOLS, "outcomes": OUTCOMES,
            "places": {p.id: p.name for p in PLACES}}
