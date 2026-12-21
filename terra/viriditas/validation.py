"""Reading and validation of the Viriditas exchanges: every file is read against its template, every row is checked,
and every rejection carries a stable code, the file, the line, the record and a legible reason in Spanish and French.

Nothing is repaired, filled in or overwritten here: an invalid file is refused whole, and what is refused is listed.
"""
from __future__ import annotations

import collections
import csv
import datetime
import hashlib
import io
from dataclasses import dataclass, field
from pathlib import Path
from typing import Mapping

from . import schema as S
from .messages import MESSAGES, kind_file


@dataclass
class Issue:
    severity: str                       # "error" (the dataset is refused) | "aviso" (kept, and reported)
    code: str
    kind: str = ""                      # exchange («visitas»), or "" for the dataset as a whole
    line: int | None = None             # physical line in the file (the header is line 1)
    key: str = ""                       # identifier of the record
    params: dict = field(default_factory=dict)

    def __post_init__(self):
        if self.code not in MESSAGES:
            raise KeyError(f"message without text: {self.code}")

    def reason(self, lang: str = "es") -> str:
        return MESSAGES[self.code][lang].format(**self.params)

    def text(self, lang: str = "es") -> str:
        where = [kind_file(self.kind)] if self.kind else []
        if self.line:
            where.append(("línea" if lang == "es" else "ligne") + f" {self.line}")
        if self.key:
            where.append(self.key)
        head = ("ERROR" if lang == "es" else "ERREUR") if self.severity == "error" else ("AVISO" if lang == "es" else "AVIS")
        return f"{head} [{self.code}] " + (", ".join(where) + ": " if where else "") + self.reason(lang)

    def as_dict(self, lang: str = "es") -> dict:
        return {"gravedad": self.severity, "codigo": self.code, "archivo": kind_file(self.kind) if self.kind else "",
                "linea": self.line, "registro": self.key, "motivo": self.reason(lang)}


class ValidationError(ValueError):
    """Raised when a computation is asked on data that did not pass validation. Carries the issues."""

    def __init__(self, issues: list[Issue]):
        self.issues = issues
        errors = [i for i in issues if i.severity == "error"]
        super().__init__(f"{len(errors)} validation error(s): " + " | ".join(i.text("es") for i in errors[:5])
                         + (" | …" if len(errors) > 5 else ""))


def is_date(text: str) -> bool:
    if not S.DATE.match(text or ""):
        return False
    try:
        datetime.date.fromisoformat(text)
    except ValueError:
        return False
    return True


def is_instant(text: str) -> bool:
    return bool(S.INSTANT.match(text or "")) and is_date(text[:10])


def detect_kind(header: list[str]) -> str | None:
    """Which template a header belongs to (None: a foreign file)."""
    cols = {c for c in header if c}
    if not cols:
        return None
    def score(kind):
        ref = set(S.TEMPLATES[kind])
        return len(cols & ref) / len(cols | ref)
    best = max(S.KINDS, key=score)
    return best if score(best) >= 0.5 else None


class Dataset:
    """The exchanges of one campaign, read and validated. `issues` holds every finding; `tables` only usable rows."""

    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.sources: dict[str, dict] = {}      # kind -> name, bytes, sha256, rows
        self.ignored: list[str] = []            # CSV files of the folder that are not one of the eight exchanges
        self.issues: list[Issue] = []
        self.synthetic: bool | None = None
        self.read_issues: list[Issue] = []      # what reading the files found, before any rule is applied
        self.corrections: dict | None = None    # trail of an applied corrections log (terra.viriditas.corrections)
        self._intervals = None

    # ---- loading ------------------------------------------------------------------------------------------------
    @classmethod
    def load(cls, paths: Mapping[str, Path | str]) -> "Dataset":
        ds = cls()
        for kind in S.KINDS:                     # fixed order: the report and the manifest never depend on dict order
            if kind in paths and paths[kind] is not None:
                ds._read(kind, Path(paths[kind]))
        unknown = sorted(set(paths) - set(S.KINDS))
        if unknown:
            raise KeyError(f"not a Viriditas exchange: {unknown}")
        ds._validate()
        return ds

    @classmethod
    def from_dir(cls, folder: Path | str) -> "Dataset":
        folder = Path(folder)
        paths, clash, taken = {}, [], set()
        for kind in S.KINDS:
            found = [p for p in (folder / f"{kind}.csv", folder / f"{S.SYNTHETIC_FILE_PREFIX}{kind}.csv") if p.is_file()]
            if len(found) > 1:
                clash.append(kind)
            elif found:
                paths[kind] = found[0]
                taken.add(found[0].name)
        ds = cls()
        if folder.is_dir():
            ds.ignored = sorted(p.name for p in folder.glob("*.csv") if p.name not in taken)
        for kind in S.KINDS:
            if kind in paths:
                ds._read(kind, paths[kind])
        for kind in clash:
            ds._add("error", "archivos_duplicados", kind)
        if not paths and not clash:
            ds._add("error", "sin_archivos", params={"carpeta": folder.name})
        ds._validate()
        return ds

    def _add(self, severity, code, kind="", row=None, key="", params=None, **more):
        line = row.get("_line") if isinstance(row, dict) else row
        self.issues.append(Issue(severity, code, kind, line, key, {**(params or {}), **more}))

    def _read(self, kind: str, path: Path) -> None:
        try:
            raw = path.read_bytes()
        except OSError:
            self._add("error", "archivo_ilegible", kind, params={"archivo": path.name})
            return
        self.sources[kind] = {"nombre": path.name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(), "filas": 0}
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            self._add("error", "no_utf8", kind)
            return
        reader = csv.reader(io.StringIO(text, newline=""))
        try:
            header = next(reader)
        except StopIteration:
            self._add("error", "archivo_vacio", kind)
            return
        header = [h.strip() for h in header]
        if not self._check_header(kind, header):
            return
        rows = []
        for cells in reader:
            if not any(c.strip() for c in cells):
                continue                                           # a blank line is not a record
            if len(cells) != len(header):
                self._add("error", "fila_mal_formada", kind, reader.line_num, params={"campos": len(cells), "esperados": len(header)})
                continue
            row = {h: c.strip() for h, c in zip(header, cells)}
            row["_line"] = reader.line_num
            rows.append(row)
        self.sources[kind]["filas"] = len(rows)
        self.tables[kind] = self._without_duplicates(kind, rows)

    def _check_header(self, kind: str, header: list[str]) -> bool:
        ok = True
        looks = detect_kind(header)
        if looks != kind:
            self._add("error", "archivo_ajeno", kind, params={"parece": kind_file(looks) if looks else "—"})
            return False
        expected = S.TEMPLATES[kind]
        for col, n in collections.Counter(header).items():
            if n > 1:
                self._add("error", "columna_repetida", kind, 1, params={"columna": col})
                ok = False
        for col in dict.fromkeys(header):
            if col in expected:
                continue
            ok = False
            if kind == "satelite_rodal" and col in S.SATELLITE_FORBIDDEN_UNITS:
                self._add("error", "satelite_por_serie", kind, 1, params={"columna": col})
            elif S.FORBIDDEN.search(col):
                code = ("columna_prohibida_ubicacion" if S.FORBIDDEN_LOCATION.search(col)
                        else "columna_prohibida_identidad" if S.FORBIDDEN_IDENTITY.search(col) else "columna_prohibida_imputacion")
                self._add("error", code, kind, 1, params={"columna": col})
            else:
                self._add("error", "columna_desconocida", kind, 1, params={"columna": col})
        for col in expected:
            if col not in header:
                self._add("error", "columna_ausente", kind, 1, params={"columna": col})
                ok = False
        return ok

    def _without_duplicates(self, kind: str, rows: list[dict]) -> list[dict]:
        """Identical repeated rows are dropped and reported; the same key with different content is a conflict."""
        key_of = (lambda r: (r["rodal_id"], r["fecha_escena"])) if kind == "satelite_rodal" else (lambda r: r[S.KEYS[kind]])
        seen, out = {}, []
        for row in rows:
            key = key_of(row)
            label = " · ".join(key) if isinstance(key, tuple) else key
            if not (label.replace(" · ", "")):
                self._add("error", "id_vacio", kind, row)
                continue
            content = {k: v for k, v in row.items() if k != "_line"}
            if key in seen:
                if seen[key] == content:
                    self._add("aviso", "fila_duplicada", kind, row, label)
                else:
                    self._add("error", "clave_duplicada", kind, row, label)
                continue
            seen[key] = content
            out.append(row)
        return out

    # ---- access -------------------------------------------------------------------------------------------------
    def has(self, kind: str) -> bool:
        return kind in self.tables

    def rows(self, kind: str) -> list[dict]:
        return self.tables.get(kind, [])

    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.severity == "error"]

    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.severity == "aviso"]

    @property
    def valid(self) -> bool:
        return not self.errors()

    def require_valid(self) -> "Dataset":
        if not self.valid:
            raise ValidationError(self.issues)
        return self

    def codes(self, severity: str = "error") -> list[str]:
        return sorted({i.code for i in self.issues if i.severity == severity})

    def series_of(self) -> dict[str, dict]:
        return {s["serie_id"]: s for s in self.rows("series")}

    def visits_by_series(self) -> dict[str, list[dict]]:
        by = collections.defaultdict(list)
        for v in self.rows("visitas"):
            by[v["serie_id"]].append(v)
        for vs in by.values():
            vs.sort(key=lambda v: (v["fecha"], v["hora_local"]))
        return by

    def intervals(self) -> dict[str, dict]:
        """Derived, never read from a file: one interval per series, with the instants kept in the detail."""
        from . import engine
        self.require_valid()
        if self._intervals is None:
            by = self.visits_by_series()
            sv = collections.Counter(t["serie_id"] for t in self.rows("turnos") if t["resultado"] == "SV")
            ids = [s["serie_id"] for s in self.rows("series")] if self.has("series") else sorted(set(by) | set(sv))
            self._intervals = {}
            for sid in ids:
                visits = [{"date": v["fecha"], "time": v["hora_local"], "state": v["estado"], "damage": v["dano"],
                           "id": v["visita_id"], "zone": v["zona_horaria"], "lost": v["rama_perdida"] == "si"} for v in by.get(sid, [])]
                self._intervals[sid] = {"serie_id": sid, **engine.interval_detail(visits, sv.get(sid, 0))}
        return self._intervals

    # ---- validation ---------------------------------------------------------------------------------------------
    def _validate(self) -> None:
        if not self.read_issues:
            self.read_issues = list(self.issues)
        self._synthetic_or_real()
        if self.has("series"):
            self._series()
        if self.has("visitas"):
            self._visits()
        if self.has("turnos"):
            self._turns()
        if self.has("fotos"):
            self._photos()
        if self.has("segunda_lectura"):
            self._readings()
        if self.has("predicciones"):
            self._predictions()
        if self.has("satelite_rodal"):
            self._satellite()
        if self.has("intervalos"):
            self._given_intervals()
        self.issues.sort(key=lambda i: (S.KINDS.index(i.kind) if i.kind in S.KINDS else -1, i.line or 0, i.code))

    def _synthetic_or_real(self) -> None:
        ids = [s["serie_id"] for s in self.rows("series")] or [v["serie_id"] for v in self.rows("visitas")] \
            or [t["serie_id"] for t in self.rows("turnos")]
        flags = {i.startswith(S.SYNTHETIC_SERIES_PREFIX) for i in ids if i}
        named = any(src["nombre"].startswith(S.SYNTHETIC_FILE_PREFIX) for src in self.sources.values())
        if flags == {True, False}:
            self._add("error", "mezcla_ficticio_real")
        elif flags == {False} and named:
            self._add("error", "ficticio_sin_prefijo")
        self.synthetic = True if flags == {True} else False if flags == {False} else (True if named else None)

    def _vocab(self, kind, row, col, allowed, code, key):
        if row[col] not in allowed:
            self._add("error", code, kind, row, key, columna=col, valor=row[col] or "∅", permitidos=", ".join(a for a in allowed if a))
            return False
        return True

    def _need(self, kind, row, cols, key):
        ok = True
        for col in cols:
            if not row[col]:
                self._add("error", "campo_vacio", kind, row, key, columna=col)
                ok = False
        return ok

    def _date(self, kind, row, col, key, required=True):
        if not row[col]:
            if required:
                self._add("error", "campo_vacio", kind, row, key, columna=col)
            return False
        if not is_date(row[col]):
            self._add("error", "fecha_invalida", kind, row, key, columna=col, valor=row[col])
            return False
        return True

    def _series(self) -> None:
        rows = self.rows("series")
        ids = {s["serie_id"] for s in rows}
        trees = collections.defaultdict(list)
        for s in rows:
            sid = s["serie_id"]
            self._need("series", s, ("region", "franja", "parcela", "arbol", "rama", "foto_referencia_id"), sid)
            opened = self._date("series", s, "fecha_alta", sid)
            closed = self._date("series", s, "fecha_cierre", sid, required=False)
            if opened and closed and s["fecha_cierre"] < s["fecha_alta"]:
                self._add("error", "cierre_antes_alta", "series", s, sid)
            if s["fecha_cierre"] and not s["motivo_cierre"]:
                self._add("error", "cierre_sin_motivo", "series", s, sid)
            if s["motivo_cierre"] and not s["fecha_cierre"]:
                self._add("error", "motivo_sin_cierre", "series", s, sid)
            recognition = s["reconocimiento_previo"].replace("_", " ")
            if not recognition:
                self._add("aviso", "reconocimiento_pendiente", "series", s, sid)
            elif recognition not in S.RECOGNITION:
                self._add("error", "vocabulario", "series", s, sid, columna="reconocimiento_previo", valor=s["reconocimiento_previo"],
                          permitidos=", ".join(S.RECOGNITION))
            elif recognition == "no reconocida":
                self._add("error", "rama_no_reconocida", "series", s, sid)
            elif recognition == "dudosa":
                self._add("aviso", "reconocimiento_dudoso", "series", s, sid)
            self._vocab("series", s, "analisis", S.ANALYSIS, "vocabulario", sid)
            previous = s["serie_previa"]
            if previous:
                if previous == sid:
                    self._add("error", "serie_previa_propia", "series", s, sid)
                elif previous not in ids:
                    self._add("error", "serie_previa_inexistente", "series", s, sid, previa=previous)
                if s["analisis"] != "aparte":
                    self._add("error", "sustituta_no_aparte", "series", s, sid)
            if s["region"] in S.REPLICA_REGIONS and s["analisis"] in ("principal", "aparte") and not previous:
                self._add("error", "replica_en_principal", "series", s, sid, region=s["region"])
            if s["region"] in S.DISABLED_FOR_REAL_WORK and not sid.startswith(S.SYNTHETIC_SERIES_PREFIX):
                self._add("error", "region_desactivada", "series", s, sid, region=S.DISABLED_FOR_REAL_WORK[s["region"]]["es"])
            if not previous and s["analisis"] != "aparte":
                trees[(s["region"], s["parcela"], s["arbol"])].append(s)
        for same in trees.values():
            for s in same[1:]:                       # one fixed branch per tree
                self._add("error", "arbol_repetido", "series", s, s["serie_id"], otra=same[0]["serie_id"])

    def _visits(self) -> None:
        rows = self.rows("visitas")
        series = self.series_of() if self.has("series") else None
        photos = {p["foto_id"]: p for p in self.rows("fotos")} if self.has("fotos") else None
        usable = collections.defaultdict(list)
        for v in rows:
            vid = v["visita_id"]
            if not v["serie_id"]:
                self._add("error", "campo_vacio", "visitas", v, vid, columna="serie_id")
            elif series is not None and v["serie_id"] not in series:
                self._add("error", "serie_huerfana", "visitas", v, vid, serie=v["serie_id"])
            dated = self._date("visitas", v, "fecha", vid)
            timed = True
            if not v["hora_local"]:
                self._add("aviso", "hora_ausente", "visitas", v, vid)
            elif not S.TIME.match(v["hora_local"]):
                self._add("error", "hora_invalida", "visitas", v, vid, valor=v["hora_local"])
                timed = False
            if v["zona_horaria"] and not S.ZONE.match(v["zona_horaria"]):
                self._add("error", "zona_invalida", "visitas", v, vid, valor=v["zona_horaria"])
            elif v["hora_local"] and not v["zona_horaria"]:
                self._add("error", "zona_ausente", "visitas", v, vid)
            self._vocab("visitas", v, "origen", S.ORIGINS, "vocabulario", vid)
            if not v["minutos"]:
                self._add("aviso", "minutos_ausentes", "visitas", v, vid)
            elif not (v["minutos"].isascii() and v["minutos"].isdigit() and int(v["minutos"]) > 0):
                self._add("error", "minutos_invalidos", "visitas", v, vid, valor=v["minutos"])
            self._vocab("visitas", v, "visibilidad", S.VISIBILITY, "vocabulario", vid)
            state = v["estado"]
            if state == "SV":
                self._add("error", "estado_sv", "visitas", v, vid)
            elif state in S.DAMAGE:
                self._add("error", "estado_es_dano", "visitas", v, vid, valor=state)
            elif state not in S.STATES:
                self._add("error", "estado_desconocido", "visitas", v, vid, valor=state or "∅", permitidos=", ".join(S.STATES))
            elif state == "I" and not v["motivo_i"]:
                self._add("error", "i_sin_motivo", "visitas", v, vid)
            elif state != "I" and v["motivo_i"]:
                self._add("aviso", "motivo_i_sin_i", "visitas", v, vid, estado=state)
            if state in S.VALID_STATES and v["visibilidad"] == "nula":
                self._add("error", "estado_sin_visibilidad", "visitas", v, vid, estado=state)
            self._vocab("visitas", v, "dano", S.DAMAGE, "dano_desconocido", vid)
            self._vocab("visitas", v, "rama_perdida", S.YES_NO, "vocabulario", vid)
            if not S.LOCAL_CODE.match(v["observador"]):
                self._add("error", "codigo_personal_invalido", "visitas", v, vid, columna="observador")
            if series is not None and v["serie_id"] in series and dated:
                s = series[v["serie_id"]]
                if is_date(s["fecha_alta"]) and v["fecha"] < s["fecha_alta"]:
                    self._add("error", "visita_antes_alta", "visitas", v, vid, alta=s["fecha_alta"])
                if is_date(s["fecha_cierre"]) and v["fecha"] > s["fecha_cierre"]:
                    self._add("error", "visita_tras_cierre", "visitas", v, vid, cierre=s["fecha_cierre"])
            if photos is not None:
                for col, kind in (("foto_general_id", "general"), ("foto_detalle_id", "detalle")):
                    if not v[col]:
                        continue
                    p = photos.get(v[col])
                    if p is None:
                        self._add("error", "foto_inexistente", "visitas", v, vid, foto=v[col])
                    elif p["visita_id"] != vid:
                        self._add("error", "foto_de_otra_visita", "visitas", v, vid, foto=v[col], visita=p["visita_id"])
                    elif p["tipo"] != kind:
                        self._add("error", "foto_tipo_incorrecto", "visitas", v, vid, foto=v[col], tipo=kind)
            if state in S.VALID_STATES and not v["foto_general_id"] and not v["foto_detalle_id"]:
                self._add("aviso", "estado_sin_foto", "visitas", v, vid, estado=state)
            if dated and timed and v["serie_id"]:
                usable[v["serie_id"]].append(v)
        for sid, vs in usable.items():
            vs.sort(key=lambda v: (v["fecha"], v["hora_local"]))
            zones = sorted({v["zona_horaria"] for v in vs if v["zona_horaria"]})
            if len(zones) > 1:
                self._add("error", "zonas_mezcladas", "visitas", vs[0], sid, zonas=", ".join(zones))
            per_day = collections.defaultdict(list)
            for v in vs:
                per_day[v["fecha"]].append(v)
            for day in per_day.values():
                if len(day) < 2:
                    continue
                instants = collections.Counter(v["hora_local"] for v in day)
                for v in day[1:]:
                    if not v["hora_local"] or not day[0]["hora_local"]:
                        self._add("error", "orden_indeterminado", "visitas", v, v["visita_id"], fecha=v["fecha"])
                    elif instants[v["hora_local"]] > 1 and v is not next(x for x in day if x["hora_local"] == v["hora_local"]):
                        self._add("error", "instante_duplicado", "visitas", v, v["visita_id"], fecha=v["fecha"], hora=v["hora_local"])
            lost = next((i for i, v in enumerate(vs) if v["rama_perdida"] == "si"), None)
            if lost is not None:
                for v in vs[lost + 1:]:
                    self._add("error", "visita_tras_perdida", "visitas", v, v["visita_id"], perdida=vs[lost]["fecha"], serie=sid)

    def _turns(self) -> None:
        rows = self.rows("turnos")
        series = self.series_of() if self.has("series") else None
        visits = {v["visita_id"]: v for v in self.rows("visitas")} if self.has("visitas") else None
        used = {}
        for t in rows:
            tid = t["turno_id"]
            if not t["serie_id"]:
                self._add("error", "campo_vacio", "turnos", t, tid, columna="serie_id")
            elif series is not None and t["serie_id"] not in series:
                self._add("error", "serie_huerfana", "turnos", t, tid, serie=t["serie_id"])
            dated = self._date("turnos", t, "fecha_prevista", tid)
            if not (t["orden_franja"].isascii() and t["orden_franja"].isdigit() and int(t["orden_franja"]) > 0):
                self._add("error", "orden_invalido", "turnos", t, tid, valor=t["orden_franja"] or "∅")
            if series is not None and t["serie_id"] in series and dated:
                s = series[t["serie_id"]]
                if is_date(s["fecha_cierre"]) and t["fecha_prevista"] > s["fecha_cierre"]:
                    self._add("error", "turno_tras_cierre", "turnos", t, tid, cierre=s["fecha_cierre"])
            if not self._vocab("turnos", t, "resultado", S.TURN_RESULTS, "vocabulario", tid):
                continue
            if t["resultado"] == "SV":
                if t["visita_id"]:
                    self._add("error", "sv_con_visita", "turnos", t, tid, visita=t["visita_id"])
                if not t["motivo_sv"]:
                    self._add("error", "sv_sin_motivo", "turnos", t, tid)
                continue
            if t["motivo_sv"]:
                self._add("error", "motivo_sv_sin_sv", "turnos", t, tid, resultado=t["resultado"])
            if t["resultado"] == "pendiente":
                if t["visita_id"]:
                    self._add("error", "pendiente_con_visita", "turnos", t, tid)
                continue
            if not t["visita_id"]:
                self._add("error", "visitado_sin_visita", "turnos", t, tid)
                continue
            if t["visita_id"] in used:
                self._add("error", "visita_en_dos_turnos", "turnos", t, tid, visita=t["visita_id"], otro=used[t["visita_id"]])
            used.setdefault(t["visita_id"], tid)
            if visits is not None:
                v = visits.get(t["visita_id"])
                if v is None:
                    self._add("error", "visita_inexistente", "turnos", t, tid, visita=t["visita_id"])
                elif v["serie_id"] != t["serie_id"]:
                    self._add("error", "visita_de_otra_serie", "turnos", t, tid, visita=t["visita_id"], serie=v["serie_id"])
        if visits is not None:
            for v in visits.values():
                if v["origen"] == "turno" and v["visita_id"] not in used:
                    self._add("error", "visita_sin_turno", "visitas", v, v["visita_id"])
                elif v["origen"] in S.ORIGINS and v["origen"] != "turno" and v["visita_id"] in used:
                    self._add("error", "origen_incoherente", "visitas", v, v["visita_id"], origen=v["origen"], turno=used[v["visita_id"]])

    def _photos(self) -> None:
        visits = {v["visita_id"]: v for v in self.rows("visitas")} if self.has("visitas") else None
        for p in self.rows("fotos"):
            pid = p["foto_id"]
            self._vocab("fotos", p, "tipo", S.PHOTO_KINDS, "vocabulario", pid)
            self._vocab("fotos", p, "metadatos_retirados", S.YES_NO, "vocabulario", pid)
            self._need("fotos", p, ("visita_id", "conservar"), pid)
            if visits is not None and p["visita_id"]:
                v = visits.get(p["visita_id"])
                if v is None:
                    self._add("error", "visita_inexistente", "fotos", p, pid, visita=p["visita_id"])
                elif p["tipo"] in S.PHOTO_KINDS and v[f"foto_{p['tipo']}_id"] != pid:
                    self._add("error", "foto_no_enlazada", "fotos", p, pid, visita=p["visita_id"], tipo=p["tipo"])

    def _readings(self) -> None:
        visits = {v["visita_id"]: v for v in self.rows("visitas")} if self.has("visitas") else None
        photos = {p["foto_id"]: p for p in self.rows("fotos")} if self.has("fotos") else None
        rounds = collections.defaultdict(dict)
        if visits is None:
            self._add("aviso", "lectura_sin_contexto", "segunda_lectura")
        for r in self.rows("segunda_lectura"):
            rid = r["lectura_id"]
            self._need("segunda_lectura", r, ("foto_id", "visita_id"), rid)
            if r["ciega"] != "si":
                self._add("error", "lectura_no_ciega", "segunda_lectura", r, rid, valor=r["ciega"] or "∅")
            if not S.LOCAL_CODE.match(r["lector"]):
                self._add("error", "codigo_personal_invalido", "segunda_lectura", r, rid, columna="lector")
            if r["estado_lectura"] == "SV":
                self._add("error", "estado_sv", "segunda_lectura", r, rid)
            elif r["estado_lectura"] not in S.STATES:
                self._add("error", "estado_desconocido", "segunda_lectura", r, rid, valor=r["estado_lectura"] or "∅",
                          permitidos=", ".join(S.STATES))
            round_ok = self._vocab("segunda_lectura", r, "ronda", S.READING_ROUNDS, "vocabulario", rid)
            if visits is not None and r["visita_id"]:
                v = visits.get(r["visita_id"])
                if v is None:
                    self._add("error", "visita_inexistente", "segunda_lectura", r, rid, visita=r["visita_id"])
                elif v["observador"] == r["lector"]:
                    self._add("error", "lector_es_observador", "segunda_lectura", r, rid, visita=r["visita_id"])
            if photos is not None and r["foto_id"]:
                p = photos.get(r["foto_id"])
                if p is None:
                    self._add("error", "foto_inexistente", "segunda_lectura", r, rid, foto=r["foto_id"])
                else:
                    if p["visita_id"] != r["visita_id"]:
                        self._add("error", "foto_de_otra_visita", "segunda_lectura", r, rid, foto=r["foto_id"], visita=p["visita_id"])
                    if p["metadatos_retirados"] != "si":
                        self._add("error", "foto_con_metadatos", "segunda_lectura", r, rid, foto=r["foto_id"])
            if round_ok and r["visita_id"]:
                if r["ronda"] in rounds[r["visita_id"]]:
                    self._add("error", "ronda_repetida", "segunda_lectura", r, rid, visita=r["visita_id"], ronda=r["ronda"])
                else:
                    rounds[r["visita_id"]][r["ronda"]] = r
        for visit, by_round in rounds.items():
            third = by_round.get("3")
            if third and "2" not in by_round:
                self._add("error", "tercera_sin_segunda", "segunda_lectura", third, third["lectura_id"], visita=visit)
            elif third and third["lector"] == by_round["2"]["lector"]:
                self._add("aviso", "tercera_mismo_lector", "segunda_lectura", third, third["lectura_id"], visita=visit)

    def first_d_by_band(self) -> dict[tuple[str, str], str]:
        """Date of the first D recorded in each (region, band), over every series of the band."""
        series = self.series_of()
        first = {}
        for v in self.rows("visitas"):
            s = series.get(v["serie_id"])
            if v["estado"] == "D" and s and is_date(v["fecha"]):
                key = (s["region"], s["franja"])
                first[key] = min(first.get(key, "9999-12-31"), v["fecha"])
        return first

    def prediction_exclusions(self, p: dict) -> list[str]:
        """Reasons that exclude a prediction whatever its own «valida» says (05-prediccion-meteorologica.md, rule 5)."""
        reasons = []
        if not S.SHA256.match(p["huella_entradas"]):
            reasons.append("sin_huella")
        if self.has("visitas") and self.has("series") and is_instant(p["emitida"]):
            first = self.first_d_by_band().get((p["region"], p["franja"]))
            if first and p["emitida"][:10] >= first:
                reasons.append("tardia")
        return reasons

    def _predictions(self) -> None:
        context = self.has("visitas") and self.has("series")
        if not context:
            self._add("aviso", "prediccion_sin_contexto", "predicciones")
        bands = {(s["region"], s["franja"]) for s in self.rows("series")}
        for p in self.rows("predicciones"):
            pid = p["prediccion_id"]
            self._need("predicciones", p, ("region", "franja", "modelo_version", "fuente_meteo"), pid)
            if not is_instant(p["emitida"]):
                self._add("error", "emitida_invalida", "predicciones", p, pid, valor=p["emitida"] or "∅")
            if not self._vocab("predicciones", p, "valida", S.YES_NO, "vocabulario", pid):
                continue
            if p["valida"] == "si" and not is_date(p["d_predicho"]):
                self._add("error", "d_predicho_invalido", "predicciones", p, pid, valor=p["d_predicho"] or "∅")
            elif p["d_predicho"] and not is_date(p["d_predicho"]):
                self._add("error", "d_predicho_invalido", "predicciones", p, pid, valor=p["d_predicho"])
            if p["valida"] == "no" and not p["motivo_exclusion"]:
                self._add("error", "excluida_sin_motivo", "predicciones", p, pid)
            if p["valida"] == "si" and p["motivo_exclusion"]:
                self._add("error", "valida_con_motivo", "predicciones", p, pid)
            if p["valida"] == "si":
                reasons = self.prediction_exclusions(p)
                if "tardia" in reasons:
                    self._add("error", "prediccion_tardia_valida", "predicciones", p, pid, emitida=p["emitida"],
                              primer_d=self.first_d_by_band()[(p["region"], p["franja"])])
                if "sin_huella" in reasons:
                    self._add("error", "prediccion_sin_huella_valida", "predicciones", p, pid)
            if context and p["region"] and p["franja"] and (p["region"], p["franja"]) not in bands:
                self._add("aviso", "franja_sin_series", "predicciones", p, pid, region=p["region"], franja=p["franja"])

    def _satellite(self) -> None:
        for r in self.rows("satelite_rodal"):
            key = f"{r['rodal_id']} · {r['fecha_escena']}"
            self._need("satelite_rodal", r, ("rodal_id", "region", "franja", "indice"), key)
            self._date("satelite_rodal", r, "fecha_escena", key)
            if r["nivel"] != S.SATELLITE_LEVEL:
                self._add("error", "nivel_no_l2a", "satelite_rodal", r, key, valor=r["nivel"] or "∅")
            fraction = _number(r["fraccion_despejada"])
            if fraction is None or not 0 <= fraction <= 1:
                self._add("error", "fraccion_invalida", "satelite_rodal", r, key, valor=r["fraccion_despejada"] or "∅")
            mixed_ok = self._vocab("satelite_rodal", r, "mezcla_cubiertas", S.YES_NO, "vocabulario", key)
            value = _number(r["valor_mediana"])
            if r["valor_mediana"] and value is None:
                self._add("error", "valor_invalido", "satelite_rodal", r, key, valor=r["valor_mediana"])
            elif value is not None and r["indice"].upper() == "NDVI" and not -1 <= value <= 1:
                self._add("error", "valor_invalido", "satelite_rodal", r, key, valor=r["valor_mediana"])
            if mixed_ok and r["mezcla_cubiertas"] == "si":
                if r["valor_mediana"]:
                    self._add("error", "mezcla_con_valor", "satelite_rodal", r, key)
                if not r["motivo_exclusion"]:
                    self._add("error", "mezcla_sin_motivo", "satelite_rodal", r, key)
            elif r["motivo_exclusion"] and r["valor_mediana"]:
                self._add("error", "excluida_con_valor", "satelite_rodal", r, key)
            elif not r["motivo_exclusion"] and not r["valor_mediana"]:
                self._add("error", "hueco_sin_motivo", "satelite_rodal", r, key)
            if r["indice"] == S.UNSET:
                self._add("aviso", "indice_sin_fijar", "satelite_rodal", r, key)

    def _given_intervals(self) -> None:
        """An intervals file is never trusted: it is checked against itself and against the recomputation."""
        given = self.rows("intervalos")
        for r in given:
            sid = r["serie_id"]
            ok = self._vocab("intervalos", r, "tipo", S.INTERVAL_KINDS, "vocabulario", sid)
            ok &= self._vocab("intervalos", r, "motivo_retencion", S.HOLD_REASONS, "vocabulario", sid)
            ok &= self._vocab("intervalos", r, "dano", S.YES_NO, "vocabulario", sid)
            ok &= self._vocab("intervalos", r, "retenida", S.YES_NO, "vocabulario", sid)
            for col in ("ultimo_sin_d", "primero_con_d"):
                if r[col] and not is_date(r[col]):
                    self._add("error", "fecha_invalida", "intervalos", r, sid, columna=col, valor=r[col])
                    ok = False
            if ok:
                kind = ("completo" if r["ultimo_sin_d"] and r["primero_con_d"] else "censura_izquierda" if r["primero_con_d"]
                        else "censura_derecha" if r["ultimo_sin_d"] else "sin_informacion")
                if kind != r["tipo"] or (r["retenida"] == "si") != bool(r["motivo_retencion"]):
                    self._add("error", "intervalo_incoherente", "intervalos", r, sid)
        if not (self.has("visitas") and self.has("turnos")) or any(i.severity == "error" for i in self.issues):
            return
        computed = self.intervals()
        seen = set()
        for r in given:
            sid = r["serie_id"]
            seen.add(sid)
            mine = computed.get(sid)
            if mine is None:
                self._add("error", "serie_huerfana", "intervalos", r, sid, serie=sid)
                continue
            for col in S.TEMPLATES["intervalos"][1:]:
                if str(mine[col]) != r[col]:
                    self._add("error", "intervalo_difiere", "intervalos", r, sid, columna=col, dado=r[col] or "∅",
                              calculado=str(mine[col]) or "∅")
        for sid in computed:
            if sid not in seen:
                self._add("error", "intervalo_ausente", "intervalos", None, sid)
        self._intervals = None if not self.valid else self._intervals


def _number(text: str) -> float | None:
    try:
        value = float(text)
    except (TypeError, ValueError):
        return None
    return value if value == value and abs(value) != float("inf") else None
