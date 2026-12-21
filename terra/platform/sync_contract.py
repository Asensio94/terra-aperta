"""The private sync contract (ENCARGO §6 bis), shared by the browser (docs/plataforma.js reads the JSON written from
here) and the trial service (lab/sync.py imports it). Provider-independent: plain JSON over HTTP, bearer token,
per-account records with revision, stable operation id and a change cursor.

What may travel is an allow-list of kinds and typed fields. Anything else is dropped in the preview and refused by
the server. Free notes, photos, tracks, positions, species locations and Cuaderno originals have no kind here, so
they never leave the device. Syncing never creates a contribution: the citizen-science gateway is another service
with another permission (lab/gateway.py).

Field types: place (a public place id), date (a real calendar day, YYYY-MM-DD, years 1000-9999), int (0..100000;
an integer-valued number such as 5.0 is the integer 5, since JSON does not tell them apart), bool, enum:a|b, ref (an
opaque record id), version (1.0), catalog (a real date, a dot and a serial: 2026-12-19.1), and closed vocabularies
taken from the catalogue: route, stop, protocol, topic, outcome, origin. list:T (≤ 50 items), map:T (≤ 20 keys of type T,
integer values). A trailing ? allows null or an absent field. There is no free-text type: a plan's title is rebuilt
from the catalogue on each device. Patterns are anchored to the whole string and use ASCII digits only, so a
trailing line break or another script's digits never pass in one engine and fail in another.

The three validators (this file, typeOk in docs/plataforma.js, sync_type_ok in supabase/migrations) answer the same
shared cases: terra/platform/contrato-casos.json.
"""
from __future__ import annotations

import json
import re
from datetime import date

from ..places import PLACES
from . import catalog, protocols

VERSION = "1"
PLACE_IDS = [p.id for p in PLACES]

KINDS = {
    "place_fav": {"label": {"es": "Lugares públicos favoritos", "fr": "Lieux publics favoris"},
                  "fields": {"places": "list:place", "principal": "place?"}},
    "topic": {"label": {"es": "Temas de interés", "fr": "Thèmes d’intérêt"},
              "fields": {"topics": "list:topic"}},
    "plan": {"label": {"es": "Salidas planificadas y su estado", "fr": "Sorties préparées et leur état"},
             "fields": {"place": "place", "date": "date", "route": "route", "stops": "list:stop",
                        "protocol": "protocol", "protocol_version": "version", "catalog_version": "catalog",
                        "state": "enum:planned|done|cancelled", "next_of": "ref?"}},
    "effort": {"label": {"es": "Resumen de esfuerzo, sin posición", "fr": "Résumé d’effort, sans position"},
               "fields": {"plan": "ref?", "place": "place", "date": "date", "protocol": "protocol",
                          "protocol_version": "version", "minutes": "int", "stops_done": "int", "stops_omitted": "int",
                          "outcomes": "map:outcome", "complete": "bool", "conditions": "enum:good|partial|poor?",
                          # how each record of the visit came to be (fixed panel, suggestion, own initiative): counts, so
                          # panel and volunteer effort can be told apart; conditions may be unknown, never presumed
                          "origins": "map:origin?"}},
}

NEVER = {"es": "Notas libres, fotos, trayectos, posiciones, localizaciones de especies y originales del Cuaderno de Campo.",
         "fr": "Notes libres, photos, traces, positions, localisations d’espèces et originaux du Carnet de terrain."}

LIMITS = {"list": 50, "map": 20, "int": 100000, "record_bytes": 4096, "ops_per_push": 200}

# Used with fullmatch only: «$» would also match before a trailing line break.
DATE = re.compile(r"[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}")
VERSION_RE = re.compile(r"[0-9]{1,3}\.[0-9]{1,3}(\.[0-9]{1,3})?")
CATALOG_RE = re.compile(r"([1-9][0-9]{3}-[0-9]{2}-[0-9]{2})\.[0-9]{1,3}")
VOCAB = {
    "route": sorted(r["id"] for r in catalog.ROUTES),
    "stop": sorted(c["id"] for c in catalog.CARDS),
    "protocol": sorted(p["id"] for p in protocols.PROTOCOLS),
    "topic": sorted({c["id"] for c in catalog.CARDS} | set(catalog.HABITATS)),
    "outcome": sorted(protocols.OUTCOMES),
    "origin": sorted(next(f for f in protocols.COMMON_EFFORT if f["id"] == "origin")["options"]),
}


def real_date(v) -> bool:
    if not (isinstance(v, str) and DATE.fullmatch(v)):
        return False
    try:
        date.fromisoformat(v)
        return True
    except ValueError:
        return False
ID = re.compile(r"[A-Za-z0-9_-]{1,64}")


def whole(v) -> bool:
    """An integer of the contract: 0..limit, bool excluded, an integer-valued float taken as its integer."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return False
    return v == v and v not in (float("inf"), float("-inf")) and float(v).is_integer() and 0 <= v <= LIMITS["int"]


def contract() -> dict:
    return {"schema": "terra-aperta/sincronizacion/1", "version": VERSION, "kinds": KINDS, "places": PLACE_IDS,
            "vocab": VOCAB, "never": NEVER, "limits": LIMITS}

# Where the trial service answers: given to the browser by the lab build only (lab-config.json), never public.
ENDPOINTS = {"login": "/login", "logout": "/logout", "push": "/push", "changes": "/changes"}


def _ok(t: str, v) -> bool:
    if t.endswith("?"):
        if v is None:
            return True
        t = t[:-1]
    if t == "place":
        return isinstance(v, str) and v in PLACE_IDS
    if t == "date":
        return real_date(v)
    if t == "ref":
        return isinstance(v, str) and bool(ID.fullmatch(v))
    if t == "version":
        return isinstance(v, str) and bool(VERSION_RE.fullmatch(v))
    if t == "catalog":
        m = CATALOG_RE.fullmatch(v) if isinstance(v, str) else None
        return bool(m) and real_date(m.group(1))
    if t in VOCAB:
        return isinstance(v, str) and v in VOCAB[t]
    if t == "int":
        return whole(v)
    if t == "bool":
        return isinstance(v, bool)
    if t.startswith("enum:"):
        return isinstance(v, str) and v in t[5:].split("|")
    if t.startswith("list:"):
        return isinstance(v, list) and len(v) <= LIMITS["list"] and all(_ok(t[5:], x) for x in v)
    if t.startswith("map:"):
        return (isinstance(v, dict) and len(v) <= LIMITS["map"]
                and all(_ok(t[4:], k) and _ok("int", x) for k, x in v.items()))
    return False


def check(kind: str, data) -> list[str]:
    """Errors of one record against the contract; [] when it may be stored. Unknown fields are errors here (the
    browser drops them in the preview; the server never stores them)."""
    if kind not in KINDS:
        return [f"kind {kind!r} not allowed"]
    if not isinstance(data, dict):
        return ["data must be an object"]
    spec = KINDS[kind]["fields"]
    errors = [f"field {k!r} not allowed" for k in data if k not in spec]
    errors += [f"field {k!r} invalid" for k, t in spec.items() if not _ok(t, data.get(k))]
    if len(json.dumps(data, ensure_ascii=False).encode("utf-8")) > LIMITS["record_bytes"]:
        errors.append("record too large")
    return errors
