"""Corrections with a trail. A correction never edits an exchange file: it is a line in a separate, versioned log that
says which cell changes, what it held, what it holds now, why, who says so and when. The engine applies the log in
memory, validates the corrected campaign with the same rules as any other, recalculates the intervals and reports
what changed, cell by cell and series by series.

The log is complementary metadata, not one of the eight exchanges of the design package (its format is a decision of
this engine). JSON:

    {"formato": "viriditas-correcciones", "version": 1,
     "correcciones": [{"correccion_id": "K-001", "intercambio": "visitas", "clave": "V009", "campo": "estado",
                       "valor_anterior": "B", "valor_nuevo": "C", "motivo": "…", "autor": "OBS-02",
                       "instante": "2027-04-06T18:00"}]}

Rules: every field is mandatory; `valor_anterior` must be what the cell holds when the correction is applied (so a
log cannot hide what was there); keys and derived intervals cannot be corrected; rows are neither added nor removed;
one rejected correction rejects the whole log and nothing is applied.
"""
import copy

from . import schema as S
from .forecast import fingerprint
from .validation import Dataset, is_instant

FORMAT, VERSION = "viriditas-correcciones", 1
FIELDS = ("correccion_id", "intercambio", "clave", "campo", "valor_anterior", "valor_nuevo", "motivo", "autor", "instante")
CORRECTABLE = tuple(k for k in S.KINDS if k != "intervalos")
REASONS = {
    "formato_desconocido": ("el registro no es «viriditas-correcciones» versión 1", "le journal n’est pas « viriditas-correcciones » version 1"),
    "campo_ausente": ("falta un campo obligatorio de la corrección", "il manque un champ obligatoire de la correction"),
    "id_repetido": ("identificador de corrección repetido", "identifiant de correction répété"),
    "sin_motivo": ("corrección sin motivo", "correction sans raison"),
    "autor_invalido": ("el autor debe ser un código personal, no un nombre", "l’auteur doit être un code personnel, pas un nom"),
    "instante_invalido": ("instante no válido (AAAA-MM-DDTHH:MM)", "instant non valide (AAAA-MM-JJTHH:MM)"),
    "intervalo_es_derivado": ("un intervalo es derivado: se recalcula, no se corrige", "un intervalle est dérivé : il est recalculé, pas corrigé"),
    "intercambio_desconocido": ("intercambio desconocido o no aportado", "échange inconnu ou non fourni"),
    "registro_inexistente": ("no existe el registro que se quiere corregir", "l’enregistrement à corriger n’existe pas"),
    "campo_desconocido": ("la columna no existe en ese intercambio", "la colonne n’existe pas dans cet échange"),
    "clave_no_corregible": ("la clave de un registro no se corrige", "la clé d’un enregistrement ne se corrige pas"),
    "sin_cambio": ("el valor nuevo es igual al anterior", "la nouvelle valeur est égale à l’ancienne"),
    "valor_anterior_no_coincide": ("el valor anterior declarado no es el que hay", "la valeur précédente déclarée n’est pas celle en place"),
    "lectura_con_errores": ("los archivos no se han podido leer: corrija antes el archivo", "les fichiers n’ont pas pu être lus : corrigez d’abord le fichier"),
}


class CorrectionError(ValueError):
    """The log is refused whole. `rejected` holds (correccion_id, code, detail) for every refused line."""

    def __init__(self, rejected: list[tuple[str, str, str]]):
        self.rejected = rejected
        super().__init__("; ".join(f"{cid or '—'} [{code}] {REASONS[code][0]} / {REASONS[code][1]}" + (f" ({detail})" if detail else "")
                                   for cid, code, detail in rejected))


def _key(kind: str, row: dict) -> str:
    return f"{row['rodal_id']}|{row['fecha_escena']}" if kind == "satelite_rodal" else row[S.KEYS[kind]]


def _key_columns(kind: str) -> tuple:
    return ("rodal_id", "fecha_escena") if kind == "satelite_rodal" else (S.KEYS[kind],)


def _snapshot(ds: Dataset) -> dict:
    if not (ds.valid and ds.has("visitas")):
        return {}
    return {sid: {k: r[k] for k in ("ultimo_sin_d", "primero_con_d", "tipo", "retenida", "motivo_retencion")} for sid, r in ds.intervals().items()}


def apply_corrections(ds: Dataset, log: dict) -> Dataset:
    """A new Dataset with the log applied and validated again; `ds` is left untouched. The result carries the trail in
    `.corrections`. Satellite rows are addressed as «rodal_id|fecha_escena»."""
    if not isinstance(log, dict) or log.get("formato") != FORMAT or log.get("version") != VERSION or not isinstance(log.get("correcciones"), list):
        raise CorrectionError([("", "formato_desconocido", "")])
    if any(i.severity == "error" for i in ds.read_issues):
        raise CorrectionError([("", "lectura_con_errores", "")])
    rejected, seen, entries = [], set(), []
    for n, c in enumerate(log["correcciones"]):
        cid = str(c.get("correccion_id", "")) if isinstance(c, dict) else ""
        missing = [f for f in FIELDS if not isinstance(c, dict) or not isinstance(c.get(f), str)
                   or (f not in ("valor_anterior", "valor_nuevo", "motivo") and not c[f].strip())]
        if missing:
            rejected.append((cid, "campo_ausente", ", ".join(missing)))
            continue
        for bad, code in ((cid in seen, "id_repetido"), (not c["motivo"].strip(), "sin_motivo"),
                          (not S.LOCAL_CODE.match(c["autor"]), "autor_invalido"), (not is_instant(c["instante"]), "instante_invalido")):
            if bad:
                rejected.append((cid, code, ""))
        seen.add(cid)
        entries.append((c["instante"], n, c))
    tables = copy.deepcopy(ds.tables)
    index = {kind: {_key(kind, r): r for r in rows} for kind, rows in tables.items()}
    applied = []
    for _, _, c in sorted(entries, key=lambda e: e[:2]):                    # by instant; the log order breaks ties
        cid, kind, field = c["correccion_id"], c["intercambio"], c["campo"]
        before, after = c["valor_anterior"].strip(), c["valor_nuevo"].strip()
        row = index.get(kind, {}).get(c["clave"])
        code = ("intervalo_es_derivado" if kind == "intervalos" else "intercambio_desconocido" if kind not in CORRECTABLE or kind not in tables
                else "registro_inexistente" if row is None else "campo_desconocido" if field not in S.TEMPLATES[kind]
                else "clave_no_corregible" if field in _key_columns(kind) else "sin_cambio" if before == after
                else "valor_anterior_no_coincide" if row[field] != before else "")
        if code:
            rejected.append((cid, code, f"{row[field]!r}" if code == "valor_anterior_no_coincide" else ""))
            continue
        row[field] = after
        applied.append({k: c[k].strip() for k in FIELDS})
    if rejected:
        raise CorrectionError(rejected)
    out = Dataset()
    out.tables, out.sources, out.ignored = tables, copy.deepcopy(ds.sources), list(ds.ignored)
    out.read_issues = list(ds.read_issues)
    out.issues = list(ds.read_issues)
    out._validate()
    before, after = _snapshot(ds), _snapshot(out)
    out.corrections = {
        "formato": FORMAT, "version": VERSION, "n": len(applied), "huella": fingerprint(log), "aplicadas": applied,
        "por_campo": _count(f"{a['intercambio']}.{a['campo']}" for a in applied),
        "archivos": "sin modificar: las correcciones se aplican en memoria y los archivos conservan su huella",
        "antes_valido": ds.valid, "despues_valido": out.valid,
        "series_que_cambian": [{"serie_id": sid, "antes": before.get(sid), "despues": after.get(sid)}
                               for sid in sorted(set(before) | set(after)) if before.get(sid) != after.get(sid)],
    }
    return out


def _count(items) -> dict:
    out = {}
    for item in items:
        out[item] = out.get(item, 0) + 1
    return dict(sorted(out.items()))
