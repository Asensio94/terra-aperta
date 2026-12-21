"""Private sync service of the trial lab (ENCARGO §6 bis). Contract: terra/platform/sync_contract.py.

Per account: records with a revision; operations idempotent by a stable op id; a change cursor; tombstones so a
deletion never comes back; a conflict keeps both versions (the server's is returned, the client asks).
Authorization is checked here, on the server, for every call. Nothing here writes to the gateway.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import sqlite3

from terra.platform.sync_contract import KINDS, LIMITS, check

from . import store
from .store import h, now

ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class Denied(Exception):
    status = 401


class Bad(Exception):
    status = 400


class Gone(Exception):
    status = 410


def login(con: sqlite3.Connection, body: dict) -> dict:
    acc, code = str(body.get("account", "")), str(body.get("code", ""))
    row = con.execute("select code_hash, disabled from accounts where account=?", (acc,)).fetchone()
    # Same work whether the account exists or not.
    ok = hmac.compare_digest(row["code_hash"] if row else h("-"), h(code)) and row is not None and not row["disabled"]
    if not ok:
        raise Denied("invalid account or code")
    token = secrets.token_urlsafe(24)
    con.execute("insert into tokens values(?,?,?,0)", (h(token), acc, now()))
    return {"account": acc, "token": token}


def account_of(con: sqlite3.Connection, auth: str | None) -> str:
    if not auth or not auth.startswith("Bearer "):
        raise Denied("missing token")
    row = con.execute("select t.account, a.disabled from tokens t join accounts a on a.account=t.account "
                      "where t.token_hash=? and t.revoked=0", (h(auth[7:]),)).fetchone()
    if not row or row["disabled"]:
        raise Denied("token revoked or unknown")
    return row["account"]


def logout(con, account: str, auth: str) -> dict:
    con.execute("update tokens set revoked=1 where token_hash=?", (h(auth[7:]),))
    store.journal(con, "token", h(auth[7:]))
    return {"ok": True}


def revoke(con, account: str) -> int:
    """Revoke every token of an account (administration). Journaled: a restore never brings one back."""
    hashes = [r[0] for r in con.execute("select token_hash from tokens where account=? and revoked=0", (account,))]
    con.execute("update tokens set revoked=1 where account=? and revoked=0", (account,))
    for t in hashes:
        store.journal(con, "token", t)
    return len(hashes)


def _server(row) -> dict | None:
    if not row:
        return None
    return {"rev": row["rev"], "deleted": bool(row["deleted"]), "data": json.loads(row["data"]) if row["data"] else None}


def push(con: sqlite3.Connection, account: str, body: dict) -> dict:
    ops = body.get("ops")
    if not isinstance(ops, list) or len(ops) > LIMITS["ops_per_push"]:
        raise Bad("ops must be a list of at most %d" % LIMITS["ops_per_push"])
    results = []
    con.execute("begin immediate")
    try:
        for op in ops:
            results.append(_apply(con, account, op))
        con.execute("commit")
    except Exception:
        con.execute("rollback")
        raise
    return {"results": results, "at": now()}


def _apply(con, account: str, op) -> dict:
    if not isinstance(op, dict):
        return {"op_id": None, "status": "rejected", "errors": ["op must be an object"]}
    op_id, rid, kind = op.get("op_id"), op.get("id"), op.get("kind")
    if not (isinstance(op_id, str) and 0 < len(op_id) <= 64 and isinstance(rid, str) and ID.fullmatch(rid)
            and kind in KINDS and isinstance(op.get("base_rev"), int) and isinstance(op.get("deleted", False), bool)):
        return {"op_id": op_id, "status": "rejected", "errors": ["malformed op"]}
    fp = hashlib.sha256(json.dumps([kind, rid, op.get("base_rev"), bool(op.get("deleted", False)), op.get("data")],
                                   sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
    seen = con.execute("select result, fp from ops where account=? and op_id=?", (account, op_id)).fetchone()
    if seen:                                                    # a retry after a lost answer: same result, no copy
        if seen["fp"] and seen["fp"] != fp:                     # the same op id with other content is not a retry
            return {"op_id": op_id, "status": "rejected", "errors": ["op_id reused with different content"]}
        res = json.loads(seen["result"])
        return {**res, "status": "duplicate" if res["status"] == "applied" else res["status"]}
    cur = con.execute("select * from records where account=? and id=?", (account, rid)).fetchone()
    if cur and cur["kind"] != kind:
        res = {"op_id": op_id, "status": "rejected", "errors": ["kind mismatch"]}
    elif op.get("deleted"):
        if cur and cur["deleted"]:
            res = {"op_id": op_id, "status": "applied", "rev": cur["rev"]}
        elif cur and cur["rev"] != op["base_rev"]:
            res = {"op_id": op_id, "status": "conflict", "server": _server(cur)}
        else:
            res = _write(con, account, rid, kind, None, True, (cur["rev"] if cur else 0) + 1, op_id)
    else:
        errors = check(kind, op.get("data"))
        data = op.get("data")
        if errors:
            res = {"op_id": op_id, "status": "rejected", "errors": errors}
        elif cur and cur["deleted"]:
            res = {"op_id": op_id, "status": "conflict", "server": _server(cur)}      # never resurrect silently
        elif cur and cur["rev"] != op["base_rev"]:
            same = json.loads(cur["data"]) == data
            res = ({"op_id": op_id, "status": "applied", "rev": cur["rev"]} if same
                   else {"op_id": op_id, "status": "conflict", "server": _server(cur)})
        else:
            res = _write(con, account, rid, kind, data, False, (cur["rev"] if cur else 0) + 1, op_id)
    if res["status"] != "rejected":
        con.execute("insert into ops values(?,?,?,?)", (account, op_id, json.dumps(res), fp))
    return res


def _write(con, account, rid, kind, data, deleted, rev, op_id) -> dict:
    seq = con.execute("insert into changes(account, id) values(?,?)", (account, rid)).lastrowid
    con.execute("insert into records values(?,?,?,?,?,?,?,?) on conflict(account, id) do update set "
                "rev=excluded.rev, data=excluded.data, deleted=excluded.deleted, updated=excluded.updated, seq=excluded.seq",
                (account, rid, kind, rev, json.dumps(data, ensure_ascii=False) if data is not None else None,
                 int(deleted), now(), seq))
    if deleted:
        store.journal(con, "record", rid, account=account, rev=rev)
    return {"op_id": op_id, "status": "applied", "rev": rev}


def compact(con: sqlite3.Connection) -> int:
    """Forget the change log up to now: older cursors expire (410) and must reconcile from a snapshot."""
    top = con.execute("select coalesce(max(seq), 0) from changes").fetchone()[0]
    con.execute("insert into meta values('floor', ?) on conflict(key) do update set value=excluded.value", (str(top),))
    con.execute("delete from changes where seq < ?", (top,))
    return top


PAGE = 500


def changes(con: sqlite3.Connection, account: str, since: int, snapshot: bool = False) -> dict:
    """Changes after a cursor, in pages of PAGE. An incremental cursor older than the compacted log expires (410);
    a snapshot (since=0, then its own continuation cursors with snapshot=True) is read from the current records,
    which keep tombstones, so it never expires part-way."""
    row = con.execute("select value from meta where key='floor'").fetchone()
    if row and 0 < since < int(row[0]) and not snapshot:
        raise Gone("cursor expired: reconcile from since=0")
    rows = con.execute("select * from records where account=? and seq>? order by seq limit ?", (account, since, PAGE + 1)).fetchall()
    more = len(rows) > PAGE
    rows = rows[:PAGE]
    out = [{"id": r["id"], "kind": r["kind"], "rev": r["rev"], "deleted": bool(r["deleted"]),
            "data": json.loads(r["data"]) if r["data"] else None} for r in rows]
    cursor = rows[-1]["seq"] if rows else since
    return {"changes": out, "cursor": cursor, "more": more, "epoch": store.epoch(con), "at": now()}
