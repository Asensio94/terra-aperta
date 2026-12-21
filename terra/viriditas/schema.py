"""Exchange contracts of Viriditas: the eight CSV templates of the design package (viriditas-2027/plantillas), their
columns, relations and closed vocabularies.

Where a value comes from:
- columns, states, damages, interval kinds, hold reasons, analysis groups and the forbidden-column pattern are the
  package's (01-protocolo.md, plantillas/, herramientas/comprobar.py);
- ORIGINS, VISIBILITY and the «pendiente» turn result are not listed by the package: they are this engine's reading
  of ENCARGO-VIRIDITAS §3 («separar programadas, espontáneas y sugeridas») and of the synthetic examples, and are
  marked as such in the dictionary (python -m terra.viriditas vocabulario).

No threshold, rate or date lives here: every value the protocol leaves as «[fijar]» stays a required argument.
"""
from __future__ import annotations

import re

PROTOCOL_VERSION = "1.0"          # 01-protocolo.md: «Versión 1.0 para revisión»; not registered, not sealed
ENGINE_VERSION = "2.0"

TEMPLATES: dict[str, tuple[str, ...]] = {
    "series": ("serie_id", "region", "franja", "orientacion", "borde", "parcela", "arbol", "rama", "foto_referencia_id",
               "reconocimiento_previo", "fecha_alta", "fecha_cierre", "motivo_cierre", "serie_previa", "analisis"),
    "turnos": ("turno_id", "serie_id", "fecha_prevista", "orden_franja", "resultado", "visita_id", "motivo_sv"),
    "visitas": ("visita_id", "serie_id", "fecha", "hora_local", "zona_horaria", "origen", "minutos", "visibilidad", "estado",
                "motivo_i", "dano", "rama_perdida", "foto_general_id", "foto_detalle_id", "observador"),
    "fotos": ("foto_id", "visita_id", "tipo", "metadatos_retirados", "revision_visual", "conservar"),
    "segunda_lectura": ("lectura_id", "foto_id", "visita_id", "lector", "ciega", "estado_lectura", "ronda"),
    "intervalos": ("serie_id", "ultimo_sin_d", "primero_con_d", "tipo", "visitas_validas", "visitas_i", "turnos_sv", "dano",
                   "retenida", "motivo_retencion"),
    "predicciones": ("prediccion_id", "region", "franja", "emitida", "modelo_version", "huella_entradas", "fuente_meteo",
                     "d_predicho", "valida", "motivo_exclusion"),
    "satelite_rodal": ("rodal_id", "region", "franja", "fecha_escena", "nivel", "fraccion_despejada", "motivo_exclusion",
                       "indice", "valor_mediana", "mezcla_cubiertas"),
}
KINDS = tuple(TEMPLATES)
KEYS = {"series": "serie_id", "turnos": "turno_id", "visitas": "visita_id", "fotos": "foto_id",
        "segunda_lectura": "lectura_id", "intervalos": "serie_id", "predicciones": "prediccion_id", "satelite_rodal": "rodal_id"}

# How the files point at each other (child column -> parent file). intervalos is derived: recomputed on import.
RELATIONS = (
    ("turnos.serie_id", "series.serie_id"), ("turnos.visita_id", "visitas.visita_id"),
    ("visitas.serie_id", "series.serie_id"), ("visitas.foto_general_id", "fotos.foto_id"),
    ("visitas.foto_detalle_id", "fotos.foto_id"), ("fotos.visita_id", "visitas.visita_id"),
    ("segunda_lectura.foto_id", "fotos.foto_id"), ("segunda_lectura.visita_id", "visitas.visita_id"),
    ("series.serie_previa", "series.serie_id"), ("intervalos.serie_id", "series.serie_id"),
    ("predicciones.(region, franja)", "series.(region, franja)"), ("satelite_rodal.(region, franja)", "series.(region, franja)"),
)

VALID_STATES = ("A", "B", "C", "D")              # count for the interval
STATES = VALID_STATES + ("I",)                   # I: visited, not verifiable, reason required. SV is not a state
DAMAGE = ("ninguno", "helada", "ramoneo", "rotura", "otro", "no_evaluable")
YES_NO = ("si", "no")
TURN_RESULTS = ("visitado", "SV", "pendiente")   # «pendiente» (engine): a turn whose date has not been resolved yet
ORIGINS = ("turno", "sugerida", "espontanea")    # engine vocabulary: scheduled, suggested, spontaneous
VISIBILITY = ("buena", "parcial", "nula")        # engine vocabulary; the package examples use «buena» and «nula»
PHOTO_KINDS = ("general", "detalle")
RECOGNITION = ("reconocida", "dudosa", "no reconocida")   # 04-validacion-foto-satelite.md, «Foto de referencia»
ANALYSIS = ("principal", "aparte", "replica")
INTERVAL_KINDS = ("completo", "censura_izquierda", "censura_derecha", "sin_informacion")
HOLD_REASONS = ("", "retroceso", "incoherencia_post_d", "orden_indeterminado")
READING_ROUNDS = ("2", "3")                      # second blind reading; third reading of disagreements
SATELLITE_LEVEL = "L2A"
UNSET = "[fijar]"                                # the package's marker for a decision still open

# Synthetic data are labelled twice in the package: series start with F-, files with FICTICIO_.
SYNTHETIC_SERIES_PREFIX = "F-"
SYNTHETIC_FILE_PREFIX = "FICTICIO_"

# Regions closed for real work until the coordination confirms access, beeches and capacity (ENCARGO §3, decisions).
# Synthetic series may use them; a replica never enters the main analysis.
DISABLED_FOR_REAL_WORK = {"SGL": {"es": "Saint-Germain-en-Laye", "fr": "Saint-Germain-en-Laye"}}
REPLICA_REGIONS = ("SGL",)

# Same pattern as the design checker (herramientas/comprobar.py): location, identity and imputation never travel.
FORBIDDEN = re.compile(r"(lat|lon|coord|utm|gps|x_|y_|nombre|email|telefono|dia_central|punto_medio|imput)", re.I)
FORBIDDEN_LOCATION = re.compile(r"(lat|lon|coord|utm|gps|x_|y_)", re.I)
FORBIDDEN_IDENTITY = re.compile(r"(nombre|email|telefono)", re.I)
# The satellite measures a stand: no column may tie a scene to a series, a visit, a tree, a branch or a bud.
SATELLITE_FORBIDDEN_UNITS = ("serie_id", "visita_id", "arbol", "rama", "yema")

DATE = re.compile(r"\d{4}-\d{2}-\d{2}\Z")
TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d\Z")
INSTANT = re.compile(r"\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?\Z")
ZONE = re.compile(r"[A-Za-z_]+(/[A-Za-z0-9_+\-]+)+\Z|UTC\Z")
LOCAL_CODE = re.compile(r"[A-Za-z0-9][A-Za-z0-9\-]{1,23}\Z")     # local codes only: no names, no addresses
SHA256 = re.compile(r"[0-9a-f]{64}\Z")

VOCABULARY = {
    "visitas.estado": (STATES, "package"), "visitas.dano": (DAMAGE, "package"), "visitas.rama_perdida": (YES_NO, "package"),
    "visitas.origen": (ORIGINS, "engine"), "visitas.visibilidad": (VISIBILITY, "engine"),
    "turnos.resultado": (TURN_RESULTS, "package + engine (pendiente)"),
    "fotos.tipo": (PHOTO_KINDS, "package"), "fotos.metadatos_retirados": (YES_NO, "package"),
    "segunda_lectura.ciega": (("si",), "package"), "segunda_lectura.estado_lectura": (STATES, "package"),
    "segunda_lectura.ronda": (READING_ROUNDS, "package"),
    "series.reconocimiento_previo": (RECOGNITION, "package"), "series.analisis": (ANALYSIS, "package"),
    "intervalos.tipo": (INTERVAL_KINDS, "package"), "intervalos.motivo_retencion": (HOLD_REASONS, "package"),
    "intervalos.dano": (YES_NO, "package"), "intervalos.retenida": (YES_NO, "package"),
    "predicciones.valida": (YES_NO, "package"), "satelite_rodal.nivel": ((SATELLITE_LEVEL,), "package"),
    "satelite_rodal.mezcla_cubiertas": (YES_NO, "package"),
}


def template_header(kind: str) -> str:
    return ",".join(TEMPLATES[kind]) + "\n"
