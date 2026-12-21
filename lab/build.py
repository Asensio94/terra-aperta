"""The lab build: a copy of docs/ into lab/build/ with the permanent band, the lab configuration, the gateway client
(laboratorio.js) and the synthetic Viriditas demo. The public build (docs/) never holds any of these; tests check it
(tests/test_platform.py, PublicBuild).
"""
from __future__ import annotations

import csv
import base64
import json
import re
import os
import shutil
from pathlib import Path

from terra.platform.sync_contract import ENDPOINTS


def _jwt_role(token: str) -> str:
    """The role claim of a JWT-shaped key, or '' (new-style publishable keys carry none)."""
    try:
        part = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("role", "")
    except (IndexError, ValueError):
        return ""

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DOCS = ROOT / "docs"
BUILD = HERE / "build"
CASES = ROOT / "terra" / "viriditas" / "casos"

BAND = "LABORATORIO DE ENSAYO · local · sin salida a servicios reales"


def demo_series() -> list[dict]:
    """Two fictitious series from the shared Viriditas cases, labelled as such."""
    rows = list(csv.DictReader((CASES / "FICTICIO_visitas.csv").open(encoding="utf-8")))
    out = []
    for sid in ("F-PAS-B01", "F-SGL-U01"):
        vs = [{"date": r["fecha"], "time": r["hora_local"], "state": r["estado"], "damage": r["dano"]} for r in rows if r["serie_id"] == sid]
        if vs:
            out.append({"id": sid, "visits": vs, "demo": True})
    return out


def build() -> Path:
    target = BUILD.resolve()
    if target.parent != HERE or target.name != "build":        # only ever this folder
        raise SystemExit(f"refusing to replace {target}")
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(DOCS, target)
    (target / "laboratorio.js").write_bytes((HERE / "static" / "laboratorio.js").read_bytes())
    cfg = {"band": BAND, "demo": True, "engine": "sqlite", "sync": "/sync/v1", "endpoints": ENDPOINTS, "gateway": "/gateway/v1",
           "viriditas_demo": demo_series()}
    # Second engine in the browser: LAB_ENGINE=supabase with SUPABASE_URL and SUPABASE_ANON_KEY (the public anon key
    # only; a service key is refused). Pending trial: it needs a running local stack (see the report).
    if os.environ.get("LAB_ENGINE") == "supabase":
        url, anon = os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_ANON_KEY", "")
        if not url.startswith(("http://127.0.0.1", "http://localhost")) or not anon:
            raise SystemExit("LAB_ENGINE=supabase needs a local SUPABASE_URL and SUPABASE_ANON_KEY")
        if anon == os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or "service_role" in _jwt_role(anon):
            raise SystemExit("refusing a service key in the browser configuration")
        cfg.update(engine="supabase", supabase={"url": url, "anon_key": anon})
    (target / "lab-config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")
    from .sample import render
    (target / "muestra").mkdir(exist_ok=True)
    (target / "muestra" / "index.html").write_text(render(), encoding="utf-8")
    for page in target.rglob("*.html"):
        html = page.read_text(encoding="utf-8")
        if "plataforma.js" in html and "laboratorio.js" not in html:
            up = "../" * len(page.relative_to(target).parts[:-1])
            html = html.replace(f'<script defer src="{up}plataforma.js"></script>',
                                f'<script defer src="{up}plataforma.js"></script>\n<script defer src="{up}laboratorio.js"></script>')
            html = html.replace("<title>", "<title>[LAB] ", 1)
            if cfg.get("engine") == "supabase":                # the local stack, named in the copy's own policy
                o = cfg["supabase"]["url"].rstrip("/")
                html = re.sub(r"connect-src [^;\"]*;", f"connect-src 'self' {o} {o.replace('http', 'ws', 1)};", html, count=1)
            page.write_text(html, encoding="utf-8")
    return target
