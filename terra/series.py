"""The 30 daily means behind Carandía's evidence, read from Caudal Ecológico at one fixed commit.

design/07-lugares.md, resolution of 19 December 2026, point 3: during the build only, resolve the
full id of Caudal Ecológico's main once, read data/flows/cantabrico-1216.csv (and the minimums in
data/requirements/cantabrico.csv) from that commit, and keep the normalised window in the
evidence. The browser never reads main.

- 30 inclusive calendar days ending on the last day of Carandía's evidence. Duplicate dates or a
  value that is not finite reject the whole file. A missing day stays a gap; a day with fewer
  readings than expected is marked partial. Nothing is interpolated.
- The window must agree with the producer's own report (evaluated.json and signals.json): station,
  period, final mean, unit, days compared and rule. Otherwise there is no series, only the text.
- Each day's minimum is the one the plan file can vouch for: a single ordinary row in force and no
  drought row covering that day. If any day with a mean lacks one, the counts that need it are
  left out.
- The commit and the sha256 of the bytes go to `provenance.files`, which `edition.substance`
  ignores: a commit that leaves the window as it was does not make a new revision.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import math
import re
from datetime import date, timedelta
from typing import Callable

Fetch = Callable[[str], "tuple[int, str]"]

REPO = "Asensio94/caudal-ecologico"
STATION = "cantabrico-1216"
BASIN = "cantabrico"
DAYS = 30
CURVE_DAYS = 10
TOLERANCE = 0.05                           # Caudal Ecológico's margin for measurement error
ATTRIBUTION = ("Caudal Ecológico, a partir de los datos provisionales del SAIH de la "
               "Confederación Hidrográfica del Cantábrico")
LICENSE_URL = "https://github.com/Asensio94/caudal-ecologico/blob/635ddd8/README.md"
API_MAIN = f"https://api.github.com/repos/{REPO}/commits/main"


def raw(sha: str, path: str) -> str:
    return f"https://raw.githubusercontent.com/{REPO}/{sha}/{path}"


def permalink(sha: str, path: str) -> str:
    return f"https://github.com/{REPO}/blob/{sha}/{path}"


def main_commit(get: Fetch) -> str:
    code, body = get(API_MAIN)
    if code != 200:
        raise SeriesError(f"commit http {code}")
    sha = json.loads(body).get("sha", "")
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise SeriesError("commit id")
    return sha


class SeriesError(Exception):
    """The series cannot be traced or does not match the producer: keep the textual card."""


def parse_flows(text: str) -> dict[date, dict]:
    rows: dict[date, dict] = {}
    for r in csv.DictReader(io.StringIO(text)):
        d = date.fromisoformat(r["date"])
        if d in rows:
            raise SeriesError(f"duplicate date {d}")
        q = None
        if r["q_mean"] not in ("", None):
            q = float(r["q_mean"])
            if not math.isfinite(q) or q < 0:
                raise SeriesError(f"value not finite on {d}")
        readings, expected = int(r["readings"] or 0), int(r["expected"] or 0)
        rows[d] = {"q": q, "readings": readings, "expected": expected}
    return rows


def minimums(text: str, station: str, days: list[date]) -> dict[date, float | None]:
    """The minimum each day that the plan file vouches for, None where it cannot."""
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["station_id"] == station]

    def covers(r: dict, d: date) -> bool:
        return date.fromisoformat(r["valid_from"]) <= d and (not r["valid_to"] or d <= date.fromisoformat(r["valid_to"]))
    out = {}
    for d in days:
        ordinary = [r for r in rows if r["regime"] == "ordinary" and covers(r, d)]
        drought = [r for r in rows if r["regime"] != "ordinary" and covers(r, d) and r[f"m{d.month:02d}"] != ""]
        value = ordinary[0][f"m{d.month:02d}"] if len(ordinary) == 1 and not drought else ""
        out[d] = float(value) if value != "" else None
    return out


def window(flows: dict[date, dict], mins: dict[date, float | None], end: date) -> list[dict]:
    out = []
    for i in range(DAYS - 1, -1, -1):
        d = end - timedelta(days=i)
        r = flows.get(d)
        if r is None or r["q"] is None:
            state = "missing"
        elif r["expected"] and r["readings"] >= r["expected"]:
            state = "complete"
        else:
            state = "partial"
        out.append({"date": d.isoformat(), "q": None if state == "missing" else r["q"],
                    "readings": r["readings"] if r else 0, "expected": r["expected"] if r else None,
                    "state": state, "minimum": mins.get(d)})
    return out


def counts(days: list[dict]) -> dict | None:
    """Days below the minimum and below it with the 5 % margin, compared before rounding.

    None when a day with a mean has no minimum that can be vouched for.
    """
    with_q = [x for x in days if x["q"] is not None]
    if any(x["minimum"] is None for x in with_q):
        return None
    return {"compared": len(with_q),
            "below_minimum": sum(x["q"] < x["minimum"] for x in with_q),
            "below_margin": sum(x["q"] < (1 - TOLERANCE) * x["minimum"] for x in with_q)}


def descents(days: list[dict]) -> dict | None:
    """The last change, and how many falls came before it, only across consecutive complete days."""
    tail = []
    for x in reversed(days):
        if x["state"] != "complete":
            break
        tail.append(x["q"])
    tail.reverse()
    if len(tail) < 2:
        return None
    last, prev = tail[-1], tail[-2]
    falls = 0
    for a, b in zip(reversed(tail[:-2]), reversed(tail[1:-1])):   # pairs before the last change
        if b < a:
            falls += 1
        else:
            break
    return {"from": prev, "to": last, "rising": last > prev, "falls_before": falls}


def check(days: list[dict], c: dict | None, report: dict) -> None:
    """The window against the producer's report. Raises SeriesError on any mismatch."""
    end = days[-1]
    if report.get("station") != STATION:
        raise SeriesError("station")
    if report.get("period_start") and report["period_start"] != days[0]["date"]:
        raise SeriesError("period start")
    if report.get("period_end") != end["date"]:
        raise SeriesError("period end")
    if report.get("unit", "m³/s") != "m³/s":
        raise SeriesError("unit")
    last = report.get("last")
    if last:
        if end["q"] is None or round(end["q"], 4) != round(last["value"], 4):
            raise SeriesError("final mean")
        if last.get("minimum") is not None and end["minimum"] != last["minimum"]:
            raise SeriesError("minimum")
    rule = report.get("rule")
    if rule is not None and f"{1 - TOLERANCE:.2f}".replace(".", ",") not in rule:
        raise SeriesError("rule")
    if report.get("of") is not None:
        if c is None:
            raise SeriesError("no minimum to compare")
        if c["compared"] != report["of"] or c["below_margin"] != report["value"]:
            raise SeriesError("days compared")


def read(get: Fetch, end: date, report: dict) -> tuple[dict, list[dict]]:
    """(series, provenance files) for the window ending on `end`. Raises SeriesError."""
    sha = main_commit(get)
    files, texts = [], {}
    for path in (f"data/flows/{STATION}.csv", f"data/requirements/{BASIN}.csv"):
        code, body = get(raw(sha, path))
        if code != 200:
            raise SeriesError(f"{path} http {code}")
        texts[path] = body
        files.append({"url": permalink(sha, path), "commit": sha,
                      "sha256": hashlib.sha256(body.encode("utf-8")).hexdigest()})
    flows = parse_flows(texts[f"data/flows/{STATION}.csv"])
    span = [end - timedelta(days=i) for i in range(DAYS)]
    days = window(flows, minimums(texts[f"data/requirements/{BASIN}.csv"], STATION, span), end)
    c = counts(days)
    check(days, c, report)
    return ({"station": STATION, "unit": "m³/s", "days": days, "counts": c, "descents": descents(days),
             "attribution": ATTRIBUTION, "license": LICENSE_URL}, files)
