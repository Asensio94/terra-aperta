"""The archive of citable editions: docs/ediciones/<date>/r<n>/ and docs/ediciones/index.json.

Rules (design/04-data.md, «Política operativa»):
- A revision is written once. Its edicion.json never changes; its pages only gain a notice when a
  later revision replaces it, and that notice is drawn from the index, not from new data.
- A new revision is written only when what the evidence says changes (edition.substance), with
  the reason, so a robot that runs three times a day does not make three editions.
- Everything is written and checked in a temporary folder first; the folder is moved into place
  in one step and the index is written last. A failure leaves the archive as it was.
- A source that fails carries over its last valid observation, with the edition it comes from.
  Forecasts are never carried over: yesterday's night is not tonight's.

    python -m terra.archive reproduce [docs/ediciones/2026-12-18/r1]   # rebuild pages, compare bytes
    python -m terra.archive correct 2026-12-18 --reason-es "…" --reason-fr "…" --patch fix.json
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import shutil
import sys
from pathlib import Path

from .edition import SCHEMA, substance
from .edition_web import render, render_index

ROOT = Path(__file__).resolve().parent.parent / "docs" / "ediciones"
STATES = {"measured", "no_data", "no_coverage", "source_failed", "forecast", "out_of_season", "unrated"}
NATURES = {"observation", "forecast", "coverage"}
LABELS = {
    "caudal-ecologico/cantabrico-1216": ("Caudal Ecológico, Carandía", "Caudal Ecológico, Carandía"),
    "caudal-ecologico/coverage": ("Caudal Ecológico, conjunto evaluado", "Caudal Ecológico, ensemble évalué"),
    "acuiferos-francia/HG103": ("Acuíferos de Francia, Champigny", "Acuíferos de Francia, Champigny"),
    "acuiferos-francia/BSS000MWFU": ("Acuíferos de Francia, Bois-d’Arcy", "Acuíferos de Francia, Bois-d’Arcy"),
    "acuiferos-francia/BSS000MVYP": ("Acuíferos de Francia, Beynes", "Acuíferos de Francia, Beynes"),
}


def _write(path: Path, text: str) -> None:
    """Same bytes on every system: UTF-8 and \\n, whatever the platform's newline."""
    path.write_bytes(text.encode("utf-8"))


def _dump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=1) + "\n"


def load_index(root: Path = ROOT) -> dict:
    f = root / "index.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    return {"schema": SCHEMA.replace("edicion", "indice"), "editions": {}}


def read_edition(root: Path, date: str, rev: int) -> dict:
    return json.loads((root / date / f"r{rev}" / "edicion.json").read_text(encoding="utf-8"))


def current(index: dict, date: str) -> int | None:
    revs = index["editions"].get(date, {}).get("revisions", [])
    return max((r["revision"] for r in revs), default=None)


def superseded_by(index: dict, date: str, rev: int) -> int | None:
    cur = current(index, date)
    return cur if cur and cur > rev else None


def carry_over(ed: dict, index: dict, root: Path) -> None:
    """Give each failed observation its last valid value from the archive, with where it comes from."""
    for rec in ed["evidence"]:
        if rec["state"] != "source_failed" or rec["nature"] != "observation":
            continue
        for d in sorted(index["editions"], reverse=True):
            if d > ed["date"]:
                continue
            rev = current(index, d)
            prev = next((r for r in read_edition(root, d, rev)["evidence"] if r["key"] == rec["key"]), None)
            if prev is None:
                continue
            origin = prev.get("carried_from")
            if prev["state"] == "source_failed" and not origin:
                continue
            rec["carried_from"] = origin or {"date": d, "revision": rev, "state": prev["state"]}
            rec["magnitude"] = copy.deepcopy(prev.get("magnitude"))
            rec["time"] = {**copy.deepcopy(prev["time"]), "timezone": rec["time"]["timezone"]}
            rec["provenance"]["rule"] = prev["provenance"].get("rule")
            break


def auto_reason(old: dict, new: dict) -> dict:
    a = {r["key"]: substance([r]) for r in old["evidence"]}
    b = {r["key"]: substance([r]) for r in new["evidence"]}
    changed = [k for k in sorted(set(a) | set(b)) if a.get(k) != b.get(k)]
    def name(k: str, i: int) -> str:
        if k in LABELS:
            return LABELS[k][i]
        if k.startswith("sub-nocte/"):
            return ("Sub Nocte, previsión de la noche", "Sub Nocte, prévision de la nuit")[i]
        return k
    return {"es": "Nueva lectura de las fuentes. Cambia: " + "; ".join(name(k, 0) for k in changed) + ".",
            "fr": "Nouvelle lecture des sources. Change : " + " ; ".join(name(k, 1) for k in changed) + "."}


def validate(ed: dict) -> None:
    """Refuse an edition that breaks the evidence sheet. Raises ValueError."""
    if ed.get("schema") != SCHEMA or not isinstance(ed.get("revision"), int) or ed["revision"] < 1:
        raise ValueError("schema or revision")
    if (ed["revision"] > 1) != bool(ed.get("supersedes")) or (ed["revision"] > 1) != bool(ed.get("reason")):
        raise ValueError("a revision after the first needs supersedes and reason, the first neither")
    if ed.get("reason") and not (ed["reason"].get("es") and ed["reason"].get("fr")):
        raise ValueError("reason in both languages")
    keys = [r["key"] for r in ed["evidence"]]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate evidence key")
    for r in ed["evidence"]:
        if r["state"] not in STATES or r["nature"] not in NATURES:
            raise ValueError(f"{r['key']}: state or nature")
        if r["state"] in ("no_data", "no_coverage", "out_of_season", "unrated") and r.get("magnitude"):
            raise ValueError(f"{r['key']}: a value without a measurement")
        if r["state"] == "measured" and r["nature"] == "observation" and r["magnitude"]["value"] is None:
            raise ValueError(f"{r['key']}: measured without value")
        if r["state"] == "source_failed" and r.get("magnitude") and not r.get("carried_from"):
            raise ValueError(f"{r['key']}: a failed source with a value of unknown origin")
        for f in r["provenance"].get("files", []):
            if not f["url"].startswith("https://") or len(f.get("sha256") or "") != 64:
                raise ValueError(f"{r['key']}: provenance")


def _pages(ed: dict, folder: Path, superseded: int | None) -> None:
    (folder / "fr").mkdir(parents=True, exist_ok=True)
    _write(folder / "index.html", render(ed, "es", superseded))
    _write(folder / "fr" / "index.html", render(ed, "fr", superseded))


def _archive_pages(index: dict, root: Path) -> None:
    (root / "fr").mkdir(parents=True, exist_ok=True)
    _write(root / "index.html", render_index(index, "es"))
    _write(root / "fr" / "index.html", render_index(index, "fr"))


def publish(ed: dict, root: Path = ROOT, reason: dict | None = None) -> tuple[str, int] | None:
    """Number, check and write one edition. Returns (date, revision), or None if nothing changed."""
    ed = copy.deepcopy(ed)
    root.mkdir(parents=True, exist_ok=True)
    index = load_index(root)
    date = ed["date"]
    carry_over(ed, index, root)
    sub = substance(ed["evidence"])
    revs = index["editions"].get(date, {}).get("revisions", [])
    if revs and revs[-1]["substance"] == sub and reason is None:
        return None
    rev = len(revs) + 1
    ed["revision"] = rev
    if rev > 1:
        ed["supersedes"] = {"revision": rev - 1}
        ed["reason"] = reason or auto_reason(read_edition(root, date, rev - 1), ed)
    validate(ed)

    final = root / date / f"r{rev}"
    if final.exists():
        raise FileExistsError(f"{final} exists: a revision is never rewritten")
    tmp = root / f".tmp-{date}-r{rev}"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    try:
        _write(tmp / "edicion.json", _dump(ed))
        _pages(ed, tmp, None)
        if json.loads((tmp / "edicion.json").read_text(encoding="utf-8")) != ed:
            raise ValueError("edicion.json does not read back")
        final.parent.mkdir(parents=True, exist_ok=True)
        os.replace(tmp, final)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    entry = {"revision": rev, "emitted": ed["emitted"], "substance": sub, "reason": ed.get("reason")}
    index["editions"].setdefault(date, {"revisions": []})["revisions"].append(entry)
    if rev > 1:
        _pages(read_edition(root, date, rev - 1), root / date / f"r{rev - 1}", rev)
    _archive_pages(index, root)
    tmp_index = root / ".index.json.tmp"
    _write(tmp_index, _dump(index))
    os.replace(tmp_index, root / "index.json")      # last: until here, readers see the previous archive
    return date, rev


def correct(date: str, reason: dict, patch: list[dict], root: Path = ROOT) -> tuple[str, int]:
    """A hand correction: the current revision with some records replaced, published with its reason."""
    index = load_index(root)
    rev = current(index, date)
    if rev is None:
        raise ValueError(f"no edition for {date}")
    ed = read_edition(root, date, rev)
    by_key = {r["key"]: r for r in patch}
    unknown = set(by_key) - {r["key"] for r in ed["evidence"]}
    if unknown:
        raise ValueError(f"unknown evidence keys: {sorted(unknown)}")
    ed["evidence"] = [by_key.get(r["key"], r) for r in ed["evidence"]]
    ed.update(revision=None, supersedes=None, reason=None)
    out = publish(ed, root, reason=reason)
    assert out is not None
    return out


def reproduce(folder: Path, root: Path = ROOT) -> list[str]:
    """Rebuild a revision's pages from its JSON and the index; return the files that differ."""
    ed = json.loads((folder / "edicion.json").read_text(encoding="utf-8"))
    sup = superseded_by(load_index(root), ed["date"], ed["revision"])
    bad = []
    for lang, f in (("es", folder / "index.html"), ("fr", folder / "fr" / "index.html")):
        if f.read_bytes() != render(ed, lang, sup).encode("utf-8"):
            bad.append(str(f))
    return bad


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m terra.archive")
    sub = ap.add_subparsers(dest="cmd", required=True)
    rp = sub.add_parser("reproduce", help="rebuild the pages of one revision, or of all, and compare bytes")
    rp.add_argument("folder", nargs="?")
    cp = sub.add_parser("correct", help="publish a corrected revision")
    cp.add_argument("date")
    cp.add_argument("--reason-es", required=True)
    cp.add_argument("--reason-fr", required=True)
    cp.add_argument("--patch", required=True, help="JSON list of evidence records that replace those with the same key")
    a = ap.parse_args(argv)
    if a.cmd == "reproduce":
        folders = [Path(a.folder)] if a.folder else sorted(p for p in ROOT.glob("*/r*") if (p / "edicion.json").exists())
        bad = [f for folder in folders for f in reproduce(folder)]
        print(f"{len(folders)} revisions, {len(bad)} pages differ" + "".join(f"\n  {b}" for b in bad))
        return 1 if bad else 0
    patch = json.loads(Path(a.patch).read_text(encoding="utf-8"))
    print("published %s r%d" % correct(a.date, {"es": a.reason_es, "fr": a.reason_fr}, patch))
    return 0


if __name__ == "__main__":
    sys.exit(main())
