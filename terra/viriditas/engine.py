"""Viriditas engine (annex of ENCARGO-VIRIDITAS): the interval rule shared with docs/plataforma.js (viriditasInterval),
a stand-level NDVI on a tiny raster and a degree-day sum that refuses leaked inputs.

No thresholds are invented here: the degree-day base temperature and start date are required arguments with no
default (the protocol leaves them «[fijar]»), and NDVI is returned as a stand median, never as a bud date.

The interval of D for one branch is (last valid visit without D, first valid visit with D]:
- valid visits are A, B, C and D; I (visited, not verifiable) and SV (no visit) never close an end;
- visits are ordered by instant (date, then local time); on the day of the first D the order only counts when both
  visits carry different times, otherwise the same-day visit without D is ambiguous: it closes nothing and the
  series is held as «orden_indeterminado»;
- no date is imputed: an end that was not observed stays empty, and the width is only given for complete intervals;
- damage is reported apart and never changes a state; a later non-D does not erase the first D, it holds the series.

Public names kept for the platform and the lab: read, interval, intervals_from_csv, ndvi_stand, degree_days, report,
VALID, CLEAR_SCL. The rest of the engine lives next to this file: schema (contracts), validation, summary, agreement,
forecast, satellite, report_doc and cli.
"""
from __future__ import annotations

import collections
import csv
import datetime
from pathlib import Path

from .forecast import degree_days  # noqa: F401  (public name)
from .satellite import CLEAR_SCL, ndvi_stand  # noqa: F401  (public names)

VALID = {"A", "B", "C", "D"}


def read(path: Path) -> list[dict]:
    with Path(path).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _ordered(visits: list[dict]) -> list[dict]:
    """By instant; visits that tie (same day, same or no time) go in the forward order of the states, so a tie never
    reads as a step back and the result never depends on the order of the rows."""
    return sorted(visits, key=lambda v: (v["date"], v.get("time") or "", "ABCDI".find(v["state"])))


def _ends(val: list[dict]) -> tuple[dict | None, dict | None, bool, bool]:
    """(last valid visit without D before the first D, first D, a non-D after it, a non-D of unknown order).

    Within the day of the first D the order is only known when both visits carry a time and the times differ.
    Otherwise the same-day visit without D is ambiguous: it does not close the left end, and the series is held
    as «orden_indeterminado» (the reason validation gives to a CSV with the same gap), whatever the row order.
    """
    first = next((v for v in val if v["state"] == "D"), None)
    others = [v for v in val if v["state"] != "D"]
    if first is None:
        return (others[-1] if others else None), None, False, False

    def side(v: dict) -> int:
        if v["date"] != first["date"]:
            return -1 if v["date"] < first["date"] else 1
        tv, tf = v.get("time") or "", first.get("time") or ""
        return 0 if not tv or not tf or tv == tf else (-1 if tv < tf else 1)

    before = [v for v in others if side(v) < 0]
    return (before[-1] if before else None), first, any(side(v) > 0 for v in others), any(side(v) == 0 for v in others)


def interval(visits: list[dict], sv: int = 0) -> dict:
    """visits: dicts with date, time, state, damage. The same rule and the same keys as viriditasInterval in
    docs/plataforma.js (tests/test_viriditas_intervalos.py runs both on the same cases)."""
    vs = _ordered(visits)
    val = [v for v in vs if v["state"] in VALID]
    last_v, first_v, later, unknown = _ends(val)
    first_d = first_v["date"] if first_v else ""
    last = last_v["date"] if last_v else ""
    kind = ("completo" if first_d and last else "censura_izquierda" if first_d
            else "censura_derecha" if last else "sin_informacion")
    reason = "incoherencia_post_d" if later else "orden_indeterminado" if unknown else ""
    order = [v["state"] for v in val if v["state"] != "D"]
    if not reason and any("ABC".index(b) < "ABC".index(a) for a, b in zip(order, order[1:])):
        reason = "retroceso"
    return {"ultimo_sin_d": last, "primero_con_d": first_d, "tipo": kind, "visitas_validas": len(val),
            "visitas_i": sum(v["state"] == "I" for v in vs), "turnos_sv": sv,
            "dano": "si" if any((v.get("damage") or "ninguno") != "ninguno" for v in vs) else "no",
            "retenida": "si" if reason else "no", "motivo_retencion": reason}


def _instant(v: dict | None) -> str:
    if v is None:
        return ""
    return v["date"] + (f"T{v['time']}" if v.get("time") else "")


def interval_detail(visits: list[dict], sv: int = 0) -> dict:
    """The interval plus what explains it: the two instants as recorded (local time, with the zone when given), the
    visits behind each end, the width in days of a complete interval, the kinds of damage and a lost branch.
    Nothing is derived that was not observed: an open end has no instant and no width."""
    out = interval(visits, sv)
    vs = _ordered(visits)
    val = [v for v in vs if v["state"] in VALID]
    last, first, _, _ = _ends(val)
    width = None
    if first is not None and last is not None:
        width = (datetime.date.fromisoformat(first["date"]) - datetime.date.fromisoformat(last["date"])).days
    out.update({
        "ultimo_sin_d_instante": _instant(last), "primero_con_d_instante": _instant(first),
        "ultimo_sin_d_visita": (last or {}).get("id", ""), "primero_con_d_visita": (first or {}).get("id", ""),
        "zona_horaria": next((v["zone"] for v in vs if v.get("zone")), ""),
        "amplitud_dias": width,
        "dano_tipos": sorted({v["damage"] for v in vs if (v.get("damage") or "ninguno") != "ninguno"}),
        "rama_perdida": "si" if any(v.get("lost") for v in vs) else "no",
        "visitas": len(vs),
    })
    return out


def intervals_from_csv(visits_csv: Path, turns_csv: Path) -> dict[str, dict]:
    """Intervals by series from a visits file and a turns file. Both are validated first: an invalid file raises
    validation.ValidationError (a ValueError) with the reason of every rejected row, instead of being read in silence."""
    from .validation import Dataset
    ds = Dataset.load({"visitas": visits_csv, "turnos": turns_csv}).require_valid()
    keys = ("ultimo_sin_d", "primero_con_d", "tipo", "visitas_validas", "visitas_i", "turnos_sv", "dano", "retenida",
            "motivo_retencion")
    return {sid: {k: row[k] for k in keys} for sid, row in sorted(ds.intervals().items())}


def report(intervals: dict[str, dict], lang: str = "es", synthetic: bool = True) -> str:
    """Plain table of intervals. `synthetic` says what the data are: fictitious data are always labelled as such, and
    real data are never labelled fictitious."""
    label = {"es": " (datos ficticios)", "fr": " (données fictives)"}[lang] if synthetic else ""
    head = {"es": f"# Viriditas · intervalos de D{label}\n\nSerie | Intervalo | Tipo | Retenida\n---|---|---|---",
            "fr": f"# Viriditas · intervalles de D{label}\n\nSérie | Intervalle | Type | Retenue\n---|---|---|---"}[lang]
    def span(r):
        last, first = r["ultimo_sin_d"], r["primero_con_d"]
        return f"({last}, {first}]" if last and first else f"(—, {first}]" if first else f"({last}, —)" if last else "—"
    rows = [f"{s} | {span(r)} | {r['tipo']} | {r['retenida']} {r['motivo_retencion']}".rstrip() for s, r in intervals.items()]
    return head + "\n" + "\n".join(rows) + "\n"
