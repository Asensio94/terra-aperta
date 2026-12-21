"""Reproduce an export of the analysis page outside the browser.

    python -m terra.platform.export <edition-date> <revision> [--mode published|observed] [--docs docs] [--out DIR]

Writes cobertura.csv, hg103.csv and manifiesto.json. The CSV bytes are the ones docs/plataforma.js downloads for the
same choice, so the csv_sha256 of a manifest made in the browser can be checked here (tests/test_export.py).
Only published aggregates: no observation, no position, nothing personal.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

from .pages import analysis_data

COVERAGE_HEAD = ["basin", "evaluated", "no_data", "excluded", "total", "with_signal"]
HG_HEAD = ["points", "classified", "unclassified", "low", "very_low", "month"]
CONFIDENTIALITY = ("Published aggregates by basin and by groundwater body. No observation, position, person or species "
                   "location is included.")


def pick(data: dict, date: str, revision: int, mode: str = "published") -> dict:
    """The revision asked for; in «observed» mode, the latest one that describes the same observed period."""
    rev = next((r for r in data["revisions"] if r["date"] == date and r["revision"] == revision), None)
    if rev is None:
        raise LookupError(f"no revision {date} r{revision}")
    if mode == "observed" and rev["coverage"]:
        same = [r for r in data["revisions"] if r["coverage"] and r["coverage"]["period"] == rev["coverage"]["period"]]
        rev = same[-1]
    return rev


def _cell(value) -> str:
    """The same escape as csvCell in docs/plataforma.js: quotes, commas and line breaks."""
    s = str(value)
    return '"' + s.replace('"', '""') + '"' if any(c in s for c in '",\n\r') else s


def coverage_csv(rev: dict) -> str:
    rows = [COVERAGE_HEAD]
    for basin, c in ((rev["coverage"] or {}).get("by_basin") or {}).items():
        rows.append([basin, c["evaluated"], c["no_data"], c["excluded"], c["evaluated"] + c["no_data"] + c["excluded"], c["with_signal"]])
    return "\n".join(",".join(_cell(x) for x in r) for r in rows) + "\n"


def hg_csv(rev: dict) -> str:
    hg = rev["hg103"]
    rows = [HG_HEAD] + ([[("" if hg.get(k) is None else hg[k]) for k in HG_HEAD]] if hg else [])
    return "\n".join(",".join(_cell(x) for x in r) for r in rows) + "\n"


def sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def manifest(rev: dict, mode: str) -> dict:
    csv, hg = coverage_csv(rev), hg_csv(rev)
    cov = rev["coverage"] or {}
    by = cov.get("by_basin") or {}
    return {
        "schema": "terra-aperta/exportacion/2", "source": rev["file"], "source_sha256": rev["sha256"],
        "edition": rev["date"], "revision": rev["revision"], "emitted": rev["emitted"], "mode": mode,
        "scope": {"coverage": sorted(by), "groundwater_body": "HG103" if rev["hg103"] else None},
        "period": {"coverage": cov.get("period"), "groundwater_month": (rev["hg103"] or {}).get("month")},
        "method": {"coverage": cov.get("provenance"), "groundwater": (rev["hg103"] or {}).get("provenance")},
        "effort": "not applicable: figures published by their producers, not field effort",
        "coverage": {b: {"evaluated": c["evaluated"], "total": c["evaluated"] + c["no_data"] + c["excluded"]} for b, c in by.items()},
        "exclusions": {b: {"no_data": c["no_data"], "excluded": c["excluded"]} for b, c in by.items()},
        "confidentiality": CONFIDENTIALITY,
        "files": {"cobertura.csv": {"rows": csv.count("\n") - 1, "sha256": sha(csv)},
                  "hg103.csv": {"rows": hg.count("\n") - 1, "sha256": sha(hg)}},
        "rows": csv.count("\n") - 1, "csv_sha256": sha(csv),
        "check": "evaluated + no_data + excluded = total",
        "reproduce": f"python -m terra.platform.export {rev['date']} {rev['revision']} --mode {mode}",
    }


def write(docs: Path, date: str, revision: int, mode: str, out: Path) -> dict:
    rev = pick(analysis_data(docs), date, revision, mode)
    out.mkdir(parents=True, exist_ok=True)
    m = manifest(rev, mode)
    (out / "cobertura.csv").write_bytes(coverage_csv(rev).encode("utf-8"))
    (out / "hg103.csv").write_bytes(hg_csv(rev).encode("utf-8"))
    (out / "manifiesto.json").write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding="utf-8")
    return m


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m terra.platform.export", description=__doc__.splitlines()[0])
    ap.add_argument("date"), ap.add_argument("revision", type=int)
    ap.add_argument("--mode", choices=("published", "observed"), default="published")
    ap.add_argument("--docs", type=Path, default=Path("docs")), ap.add_argument("--out", type=Path, default=Path("exportacion"))
    a = ap.parse_args(argv)
    try:
        m = write(a.docs, a.date, a.revision, a.mode, a.out)
    except LookupError as e:
        print(e, file=sys.stderr)
        return 2
    print(f"{a.out}: cobertura.csv {m['files']['cobertura.csv']['sha256'][:16]}… · hg103.csv · manifiesto.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
