"""The name of the service worker's installed set, derived from what it installs.

docs/sw.js keeps each version's shell (app.js, the general pages, the manifest, the icons, estado.json) in a cache
named after that version. The name is a hash of the worker's own code and of every installed file, written into
sw.js by the generator: any change to any of them changes sw.js, so the browser installs a new worker with a new
set, and two different versions never share a cache. Identical inputs give the identical name and an identical
sw.js, which the browser does not reinstall.

Text files are hashed with Git's line endings (LF), as Pages serves them, whatever the local checkout does.
"""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

RELEASE = re.compile(r"const release = 'terra-aperta-release-([^']*)';")
FILES = re.compile(r"const files = \[([^\]]*)\];")
PLACEHOLDER = "const release = 'terra-aperta-release-?';"

HEALTH_PAGES = ("estado-servicio/index.html", "fr/etat-du-service/index.html")
SHOWN = re.compile(r"<code data-release>[^<]*</code>")


def installed(sw: str) -> list[str]:
    return re.findall(r"'([^']+)'", FILES.search(sw).group(1))


def release_of(docs: Path) -> str:
    sw = (docs / "sw.js").read_bytes().replace(b"\r\n", b"\n").decode("utf-8")
    h = hashlib.sha256(RELEASE.sub(PLACEHOLDER, sw).encode("utf-8"))
    for f in installed(sw):
        data = (docs / f).read_bytes()
        if not f.endswith(".png"):
            data = data.replace(b"\r\n", b"\n")
        h.update(f"\0{f}\0{len(data)}\0".encode("utf-8"))
        h.update(data)
    return h.hexdigest()[:12]


def stamp(docs: Path) -> str:
    """Write the current name into docs/sw.js (only if it changed) and return it."""
    path = docs / "sw.js"
    sw = path.read_bytes().decode("utf-8")
    name = release_of(docs)
    new = RELEASE.sub(f"const release = 'terra-aperta-release-{name}';", sw)
    if new != sw:
        path.write_bytes(new.encode("utf-8"))
    # The service-state pages print this name. They are written before the seal and are not part of the installed
    # set (the name does not depend on them), so they are told here.
    for page in HEALTH_PAGES:
        f = docs / page
        if f.exists():
            html = f.read_bytes().decode("utf-8")
            told = SHOWN.sub(f"<code data-release>{name}</code>", html)
            if told != html:
                f.write_bytes(told.encode("utf-8"))
    return name
