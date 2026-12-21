"""Persistent trial storage of the lab: two separate SQLite files, one per service.

- sync.sqlite: private sync of trial accounts (records with revision, idempotent operations, change cursor, tokens).
- gateway.sqlite: the citizen-science gateway (campaigns, consents, submissions, reviews).

Separate files make the boundary testable: a sync never writes a row in the gateway, and the test checks it.
Secrets are stored only as SHA-256 hashes; the trial codes are written once, at reset, to lab/data/cuentas-ensayo.json
(synthetic, ignored by git).
"""
from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"

SYNC_SCHEMA = """
create table if not exists accounts(account text primary key, code_hash text not null, created text not null, disabled int default 0);
create table if not exists tokens(token_hash text primary key, account text not null, created text not null, revoked int default 0);
create table if not exists records(account text not null, id text not null, kind text not null, rev int not null,
  data text, deleted int not null default 0, updated text not null, seq int not null, primary key(account, id));
create table if not exists ops(account text not null, op_id text not null, result text not null, fp text, primary key(account, op_id));
create table if not exists changes(seq integer primary key autoincrement, account text not null, id text not null);
create table if not exists meta(key text primary key, value text);
"""

GATEWAY_SCHEMA = """
create table if not exists users(token_hash text primary key, user text not null, role text not null, revoked int default 0);
create table if not exists campaigns(id text primary key, title text not null, protocol text not null, protocol_version text not null,
  version int not null, state text not null, zones text not null, created text not null);
create table if not exists consents(user text not null, campaign text not null, granted text, withdrawn text, primary key(user, campaign));
create table if not exists submissions(submission_id text primary key, user text not null, campaign text not null,
  campaign_version int not null, received text not null, payload text not null, state text not null, receipt text not null,
  publish int not null default 0);
create table if not exists reviews(submission_id text not null, reviewer text not null, verdict text not null, at text not null);
"""


def now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def h(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def connect(name: str, data: Path = DATA) -> sqlite3.Connection:
    data.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(data / f"{name}.sqlite", isolation_level=None, check_same_thread=False, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("pragma journal_mode=wal")
    con.executescript(SYNC_SCHEMA if name == "sync" else GATEWAY_SCHEMA)
    return con


def reset(data: Path = DATA) -> dict:
    """Empty both services and seed synthetic trial identities. Returns the codes and tokens (written to a file)."""
    data.mkdir(parents=True, exist_ok=True)
    for f in data.glob("*.sqlite*"):
        f.unlink()
    s, g = connect("sync", data), connect("gateway", data)
    creds = {"aviso": "Identidades sintéticas del laboratorio local. No sirven fuera de 127.0.0.1.",
             "sync": {}, "gateway": {}, "admin": secrets.token_urlsafe(16)}
    for acc in ("ensayo-ana", "ensayo-bruno"):
        code = secrets.token_urlsafe(9)
        s.execute("insert into accounts values(?,?,?,0)", (acc, h(code), now()))
        creds["sync"][acc] = code
    for user, role in (("participante-1", "participant"), ("participante-2", "participant"),
                       ("revisor-1", "reviewer"), ("coordinador-1", "coordinator")):
        tok = secrets.token_urlsafe(12)
        g.execute("insert into users values(?,?,?,0)", (h(tok), user, role))
        creds["gateway"][user] = tok
    (data / "cuentas-ensayo.json").write_text(json.dumps(creds, ensure_ascii=False, indent=1), encoding="utf-8")
    s.close(); g.close()
    return creds


def backup(dest: Path, data: Path = DATA) -> list[Path]:
    """Consistent copies through SQLite's backup API, into an independent folder."""
    dest.mkdir(parents=True, exist_ok=True)
    out = []
    for name in ("sync", "gateway"):
        src = connect(name, data)
        dst = sqlite3.connect(dest / f"{name}.sqlite")
        src.backup(dst)
        dst.close(); src.close()
        out.append(dest / f"{name}.sqlite")
    manifest = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in out}
    (dest / "manifiesto.json").write_text(json.dumps({"at": now(), "files": manifest}, indent=1), encoding="utf-8")
    return out


def data_of(con: sqlite3.Connection) -> Path:
    return Path(con.execute("pragma database_list").fetchone()[2]).parent


def journal(con: sqlite3.Connection, kind: str, ident: str, **extra) -> None:
    """Append-only record of every withdrawal, kept outside the databases and outside backups: a restore replays it,
    so nothing withdrawn comes back. Kinds: submission and evidence (withdrawn), token (session revoked), record
    (deleted, a tombstone), consent (withdrawn), publish (publication authorisation withdrawn). Grants are not
    journaled: a restore may lose a later grant (it is asked again), never a later withdrawal."""
    with open(data_of(con) / "retiradas.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps({"kind": kind, "id": ident, "at": now(), **extra}, ensure_ascii=False) + "\n")


def epoch(con: sqlite3.Connection) -> str:
    """Generation of the sync database: a new one after every restore, so clients know their cursor and revisions
    describe another history and reconcile from a snapshot."""
    row = con.execute("select value from meta where key='epoch'").fetchone()
    if row:
        return row[0]
    e = secrets.token_hex(8)
    con.execute("insert or ignore into meta values('epoch', ?)", (e,))
    return con.execute("select value from meta where key='epoch'").fetchone()[0]


def replay(data: Path = DATA) -> int:
    j = data / "retiradas.jsonl"
    if not j.exists():
        return 0
    n = 0
    sync_db, gw_db = connect("sync", data), connect("gateway", data)
    for line in j.read_text(encoding="utf-8").splitlines():
        e = json.loads(line)
        if e["kind"] == "token":
            n += sync_db.execute("update tokens set revoked=1 where token_hash=? and revoked=0", (e["id"],)).rowcount
        elif e["kind"] == "record":
            cur = sync_db.execute("select rev, deleted from records where account=? and id=?", (e["account"], e["id"])).fetchone()
            if cur and not cur["deleted"]:
                seq = sync_db.execute("insert into changes(account, id) values(?,?)", (e["account"], e["id"])).lastrowid
                n += sync_db.execute("update records set deleted=1, data=null, rev=?, updated=?, seq=? where account=? and id=?",
                                     (max(cur["rev"], e.get("rev", 0)), now(), seq, e["account"], e["id"])).rowcount
        elif e["kind"] == "consent":
            # ...unless the copy holds an express reactivation made after that withdrawal: it is respected.
            n += gw_db.execute("update consents set withdrawn=? where user=? and campaign=? and withdrawn is null "
                               "and (granted is null or granted <= ?)", (e["at"], e["user"], e["id"], e["at"])).rowcount
        elif e["kind"] == "publish":
            n += gw_db.execute("update submissions set publish=0 where submission_id=? and publish=1", (e["id"],)).rowcount
        elif e["kind"] == "submission":
            n += gw_db.execute("update submissions set state='withdrawn' where submission_id=? and state!='withdrawn'", (e["id"],)).rowcount
        elif e["kind"] == "evidence":
            try:
                n += sync_db.execute("update evidence set state='withdrawn' where id=? and state!='withdrawn'", (e["id"],)).rowcount
            except sqlite3.OperationalError:
                pass
            f = data / "evidencias" / e["id"]
            if f.exists():
                f.unlink(); n += 1
    sync_db.close(); gw_db.close()
    return n


def backup_files(dest: Path, data: Path = DATA) -> int:
    """Evidence files, copied apart from the databases, with their own manifest."""
    src = data / "evidencias"
    dest.mkdir(parents=True, exist_ok=True)
    files = sorted(src.iterdir()) if src.exists() else []
    for f in files:
        (dest / f.name).write_bytes(f.read_bytes())
    (dest / "manifiesto.json").write_text(json.dumps({"at": now(), "files": {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in files}},
                                                     indent=1), encoding="utf-8")
    return len(files)


def restore_files(src: Path, data: Path = DATA) -> int:
    manifest = json.loads((src / "manifiesto.json").read_text(encoding="utf-8"))["files"]
    for name, digest in manifest.items():
        if hashlib.sha256((src / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"backup damaged: {name}")
    dest = data / "evidencias"
    dest.mkdir(parents=True, exist_ok=True)
    for f in dest.iterdir():
        f.unlink()
    for name in manifest:
        (dest / name).write_bytes((src / name).read_bytes())
    replay(data)
    return len(manifest)


def restore(src: Path, data: Path = DATA) -> None:
    """Replace the live stores with a backup after checking its manifest."""
    manifest = json.loads((src / "manifiesto.json").read_text(encoding="utf-8"))["files"]
    for name, digest in manifest.items():
        if hashlib.sha256((src / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"backup damaged: {name}")
    for f in data.glob("*.sqlite*"):
        f.unlink()
    for name in manifest:
        a = sqlite3.connect(src / name)
        b = sqlite3.connect(data / name)
        a.backup(b)
        a.close(); b.close()
    replay(data)
    after_restore(data)


def after_restore(data: Path = DATA) -> None:
    """Every session ends (a copy may hold tokens revoked since) and the database starts a new generation."""
    con = connect("sync", data)
    con.execute("update tokens set revoked=1 where revoked=0")
    con.execute("insert into meta values('epoch', ?) on conflict(key) do update set value=excluded.value", (secrets.token_hex(8),))
    con.close()
