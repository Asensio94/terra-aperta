"""Diagnosis before a deployment to the managed project: what is missing, by name, and where to set it.

    python -m supabase.managed.preflight                 everything that can be told from this machine
    python -m supabase.managed.preflight --online        also asks the project's PUBLIC endpoints (publishable key only)

It never prints a value: only the NAME of each thing and whether it is there. It never asks for, reads or sends a
privileged key; the online part uses the address and the publishable key of terra/platform/servicio.json, exactly
what any visitor's browser would send. It changes nothing, here or there. Exit code: 0 ready, 1 something missing.
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from terra.platform import service  # noqa: E402

# Held by the operator in the shell that runs the CLI, never in a file of the repository.
OPERATOR_ENV = {
    "SUPABASE_ACCESS_TOKEN": "Cuenta de Supabase → Account → Access Tokens (lo usa la CLI para `link`, `db push` y `config push`)",
    "SUPABASE_PROJECT_REF": "Dashboard del proyecto → Settings → General → Reference ID",
    "SUPABASE_DB_PASSWORD": "Dashboard del proyecto → Settings → Database → Database password (la pide `supabase link`)",
}


def _get(url: str, key: str, profile: str | None = None, method: str = "GET", body: bytes | None = None):
    headers = {"apikey": key, "authorization": "Bearer " + key, "accept": "application/json"}
    if profile:
        headers["accept-profile"] = profile
    if body is not None:
        headers["content-type"] = "application/json"
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"null")
        except Exception:
            return e.code, None
    except Exception as e:                                       # no network, wrong address
        return 0, type(e).__name__


def local_rows(source: Path = service.SOURCE) -> list[tuple[str, str, str]]:
    rows = [(("OK" if shutil.which(t) else "FALTA"), t, "programa en el PATH de esta máquina") for t in ("node", "npx")]
    for name, where in OPERATOR_ENV.items():
        rows.append(("OK" if os.environ.get(name) else "FALTA", name, f"variable de entorno del operador; valor en: {where}"))
    rows += service.diagnose(source)
    migrations = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
    rows.append(("OK" if len(migrations) >= 5 else "FALTA", "migraciones", f"supabase/migrations ({len(migrations)} archivos)"))
    return rows


def online_rows(source: Path = service.SOURCE) -> list[tuple[str, str, str]]:
    try:
        cfg = service.load(source)
    except service.Refused as e:
        return [("RECHAZADA", "servicio.json", str(e))]
    if cfg.get("engine") != "supabase":
        return [("FALTA", "servicio.json", "sin proyecto configurado: no hay nada que preguntar en línea")]
    url, key = cfg["url"], cfg["publishable_key"]
    rows = []
    st, j = _get(url + "/auth/v1/settings", key)
    if st != 200 or not isinstance(j, dict):
        return [("FALTA", "auth/v1/settings", f"el proyecto no responde con la clave publicable (HTTP {st}); revisa «url» y «publishable_key»")]
    where = "Dashboard → Authentication → Sign In / Providers (o `supabase config push` con el árbol de prepare.py)"
    rows.append(("OK" if j.get("disable_signup") is True else "FALTA", "registro libre cerrado (disable_signup)", where))
    rows.append(("OK" if j.get("mailer_autoconfirm") is False else "FALTA", "correo confirmado (mailer_autoconfirm = false)", where))
    ext = {k: v for k, v in (j.get("external") or {}).items() if v}
    rows.append(("OK" if set(ext) <= {"email"} else "FALTA", "sin proveedores externos ni anónimos",
                 where + ("" if set(ext) <= {"email"} else f"; activos: {sorted(set(ext) - {'email'})}")))
    st, j = _get(url + "/rest/v1/places?select=id", key, profile="atlas")
    rows.append(("OK" if st == 200 and isinstance(j, list) and len(j) >= 5 else "FALTA", "lectura pública del catálogo (atlas.places)",
                 f"migraciones y semilla de referencia: `supabase db push --include-seed` (HTTP {st})"))
    st, j = _get(url + "/rest/v1/rpc/sync_changes", key, method="POST", body=b'{"since":0,"snapshot":false}')
    rows.append(("OK" if st in (401, 403) else "FALTA", "sincronización cerrada sin sesión (sync_changes)", f"políticas de la migración 2 (HTTP {st})"))
    st, j = _get(url + "/rest/v1/sync_records?select=id&limit=1", key)
    rows.append(("OK" if st in (401, 403, 404) or j == [] else "FALTA", "ninguna fila privada legible sin sesión (sync_records)", f"políticas por fila (HTTP {st})"))
    st, j = _get(url + "/auth/v1/signup", key, method="POST", body=b'{"email":"diagnostico@ensayo.invalid","password":"x"}')
    rows.append(("OK" if st in (400, 403, 422) else "FALTA", "un alta sin invitación se rechaza", f"{where} (HTTP {st})"))
    return rows


def main(argv: list[str]) -> int:
    rows = local_rows() + (online_rows() if "--online" in argv else [])
    for state, name, where in rows:
        print(f"{state:10} {name:48} {where}")
    missing = [r for r in rows if r[0] not in ("OK",)]
    print(f"\n{len(rows) - len(missing)} de {len(rows)} listos" + ("" if "--online" in argv else " (sin preguntar al proyecto: añade --online cuando exista)"))
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
