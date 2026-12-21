"""Weather-based prediction of D as a rehearsal of the procedure (05-prediccion-meteorologica.md): degree days with
every parameter explicit, an input snapshot with its fingerprint, a local seal, and the evaluation of the predictions
against the censored field intervals.

Nothing here is calibrated and no parameter has a default: base temperature, start, threshold, emission instant and
sources are required arguments. Gaps are never counted as zero: with a gap the sum is withheld. Inputs that were not
available at the emission are refused (leakage). A prediction issued on or after the day of the first D of its band,
or without a fingerprint, is excluded and counted, never deleted.
"""
from __future__ import annotations

import collections
import csv
import datetime
import hashlib
import json
from pathlib import Path

from . import schema as S
from .validation import is_date, is_instant

UNCALIBRATED = "sin calibración"
SEAL_SCOPE = "sello interno local; no es un registro público"


def canonical(obj) -> bytes:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def fingerprint(obj) -> str:
    return hashlib.sha256(canonical(obj)).hexdigest()


def _instant(text: str, what: str) -> str:
    if is_date(text):
        return text + "T00:00"
    if is_instant(text):
        return text[:16]
    raise ValueError(f"{what}: not an instant YYYY-MM-DDTHH:MM ({text!r})")


def _number(value, what: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or abs(value) == float("inf"):
        raise TypeError(f"{what} must be a number given explicitly")
    return float(value)


def _days(first: str, last: str) -> list[str]:
    a, b = datetime.date.fromisoformat(first), datetime.date.fromisoformat(last)
    return [(a + datetime.timedelta(days=i)).isoformat() for i in range((b - a).days + 1)]


def _checked(daily: list[dict], emitted: str) -> tuple[dict, str]:
    """Daily records by date after refusing anything that was not available at the emission."""
    at = _instant(emitted, "emitted")
    by, leaked = {}, []
    for d in daily:
        if not is_date(d.get("date", "")):
            raise ValueError(f"daily record without a valid date: {d.get('date')!r}")
        if d["date"] in by:
            raise ValueError(f"two records for {d['date']}: conflicting inputs")
        kind, available = d.get("kind", "observed"), d.get("available")
        if kind == "forecast":
            if not available:
                raise ValueError(f"archived forecast for {d['date']} without its availability instant")
            if _instant(available, "available") > at:
                leaked.append(d["date"])
        elif kind == "observed":
            if d["date"] >= at[:10] or (available and _instant(available, "available") > at):
                leaked.append(d["date"])
        else:
            raise ValueError(f"unknown kind of record: {kind!r} (observed or forecast)")
        by[d["date"]] = d
    if leaked:
        raise ValueError(f"leakage: {len(leaked)} days on or after the emission ({sorted(leaked)[0]})")
    return by, at


def _tmean(record) -> float | None:
    if record is None or record.get("tmean") in (None, ""):
        return None
    return _number(record["tmean"], "tmean")


def degree_days(daily: list[dict], *, base_c: float, start: str, emitted: str, end: str | None = None) -> dict:
    """daily: [{"date": "YYYY-MM-DD", "tmean": float, optional "kind": "observed"|"forecast", "available": instant}].
    Sum of max(0, tmean - base_c) over every calendar day from start to end (default: the last day provided).

    An observed day on or after the emission date, or any record available after the emission, is leakage: the whole
    input is refused. An archived forecast may cover later days if it was available at the emission. A missing day
    or a missing temperature is a gap: it is listed and the sum is withheld (None), never counted as zero.
    """
    base_c = _number(base_c, "base_c")
    if not is_date(start):
        raise ValueError(f"start: not a date ({start!r})")
    if end is not None and (not is_date(end) or end < start):
        raise ValueError(f"end: not a date on or after start ({end!r})")
    by, at = _checked(daily, emitted)
    later = [d for d in by if d >= start and (end is None or d <= end)]
    last = end or (max(later) if later else None)
    span = _days(start, last) if last else []
    temps = {d: _tmean(by.get(d)) for d in span}
    gaps = [d for d in span if temps[d] is None]
    total = None if gaps or not span else round(sum(max(0.0, temps[d] - base_c) for d in span), 3)
    return {"base_c": base_c, "start": start, "end": last, "emitted": emitted, "days": len(span) - len(gaps),
            "expected_days": len(span), "gaps": gaps, "sum": total,
            "forecast_days": sum(by[d].get("kind") == "forecast" for d in span if d in by)}


def threshold_date(daily: list[dict], *, base_c: float, start: str, threshold: float, emitted: str, end: str | None = None) -> dict:
    """First day on which the degree-day sum reaches the threshold. A gap before that day withholds the date.
    With end, days after it are not considered (as in degree_days): a threshold not reached by then is not reached."""
    base_c, threshold = _number(base_c, "base_c"), _number(threshold, "threshold")
    if threshold <= 0:
        raise ValueError("threshold must be positive")
    if not is_date(start):
        raise ValueError(f"start: not a date ({start!r})")
    if end is not None and (not is_date(end) or end < start):
        raise ValueError(f"end: not a date on or after start ({end!r})")
    by, _ = _checked(daily, emitted)
    later = [d for d in by if d >= start and (end is None or d <= end)]
    total = 0.0
    for day in (_days(start, end or max(later)) if later or end else []):
        t = _tmean(by.get(day))
        if t is None:
            return {"date": None, "why_not": "hueco", "gap": day, "sum": round(total, 3)}
        total += max(0.0, t - base_c)
        if total >= threshold:
            return {"date": day, "why_not": "", "gap": None, "sum": round(total, 3)}
    return {"date": None, "why_not": "umbral_no_alcanzado", "gap": None, "sum": round(total, 3)}


def emit_prediction(daily: list[dict], *, prediction_id: str, region: str, band: str, emitted: str, model: dict,
                    source: str, calibration: dict | None) -> dict:
    """One row for predicciones.csv plus the snapshot of its inputs and the fingerprint that seals them.

    model: {"version", "form": "thermal_sum", "base_c", "start", "threshold"} or {"version", "form": "calendar", "date"}:
    every key is required. calibration: None (the row is labelled «sin calibración» and is not operational) or
    {"source", "data_until"} with data that end before the emission.
    """
    if not is_instant(emitted):
        raise ValueError(f"emitted: not an instant YYYY-MM-DDTHH:MM ({emitted!r})")
    if not all([prediction_id, region, band, source]):
        raise ValueError("prediction id, region, band and source are required")
    form = model.get("form")
    required = {"thermal_sum": ("version", "base_c", "start", "threshold"), "calendar": ("version", "date")}.get(form)
    if required is None:
        raise ValueError(f"unknown model form: {form!r} (thermal_sum or calendar)")
    missing = [k for k in required if model.get(k) in (None, "")]
    if missing:
        raise ValueError(f"model without {', '.join(missing)}: nothing is assumed")
    if calibration is not None:
        if not calibration.get("source") or not is_date(calibration.get("data_until", "")):
            raise ValueError("calibration needs its source and the last date of its data")
        if calibration["data_until"] >= emitted[:10]:
            raise ValueError("calibration with data from the emission day or later is not external")
    if form == "calendar":
        if not is_date(model["date"]):
            raise ValueError("calendar reference needs a date")
        _checked(daily, emitted)
        found = {"date": model["date"], "why_not": ""}
    else:
        found = threshold_date(daily, base_c=model["base_c"], start=model["start"], threshold=model["threshold"], emitted=emitted)
    snapshot = {"prediction_id": prediction_id, "region": region, "band": band, "emitted": emitted, "model": model,
                "source": source, "calibration": calibration, "daily": sorted(daily, key=lambda d: d["date"])}
    label = UNCALIBRATED if calibration is None else "calibración externa"
    row = {"prediccion_id": prediction_id, "region": region, "franja": band, "emitida": emitted,
           "modelo_version": f"{model['version']} ({UNCALIBRATED})" if calibration is None else str(model["version"]),
           "huella_entradas": fingerprint(snapshot), "fuente_meteo": source, "d_predicho": found["date"] or "",
           "valida": "si" if found["date"] else "no",
           "motivo_exclusion": "" if found["date"] else f"sin fecha: {found['why_not']}"}
    return {"row": row, "snapshot": snapshot, "label": label, "operational": calibration is not None and bool(found["date"])}


def seal(config: dict, *, sealed_at: str) -> dict:
    """A local seal of a frozen configuration: date, protocol version and SHA-256. Not a public registration."""
    if not is_instant(sealed_at):
        raise ValueError(f"sealed_at: not an instant YYYY-MM-DDTHH:MM ({sealed_at!r})")
    if not isinstance(config, dict) or not config.get("version"):
        raise ValueError("the sealed configuration needs a version")
    open_values = sorted(k for k, value in config.items() if value in (None, "", S.UNSET))
    if open_values:
        raise ValueError(f"decisions still open, nothing to seal: {', '.join(open_values)}")
    body = {"config": config, "sealed_at": sealed_at, "protocol_version": S.PROTOCOL_VERSION}
    return {**body, "sha256": fingerprint(body), "scope": SEAL_SCOPE}


def verify_seal(sealed: dict) -> bool:
    try:
        body = {k: sealed[k] for k in ("config", "sealed_at", "protocol_version")}
    except (KeyError, TypeError):
        return False
    return fingerprint(body) == sealed.get("sha256")


def _gap(a: str, b: str) -> int:
    return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days


def compare(predicted: str, interval: dict) -> dict:
    """A predicted date against one censored interval (last without D, first with D].

    «dentro» (inside) and «distancia_dias» (distance to the interval, in days) are different magnitudes: on the open
    end the distance can be zero while the date is not inside. With censoring only the known end is evaluated.
    """
    last, first, kind = interval["ultimo_sin_d"], interval["primero_con_d"], interval["tipo"]
    if kind == "completo":
        return {"tipo": kind, "dentro": last < predicted <= first, "compatible_extremo_conocido": None,
                "distancia_dias": max(0, _gap(predicted, last), _gap(first, predicted))}
    if kind == "censura_izquierda":
        return {"tipo": kind, "dentro": None, "compatible_extremo_conocido": predicted <= first,
                "distancia_dias": max(0, _gap(first, predicted))}
    if kind == "censura_derecha":
        return {"tipo": kind, "dentro": None, "compatible_extremo_conocido": predicted > last,
                "distancia_dias": max(0, _gap(predicted, last))}
    return {"tipo": kind, "dentro": None, "compatible_extremo_conocido": None, "distancia_dias": None}


def _first_visit_by_region(ds):
    """Returns (f, by_region). f(region): the date of the earliest visit of that region (a visit belongs to the region of its series).

    Scope of the seal: the region of the prediction, not the whole dataset and not its band. A visit whose series is
    unknown cannot be placed in a region, so it counts for every region (the conservative reading). None: no visits.
    by_region: the earliest visit of each region that has visits (reported in the seal block; the seal check uses f).
    """
    region_of = {s["serie_id"]: s["region"] for s in ds.rows("series")} if ds.has("series") else {}
    first, unplaced = {}, None
    for v in ds.rows("visitas"):
        region = region_of.get(v["serie_id"])
        if region is None:
            unplaced = v["fecha"] if unplaced is None else min(unplaced, v["fecha"])
        elif region not in first or v["fecha"] < first[region]:
            first[region] = v["fecha"]

    def of(region):
        found = [d for d in (first.get(region), unplaced) if d]
        return min(found) if found else None
    return of, first


def evaluate_predictions(ds, sealed: dict | None = None) -> dict:
    """Every prediction of the file: valid or excluded with its reasons, and each valid one against the intervals of
    the eligible series of its band. The band's date is compared, never assigned to a branch."""
    ds.require_valid()
    if sealed is not None and not verify_seal(sealed):
        raise ValueError("the seal does not match its content: altered or incomplete")
    intervals, series = ds.intervals(), ds.series_of()
    first_visit_of, first_by_region = _first_visit_by_region(ds)
    all_visits = [v["fecha"] for v in ds.rows("visitas")]
    out, reasons_count = [], collections.Counter()
    for p in ds.rows("predicciones"):
        reasons = ds.prediction_exclusions(p)
        if sealed is not None:
            if p["modelo_version"].split(" (")[0] != str(sealed["config"]["version"]):
                reasons.append("version_sin_sello")
            elif (first_visit := first_visit_of(p["region"])) and sealed["sealed_at"][:10] >= first_visit:
                reasons.append("sello_tardio")
        if p["valida"] == "no" and not reasons:
            reasons.append("declarada_por_coordinacion")
        item = {"prediccion_id": p["prediccion_id"], "region": p["region"], "franja": p["franja"], "emitida": p["emitida"],
                "modelo_version": p["modelo_version"], "sin_calibracion": UNCALIBRATED in p["modelo_version"],
                "d_predicho": p["d_predicho"], "estado": "excluida" if reasons else "valida", "motivos_exclusion": reasons,
                "comparacion": None}
        reasons_count.update(reasons)
        if not reasons:
            band = [s for s in series.values() if (s["region"], s["franja"]) == (p["region"], p["franja"])]
            eligible = [s for s in band if not s["serie_previa"] and s["analisis"] != "aparte"
                        and intervals[s["serie_id"]]["retenida"] == "no"]
            detail = [{"serie_id": s["serie_id"], **compare(p["d_predicho"], intervals[s["serie_id"]])} for s in eligible]
            def part(kind, flag):
                rows = [d for d in detail if d["tipo"] == kind]
                return {"n": len(rows), flag: sum(bool(d[flag]) for d in rows), "distancias_dias": sorted(d["distancia_dias"] for d in rows)}
            item["comparacion"] = {
                "universo": "series elegibles de la franja (ni retenidas ni sustitutas)", "series_elegibles": len(eligible),
                "completos": part("completo", "dentro"),
                "censura_izquierda": part("censura_izquierda", "compatible_extremo_conocido"),
                "censura_derecha": part("censura_derecha", "compatible_extremo_conocido"),
                "sin_informacion": sum(d["tipo"] == "sin_informacion" for d in detail),
                "aparte": {"retenidas": sum(intervals[s["serie_id"]]["retenida"] == "si" and not s["serie_previa"]
                                            and s["analisis"] != "aparte" for s in band),
                           "sustitutas": sum(bool(s["serie_previa"]) or s["analisis"] == "aparte" for s in band)},
                "detalle": detail}
        out.append(item)
    return {"universo": "predicciones del archivo predicciones.csv", "emitidas": len(out),
            "validas": sum(i["estado"] == "valida" for i in out), "excluidas": sum(i["estado"] == "excluida" for i in out),
            "motivos_exclusion": dict(sorted(reasons_count.items())),
            "sello": ({"estado": "verificado", "sellado": sealed["sealed_at"], "sha256": sealed["sha256"], "alcance": SEAL_SCOPE,
                       "primera_visita": min(all_visits) if all_visits else None,
                       "primera_visita_por_region": dict(sorted(first_by_region.items()))} if sealed is not None else {"estado": "no_aportado"}),
            "validacion_independiente": False,          # 2027 rehearses the procedure; it validates no model
            "predicciones": out}


def read_daily_csv(path: Path | str) -> list[dict]:
    """Daily weather series for the command line: columns fecha, tmedia and, optionally, tipo and disponible.
    This file is not one of the eight exchanges; an empty tmedia is a gap."""
    with Path(path).open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        missing = {"fecha", "tmedia"} - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"daily series without column(s): {', '.join(sorted(missing))}")
        out = []
        for r in reader:
            text = (r["tmedia"] or "").strip().replace(",", ".")
            try:
                t = float(text) if text else None
            except ValueError:
                raise ValueError(f"tmedia is not a number on {r['fecha']}: {r['tmedia']!r}") from None
            rec = {"date": (r["fecha"] or "").strip(), "tmean": t}
            kind = (r.get("tipo") or "").strip()
            if kind:
                rec["kind"] = {"observada": "observed", "prevision": "forecast"}.get(kind, kind)
            if (r.get("disponible") or "").strip():
                rec["available"] = r["disponible"].strip()
            out.append(rec)
        return out
