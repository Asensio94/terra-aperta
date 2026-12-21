"""Descriptive summaries by region, band («franja») and plot («parcela»), without imputation.

Every count names its universe and its denominator. Three groups never mix: eligible series, held series (kept for
a second reading) and substitute branches (analysed apart, never counted as trees). Regions are reported side by
side and never pooled or contrasted: no altitude gradient, no slope between regions, no Turnbull estimate (its
minimum number of complete intervals is «[fijar]»), no day assigned inside an interval.
"""
from __future__ import annotations

import collections
import statistics

from . import schema as S

UNIVERSE = "series de la franja que no son sustitutas (principal o réplica)"
DENOMINATOR = "series elegibles: universo menos retenidas"


def _is_substitute(s: dict) -> bool:
    return bool(s["serie_previa"]) or s["analisis"] == "aparte"


def _widths(rows: list[dict]) -> dict:
    values = sorted(r["amplitud_dias"] for r in rows if r["tipo"] == "completo")
    return {"unidad": "días entre la última visita sin D y la primera con D", "n": len(values), "valores": values,
            "distribucion": {str(k): n for k, n in sorted(collections.Counter(values).items())},
            "min": values[0] if values else None, "mediana": statistics.median(values) if values else None,
            "max": values[-1] if values else None}


def _kinds(rows: list[dict]) -> dict:
    count = collections.Counter(r["tipo"] for r in rows)
    return {k: count.get(k, 0) for k in S.INTERVAL_KINDS}


def _group(series: list[dict], ds, intervals: dict) -> dict:
    ids = {s["serie_id"] for s in series}
    substitutes = [s for s in series if _is_substitute(s)]
    universe = [s for s in series if not _is_substitute(s)]
    held = [s for s in universe if intervals[s["serie_id"]]["retenida"] == "si"]
    eligible = [s for s in universe if intervals[s["serie_id"]]["retenida"] == "no"]
    rows = lambda group: [intervals[s["serie_id"]] for s in group]          # noqa: E731
    kinds = _kinds(rows(eligible))
    visits = [v for v in ds.rows("visitas") if v["serie_id"] in ids]
    turns = [t for t in ds.rows("turnos") if t["serie_id"] in ids]
    timed = [int(v["minutos"]) for v in visits if v["minutos"]]
    by_origin = collections.Counter(v["origen"] for v in visits)
    damaged = [intervals[s["serie_id"]] for s in series if intervals[s["serie_id"]]["dano"] == "si"]
    return {
        "series": {"total": len(series), "universo": len(universe), "sustitutas": len(substitutes),
                   "principal": sum(s["analisis"] == "principal" for s in universe),
                   "replica": sum(s["analisis"] == "replica" for s in universe),
                   "iniciadas": sum(intervals[s["serie_id"]]["visitas"] > 0 for s in series),
                   "cerradas": sum(bool(s["fecha_cierre"]) for s in series)},
        "arboles": len({(s["parcela"], s["arbol"]) for s in universe}),
        "universo": UNIVERSE, "denominador": DENOMINATOR,
        "retenidas": {"n": len(held), "de": len(universe),
                      "motivos": dict(sorted(collections.Counter(intervals[s["serie_id"]]["motivo_retencion"] for s in held).items())),
                      "intervalos": _kinds(rows(held))},
        "elegibles": {"n": len(eligible), "de": len(universe)},
        "intervalos": {**kinds, "unilaterales": kinds["censura_izquierda"] + kinds["censura_derecha"], "de": len(eligible)},
        "amplitudes": _widths(rows(eligible)),
        "sustitutas": {"n": len(substitutes), "intervalos": _kinds(rows(substitutes)), "amplitudes": _widths(rows(substitutes)),
                       "retenidas": sum(intervals[s["serie_id"]]["retenida"] == "si" for s in substitutes)},
        "dano": {"series_con_dano": len(damaged), "de": len(series),
                 "tipos": dict(sorted(collections.Counter(k for r in damaged for k in r["dano_tipos"]).items()))},
        "ramas_perdidas": {"n": sum(intervals[s["serie_id"]]["rama_perdida"] == "si" for s in series), "de": len(series)},
        "esfuerzo": {
            "universo": "todos los turnos y visitas de las series de la franja, sustitutas incluidas",
            "turnos": {"previstos": len(turns), "visitados": sum(t["resultado"] == "visitado" for t in turns),
                       "sv": sum(t["resultado"] == "SV" for t in turns),
                       "pendientes": sum(t["resultado"] == "pendiente" for t in turns)},
            "visitas": {"total": len(visits), "validas": sum(v["estado"] in S.VALID_STATES for v in visits),
                        "i": sum(v["estado"] == "I" for v in visits),
                        "por_origen": {o: by_origin.get(o, 0) for o in S.ORIGINS}},
            "minutos": {"suma": sum(timed), "visitas_con_minutos": len(timed), "visitas_sin_minutos": len(visits) - len(timed)},
            "motivos_i": dict(sorted(collections.Counter(v["motivo_i"] for v in visits if v["estado"] == "I").items())),
        },
    }


def summarise(ds) -> dict:
    """Summary by region and band, with plots inside each band. Needs series.csv, turnos.csv and visitas.csv."""
    ds.require_valid()
    missing = [k for k in ("series", "turnos", "visitas") if not ds.has(k)]
    if missing:
        raise ValueError("summary needs " + ", ".join(f"{k}.csv" for k in missing))
    intervals = ds.intervals()
    regions = collections.OrderedDict()
    for s in ds.rows("series"):
        regions.setdefault(s["region"], collections.OrderedDict()).setdefault(s["franja"], []).append(s)
    out = []
    for region, bands in regions.items():
        band_rows = []
        for band, series in bands.items():
            plots = collections.OrderedDict()
            for s in series:
                plots.setdefault(s["parcela"], []).append(s)
            band_rows.append({"region": region, "franja": band, **_group(series, ds, intervals),
                              "parcelas": [{"parcela": plot, **_group(group, ds, intervals)} for plot, group in plots.items()]})
        every = [s for series in bands.values() for s in series]
        replica = region in S.REPLICA_REGIONS or all(s["analisis"] == "replica" for s in every if not _is_substitute(s))
        out.append({"region": region, "papel": "replica" if replica else "principal", "franjas": band_rows,
                    "total_region": _group(every, ds, intervals),
                    "comparacion_entre_franjas": "solo descriptiva; no confirmatoria" if len(bands) > 1 and not replica
                    else "no aplicable: franja única",
                    "gradiente_altitud": "no se presenta"})
    return {"regiones": out, "entre_regiones": "no se compara ni se suma: ninguna pendiente de altitud entre regiones",
            "turnbull": "no calculado: mínimo de intervalos completos sin fijar en el protocolo",
            "imputacion": "ninguna: los extremos abiertos quedan abiertos"}
