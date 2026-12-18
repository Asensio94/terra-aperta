"""The citable edition (milestone 1 of design/06-delivery.md): what was known, and when.

An edition is a list of evidence records, written once as JSON and never changed. The pages in
Spanish and French are drawn from that JSON alone (edition_web.py), so anyone can rebuild them.
Each record follows the minimum evidence sheet of design/04-data.md: identity, territory,
nature, time, magnitude, quality, provenance. Two pilot sources:

- Water: Caudal Ecológico's gauge at Carandía (Pas basin), read from evaluated.json, the file
  that tells a measured zero from a gauge nobody read (design/hito-0/conjunto-evaluado.md),
  plus the coverage of that file per basin, so a basin without data never reads as zero.
- Birds: Sub Nocte's forecast for tonight in the Spanish radar cities. Outside the passage
  seasons Sub Nocte rates no night and sends nothing; that is a state of its own, not a zero.

A source that cannot be read is recorded as failed. Its last valid record is carried over
from the archive with its original date, never as today's.
"""
from __future__ import annotations

import hashlib
import json
from datetime import date, datetime, timedelta
from typing import Callable
from zoneinfo import ZoneInfo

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
    evidence = water(get, now) + birds(get, now)
    return {"schema": SCHEMA, "date": edition_date(now).isoformat(),
            "emitted": now.astimezone(ZoneInfo("UTC")).strftime("%Y-%m-%dT%H:%MZ"),
            "revision": None, "supersedes": None, "reason": None, "evidence": evidence}
