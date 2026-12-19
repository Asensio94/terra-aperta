"""The citable edition (milestone 1 of design/06-delivery.md): what was known, and when.

An edition is a list of evidence records, written once as JSON and never changed. The pages in
Spanish and French are drawn from that JSON alone (edition_web.py), so anyone can rebuild them.
Each record follows the minimum evidence sheet of design/04-data.md: identity, territory,
nature, time, magnitude, quality, provenance. Two pilot sources:

- Water: Caudal Ecológico's gauge at Carandía (Pas basin), read from evaluated.json, the file
  that tells a measured zero from a gauge nobody read (design/hito-0/conjunto-evaluado.md),
  plus the coverage of that file per basin, so a basin without data never reads as zero. The
  30 daily means behind it come from the producer's repository at one fixed commit (series.py).
- Birds: Sub Nocte's forecast for tonight in the Spanish radar cities. Outside the passage
  seasons Sub Nocte rates no night and sends nothing; that is a state of its own, not a zero.
- French groundwater: Acuíferos de Francia's evaluated set for the Champigny body and two
  piezometers near Saint-Germain-en-Laye, checked against its signals (design/07-lugares.md).

A source that cannot be read is recorded as failed. Its last valid record is carried over
from the archive with its original date, never as today's.
"""
from __future__ import annotations

import hashlib
import json
from datetime import date, datetime, timedelta
from typing import Callable
from zoneinfo import ZoneInfo

from . import series

SCHEMA = "terra-aperta/edicion/1"
LOCAL = ZoneInfo("Europe/Madrid")
PAGES = "https://asensio94.github.io"

# --- Water pilot: one gauge, with the spatial relation written down (design/hito-0/senales.md).
CAUDAL = "caudal-ecologico"
CAUDAL_MAX_AGE_DAYS = 3
CARANDIA = {
    "id": "cantabrico-1216", "name": "Carandía", "river": "Pas",
    "water_body": "ES018MSPFES092MAR000230", "scheme": "es-ph-2022-2027",
    "catchment_km2": 562, "basin_km2": 619,
    "url": f"{PAGES}/caudal-ecologico/#cantabrico-1216",
}
BASINS = ("cantabrico", "guadalquivir", "guadiana", "jucar")

# --- Bird pilot: Sub Nocte's own rules (sub-nocte/subnocte/signals.py and history.py).
SUBNOCTE = "sub-nocte"
SUBNOCTE_MAX_AGE_DAYS = 2
NIGHT_TURNS_H = 6                      # before 06:00 local the night still on started the evening before
SEASONS = {"spring": ((2, 15), (5, 31)), "autumn": ((8, 15), (11, 30))}
LEVELS = ("very high", "high", "moderate", "low")

Fetch = Callable[[str], "tuple[int, str]"]


def edition_date(now: datetime) -> date:
    """The civil date of the edition, in Spain, whatever time the robot actually ran."""
    return now.astimezone(LOCAL).date()


def tonight(now: datetime) -> date:
    """The night the edition announces, named after the local date on which it starts."""
    return (now.astimezone(LOCAL) - timedelta(hours=NIGHT_TURNS_H)).date()


def season(d: date) -> str | None:
    md = d.month * 100 + d.day
    for name, ((m1, d1), (m2, d2)) in SEASONS.items():
        if m1 * 100 + d1 <= md <= m2 * 100 + d2:
            return name
    return None


def _read(get: Fetch, url: str, now: datetime, max_age_days: int) -> tuple[dict | None, str | None, str | None]:
    """(document, sha256 of the bytes, failure) for one public JSON file."""
    code, body = get(url)
    if code != 200:
        return None, None, f"http {code}"
    try:
        doc = json.loads(body)
    except json.JSONDecodeError:
        return None, None, "json"
    try:
        generated = datetime.strptime(doc["generated"], "%Y-%m-%dT%H:%MZ").replace(tzinfo=ZoneInfo("UTC"))
    except (KeyError, TypeError, ValueError):
        return None, None, "generated"
    if now - generated > timedelta(days=max_age_days):
        return None, None, f"stale {doc['generated']}"
    return doc, hashlib.sha256(body.encode("utf-8")).hexdigest(), None


def _water_territory() -> dict:
    return {"country": "ES", "type": "water_body", "scheme": CARANDIA["scheme"], "code": CARANDIA["water_body"],
            "basin": "pas-pisuena", "relation": "gauge on the water body (by attribute)",
            "catchment_km2": CARANDIA["catchment_km2"], "basin_km2": CARANDIA["basin_km2"]}


def water(get: Fetch, now: datetime) -> list[dict]:
    """Carandía and the coverage of the gauge network, from evaluated.json and signals.json."""
    base = f"{PAGES}/{CAUDAL}/"
    ev, ev_hash, ev_fail = _read(get, base + "evaluated.json", now, CAUDAL_MAX_AGE_DAYS)
    sig, sig_hash, sig_fail = _read(get, base + "signals.json", now, CAUDAL_MAX_AGE_DAYS)
    signal = next((s for s in (sig or {}).get("signals", []) if s.get("id") == CARANDIA["id"]), None)
    unit = next((u for u in (ev or {}).get("units", []) if u.get("id") == CARANDIA["id"]), None)

    gauge = {
        "key": f"{CAUDAL}/{CARANDIA['id']}", "project": CAUDAL, "source_id": CARANDIA["id"],
        "label": {"name": CARANDIA["name"], "river": CARANDIA["river"]},
        "nature": "observation", "territory": _water_territory(),
        "time": {"timezone": "Europe/Madrid"}, "magnitude": None,
        "quality": {"provisional": True, "notes": ["saih_provisional", "indicio_no_infraccion"]},
        "provenance": {"url": CARANDIA["url"], "files": [], "license": "CC BY 4.0", "rule": None},
        "carried_from": None,
    }
    if unit is not None:
        period = ev["period"]
        gauge["time"].update(period_start=period["start"], period_end=period["end"], source_generated=ev["generated"])
        gauge["provenance"]["rule"] = ev.get("rule")
        gauge["provenance"]["files"].append({"url": base + "evaluated.json", "sha256": ev_hash})
        if unit["status"] == "evaluated":
            gauge["state"] = "measured"
            gauge["magnitude"] = {"value": unit["value"], "of": unit["of"], "unit": "días"}
        else:
            gauge["state"] = "no_data"
    elif signal is not None:
        # evaluated.json unreadable, but a signal is itself a measurement: some day was below.
        d = signal["details"]
        start = (date.fromisoformat(signal["date"]) - timedelta(days=d["days"] - 1)).isoformat()
        gauge["time"].update(period_start=start, period_end=signal["date"], source_generated=sig["generated"])
        gauge["state"] = "measured"
        gauge["magnitude"] = {"value": d["days_below"], "of": d["days"], "unit": "días"}
    elif ev is not None:
        gauge["state"] = "no_coverage"           # the file was read and the gauge is not in it
    else:
        gauge["state"] = "source_failed"
        gauge["quality"]["failure"] = ev_fail
    if signal is not None and gauge["state"] == "measured":
        d = signal["details"]
        gauge["magnitude"]["last"] = {"date": signal["date"], "value": signal["value"]["amount"], "unit": "m³/s",
                                      "minimum": d["minimum"], "below_now": d["below_now"]}
        gauge["provenance"]["files"].append({"url": base + "signals.json", "sha256": sig_hash})
    if gauge["state"] == "measured":
        _attach_series(get, gauge, unit, signal)

    coverage = {
        "key": f"{CAUDAL}/coverage", "project": CAUDAL, "source_id": "coverage",
        "label": {"name": "network"}, "nature": "coverage",
        "territory": {"country": "ES", "type": "basin_district_group", "codes": list(BASINS)},
        "time": {"timezone": "Europe/Madrid"}, "magnitude": None,
        "quality": {"provisional": True, "notes": []},
        "provenance": {"url": base, "files": [], "license": "CC BY 4.0", "rule": None},
        "carried_from": None,
    }
    if ev is None:
        coverage["state"] = "source_failed"
        coverage["quality"]["failure"] = ev_fail
    else:
        counts = {b: {"evaluated": 0, "no_data": 0, "excluded": 0, "with_signal": 0} for b in BASINS}
        for u in ev.get("units", []):
            b = u["id"].split("-", 1)[0]
            if b in counts and u.get("status") in ("evaluated", "no_data", "excluded"):
                counts[b][u["status"]] += 1
                counts[b]["with_signal"] += bool(u.get("signal"))
        coverage["state"] = "measured"
        coverage["magnitude"] = {"by_basin": counts, "unit": "estaciones"}
        coverage["time"].update(period_start=ev["period"]["start"], period_end=ev["period"]["end"],
                                source_generated=ev["generated"])
        coverage["provenance"]["files"].append({"url": base + "evaluated.json", "sha256": ev_hash})
    return [gauge, coverage]


def _attach_series(get: Fetch, gauge: dict, unit: dict | None, signal: dict | None) -> None:
    """The 30 daily means behind the record, read at one commit of Caudal Ecológico (series.py).

    Without a traceable series that matches the producer's report the record keeps its text
    and says which series is missing; it is never mixed with another revision's data.
    """
    tm, mag = gauge["time"], gauge["magnitude"]
    report = {"station": CARANDIA["id"], "period_start": tm.get("period_start"), "period_end": tm.get("period_end"),
              "unit": "m³/s", "last": mag.get("last"), "rule": gauge["provenance"].get("rule"),
              "value": mag["value"], "of": mag["of"]}
    if mag.get("last") and mag["last"]["date"] != tm.get("period_end"):
        report["period_end"] = None       # the signal's last day and the period disagree: no series
    try:
        found, files = series.read(get, date.fromisoformat(tm["period_end"]), report)
    except (series.SeriesError, KeyError, ValueError) as e:
        gauge["series"] = None
        gauge["quality"]["series_unavailable"] = f"{series.STATION}: {e}"
        return
    gauge["series"] = found
    gauge["provenance"]["files"] += files


def birds(get: Fetch, now: datetime) -> list[dict]:
    """Tonight's forecast in the Spanish radar cities, or why there is none."""
    night = tonight(now)
    doc, sha, fail = _read(get, f"{PAGES}/{SUBNOCTE}/signals.json", now, SUBNOCTE_MAX_AGE_DAYS)
    rec = {
        "key": f"{SUBNOCTE}/{night.isoformat()}", "project": SUBNOCTE, "source_id": night.isoformat(),
        "label": {"name": "tonight"}, "nature": "forecast",
        "territory": {"country": "ES", "type": "radar_cities", "relation": "city radar, not a basin"},
        "time": {"timezone": "Europe/Madrid", "valid_for_night": night.isoformat(), "season": season(night)},
        "magnitude": None, "quality": {"provisional": True, "notes": []},
        "provenance": {"url": f"{PAGES}/{SUBNOCTE}/", "files": [], "license": None,
                       "rule": "Percentil local por radar y temporada; fuera de temporada no hay umbral"},
        "carried_from": None,
    }
    if doc is None:
        rec["state"] = "source_failed"
        rec["quality"]["failure"] = fail
        return [rec]
    rec["time"]["source_generated"] = doc["generated"]
    rec["provenance"]["files"].append({"url": f"{PAGES}/{SUBNOCTE}/signals.json", "sha256": sha})
    rated = sorted(({"city": (s.get("details") or {}).get("city") or (s.get("municipality_names") or [s["id"]])[0],
                     "level": s["status"]}
                    for s in doc.get("signals", [])
                    if s.get("date") == night.isoformat() and s.get("status") in LEVELS),
                   key=lambda c: (LEVELS.index(c["level"]), c["city"]))
    if rated:
        rec["state"] = "forecast"
        rec["magnitude"] = {"cities": rated, "unit": "ciudades"}
    elif season(night) is None:
        rec["state"] = "out_of_season"
    else:
        rec["state"] = "unrated"
    return [rec]


# --- French groundwater (design/07-lugares.md): Acuíferos de Francia's evaluated set and signals.
ACUIFEROS = "acuiferos-francia"
ACUIFEROS_MAX_AGE_DAYS = 3
FR_SCHEME = "fr-sandre-mesout-edl2019"
FR_BODIES = ("HG103",)                       # Champigny: the whole body, as the producer assigns it
FR_POINTS = ("BSS000MWFU", "BSS000MVYP")     # around Saint-Germain-en-Laye, each with its own body
LOW = ("low", "very_low")
FR_LICENSE = "Licence Ouverte 2.0 (ADES, BRGM)"


def _full_month(period: dict, today: date) -> str | None:
    """'YYYY-MM' when the period is one whole calendar month that has already ended, else None."""
    try:
        start, end = date.fromisoformat(period["start"]), date.fromisoformat(period["end"])
    except (KeyError, TypeError, ValueError):
        return None
    if start.day != 1 or (end + timedelta(days=1)).day != 1 or (start.year, start.month) != (end.year, end.month):
        return None
    return start.strftime("%Y-%m") if end < today else None


def groundwater_fr(get: Fetch, now: datetime) -> list[dict]:
    """Champigny (HG103) and two points near Saint-Germain, from evaluated.json checked against signals.json.

    The share is taken over the classified points; the points without a class are counted apart and
    never as normal. A file that does not add up is a failed source, not a smaller figure.
    """
    base = f"{PAGES}/{ACUIFEROS}/"
    ev, ev_hash, ev_fail = _read(get, base + "evaluated.json", now, ACUIFEROS_MAX_AGE_DAYS)
    sig, sig_hash, sig_fail = _read(get, base + "signals.json", now, ACUIFEROS_MAX_AGE_DAYS)
    fail = ev_fail or sig_fail
    month = None
    if not fail:
        month = _full_month(ev.get("period") or {}, edition_date(now))
        if (ev.get("source") != ACUIFEROS or ev.get("kind") != "groundwater_level"
                or (ev.get("territory_scheme") or {}).get("id") != FR_SCHEME):
            fail = "schema"
        elif month is None:
            fail = "period"
    units = {u.get("id"): u for u in (ev or {}).get("units", [])} if not fail else {}
    files = [] if fail else [{"url": base + "evaluated.json", "sha256": ev_hash},
                             {"url": base + "signals.json", "sha256": sig_hash}]

    def record(code: str, nature_type: str) -> dict:
        return {"key": f"{ACUIFEROS}/{code}", "project": ACUIFEROS, "source_id": code,
                "label": {"name": code}, "nature": "observation",
                "territory": {"country": "FR", "type": nature_type, "scheme": FR_SCHEME},
                "time": {"timezone": "Europe/Paris"}, "magnitude": None,
                "quality": {"provisional": False, "notes": []},
                "provenance": {"url": base + "fr/", "files": list(files), "license": FR_LICENSE,
                               "rule": (ev or {}).get("rule") if not fail else None},
                "carried_from": None}

    def timed(r: dict) -> None:
        r["time"].update(period_start=ev["period"]["start"], period_end=ev["period"]["end"], month=month,
                         source_generated=ev["generated"])

    out = []
    for code in FR_BODIES:
        r = record(code, "groundwater_body")
        r["territory"]["code"] = code
        problem = fail
        if not problem:
            row = next((t for t in ev.get("territories", []) if t.get("code") == code), None)
            mine = [u for u in units.values() if (u.get("territory") or {}).get("code") == code]
            classified = [u for u in mine if u.get("status") == "evaluated" and u.get("class")]
            unclassified = [u for u in mine if u not in classified]
            low = [u for u in classified if u["class"] == "low"]
            very_low = [u for u in classified if u["class"] == "very_low"]
            flagged = {s["id"] for s in sig.get("signals", [])
                       if (s.get("details") or {}).get("water_body_code") == code
                       and (s.get("details") or {}).get("month") == month}
            if row is None:
                problem = "no_coverage"
            elif (len(classified) + len(unclassified) != row.get("units") or len(classified) != row.get("evaluated")
                  or len(unclassified) != row.get("no_data") or len(low) + len(very_low) != row.get("low")
                  or flagged != {u["id"] for u in low + very_low}):
                problem = "inconsistent"
        if problem == "no_coverage":
            r["state"] = "no_coverage"
        elif problem:
            r["state"] = "source_failed"
            r["quality"]["failure"] = problem
        else:
            timed(r)
            r["label"]["name"] = row.get("name", code)
            r["state"] = "measured"
            r["magnitude"] = {"value": len(low) + len(very_low), "of": len(classified), "unit": "piezómetros",
                              "points": len(mine), "classified": len(classified), "unclassified": len(unclassified),
                              "low": len(low), "very_low": len(very_low)}
        out.append(r)
    for code in FR_POINTS:
        r = record(code, "piezometer")
        u = units.get(code)
        if fail:
            r["state"] = "source_failed"
            r["quality"]["failure"] = fail
        elif u is None:
            r["state"] = "no_coverage"
        else:
            timed(r)
            r["territory"]["code"] = (u.get("territory") or {}).get("code")
            if u.get("status") == "evaluated" and u.get("class"):
                r["state"] = "measured"
                r["magnitude"] = {"value": 1 if u["class"] in LOW else 0, "of": 1, "unit": "piezómetros",
                                  "class": u["class"]}
            else:
                r["state"] = "no_data"
                r["quality"]["reason"] = u.get("reason") or "no_data"
        out.append(r)
    return out


SUBSTANCE_SKIP = {"source_generated", "files"}


def substance(evidence: list[dict]) -> str:
    """A hash of what the records say, without when the sources were regenerated or their bytes.

    Two runs that read the same facts make the same edition; a fact that changes makes a revision.
    """
    def strip(x):
        if isinstance(x, dict):
            return {k: strip(v) for k, v in sorted(x.items()) if k not in SUBSTANCE_SKIP}
        if isinstance(x, list):
            return [strip(v) for v in x]
        return x
    return hashlib.sha256(json.dumps(strip(evidence), ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def build(get: Fetch, now: datetime) -> dict:
    """A new edition, not yet numbered: the archive gives it its revision."""
    evidence = water(get, now) + birds(get, now) + groundwater_fr(get, now)
    return {"schema": SCHEMA, "date": edition_date(now).isoformat(),
            "emitted": now.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%MZ"),
            "revision": None, "supersedes": None, "reason": None, "evidence": evidence}
