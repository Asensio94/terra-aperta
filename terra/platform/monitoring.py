"""Observar: photographic monitoring from a fixed point and comparison between visits and years.

The page carries the method and the words; docs/seguimiento.js does the work on the device. Nothing here is data
about a place: the sections are empty until a person adds their own photos and visits.
"""
from __future__ import annotations

import json
from html import escape

from ..places import PLACES
from . import illustrations
from .protocols import OUTCOMES, PROTOCOLS

L = {
    "es": {
        "photos_h": "Seguimiento fotográfico",
        "photos_lede": "La misma foto desde el mismo punto, visita tras visita: una rama, un tramo de río, un prado. "
                       "Comparar dos fechas enseña lo que la memoria no guarda.",
        "steps": ["Elige un punto que puedas reencontrar desde un camino permitido y anota el encuadre: desde dónde y hacia dónde.",
                  "Repite la foto con la misma orientación y, si puedes, a la misma hora. La foto de referencia te ayuda a encuadrar.",
                  "Compara dos fechas lado a lado, con una cortina o por transparencia."],
        "privacy": "Cada foto se reduce y se guarda solo en este dispositivo, sin sus metadatos: la posición que el teléfono "
                   "incrusta no se conserva. No se sincroniza ni se envía. No fotografíes personas, matrículas, nidos ni fauna herida.",
        "nojs": "Esta herramienta funciona en el navegador: sin JavaScript no puede guardar ni comparar fotos.",
        "compare_h": "Comparar visitas y años",
        "compare_lede": "Tus visitas cerradas en este dispositivo, una junto a otra y año a año. Una diferencia entre dos "
                        "visitas no es una tendencia: cambian el día, la hora, el esfuerzo y quien mira.",
        "stages_h": "Los cuatro estados de la yema",
        "stages_note": "Ilustración propia de Terra Aperta: un esquema para reconocer el estado, no el retrato de una rama.",
        "jump": "En esta página", "j_note": "Anotar", "j_photos": "Fotos", "j_vir": "Viriditas", "j_proto": "Protocolos",
        "j_cmp": "Comparar", "j_find": "Hallazgo",
        "t": {
            "no_photos": "sin fotos todavía", "no_place": "Sin lugar", "framing": "Encuadre", "photo": "foto", "photos": "fotos",
            "reference": "Foto de referencia", "reframe": "Repite este encuadre en la próxima visita.",
            "before": "Antes", "after": "Después", "mode": "Forma de comparar", "mode_side": "Lado a lado",
            "mode_curtain": "Cortina", "mode_blend": "Transparencia", "pos_blend": "Transparencia de la foto posterior",
            "pos_curtain": "Posición de la cortina", "apart": "Entre las dos fotos: {n}.", "day": "día", "days": "días",
            "photo_date": "Fecha de la foto", "shoot": "Hacer una foto", "choose": "Elegir una foto",
            "confirm_del": "Confirmar el borrado", "del_photo": "Borrar la foto del {d}", "del_series": "Borrar la serie",
            "cancel": "Cancelar", "name": "Nombre de la serie", "name_ph": "Rama del haya junto al puente",
            "place": "Lugar", "framing_ph": "Desde el hito del camino, hacia el norte", "create": "Crear la serie",
            "copy_h": "Copia de lo que solo vive aquí",
            "copy_lede": "Fotos, series de fotos, notas libres y series de Viriditas no se sincronizan. Para llevarlas a otro "
                         "dispositivo o guardarlas, descarga una copia y ábrela allí. Añadir una copia nunca sustituye lo que ya hay.",
            "bytes": "{n} · {b} en este dispositivo.", "bytes_none": "Ninguna foto guardada en este dispositivo.",
            "copy_save": "Descargar una copia", "copy_open": "Abrir una copia",
            "kind": "Tipo de toma", "kind_referencia": "Referencia", "kind_general": "Conjunto", "kind_detalle": "Detalle",
            "reframed": "He cambiado el encuadre", "reframed_short": "encuadre nuevo",
            "loose": "Fotos de días sin visita registrada: {d}.",
            "conf_h": "Antes de descargar: qué sale de este dispositivo",
            "conf_lede": "La copia es un archivo sin cifrar: quien lo tenga verá lo que marques. Elige qué llevar.",
            "conf_photos": "Fotos y sus series (fotos: {n}; series: {s})", "conf_notes": "Notas libres (notas: {n})",
            "conf_vir": "Series de Viriditas (series: {n}; visitas con hora: {t})",
            "conf_framing": "Series con un encuadre escrito, que describe dónde se hizo la foto: {n}.",
            "conf_positions": "Textos que parecen contener coordenadas o una posición: {n}. Si la copia va a salir de tus manos, déjalos fuera: la ubicación de una especie sensible no se comparte.",
            "conf_mode_h": "¿Qué copia es?",
            "conf_private": "Copia privada completa", "conf_private_note": "todo lo elegido, tal cual, para restaurarlo en tus dispositivos. No la compartas.",
            "conf_share": "Para compartir", "conf_share_note": "por defecto solo fechas y estados de Viriditas: sin textos libres, códigos locales ni fotos hasta que los añadas.",
            "conf_texts": "Textos libres: nombres, encuadres y notas de fotos (con texto: {n})", "conf_codes": "Códigos locales de parcela, árbol y rama (series con código: {n})",
            "conf_kind": "Tipo", "conf_in": "Va en la copia", "conf_out": "Se queda fuera",
            "conf_k_photos": "Fotos", "conf_k_pseries": "Series de fotos", "conf_k_notes": "Notas libres", "conf_k_vseries": "Series de Viriditas",
            "conf_k_texts": "Textos libres de series y fotos", "conf_k_codes": "Series con códigos locales",
            "conf_pick_mode": "Elige primero qué copia es: privada completa o para compartir.",
            "copy_changed": "Lo guardado ha cambiado desde que abriste este panel. Revisa otra vez qué sale antes de descargar.",
            "write_failed": "No se ha guardado: este dispositivo no confirmó la escritura y no dijo que falte espacio. Vuelve a intentarlo; no hace falta borrar nada.",
            "legacy_offer": "Hay una serie de fotos antigua llamada «{n}», sin vínculo con la rama. No se usa sin que lo digas.",
            "legacy_link": "Vincular esa serie a la rama", "legacy_new": "Crear una serie nueva para la rama", "legacy_done": "Serie vinculada a la rama.",
            "conf_metadata": "Las fotos se guardaron sin metadatos (ni posición ni cámara), pero lo que se ve en ellas puede identificar un lugar o a una persona.",
            "conf_none": "No has elegido nada que copiar.", "copy_go": "Descargar con esta selección",
            "bad_date": "La fecha de la foto no es válida o es posterior a hoy.",
            "too_big": "La foto sigue siendo demasiado grande después de reducirla. No se ha guardado.",
            "not_image": "Ese archivo no es una imagen que este navegador pueda leer. No se ha guardado.",
            "no_space": "No queda espacio suficiente en este dispositivo. No se ha guardado. Descarga una copia y borra fotos antiguas antes de seguir.",
            "saved_photo": "Foto del {d} guardada en este dispositivo ({b}).", "created": "Serie «{n}» creada. Añade su primera foto.",
            "deleted_photo": "Foto borrada de este dispositivo.", "deleted_series": "Serie y fotos borradas de este dispositivo.",
            "copy_saved": "Copia descargada: {f}. Guárdala donde tú decidas; contiene tus fotos y notas.",
            "copy_json": "Ese archivo no es una copia de Terra Aperta.", "copy_schema": "Ese archivo no es una copia local de Terra Aperta.",
            "copy_checksum": "La copia está alterada o incompleta: su suma de comprobación no coincide. No se añade nada.",
            "copy_preview": "Vista previa de la copia", "pseries": "Serie de fotos", "pseries_many": "Series de fotos",
            "photos_cap": "Fotos", "note": "Nota", "notes": "Notas libres", "vseries": "Serie", "vseries_many": "Series de Viriditas",
            "refused": "Elementos rechazados por no cumplir el formato",
            "conflicts": "Conflictos (mismo identificador con otro contenido, sin sobrescribir)",
            "copy_rule": "«+» se añade; «=» coincide exactamente en este dispositivo; «!» es conflicto y no se sobrescribe.", "copy_apply": "Añadir a este dispositivo",
            "copy_done": "Copia añadida: {s} series de fotos, {p} fotos, {n} notas y {v} series de Viriditas nuevas.",
            "copy_done_conflicts": " Se han dejado sin sobrescribir {c} conflictos.",
            "copy_partial": "Copia añadida solo en parte: {s} series de fotos y {p} fotos guardadas. Las notas y las series de Viriditas de la copia NO se han guardado. Vuelve a abrir la copia para añadirlas: lo ya guardado no se duplica.",
            "series_gone": "Esa serie ya no existe en este dispositivo. No se ha guardado la foto.",
            "copy_stale": "Este almacén ha cambiado mientras mirabas la vista previa: no se ha añadido nada. Vuelve a abrir la copia.", "identity_changed": "La identidad ha cambiado mientras se completaba la operación. No se ha guardado nada.",
            "months": "ene feb mar abr may jun jul ago sep oct nov dic", "complete": "Completa", "partial": "Parcial",
            "fields": {"date": "Fecha", "place": "Lugar", "protocol": "Protocolo", "minutes": "Esfuerzo", "conditions": "Condiciones",
                       "complete": "Completitud", "stops": "Paradas hechas", "outcomes": "Resultado"},
            "cmp_empty": "Aún no hay visitas cerradas ni series en este dispositivo. Cuando registres una visita con un protocolo, aparecerá aquí.",
            "all": "Todos", "protocol": "Protocolo", "visit": "visita cerrada", "visits": "visitas cerradas",
            "summary_only": "Resumen recibido de otro dispositivo", "two": "Dos visitas, campo a campo",
            "visit_a": "Visita anterior", "visit_b": "Visita posterior", "diff": "campo distinto", "diffs": "campos distintos",
            "field": "Campo", "changes": "¿Cambia?", "yes": "Sí", "no": "No",
            "summary_note": "Una visita recibida de otro dispositivo trae solo su resumen de esfuerzo: los campos del protocolo se quedan en el dispositivo donde se anotaron.",
            "one_visit": "Con una sola visita no hay nada que comparar todavía.",
            "by_year": "Año a año", "year": "Año", "visits_cap": "Visitas", "complete_cap": "Completas", "months_h": "Visitas por mes",
            "year_note": "Los años solo se comparan bien con el mismo protocolo y un esfuerzo parecido: mira antes las dos primeras columnas.",
            "vir_h": "Primera hoja, año a año", "vir_last": "Última visita sin hoja abierta", "vir_first": "Primera visita con hoja abierta",
            "vir_read": "Lectura",
            "iv": {"completo": "Intervalo completo: la hoja se abrió entre las dos fechas",
                   "censura_izquierda": "Ya estaba abierta en la primera visita: solo se sabe que fue antes",
                   "censura_derecha": "Aún no estaba abierta en la última visita: solo se sabe que será después",
                   "sin_informacion": "Sin visitas válidas"},
            "held": {"incoherencia_post_d": "retenida: un estado anterior aparece después de la hoja abierta",
                     "orden_indeterminado": "retenida: dos visitas el mismo día sin hora que las ordene",
                     "retroceso": "retenida: los estados retroceden", "other": "retenida para revisión"},
            "vir_note": "La fecha exacta no se conoce: está en algún día del intervalo. Comparar años exige la misma rama.",
            "no_store": "Este navegador no deja guardar fotos (almacenamiento local no disponible).",
        },
    },
    "fr": {
        "photos_h": "Suivi photographique",
        "photos_lede": "La même photo depuis le même point, visite après visite : un rameau, un tronçon de rivière, un pré. "
                       "Comparer deux dates montre ce que la mémoire ne retient pas.",
        "steps": ["Choisis un point que tu sauras retrouver depuis un chemin autorisé et note le cadrage : d’où et vers où.",
                  "Refais la photo avec la même orientation et, si possible, à la même heure. La photo de référence aide à cadrer.",
                  "Compare deux dates côte à côte, avec un rideau ou par transparence."],
        "privacy": "Chaque photo est réduite et gardée seulement sur cet appareil, sans ses métadonnées : la position que le "
                   "téléphone y inscrit n’est pas conservée. Elle n’est ni synchronisée ni envoyée. Ne photographie ni personnes, "
                   "ni plaques, ni nids, ni animaux blessés.",
        "nojs": "Cet outil fonctionne dans le navigateur : sans JavaScript, il ne peut ni garder ni comparer des photos.",
        "compare_h": "Comparer les visites et les années",
        "compare_lede": "Tes visites closes sur cet appareil, l’une à côté de l’autre et année après année. Une différence entre "
                        "deux visites n’est pas une tendance : le jour, l’heure, l’effort et l’observateur changent.",
        "stages_h": "Les quatre stades du bourgeon",
        "stages_note": "Illustration propre à Terra Aperta : un schéma pour reconnaître le stade, pas le portrait d’un rameau.",
        "jump": "Sur cette page", "j_note": "Noter", "j_photos": "Photos", "j_vir": "Viriditas", "j_proto": "Protocoles",
        "j_cmp": "Comparer", "j_find": "Découverte",
        "t": {
            "no_photos": "pas encore de photo", "no_place": "Sans lieu", "framing": "Cadrage", "photo": "photo", "photos": "photos",
            "reference": "Photo de référence", "reframe": "Refais ce cadrage à la prochaine visite.",
            "before": "Avant", "after": "Après", "mode": "Façon de comparer", "mode_side": "Côte à côte",
            "mode_curtain": "Rideau", "mode_blend": "Transparence", "pos_blend": "Transparence de la photo la plus récente",
            "pos_curtain": "Position du rideau", "apart": "Entre les deux photos : {n}.", "day": "jour", "days": "jours",
            "photo_date": "Date de la photo", "shoot": "Prendre une photo", "choose": "Choisir une photo",
            "confirm_del": "Confirmer la suppression", "del_photo": "Supprimer la photo du {d}", "del_series": "Supprimer la série",
            "cancel": "Annuler", "name": "Nom de la série", "name_ph": "Rameau du hêtre près du pont",
            "place": "Lieu", "framing_ph": "Depuis la borne du chemin, vers le nord", "create": "Créer la série",
            "copy_h": "Copie de ce qui ne vit qu’ici",
            "copy_lede": "Photos, séries de photos, notes libres et séries Viriditas ne sont pas synchronisées. Pour les porter sur un "
                         "autre appareil ou les conserver, télécharge une copie et ouvre-la là-bas. Ajouter une copie ne remplace jamais ce qui existe.",
            "bytes": "{n} · {b} sur cet appareil.", "bytes_none": "Aucune photo gardée sur cet appareil.",
            "copy_save": "Télécharger une copie", "copy_open": "Ouvrir une copie",
            "kind": "Type de prise", "kind_referencia": "Référence", "kind_general": "Ensemble", "kind_detalle": "Détail",
            "reframed": "J’ai changé le cadrage", "reframed_short": "nouveau cadrage",
            "loose": "Photos de jours sans visite enregistrée : {d}.",
            "conf_h": "Avant de télécharger : ce qui sort de cet appareil",
            "conf_lede": "La copie est un fichier non chiffré : qui l’a verra ce que tu coches. Choisis ce que tu emportes.",
            "conf_photos": "Photos et leurs séries (photos : {n} ; séries : {s})", "conf_notes": "Notes libres (notes : {n})",
            "conf_vir": "Séries Viriditas (séries : {n} ; visites avec heure : {t})",
            "conf_framing": "Séries avec un cadrage écrit, qui décrit où la photo a été prise : {n}.",
            "conf_positions": "Textes qui semblent contenir des coordonnées ou une position : {n}. Si la copie doit sortir de tes mains, laisse-les de côté : la localisation d’une espèce sensible ne se partage pas.",
            "conf_mode_h": "Quelle copie ?",
            "conf_private": "Copie privée complète", "conf_private_note": "tout ce qui est choisi, tel quel, pour le restaurer sur tes appareils. Ne la partage pas.",
            "conf_share": "À partager", "conf_share_note": "par défaut seulement les dates et stades Viriditas : ni textes libres, ni codes locaux, ni photos tant que tu ne les ajoutes pas.",
            "conf_texts": "Textes libres : noms, cadrages et notes de photos (avec texte : {n})", "conf_codes": "Codes locaux de parcelle, arbre et rameau (séries avec code : {n})",
            "conf_kind": "Type", "conf_in": "Dans la copie", "conf_out": "Laissé de côté",
            "conf_k_photos": "Photos", "conf_k_pseries": "Séries de photos", "conf_k_notes": "Notes libres", "conf_k_vseries": "Séries Viriditas",
            "conf_k_texts": "Textes libres des séries et photos", "conf_k_codes": "Séries avec codes locaux",
            "conf_pick_mode": "Choisis d’abord la copie : privée complète ou à partager.",
            "copy_changed": "Ce qui est enregistré a changé depuis l’ouverture de ce panneau. Revois ce qui sort avant de télécharger.",
            "write_failed": "Rien n’a été gardé : cet appareil n’a pas confirmé l’écriture et n’a pas signalé de manque de place. Réessaie ; inutile de supprimer quoi que ce soit.",
            "legacy_offer": "Une ancienne série de photos s’appelle « {n} », sans lien avec le rameau. Elle n’est pas utilisée sans ton accord.",
            "legacy_link": "Lier cette série au rameau", "legacy_new": "Créer une nouvelle série pour le rameau", "legacy_done": "Série liée au rameau.",
            "conf_metadata": "Les photos ont été enregistrées sans métadonnées (ni position ni appareil), mais ce qu’elles montrent peut identifier un lieu ou une personne.",
            "conf_none": "Tu n’as rien choisi à copier.", "copy_go": "Télécharger avec cette sélection",
            "bad_date": "La date de la photo n’est pas valide ou est postérieure à aujourd’hui.",
            "too_big": "La photo reste trop lourde après réduction. Elle n’a pas été gardée.",
            "not_image": "Ce fichier n’est pas une image que ce navigateur sait lire. Il n’a pas été gardé.",
            "no_space": "Il ne reste pas assez de place sur cet appareil. Rien n’a été gardé. Télécharge une copie et supprime d’anciennes photos avant de continuer.",
            "saved_photo": "Photo du {d} gardée sur cet appareil ({b}).", "created": "Série « {n} » créée. Ajoute sa première photo.",
            "deleted_photo": "Photo supprimée de cet appareil.", "deleted_series": "Série et photos supprimées de cet appareil.",
            "copy_saved": "Copie téléchargée : {f}. Range-la où tu veux ; elle contient tes photos et tes notes.",
            "copy_json": "Ce fichier n’est pas une copie de Terra Aperta.", "copy_schema": "Ce fichier n’est pas une copie locale de Terra Aperta.",
            "copy_checksum": "La copie est altérée ou incomplète : sa somme de contrôle ne correspond pas. Rien n’est ajouté.",
            "copy_preview": "Aperçu de la copie", "pseries": "Série de photos", "pseries_many": "Séries de photos",
            "photos_cap": "Photos", "note": "Note", "notes": "Notes libres", "vseries": "Série", "vseries_many": "Séries Viriditas",
            "refused": "Éléments refusés car hors format",
            "conflicts": "Conflits (même identifiant avec un autre contenu, sans écraser)",
            "copy_rule": "« + » est ajouté ; « = » coïncide exactement sur cet appareil ; « ! » est un conflit et n’est pas écrasé.", "copy_apply": "Ajouter à cet appareil",
            "copy_done": "Copie ajoutée : {s} séries de photos, {p} photos, {n} notes et {v} séries Viriditas nouvelles.",
            "copy_done_conflicts": " {c} conflits ont été conservés sans écrasement.",
            "copy_partial": "Copie ajoutée en partie seulement : {s} séries de photos et {p} photos enregistrées. Les notes et les séries Viriditas de la copie n’ont PAS été enregistrées. Rouvre la copie pour les ajouter : ce qui est déjà enregistré n’est pas dupliqué.",
            "series_gone": "Cette série n’existe plus sur cet appareil. La photo n’a pas été enregistrée.",
            "copy_stale": "Ce stockage a changé pendant l’aperçu : rien n’a été ajouté. Rouvre la copie.", "identity_changed": "L’identité a changé pendant l’opération. Rien n’a été enregistré.",
            "months": "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.", "complete": "Complète", "partial": "Partielle",
            "fields": {"date": "Date", "place": "Lieu", "protocol": "Protocole", "minutes": "Effort", "conditions": "Conditions",
                       "complete": "Complétude", "stops": "Arrêts faits", "outcomes": "Résultat"},
            "cmp_empty": "Pas encore de visite close ni de série sur cet appareil. Dès qu’une visite suit un protocole, elle apparaît ici.",
            "all": "Tous", "protocol": "Protocole", "visit": "visite close", "visits": "visites closes",
            "summary_only": "Résumé reçu d’un autre appareil", "two": "Deux visites, champ par champ",
            "visit_a": "Visite la plus ancienne", "visit_b": "Visite la plus récente", "diff": "champ différent", "diffs": "champs différents",
            "field": "Champ", "changes": "Change ?", "yes": "Oui", "no": "Non",
            "summary_note": "Une visite reçue d’un autre appareil n’apporte que son résumé d’effort : les champs du protocole restent sur l’appareil où ils ont été notés.",
            "one_visit": "Avec une seule visite, il n’y a encore rien à comparer.",
            "by_year": "Année après année", "year": "Année", "visits_cap": "Visites", "complete_cap": "Complètes", "months_h": "Visites par mois",
            "year_note": "Les années ne se comparent bien qu’avec le même protocole et un effort voisin : regarde d’abord les deux premières colonnes.",
            "vir_h": "Première feuille, année après année", "vir_last": "Dernière visite sans feuille étalée", "vir_first": "Première visite avec feuille étalée",
            "vir_read": "Lecture",
            "iv": {"completo": "Intervalle complet : la feuille s’est étalée entre les deux dates",
                   "censura_izquierda": "Déjà étalée à la première visite : on sait seulement que c’était avant",
                   "censura_derecha": "Pas encore étalée à la dernière visite : on sait seulement que ce sera après",
                   "sin_informacion": "Aucune visite valide"},
            "held": {"incoherencia_post_d": "retenue : un stade antérieur apparaît après la feuille étalée",
                     "orden_indeterminado": "retenue : deux visites le même jour sans heure qui les ordonne",
                     "retroceso": "retenue : les stades reculent", "other": "retenue pour révision"},
            "vir_note": "La date exacte n’est pas connue : elle se trouve un des jours de l’intervalle. Comparer les années exige le même rameau.",
            "no_store": "Ce navigateur ne permet pas de garder des photos (stockage local indisponible).",
        },
    },
}


def unit(f: dict, lang: str) -> str:
    """The unit a person reads: translated when the field says how, otherwise the plain one."""
    return (f.get("unit_label") or {}).get(lang) or f.get("unit") or ""


def data(lang: str) -> dict:
    protocols = {}
    for p in PROTOCOLS:
        fields = {f["id"]: {"label": f["label"][lang], "unit": unit(f, lang),
                            "options": {k: v[lang] for k, v in (f.get("options") or {}).items()}}
                  for f in list(p.get("effort") or []) + p["fields"]}
        protocols[p["id"]] = {"name": p["name"][lang], "fields": fields}
    conditions = {k: v[lang] for k, v in next(f for f in PROTOCOLS[0]["effort"] if f["id"] == "conditions")["options"].items()}
    return {"schema": "terra-aperta/seguimiento/1", "lang": lang, "places": {p.id: p.name[lang] for p in PLACES},
            "protocols": protocols, "outcomes": {k: v[lang] for k, v in OUTCOMES.items()}, "conditions": conditions, "t": L[lang]["t"]}


def jump_html(lang: str) -> str:
    T = L[lang]
    links = (("#anotar", "j_note"), ("#fotos", "j_photos"), ("#viriditas", "j_vir"), ("#protocolos", "j_proto"),
             ("#comparar", "j_cmp"), ("#hallazgo", "j_find"))
    return f'<nav class="jump" aria-label="{T["jump"]}">' + "".join(f'<a href="{h}">{T[k]}</a>' for h, k in links) + "</nav>"


def photos_html(lang: str) -> str:
    T = L[lang]
    steps = "".join(f"<li>{escape(s)}</li>" for s in T["steps"])
    return (f'<section id="fotos" aria-labelledby="h-fot"><h2 id="h-fot">{T["photos_h"]}</h2><p class="small">{T["photos_lede"]}</p>'
            f'<ol class="small method">{steps}</ol>'
            f'<div data-photo-series><p class="state" data-photo-nojs>{T["nojs"]}</p></div>'
            f'<p class="small">{T["privacy"]}</p></section>')


def stages_html(lang: str) -> str:
    T = L[lang]
    states = next(f for f in PROTOCOLS[0]["fields"] if f["id"] == "state")["options"]
    names = "".join(f"<li>{escape(v[lang])}</li>" for k, v in states.items() if k != "I")
    return (f'<figure class="art stages"><figcaption><b>{T["stages_h"]}</b></figcaption>{illustrations.BUDS}'
            f'<ul class="plain small stage-names">{names}</ul><p class="small">{T["stages_note"]}</p></figure>')


def compare_html(lang: str) -> str:
    T = L[lang]
    return (f'<section id="comparar" aria-labelledby="h-cmp"><h2 id="h-cmp">{T["compare_h"]}</h2>'
            f'<p class="small">{T["compare_lede"]}</p><div data-compare></div></section>')


def data_html(lang: str) -> str:
    return ('<script type="application/json" id="seguimiento-data">'
            + json.dumps(data(lang), ensure_ascii=False).replace("</", "<\\/") + "</script>")
