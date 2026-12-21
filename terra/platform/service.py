"""Public configuration of the optional private sync service: docs/plataforma/servicio.json.

The source is terra/platform/servicio.json, kept in the repository because it holds nothing secret: the address of the
managed project and its publishable key, which the browser needs and anyone can read. By default the engine is
"none" and the site talks to no service at all. A privileged key, an address that is not https (other than this
machine, for trials) or an unknown field stops the build instead of being published.

    python -m terra.platform.service          # diagnosis: what is configured, what is missing and where to set it
"""
from __future__ import annotations

import base64
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

SOURCE = Path(__file__).with_name("servicio.json")
OFF = {"v": 1, "engine": "none"}
FIELDS = {"v", "engine", "url", "publishable_key", "invite_only", "region"}
LOCAL = re.compile(r"^(127\.0\.0\.1|localhost)$")
# Regions of the European Union offered by the managed service; the project must live in one of them.
EU_REGIONS = {"eu-west-1", "eu-west-2", "eu-west-3", "eu-central-1", "eu-central-2", "eu-north-1", "eu-south-1"}
EU_ONLY = EU_REGIONS - {"eu-west-2", "eu-central-2"}      # London and Zurich are outside the Union


class Refused(ValueError):
    """The configuration must not be published as it is."""


def _role(key: str) -> str:
    try:
        part = key.split(".")[1]
        return str(json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("role", ""))
    except Exception:
        return ""


def validate(cfg: dict) -> dict:
    """The configuration as it will be published, or Refused with the reason by name."""
    if not isinstance(cfg, dict) or cfg.get("v") != 1:
        raise Refused('servicio.json: "v" must be 1')
    extra = set(cfg) - FIELDS
    if extra:
        raise Refused(f"servicio.json: unknown fields {sorted(extra)} (only {sorted(FIELDS)} are public)")
    engine = cfg.get("engine")
    if engine == "none":
        return dict(OFF)
    if engine != "supabase":
        raise Refused('servicio.json: "engine" must be "none" or "supabase"')
    url, key = str(cfg.get("url", "")), str(cfg.get("publishable_key", ""))
    u = urlsplit(url)
    local = u.scheme == "http" and bool(LOCAL.match(u.hostname or ""))
    if not (u.scheme == "https" or local) or not u.hostname or u.username or u.password or u.query or u.fragment:
        raise Refused('servicio.json: "url" must be the https address of the project, with nothing else in it')
    if not key:
        raise Refused('servicio.json: "publishable_key" is missing')
    if key.startswith("sb_secret_") or _role(key) in ("service_role", "supabase_admin"):
        raise Refused('servicio.json: "publishable_key" holds a privileged key; only the publishable (anon) key is public')
    if not (key.startswith("sb_publishable_") or _role(key) == "anon"):
        raise Refused('servicio.json: "publishable_key" is not a publishable key (sb_publishable_… or the anon key)')
    if cfg.get("invite_only", True) is not True:
        raise Refused('servicio.json: "invite_only" must stay true: accounts are created by invitation')
    region = cfg.get("region")
    if not local and region not in EU_ONLY:
        raise Refused(f'servicio.json: "region" must name the project\'s region in the European Union ({sorted(EU_ONLY)})')
    out = {"v": 1, "engine": "supabase", "url": url.rstrip("/"), "publishable_key": key, "invite_only": True}
    if region:
        out["region"] = region
    return out


def load(source: Path = SOURCE) -> dict:
    return validate(json.loads(source.read_text(encoding="utf-8")) if source.exists() else dict(OFF))


def write(docs: Path, source: Path = SOURCE) -> Path:
    f = docs / "plataforma" / "servicio.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(json.dumps(load(source), ensure_ascii=False, indent=1, sort_keys=True).encode("utf-8"))
    return f


def diagnose(source: Path = SOURCE) -> list[tuple[str, str, str]]:
    """(state, name, where to set it) for everything the public side needs. No value is ever printed."""
    rows = []
    try:
        raw = json.loads(source.read_text(encoding="utf-8")) if source.exists() else dict(OFF)
    except Exception as e:
        return [("FALTA", "terra/platform/servicio.json", f"no se puede leer como JSON ({type(e).__name__})")]
    where = "terra/platform/servicio.json"
    if raw.get("engine") == "none":
        rows.append(("APAGADO", "engine", f'{where}: "engine" es "none"; el sitio no habla con ningún servicio'))
        for name, hint in (("url", "Dashboard del proyecto → Settings → API → Project URL"),
                           ("publishable_key", "Dashboard del proyecto → Settings → API Keys → Publishable key"),
                           ("region", "Dashboard del proyecto → Settings → General → Region (debe ser de la Unión Europea)")):
            rows.append(("FALTA", name, f"{where}; valor en: {hint}"))
        return rows
    for name in ("url", "publishable_key", "region"):
        rows.append(("OK" if raw.get(name) else "FALTA", name, where))
    try:
        validate(raw)
        rows.append(("OK", "validación", "la configuración es publicable"))
    except Refused as e:
        rows.append(("RECHAZADA", "validación", str(e)))
    return rows


if __name__ == "__main__":
    bad = False
    for state, name, where in diagnose():
        print(f"{state:10} {name:18} {where}")
        bad = bad or state in ("FALTA", "RECHAZADA")
    sys.exit(1 if bad else 0)
