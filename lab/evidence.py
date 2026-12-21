"""Lab Storage of test evidence (ATLAS-ARQUITECTURA §3.5): private per account, synthetic copies only.

Two steps, so an interrupted upload is visible and cleaned: init (declared type and size) → put (bytes). Checks on
the server: type by magic number (JPEG, PNG), declared size, at most MAX bytes, no EXIF block in a JPEG. Reading is
through a temporary signed link that expires; withdrawal deletes the file and the link stops working.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from pathlib import Path

from . import store
from .store import DATA
from .sync import Bad, Denied

MAX = 300 * 1024
TTL = int(os.environ.get("LAB_LINK_TTL", "60"))   # seconds; tests shorten it to see a valid link expire
SCHEMA = ("create table if not exists evidence(id text primary key, account text not null, state text not null, "
          "type text not null, size int not null, sha256 text, created real not null)")
KEY = secrets.token_bytes(32)          # per server process: links die with it


def _dir(data: Path = DATA) -> Path:
    d = data / "evidencias"
    d.mkdir(parents=True, exist_ok=True)
    return d


def init(con, account: str, body: dict) -> dict:
    con.execute(SCHEMA)
    t, n = body.get("type"), body.get("size")
    if t not in ("image/jpeg", "image/png") or not isinstance(n, int) or not 0 < n <= MAX:
        raise Bad(f"only JPEG or PNG up to {MAX} bytes")
    eid = "ev-" + secrets.token_hex(8)
    con.execute("insert into evidence values(?,?,?,?,?,null,?)", (eid, account, "pending", t, n, time.time()))
    return {"id": eid, "state": "pending"}


def put(con, account: str, eid: str, raw: bytes, data: Path = DATA) -> dict:
    con.execute(SCHEMA)
    row = con.execute("select * from evidence where id=? and account=?", (eid, account)).fetchone()
    if not row:
        raise Denied("not yours or unknown")
    if row["state"] != "pending":
        raise Bad("already stored or withdrawn")
    magic = {"image/jpeg": b"\xff\xd8\xff", "image/png": b"\x89PNG\r\n\x1a\n"}[row["type"]]
    if not raw.startswith(magic):
        raise Bad("content is not the declared type")
    if len(raw) != row["size"]:
        raise Bad("size differs from declared")
    if row["type"] == "image/jpeg" and b"Exif\x00\x00" in raw[:65536]:
        raise Bad("metadata present: remove EXIF before uploading")
    (_dir(data) / eid).write_bytes(raw)
    con.execute("update evidence set state='stored', sha256=? where id=?", (hashlib.sha256(raw).hexdigest(), eid))
    return {"id": eid, "state": "stored"}


def link(con, account: str, eid: str) -> dict:
    con.execute(SCHEMA)
    row = con.execute("select state from evidence where id=? and account=?", (eid, account)).fetchone()
    if not row or row["state"] != "stored":
        raise Denied("not yours, unknown or withdrawn")
    exp = int(time.time()) + TTL
    sig = hmac.new(KEY, f"{eid}:{exp}".encode(), "sha256").hexdigest()
    return {"url": f"/storage/v1/file/{eid}?exp={exp}&sig={sig}", "expires_in": TTL}


def read(con, eid: str, exp: str, sig: str, data: Path = DATA) -> tuple[bytes, str]:
    con.execute(SCHEMA)
    good = hmac.new(KEY, f"{eid}:{exp}".encode(), "sha256").hexdigest()
    if not hmac.compare_digest(good, sig or "") or not exp.isdigit() or int(exp) < time.time():
        raise Denied("link expired or invalid")
    row = con.execute("select state, type from evidence where id=?", (eid,)).fetchone()
    if not row or row["state"] != "stored":
        raise Denied("withdrawn")
    return (_dir(data) / eid).read_bytes(), row["type"]


def withdraw(con, account: str, eid: str, data: Path = DATA) -> dict:
    con.execute(SCHEMA)
    n = con.execute("update evidence set state='withdrawn' where id=? and account=? and state!='withdrawn'", (eid, account)).rowcount
    if not n:
        raise Denied("not yours or unknown")
    f = _dir(data) / eid
    if f.exists():
        f.unlink()
    store.journal(con, "evidence", eid)
    return {"id": eid, "state": "withdrawn"}


def mine(con, account: str) -> dict:
    con.execute(SCHEMA)
    rows = con.execute("select id, state, type, size from evidence where account=? order by created", (account,)).fetchall()
    return {"evidence": [dict(r) for r in rows]}


def clean(con, older_than_s: float = 600, data: Path = DATA) -> int:
    """Remove uploads left pending (interrupted) for longer than the given time."""
    con.execute(SCHEMA)
    old = [r["id"] for r in con.execute("select id from evidence where state='pending' and created<?", (time.time() - older_than_s,))]
    for eid in old:
        f = _dir(data) / eid
        if f.exists():
            f.unlink()
        con.execute("delete from evidence where id=?", (eid,))
    return len(old)

