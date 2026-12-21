"""Second blind reading: agreement between the original state and the second reader, by region and band.

Confusion matrix over A, B, C, D and I, percentage of agreement and Cohen's kappa (agreement corrected for chance).
No acceptance threshold exists in the protocol and none is applied. Nothing is corrected automatically: a
disagreement waits for a third reading, and what the third reading says is reported, not written back.
"""
from __future__ import annotations

import collections

from . import schema as S


def cohen_kappa(pairs: list[tuple[str, str]]) -> tuple[float | None, str]:
    """(kappa, why_not). Undefined without pairs or when chance agreement is total (both readers used one category)."""
    n = len(pairs)
    if not n:
        return None, "sin_lecturas"
    observed = sum(a == b for a, b in pairs) / n
    first, second = collections.Counter(a for a, _ in pairs), collections.Counter(b for _, b in pairs)
    chance = sum(first[c] * second[c] for c in S.STATES) / (n * n)
    if chance == 1:
        return None, "una_sola_categoria"
    return round((observed - chance) / (1 - chance), 4), ""


def _block(pairs: list[tuple[str, str]]) -> dict:
    n = len(pairs)
    agree = sum(a == b for a, b in pairs)
    count = collections.Counter(pairs)
    kappa, why = cohen_kappa(pairs)
    return {"n": n, "acuerdos": agree, "porcentaje_acuerdo": round(100 * agree / n, 1) if n else None,
            "kappa": kappa, "kappa_no_definida": why,
            "matriz": {a: {b: count.get((a, b), 0) for b in S.STATES} for a in S.STATES}}


def agreement(ds) -> dict:
    """Needs series.csv, visitas.csv and segunda_lectura.csv. Rows of the matrix: original state; columns: second reading."""
    ds.require_valid()
    missing = [k for k in ("series", "visitas") if not ds.has(k)]
    if missing:
        raise ValueError("agreement needs " + ", ".join(f"{k}.csv" for k in missing))
    series, intervals = ds.series_of(), ds.intervals()
    visits = {v["visita_id"]: v for v in ds.rows("visitas")}
    rounds = collections.defaultdict(dict)
    for r in ds.rows("segunda_lectura"):
        rounds[r["visita_id"]][r["ronda"]] = r
    place = lambda vid: (series[visits[vid]["serie_id"]]["region"], series[visits[vid]["serie_id"]]["franja"])   # noqa: E731
    pairs = collections.defaultdict(list)
    disagreements = []
    for vid, by_round in rounds.items():
        second = by_round.get("2")
        if second is None:
            continue
        original = visits[vid]["estado"]
        pairs[place(vid)].append((original, second["estado_lectura"]))
        if original != second["estado_lectura"]:
            third = by_round.get("3")
            state = third["estado_lectura"] if third else None
            disagreements.append({
                "visita_id": vid, "serie_id": visits[vid]["serie_id"], "original": original, "segunda": second["estado_lectura"],
                "tercera": state,
                "situacion": ("pendiente_tercera_lectura" if third is None else "tercera_coincide_con_original" if state == original
                              else "tercera_coincide_con_segunda" if state == second["estado_lectura"] else "persiste"),
                "correccion_automatica": False})
    regions = collections.OrderedDict()
    for s in ds.rows("series"):
        regions.setdefault(s["region"], collections.OrderedDict()).setdefault(s["franja"], None)
    out = []
    for region, bands in regions.items():
        region_pairs = [p for band in bands for p in pairs.get((region, band), [])]
        total_visits = sum(series[v["serie_id"]]["region"] == region for v in visits.values())
        out.append({"region": region, **_block(region_pairs),
                    "cobertura": {"visitas_con_segunda_lectura": len(region_pairs), "de": total_visits,
                                  "sin_segunda_lectura": total_visits - len(region_pairs),
                                  "universo": "visitas de la región (cualquier estado)"},
                    "franjas": [{"franja": band, **_block(pairs.get((region, band), []))} for band in bands]})
    read = set(vid for vid, by_round in rounds.items() if "2" in by_round)
    held_pending = []
    for sid, row in intervals.items():
        if row["retenida"] == "si":
            unread = [v["visita_id"] for v in ds.visits_by_series().get(sid, []) if v["visita_id"] not in read]
            if unread:
                held_pending.append({"serie_id": sid, "motivo_retencion": row["motivo_retencion"], "visitas_sin_lectura": unread})
    return {"universo": "visitas con segunda lectura (ronda 2); filas: estado original; columnas: segunda lectura",
            "categorias": list(S.STATES), "umbral_de_aceptacion": "ninguno fijado",
            "lecturas_ronda_2": len(read), "regiones": out, "desacuerdos": disagreements,
            "retenidas_sin_segunda_lectura": held_pending,
            "proporcion_de_muestreo": "sin fijar en el protocolo"}


def blind_selection(ds, *, proportion: float, seed: str) -> dict:
    """Visits to send to the second reader: a share of the visits with photo of every band, chosen by a hash of the
    seed (reproducible, no random module), plus every visit with photo of the held series. Both parameters are
    required: the protocol leaves the proportion and the seed «[fijar]».

    The list given to the reader carries opaque codes only (the photo copy is named after its code): no date, band,
    series, photo name or first state. The key that maps codes back to visits stays in the private copy. A photo that
    still carries camera metadata is not exportable and is listed apart.
    """
    import hashlib
    import math
    ds.require_valid()
    if isinstance(proportion, bool) or not isinstance(proportion, (int, float)) or not 0 < proportion <= 1:
        raise ValueError("proportion must be given explicitly, in (0, 1]")
    if not seed:
        raise ValueError("seed must be given explicitly")
    series, intervals = ds.series_of(), ds.intervals()
    photo = lambda v: v["foto_detalle_id"] or v["foto_general_id"]          # noqa: E731
    rank = lambda v: hashlib.sha256(f"{seed}|{v['visita_id']}".encode()).hexdigest()   # noqa: E731
    stripped = {p["foto_id"] for p in ds.rows("fotos") if p["metadatos_retirados"] == "si"} if ds.has("fotos") else None
    held_back = sorted(v["visita_id"] for v in ds.rows("visitas") if photo(v) and stripped is not None and photo(v) not in stripped)
    bands = collections.OrderedDict()
    for v in ds.rows("visitas"):
        if photo(v) and v["visita_id"] not in held_back:
            s = series[v["serie_id"]]
            bands.setdefault((s["region"], s["franja"]), []).append(v)
    chosen, why = {}, {}
    for key, visits in bands.items():
        for v in sorted(visits, key=rank)[:math.ceil(proportion * len(visits))]:
            chosen[v["visita_id"]], why[v["visita_id"]] = v, "muestra"
        for v in visits:
            if intervals[v["serie_id"]]["retenida"] == "si":
                chosen.setdefault(v["visita_id"], v)
                why[v["visita_id"]] = "serie_retenida" if why.get(v["visita_id"]) != "muestra" else "muestra_y_serie_retenida"
    code = lambda v: "L-" + hashlib.sha256(f"{seed}|codigo|{v['visita_id']}".encode()).hexdigest()[:12]   # noqa: E731
    ordered = sorted(chosen.values(), key=lambda v: code(v))
    return {"proporcion": proportion, "semilla": seed, "regla": "ceil(proporción × visitas con foto de la franja) + series retenidas",
            "para_lectura": [code(v) for v in ordered],
            "no_exportables_por_metadatos": held_back,
            "clave_privada": [{"codigo": code(v), "visita_id": v["visita_id"], "foto_id": photo(v), "observador": v["observador"],
                               "motivo": why[v["visita_id"]]} for v in ordered],
            "por_franja": [{"region": r, "franja": b, "visitas_con_foto": len(vs),
                            "elegidas": sum(v["visita_id"] in chosen for v in vs)} for (r, b), vs in bands.items()]}
