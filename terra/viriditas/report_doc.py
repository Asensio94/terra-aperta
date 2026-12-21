"""The reproducible campaign report, in Spanish or French, as data (JSON) or Markdown.

Reproducible: the same files give the same bytes. There is no clock in it (a date appears only when it is passed),
no absolute path, and the manifest lists every file read with its size, rows and SHA-256.

Two levels. «agregado» (default) holds counts by band only: no single observation, free text, personal code or
plot. «privado» adds the interval of every series with its instants, the reasons of I and the row-level findings;
it is the private copy and is not meant to leave the device.

Synthetic data are labelled as synthetic at the top of every report, in both formats.
"""
from __future__ import annotations

import collections
import copy
import json

from . import schema as S
from .agreement import agreement
from .forecast import evaluate_predictions, fingerprint
from .messages import generic_reason
from .satellite import stand_summary
from .summary import summarise

LEVELS = ("agregado", "privado")
LANGS = ("es", "fr")

TEXT = {
    "title": ("Viriditas · Informe de campaña", "Viriditas · Rapport de campagne"),
    "synthetic": ("DEMOSTRACIÓN · DATOS SINTÉTICOS (FICTICIOS). Ninguna cifra de este informe es un resultado de campo.",
                  "DÉMONSTRATION · DONNÉES SYNTHÉTIQUES (FICTIVES). Aucun chiffre de ce rapport n’est un résultat de terrain."),
    "unknown_origin": ("Sin series.csv no puede saberse si los datos son reales o sintéticos.",
                       "Sans series.csv, impossible de savoir si les données sont réelles ou synthétiques."),
    "protocol": ("Protocolo", "Protocole"), "version": ("versión", "version"), "status": ("estado", "état"),
    "status_open": ("para revisión; no registrado ni sellado", "pour relecture ; ni enregistré ni scellé"),
    "status_sealed": ("sellado localmente el {at} (sello interno, no es un registro público); SHA-256 {sha}",
                      "scellé localement le {at} (sceau interne, pas un enregistrement public) ; SHA-256 {sha}"),
    "engine": ("Motor", "Moteur"), "date": ("Fecha del informe", "Date du rapport"), "level": ("Nivel", "Niveau"),
    "level_agregado": ("agregado: sin observaciones individuales, texto libre, parcelas ni códigos personales",
                       "agrégé : sans observations individuelles, texte libre, parcelles ni codes personnels"),
    "level_privado": ("privado: copia completa, no sale del dispositivo", "privé : copie complète, ne quitte pas l’appareil"),
    "h_manifest": ("Qué se ha leído (manifiesto)", "Ce qui a été lu (manifeste)"),
    "exchange": ("Intercambio", "Échange"), "file": ("Archivo", "Fichier"), "rows": ("Filas", "Lignes"), "bytes": ("Bytes", "Octets"),
    "not_read": ("Archivos CSV de la carpeta que no son un intercambio y no se han leído",
                 "Fichiers CSV du dossier qui ne sont pas un échange et n’ont pas été lus"),
    "not_given": ("No aportado", "Non fourni"), "set_hash": ("Huella del conjunto", "Empreinte du jeu"),
    "h_validation": ("Validación", "Validation"), "errors": ("Errores", "Erreurs"), "warnings": ("Avisos", "Avis"),
    "code": ("Código", "Code"), "n": ("N", "N"), "reason": ("Motivo", "Raison"),
    "h_corrections": ("Correcciones con motivo", "Corrections motivées"),
    "corrections_none": ("No se ha aplicado ningún registro de correcciones.", "Aucun journal de corrections n’a été appliqué."),
    "corrections_n": ("Correcciones aplicadas", "Corrections appliquées"), "corrections_hash": ("Huella del registro", "Empreinte du journal"),
    "corrections_series": ("Series cuyo intervalo cambia", "Séries dont l’intervalle change"),
    "corrections_note": ("Las correcciones se aplican en memoria: los archivos del manifiesto conservan su huella y el valor anterior queda en el registro.",
                         "Les corrections sont appliquées en mémoire : les fichiers du manifeste gardent leur empreinte et la valeur précédente reste au journal."),
    "field": ("Campo", "Champ"), "before": ("Antes", "Avant"), "after": ("Después", "Après"), "author": ("Autor", "Auteur"),
    "instant": ("Instante", "Instant"), "record": ("Registro", "Enregistrement"), "correction": ("Corrección", "Correction"),
    "h_intervals": ("Intervalos de D por franja", "Intervalles de D par tranche"),
    "region": ("Región", "Région"), "role_principal": ("análisis principal", "analyse principale"),
    "role_replica": ("réplica: no se compara con otra región", "réplique : non comparée à une autre région"),
    "universe": ("Universo", "Univers"), "denominator": ("Denominador", "Dénominateur"),
    "universe_text": ("series de la franja que no son sustitutas", "séries de la tranche qui ne sont pas des remplaçantes"),
    "denominator_text": ("series elegibles = universo menos retenidas", "séries éligibles = univers moins retenues"),
    "band": ("Franja", "Tranche"), "series_universe": ("Series (universo)", "Séries (univers)"), "trees": ("Árboles", "Arbres"),
    "substitutes": ("Sustitutas (aparte)", "Remplaçantes (à part)"), "held": ("Retenidas", "Retenues"),
    "eligible": ("Elegibles", "Éligibles"), "complete": ("Completos", "Complets"),
    "left": ("Censura izquierda", "Censure à gauche"), "right": ("Censura derecha", "Censure à droite"),
    "no_info": ("Sin información", "Sans information"), "widths": ("Amplitudes (días)", "Amplitudes (jours)"),
    "between_bands": ("Comparación entre franjas", "Comparaison entre tranches"),
    "descriptive": ("solo descriptiva; no confirmatoria", "seulement descriptive ; non confirmatoire"),
    "single_band": ("no aplicable: franja única", "sans objet : tranche unique"),
    "gradient": ("Gradiente con la altitud: no se presenta.", "Gradient avec l’altitude : non présenté."),
    "held_reasons": ("Motivos de retención", "Motifs de retenue"),
    "h_effort": ("Esfuerzo", "Effort"), "turns": ("Turnos previstos", "Créneaux prévus"), "visited": ("Visitados", "Visités"),
    "sv": ("SV (sin visita)", "SV (sans visite)"), "pending": ("Pendientes", "En attente"), "visits": ("Visitas", "Visites"),
    "valid": ("Válidas (A–D)", "Valides (A–D)"), "i": ("I", "I"),
    "origin": ("Turno / sugerida / espontánea", "Créneau / suggérée / spontanée"),
    "minutes": ("Minutos (visitas con dato)", "Minutes (visites renseignées)"),
    "effort_universe": ("Universo: todos los turnos y visitas de la franja, sustitutas incluidas. Un SV no es una observación.",
                        "Univers : tous les créneaux et visites de la tranche, remplaçantes comprises. Un SV n’est pas une observation."),
    "h_damage": ("Daño y ramas perdidas", "Dégâts et rameaux perdus"), "damaged": ("Series con daño", "Séries avec dégâts"),
    "kinds": ("Tipos", "Types"), "lost": ("Ramas perdidas", "Rameaux perdus"),
    "damage_note": ("El daño se anota aparte y no cambia el estado. Una rama perdida cierra su serie.",
                    "Le dégât est noté à part et ne change pas le stade. Un rameau perdu clôt sa série."),
    "h_agreement": ("Segunda lectura a ciegas", "Seconde lecture à l’aveugle"), "readings": ("Lecturas", "Lectures"),
    "agreements": ("Acuerdos", "Accords"), "percent": ("% de acuerdo", "% d’accord"), "kappa": ("Kappa de Cohen", "Kappa de Cohen"),
    "undefined": ("no definida", "non défini"), "coverage": ("Visitas con segunda lectura", "Visites avec seconde lecture"),
    "matrix": ("Matriz (filas: estado original; columnas: segunda lectura)", "Matrice (lignes : stade d’origine ; colonnes : seconde lecture)"),
    "disagreements": ("Desacuerdos", "Désaccords"), "situation": ("Situación", "Situation"),
    "held_unread": ("Series retenidas con visitas sin segunda lectura", "Séries retenues avec des visites sans seconde lecture"),
    "no_threshold": ("No hay umbral de aceptación fijado y no se aplica ninguno. Nada se corrige automáticamente.",
                     "Aucun seuil d’acceptation n’est fixé et aucun n’est appliqué. Rien n’est corrigé automatiquement."),
    "h_predictions": ("Predicciones selladas", "Prédictions scellées"), "emitted": ("Emitidas", "Émises"),
    "valid_p": ("Válidas", "Valides"), "excluded": ("Excluidas", "Exclues"), "seal": ("Sello del modelo", "Sceau du modèle"),
    "seal_none": ("no aportado: no se comprueba que el modelo se congeló antes de la primera visita",
                  "non fourni : on ne vérifie pas que le modèle a été figé avant la première visite"),
    "seal_ok": ("verificado; sellado el {at}", "vérifié ; scellé le {at}"),
    "emitted_at": ("Emitida", "Émise"), "prediction": ("Predicción", "Prédiction"), "predicted": ("D predicho", "D prédit"), "state": ("Estado", "État"),
    "inside": ("Completos: dentro / total", "Complets : dedans / total"),
    "known_end": ("Censurados: compatibles con el extremo conocido / total", "Censurés : compatibles avec la borne connue / total"),
    "distances": ("Distancias al intervalo (días)", "Distances à l’intervalle (jours)"),
    "apart": ("Aparte (retenidas / sustitutas)", "À part (retenues / remplaçantes)"),
    "prediction_note": ("2027 ensaya el procedimiento: nada de esto valida un modelo. «Dentro» y «distancia» son magnitudes distintas: "
                        "la distancia al extremo abierto puede ser cero sin que la fecha esté dentro. La fecha de la franja no se asigna a ninguna rama.",
                        "2027 répète la procédure : rien de ceci ne valide un modèle. « Dedans » et « distance » sont des grandeurs distinctes : "
                        "la distance à la borne ouverte peut être nulle sans que la date soit dedans. La date de la tranche n’est attribuée à aucun rameau."),
    "h_satellite": ("Satélite por rodal", "Satellite par peuplement"), "stand": ("Rodal", "Peuplement"), "scenes": ("Escenas", "Scènes"),
    "useful": ("Útiles", "Utiles"), "gaps": ("Huecos", "Lacunes"), "index": ("Índice", "Indice"), "values": ("Valores (fecha: mediana)", "Valeurs (date : médiane)"),
    "stand_state": ("Situación", "Situation"), "stand_date": ("Fecha de rodal", "Date de peuplement"),
    "not_computed": ("no calculada: método sin fijar", "non calculée : méthode non fixée"),
    "satellite_note": ("La unidad es el rodal. Un valor de rodal nunca se traslada a una serie, una rama o una yema, y no se interpola entre escenas.",
                       "L’unité est le peuplement. Une valeur de peuplement n’est jamais reportée sur une série, un rameau ou un bourgeon, et rien n’est interpolé entre scènes."),
    "h_exclusions": ("Exclusiones y lo que queda aparte", "Exclusions et ce qui reste à part"), "what": ("Qué", "Quoi"),
    "h_limits": ("Límites", "Limites"),
    "h_private": ("Anexo privado · intervalos por serie", "Annexe privée · intervalles par série"),
    "series": ("Serie", "Série"), "interval": ("Intervalo", "Intervalle"), "kind": ("Tipo", "Type"),
    "instants": ("Instantes (hora local)", "Instants (heure locale)"), "zone": ("Zona", "Fuseau"), "damage": ("Daño", "Dégâts"),
    "h_private_i": ("Anexo privado · motivos de I", "Annexe privée · raisons de I"),
    "h_private_findings": ("Anexo privado · avisos por fila", "Annexe privée · avis par ligne"),
}

VALUE = {
    "completo": ("completo", "complet"), "censura_izquierda": ("censura izquierda", "censure à gauche"),
    "censura_derecha": ("censura derecha", "censure à droite"), "sin_informacion": ("sin información", "sans information"),
    "retroceso": ("retroceso", "recul"), "incoherencia_post_d": ("no D después de D", "non-D après D"),
    "orden_indeterminado": ("orden del día sin acreditar", "ordre du jour non établi"),
    "valida": ("válida", "valide"), "excluida": ("excluida", "exclue"),
    "tardia": ("emitida el día del primer D de la franja o después", "émise le jour du premier D de la tranche ou après"),
    "sin_huella": ("sin huella de entradas", "sans empreinte des entrées"),
    "version_sin_sello": ("versión de modelo distinta de la sellada", "version du modèle différente de celle scellée"),
    "sello_tardio": ("modelo sellado el día de la primera visita o después", "modèle scellé le jour de la première visite ou après"),
    "declarada_por_coordinacion": ("excluida por la coordinación", "exclue par la coordination"),
    "pendiente_tercera_lectura": ("pendiente de tercera lectura", "en attente de troisième lecture"),
    "tercera_coincide_con_original": ("la tercera lectura coincide con el original", "la troisième lecture concorde avec l’original"),
    "tercera_coincide_con_segunda": ("la tercera lectura coincide con la segunda: pendiente de revisión motivada",
                                     "la troisième lecture concorde avec la seconde : en attente de révision motivée"),
    "persiste": ("el desacuerdo persiste: la visita queda en I con su motivo tras revisión",
                 "le désaccord persiste : la visite reste en I avec sa raison après révision"),
    "contraste_retirado": ("contraste retirado: mezcla de cubiertas", "comparaison retirée : couverts mélangés"),
    "no_evaluable": ("no evaluable: sin escena útil", "non évaluable : aucune scène utile"),
    "descriptivo": ("solo descriptivo", "seulement descriptif"),
    "una_sola_categoria": ("una sola categoría", "une seule catégorie"), "sin_lecturas": ("sin lecturas", "sans lectures"),
    "helada": ("helada", "gel"), "ramoneo": ("ramoneo", "abroutissement"), "rotura": ("rotura", "casse"), "otro": ("otro", "autre"),
    "no_evaluable_dano": ("no evaluable", "non évaluable"),
    "series_retenidas": ("series retenidas para segunda lectura", "séries retenues pour seconde lecture"),
    "series_sustitutas_aparte": ("series sustitutas, analizadas aparte", "séries remplaçantes, analysées à part"),
    "series_sin_informacion": ("series elegibles sin información (solo I o SV)", "séries éligibles sans information (I ou SV seulement)"),
    "visitas_i": ("visitas indeterminadas (I): no cierran ningún extremo", "visites indéterminées (I) : elles ne ferment aucune borne"),
    "turnos_sv": ("turnos sin visita (SV): no son observaciones", "créneaux sans visite (SV) : ce ne sont pas des observations"),
    "turnos_pendientes": ("turnos pendientes", "créneaux en attente"),
    "visitas_sin_minutos": ("visitas sin minutos: no se suman ni cuentan como cero", "visites sans minutes : ni additionnées ni comptées pour zéro"),
    "filas_duplicadas_identicas": ("filas repetidas idénticas, contadas una vez", "lignes répétées à l’identique, comptées une fois"),
    "predicciones_excluidas": ("predicciones excluidas (se cuentan, no se borran)", "prédictions exclues (comptées, non supprimées)"),
    "escenas_de_satelite_sin_valor": ("escenas de satélite sin valor (huecos, sin interpolar)", "scènes satellitaires sans valeur (lacunes, sans interpolation)"),
    "rodales_no_evaluables": ("rodales no evaluables o con contraste retirado", "peuplements non évaluables ou à comparaison retirée"),
}

LIMITS = (
    ("No se imputa ninguna fecha: un extremo no observado queda abierto y un I o un SV solo ensanchan el intervalo.",
     "Aucune date n’est imputée : une borne non observée reste ouverte et un I ou un SV ne font qu’élargir l’intervalle."),
    ("D describe la primera lámina de una rama visible desde el camino, no el árbol ni la copa.",
     "D décrit le premier limbe d’un rameau visible depuis le chemin, non l’arbre ni le houppier."),
    ("Las franjas se describen una junto a otra; no hay contraste confirmatorio ni gradiente con la altitud.",
     "Les tranches sont décrites côte à côte ; ni contraste confirmatoire ni gradient avec l’altitude."),
    ("Las regiones no se suman ni se comparan entre sí.", "Les régions ne sont ni additionnées ni comparées entre elles."),
    ("El estimador de Turnbull no se calcula: el mínimo de intervalos completos está sin fijar en el protocolo.",
     "L’estimateur de Turnbull n’est pas calculé : le minimum d’intervalles complets n’est pas fixé par le protocole."),
    ("El verdor de un rodal no se traslada a una yema, y ninguna predicción de franja se asigna a una rama.",
     "Le verdissement d’un peuplement n’est pas reporté sur un bourgeon, et aucune prédiction de tranche n’est attribuée à un rameau."),
    ("Un ensayo con datos sintéticos no prueba el campo, un dispositivo ni una predicción futura.",
     "Un essai sur données synthétiques ne prouve ni le terrain, ni un appareil, ni une prédiction future."),
)


def build_report(ds, *, lang: str = "es", level: str = "agregado", date: str | None = None, sealed: dict | None = None) -> dict:
    """The whole report as data. Refuses invalid data: a report is never built over rejected rows."""
    if lang not in LANGS:
        raise ValueError(f"language: {lang!r} (es or fr)")
    if level not in LEVELS:
        raise ValueError(f"level: {level!r} ({' or '.join(LEVELS)})")
    ds.require_valid()
    private = level == "privado"
    warnings = ds.warnings()
    files = [{"intercambio": k, **ds.sources[k]} for k in S.KINDS if k in ds.sources]
    report = {
        "informe": "viriditas", "idioma": lang, "nivel": level,
        "datos": "sinteticos" if ds.synthetic else "reales" if ds.synthetic is False else "sin_determinar",
        "rotulo": TEXT["synthetic"][LANGS.index(lang)] if ds.synthetic else "",
        "protocolo": {"version": S.PROTOCOL_VERSION,
                      "estado": "sellado_localmente" if sealed else "para_revision_no_registrado_ni_sellado",
                      "sello": {"sellado": sealed["sealed_at"], "sha256": sealed["sha256"], "alcance": sealed.get("scope", "")} if sealed else None},
        "motor": {"nombre": "terra.viriditas", "version": S.ENGINE_VERSION},
        "fecha_informe": date,
        "manifiesto": {"archivos": files, "no_aportados": [k for k in S.KINDS if k not in ds.sources], "no_leidos": list(ds.ignored),
                       "huella_conjunto": fingerprint([[f["intercambio"], f["sha256"]] for f in files])},
        "validacion": {"errores": 0, "avisos": len(warnings),
                       "avisos_por_codigo": dict(sorted(collections.Counter(i.code for i in warnings).items())),
                       "avisos_texto": {i.code: generic_reason(i.code, lang) for i in warnings}},
        "correcciones": copy.deepcopy(ds.corrections),
        "resumen": None, "concordancia": None, "predicciones": None, "satelite": None,
        "limites": [pair[LANGS.index(lang)] for pair in LIMITS],
    }
    core = all(ds.has(k) for k in ("series", "turnos", "visitas"))
    if core:
        report["resumen"] = summarise(ds)
        if ds.has("segunda_lectura"):
            report["concordancia"] = agreement(ds)
        if ds.has("predicciones"):
            report["predicciones"] = evaluate_predictions(ds, sealed)
    if ds.has("satelite_rodal"):
        report["satelite"] = stand_summary(ds)
    report["exclusiones"] = _exclusions(ds, report)
    if private:
        report["privado"] = {
            "intervalos": list(ds.intervals().values()) if ds.has("visitas") else [],
            "avisos": [i.as_dict(lang) for i in warnings],
        }
    else:
        _strip_individual(report)
    return report


def _exclusions(ds, report: dict) -> list[dict]:
    """Everything left out of a figure or kept apart, by region, with its count. Nothing is dropped in silence."""
    out = []
    for region in (report["resumen"] or {}).get("regiones", []):
        t = region["total_region"]
        out += [
            {"region": region["region"], "que": "series_retenidas", "n": t["retenidas"]["n"], "detalle": t["retenidas"]["motivos"]},
            {"region": region["region"], "que": "series_sustitutas_aparte", "n": t["sustitutas"]["n"], "detalle": {}},
            {"region": region["region"], "que": "series_sin_informacion", "n": t["intervalos"]["sin_informacion"], "detalle": {}},
            {"region": region["region"], "que": "visitas_i", "n": t["esfuerzo"]["visitas"]["i"], "detalle": {}},
            {"region": region["region"], "que": "turnos_sv", "n": t["esfuerzo"]["turnos"]["sv"], "detalle": {}},
            {"region": region["region"], "que": "turnos_pendientes", "n": t["esfuerzo"]["turnos"]["pendientes"], "detalle": {}},
            {"region": region["region"], "que": "visitas_sin_minutos", "n": t["esfuerzo"]["minutos"]["visitas_sin_minutos"], "detalle": {}},
        ]
    duplicated = sum(i.code == "fila_duplicada" for i in ds.warnings())
    out.append({"region": "", "que": "filas_duplicadas_identicas", "n": duplicated, "detalle": {}})
    if report["predicciones"]:
        out.append({"region": "", "que": "predicciones_excluidas", "n": report["predicciones"]["excluidas"],
                    "detalle": report["predicciones"]["motivos_exclusion"]})
    if report["satelite"] is not None:
        out.append({"region": "", "que": "escenas_de_satelite_sin_valor", "n": sum(s["huecos"] for s in report["satelite"]), "detalle": {}})
        out.append({"region": "", "que": "rodales_no_evaluables", "n": sum(not s["evaluable"] for s in report["satelite"]), "detalle": {}})
    return out


def _strip_individual(report: dict) -> None:
    """Aggregated level: remove everything that points at one observation, one person, one plot or free text."""
    for region in (report["resumen"] or {}).get("regiones", []):
        for block in [region["total_region"], *region["franjas"]]:
            block["esfuerzo"].pop("motivos_i", None)
            block.pop("parcelas", None)
    if report["correcciones"]:
        k = report["correcciones"]
        k.pop("aplicadas")                                                  # free text and personal codes
        k["series_que_cambian"] = len(k["series_que_cambian"])
    if report["concordancia"]:
        c = report["concordancia"]
        c["desacuerdos"] = dict(sorted(collections.Counter(d["situacion"] for d in c["desacuerdos"]).items()))
        c["retenidas_sin_segunda_lectura"] = len(c["retenidas_sin_segunda_lectura"])
    if report["predicciones"]:
        for p in report["predicciones"]["predicciones"]:
            if p["comparacion"]:
                p["comparacion"].pop("detalle", None)
    # stand["motivos_hueco"] stays {closed reason: count}: the same type at every level, and no free text of any person


def interval_text(last: str, first: str) -> str:
    """(last without D, first with D]; an open end is written open, and no information is no interval."""
    if last and first:
        return f"({last}, {first}]"
    if first:
        return f"(—, {first}]"
    if last:
        return f"({last}, —)"
    return "—"


def render_json(report: dict) -> str:
    return json.dumps(report, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


def _table(head: list[str], rows: list[list]) -> list[str]:
    cell = lambda x: "—" if x is None or x == "" else str(x).replace("|", "/")   # noqa: E731
    return ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(cell(c) for c in r) + " |" for r in rows] + [""]


def render_markdown(report: dict) -> str:
    """Markdown in the language of the report."""
    i = LANGS.index(report["idioma"])
    t = lambda key: TEXT[key][i]                                            # noqa: E731
    val = lambda code: VALUE.get(code, (code, code))[i]                     # noqa: E731
    sep = ": " if i == 0 else " : "                                           # French puts a space before the colon
    pairs = lambda d: ", ".join(f"{val(k)}{sep}{n}" for k, n in d.items()) if d else "—"   # noqa: E731
    out = [f"# {t('title')}", ""]
    if report["datos"] == "sinteticos":
        out += [f"> **{report['rotulo']}**", ""]
    elif report["datos"] == "sin_determinar":
        out += [f"> {t('unknown_origin')}", ""]
    seal = report["protocolo"]["sello"]
    status = t("status_sealed").format(at=seal["sellado"], sha=seal["sha256"]) if seal else t("status_open")
    out += [f"- {t('protocol')}{sep}{t('version')} {report['protocolo']['version']} · {t('status')}{sep}{status}",
            f"- {t('engine')}{sep}{report['motor']['nombre']} {report['motor']['version']}"]
    if report["fecha_informe"]:
        out.append(f"- {t('date')}{sep}{report['fecha_informe']}")
    out += [f"- {t('level')}{sep}{t('level_' + report['nivel'])}", ""]
    n = 0
    def h(key):
        nonlocal n
        n += 1
        out.extend([f"## {n}. {t(key)}", ""])

    h("h_manifest")
    m = report["manifiesto"]
    out += _table([t("exchange"), t("file"), t("rows"), t("bytes"), "SHA-256"],
                  [[f["intercambio"], f["nombre"], f["filas"], f["bytes"], f["sha256"]] for f in m["archivos"]])
    if m["no_aportados"]:
        out += [f"{t('not_given')}{sep}{', '.join(m['no_aportados'])}.", ""]
    if m["no_leidos"]:
        out += [f"{t('not_read')}{sep}{', '.join(m['no_leidos'])}.", ""]
    out += [f"{t('set_hash')}{sep}`{m['huella_conjunto']}`", ""]

    h("h_validation")
    v = report["validacion"]
    out += [f"{t('errors')}{sep}{v['errores']} · {t('warnings')}{sep}{v['avisos']}", ""]
    if v["avisos_por_codigo"]:
        out += _table([t("code"), t("n"), t("reason")], [[c, k, v["avisos_texto"].get(c, "")] for c, k in v["avisos_por_codigo"].items()])

    k = report["correcciones"]
    if k:
        h("h_corrections")
        changed = k["series_que_cambian"]
        out += [f"{t('corrections_n')}{sep}{k['n']} ({pairs(k['por_campo'])}) · {t('corrections_series')}{sep}"
                f"{changed if isinstance(changed, int) else len(changed)}", "", f"{t('corrections_hash')}{sep}`{k['huella']}`", ""]
        if "aplicadas" in k:
            out += _table([t("correction"), t("instant"), t("author"), t("record"), t("field"), t("before"), t("after"), t("reason")],
                          [[a["correccion_id"], a["instante"], a["autor"], f"{a['intercambio']} · {a['clave']}", a["campo"],
                            a["valor_anterior"] or "—", a["valor_nuevo"] or "—", a["motivo"]] for a in k["aplicadas"]])
            span = lambda r: "—" if r is None else (f"{interval_text(r['ultimo_sin_d'], r['primero_con_d'])} · {val(r['tipo'])}"   # noqa: E731
                                                    + (f" · {val(r['motivo_retencion'])}" if r["retenida"] == "si" else ""))
            if changed:
                out += _table([t("series"), t("before"), t("after")], [[x["serie_id"], span(x["antes"]), span(x["despues"])] for x in changed])
        out += [t("corrections_note"), ""]

    summary = report["resumen"]
    if summary:
        h("h_intervals")
        out += [f"{t('universe')}{sep}{t('universe_text')}. {t('denominator')}{sep}{t('denominator_text')}.", ""]
        for region in summary["regiones"]:
            out += [f"### {t('region')} {region['region']} · {t('role_' + region['papel'])}", ""]
            rows = []
            for b in region["franjas"]:
                k = b["intervalos"]
                rows.append([b["franja"], b["series"]["universo"], b["arboles"], b["sustitutas"]["n"], b["retenidas"]["n"], b["elegibles"]["n"],
                             k["completo"], k["censura_izquierda"], k["censura_derecha"], k["sin_informacion"],
                             ", ".join(map(str, b["amplitudes"]["valores"]))])
            out += _table([t("band"), t("series_universe"), t("trees"), t("substitutes"), t("held"), t("eligible"), t("complete"),
                           t("left"), t("right"), t("no_info"), t("widths")], rows)
            held = region["total_region"]["retenidas"]["motivos"]
            if held:
                out += [f"{t('held_reasons')}{sep}{pairs(held)}.", ""]
            out += [f"{t('between_bands')}{sep}{t('single_band') if region['comparacion_entre_franjas'].startswith('no aplicable') else t('descriptive')}. "
                    f"{t('gradient')}", ""]

        h("h_effort")
        out += [t("effort_universe"), ""]
        for region in summary["regiones"]:
            rows = []
            for b in region["franjas"]:
                e = b["esfuerzo"]
                o = e["visitas"]["por_origen"]
                rows.append([b["franja"], e["turnos"]["previstos"], e["turnos"]["visitados"], e["turnos"]["sv"], e["turnos"]["pendientes"],
                             e["visitas"]["total"], e["visitas"]["validas"], e["visitas"]["i"],
                             f"{o['turno']} / {o['sugerida']} / {o['espontanea']}",
                             f"{e['minutos']['suma']} ({e['minutos']['visitas_con_minutos']})"])
            out += [f"### {t('region')} {region['region']}", ""]
            out += _table([t("band"), t("turns"), t("visited"), t("sv"), t("pending"), t("visits"), t("valid"), t("i"), t("origin"), t("minutes")], rows)

        h("h_damage")
        for region in summary["regiones"]:
            out += [f"### {t('region')} {region['region']}", ""]
            out += _table([t("band"), t("damaged"), t("kinds"), t("lost")],
                          [[b["franja"], f"{b['dano']['series_con_dano']} / {b['dano']['de']}", pairs({("no_evaluable_dano" if k == "no_evaluable" else k): n for k, n in b["dano"]["tipos"].items()}),
                            f"{b['ramas_perdidas']['n']} / {b['ramas_perdidas']['de']}"] for b in region["franjas"]])
        out += [t("damage_note"), ""]

    c = report["concordancia"]
    if c:
        h("h_agreement")
        for region in c["regiones"]:
            kappa = region["kappa"] if region["kappa"] is not None else f"{t('undefined')} ({val(region['kappa_no_definida'])})"
            cov = region["cobertura"]
            out += [f"### {t('region')} {region['region']}", "",
                    f"{t('readings')}{sep}{region['n']} · {t('agreements')}{sep}{region['acuerdos']} · {t('percent')}{sep}"
                    f"{region['porcentaje_acuerdo'] if region['porcentaje_acuerdo'] is not None else '—'} · {t('kappa')}{sep}{kappa} · "
                    f"{t('coverage')}{sep}{cov['visitas_con_segunda_lectura']} / {cov['de']}", ""]
            if region["n"]:
                out += [t("matrix"), ""]
                out += _table([""] + list(c["categorias"]), [[a] + [region["matriz"][a][b] for b in c["categorias"]] for a in c["categorias"]])
        d = c["desacuerdos"]
        if isinstance(d, dict):
            out += [f"{t('disagreements')}{sep}{pairs(d)}.", f"{t('held_unread')}{sep}{c['retenidas_sin_segunda_lectura']}.", ""]
        else:
            if d:
                out += _table([t("visits"), t("series"), "1", "2", "3", t("situation")],
                              [[x["visita_id"], x["serie_id"], x["original"], x["segunda"], x["tercera"], val(x["situacion"])] for x in d])
            out += [f"{t('held_unread')}{sep}" + (", ".join(f"{x['serie_id']} ({', '.join(x['visitas_sin_lectura'])})"
                                                        for x in c["retenidas_sin_segunda_lectura"]) or "—") + ".", ""]
        out += [t("no_threshold"), ""]

    p = report["predicciones"]
    if p:
        h("h_predictions")
        seal_text = t("seal_ok").format(at=p["sello"]["sellado"]) if p["sello"]["estado"] == "verificado" else t("seal_none")
        out += [f"{t('emitted')}{sep}{p['emitidas']} · {t('valid_p')}{sep}{p['validas']} · {t('excluded')}{sep}{p['excluidas']}"
                + (f" ({pairs(p['motivos_exclusion'])})" if p["motivos_exclusion"] else ""), f"{t('seal')}{sep}{seal_text}.", ""]
        rows = []
        for x in p["predicciones"]:
            k = x["comparacion"]
            if k:
                cens = {q: k["censura_izquierda"][q] + k["censura_derecha"][q] for q in ("n", "compatible_extremo_conocido")}
                dist = sorted(k["completos"]["distancias_dias"] + k["censura_izquierda"]["distancias_dias"] + k["censura_derecha"]["distancias_dias"])
                rows.append([x["prediccion_id"], f"{x['region']} / {x['franja']}", x["emitida"], x["d_predicho"], val("valida"),
                             f"{k['completos']['dentro']} / {k['completos']['n']}", f"{cens['compatible_extremo_conocido']} / {cens['n']}",
                             ", ".join(map(str, dist)), f"{k['aparte']['retenidas']} / {k['aparte']['sustitutas']}"])
            else:
                rows.append([x["prediccion_id"], f"{x['region']} / {x['franja']}", x["emitida"], x["d_predicho"],
                             f"{val('excluida')}{sep}{'; '.join(val(r) for r in x['motivos_exclusion'])}", None, None, None, None])
        out += _table([t("prediction"), f"{t('region')} / {t('band')}", t("emitted_at"), t("predicted"), t("state"), t("inside"),
                       t("known_end"), t("distances"), t("apart")], rows)
        out += [t("prediction_note"), ""]

    s = report["satelite"]
    if s is not None:
        h("h_satellite")
        out += _table([t("stand"), f"{t('region')} / {t('band')}", t("scenes"), t("useful"), t("gaps"), t("index"), t("values"),
                       t("stand_state"), t("stand_date")],
                      [[x["rodal_id"], f"{x['region']} / {x['franja']}", x["escenas"], x["utiles"],
                        x["huecos"] if not x["motivos_hueco"]
                        else f"{x['huecos']} ({', '.join(f'{k}: {n}' for k, n in x['motivos_hueco'].items())})",
                        ", ".join(x["indice"]), ", ".join(f"{q['fecha_escena']}: {q['valor_mediana']}" for q in x["valores"]),
                        val(x["estado"]), t("not_computed")] for x in s])
        out += [t("satellite_note"), ""]

    h("h_exclusions")
    out += _table([t("region"), t("what"), t("n"), t("reason")],
                  [[x["region"], val(x["que"]), x["n"], pairs(x["detalle"]) if x["detalle"] else ""] for x in report["exclusiones"]])

    h("h_limits")
    out += [f"- {line}" for line in report["limites"]] + [""]

    private = report.get("privado")
    if private:
        out += [f"## {t('h_private')}", ""]
        out += _table([t("series"), t("interval"), t("kind"), t("instants"), t("zone"), t("valid"), t("i"), "SV", t("damage"), t("held")],
                      [[r["serie_id"], interval_text(r["ultimo_sin_d"], r["primero_con_d"]), val(r["tipo"]),
                        interval_text(r["ultimo_sin_d_instante"], r["primero_con_d_instante"]), r["zona_horaria"],
                        r["visitas_validas"], r["visitas_i"], r["turnos_sv"],
                        ", ".join(val("no_evaluable_dano" if k == "no_evaluable" else k) for k in r["dano_tipos"]),
                        val(r["motivo_retencion"]) if r["retenida"] == "si" else ""] for r in private["intervalos"]])
        if summary:
            reasons = collections.Counter()
            for region in summary["regiones"]:
                reasons.update(region["total_region"]["esfuerzo"].get("motivos_i", {}))
            if reasons:
                out += [f"## {t('h_private_i')}", ""] + _table([t("reason"), t("n")], [[k, n] for k, n in sorted(reasons.items())])
        if private["avisos"]:
            out += [f"## {t('h_private_findings')}", ""]
            out += _table([t("file"), t("rows"), t("code"), t("reason")],
                          [[a["archivo"], a["linea"], a["codigo"], f"{a['registro']}: {a['motivo']}"] for a in private["avisos"]])
    return "\n".join(out).rstrip("\n") + "\n"


def render(report: dict, fmt: str = "md") -> str:
    if fmt == "json":
        return render_json(copy.deepcopy(report))
    if fmt == "md":
        return render_markdown(report)
    raise ValueError(f"format: {fmt!r} (md or json)")
