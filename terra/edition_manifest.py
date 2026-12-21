"""The list of what one edition of the portal is made of: docs/edicion.json.

The Android app carries a copy of docs/ and, with network, looks for a newer one. This file is what it reads first:
every file of the portal with its size and SHA-256, a name for the whole set (a hash of that list) and the moment it
was built. The app downloads only what changed, checks every file against this list and keeps the edition it had
unless the whole new one is verified. The web does not use it (its service worker has its own seal).

Text files are hashed with Git's line endings (LF), as Pages serves them, whatever the local checkout does. Identical
contents give an identical file: «built» is kept while the set does not change.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

NAME = "edicion.json"
BINARY = {".png", ".jpg", ".jpeg", ".webp", ".ico", ".pdf", ".woff2", ".gif", ".zip"}
SKIP = {NAME, "sw.js"}          # the list itself; the web worker, which the app does not use


def served(path: Path) -> bytes:
    data = path.read_bytes()
    return data if path.suffix.lower() in BINARY else data.replace(b"\r\n", b"\n")


def listing(docs: Path) -> list[dict]:
    out = []
    for f in sorted(p for p in docs.rglob("*") if p.is_file()):
        rel = f.relative_to(docs).as_posix()
        if rel in SKIP:
            continue
        data = served(f)
        out.append({"path": rel, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    return out


def write(docs: Path, now: datetime | None = None) -> dict:
    files = listing(docs)
    h = hashlib.sha256()
    for f in files:
        h.update(f"{f['path']}\0{f['bytes']}\0{f['sha256']}\n".encode("utf-8"))
    ident = h.hexdigest()[:16]
    target = docs / NAME
    built = None
    if target.exists():
        try:
            old = json.loads(target.read_text(encoding="utf-8"))
            if old.get("id") == ident:
                built = old.get("built")
        except (ValueError, OSError):
            pass
    if not built:
        built = (now or datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ")
    data_date = ""
    try:
        data_date = str(json.loads((docs / "estado.json").read_text(encoding="utf-8")).get("generated") or "")
    except (ValueError, OSError):
        pass
    doc = {"schema": 1, "id": ident, "built": built, "data_date": data_date,
           "bytes": sum(f["bytes"] for f in files), "files": files}
    text = json.dumps(doc, ensure_ascii=False, indent=1) + "\n"
    if not target.exists() or target.read_bytes().replace(b"\r\n", b"\n") != text.encode("utf-8"):
        target.write_bytes(text.encode("utf-8"))
    return doc
