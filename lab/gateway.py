"""Citizen-science gateway of the trial lab: campaigns with versions, consent, idempotent submissions with a receipt,
independent states, review with discrepancy, withdrawal, aggregates with a declared suppression rule and an analysis
export with a manifest. Roles are resolved on the server from the token. Synthetic data only.

Its permission is separate from private sync: a sync account is not a participant, and syncing never creates a row
here. Submissions carry an effort summary that must pass the same allow-list as sync (no positions, notes or photos).
"""
from __future__ import annotations

import hashlib
import json
import re

from terra.platform.protocols import OUTCOMES, PROTOCOLS
from terra.platform.sync_contract import check

from . import store
from .store import h, now
from .sync import Bad, Denied

ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
# Declared for the lab only: a cell with fewer submissions than this is shown as «< 3». Not a scientific threshold.
POLICY = {"name": "Política de supresión del laboratorio (ensayo, no científica)", "min_cell": 3}


class Forbidden(Exception):
    status = 403


class Conflict(Exception):
    status = 409


def user_of(con, auth: str | None) -> dict:
    if not auth or not auth.startswith("Bearer "):
        raise Denied("missing token")
    row = con.execute("select user, role from users where token_hash=? and revoked=0", (h(auth[7:]),)).fetchone()
    if not row:
        raise Denied("token revoked or unknown")
    return dict(row)


def need(u: dict, *roles: str) -> None:
    if u["role"] not in roles:
        raise Forbidden(f"role {u['role']} may not do this")


def campaigns(con, u: dict) -> dict:
    q = "select * from campaigns" + ("" if u["role"] == "coordinator" else " where state='open'")
    return {"campaigns": [{**dict(r), "zones": json.loads(r["zones"])} for r in con.execute(q + " order by id")]}


def create_campaign(con, u: dict, b: dict) -> dict:
    need(u, "coordinator")
    cid, proto = str(b.get("id", "")), next((p for p in PROTOCOLS if p["id"] == b.get("protocol")), None)
    zones = b.get("zones")
    if not ID.fullmatch(cid) or not proto or proto.get("submit") is False or not isinstance(zones, list) or not zones \
            or not all(isinstance(z, str) and ID.fullmatch(z) for z in zones):
        raise Bad("campaign needs id, a submittable protocol and zones")
    if con.execute("select 1 from campaigns where id=?", (cid,)).fetchone():
        raise Conflict("campaign exists")
    con.execute("insert into campaigns values(?,?,?,?,?,?,?,?)",
                (cid, str(b.get("title", cid))[:120], proto["id"], proto["version"], 1, "open", json.dumps(zones), now()))
    return {"id": cid, "version": 1, "state": "open"}


def new_version(con, u: dict, cid: str) -> dict:
    need(u, "coordinator")
    n = con.execute("update campaigns set version=version+1 where id=?", (cid,)).rowcount
    if not n:
        raise Bad("unknown campaign")
    return {"id": cid, "version": con.execute("select version from campaigns where id=?", (cid,)).fetchone()[0]}


def close_campaign(con, u: dict, cid: str) -> dict:
    need(u, "coordinator")
    con.execute("update campaigns set state='closed' where id=?", (cid,))
    return {"id": cid, "state": "closed"}


def _consent_row(con, user: str, cid: str):
    return con.execute("select granted, withdrawn from consents where user=? and campaign=?", (user, cid)).fetchone()


def consent(con, u: dict, b: dict) -> dict:
    """Scientific consent for one campaign. Three separate acts: a first grant; a withdrawal (journaled, so a restore
    keeps it); and the reactivation of a withdrawn consent, which must be asked for expressly (reactivate: true) and
    is never implied by a submission, a resend or a plain grant."""
    need(u, "participant")
    cid = str(b.get("campaign", ""))
    if not isinstance(b.get("grant"), bool):
        raise Bad("grant must be true or false")              # nothing is granted or withdrawn by a malformed request
    row = _consent_row(con, u["user"], cid)
    if b.get("grant") is True:
        if row and row["withdrawn"] is not None:
            if b.get("reactivate") is not True:
                raise Conflict("consent was withdrawn: reactivate it expressly")
            con.execute("update consents set granted=?, withdrawn=null where user=? and campaign=?", (now(), u["user"], cid))
        elif not row:
            con.execute("insert into consents values(?,?,?,null)", (u["user"], cid, now()))
    else:
        if con.execute("update consents set withdrawn=? where user=? and campaign=? and withdrawn is null",
                       (now(), u["user"], cid)).rowcount:
            store.journal(con, "consent", cid, user=u["user"])
    row = _consent_row(con, u["user"], cid)
    return {"campaign": cid, "granted": bool(row and row["granted"] and row["withdrawn"] is None)}


def submit(con, u: dict, b: dict) -> dict:
    need(u, "participant")
    sid, cid = str(b.get("submission_id", "")), str(b.get("campaign", ""))
    if not ID.fullmatch(sid):
        raise Bad("submission_id required")
    payload = {"protocol": b.get("protocol"), "protocol_version": b.get("protocol_version"), "zone": b.get("zone"),
               "outcome": b.get("outcome"), "effort": b.get("effort")}
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    # A resend is recognised first, before any permission is read or changed: it is the same delivery, whatever
    # happened to the consent or to the campaign since.
    prev = con.execute("select * from submissions where submission_id=?", (sid,)).fetchone()
    if prev:
        if prev["user"] != u["user"] or prev["campaign"] != cid or prev["payload"] != raw:
            raise Conflict("submission_id already used with other content")
        return {"submission_id": sid, "receipt": prev["receipt"], "state": prev["state"], "duplicate": True}
    c = con.execute("select * from campaigns where id=?", (cid,)).fetchone()
    if not c or c["state"] != "open":
        raise Bad("campaign not open")
    row = _consent_row(con, u["user"], cid)
    if row and row["withdrawn"] is not None:
        raise Forbidden("consent withdrawn for this campaign: reactivate it expressly before submitting")
    if not row and b.get("consent") is not True:
        raise Forbidden("no consent for this campaign")
    extra = set(b) - {"submission_id", "campaign", "consent", "publish", *payload}
    errors = [f"field {k!r} not allowed" for k in sorted(extra)]
    if payload["protocol"] != c["protocol"]:
        errors.append("protocol differs from campaign")
    if payload["protocol_version"] != c["protocol_version"]:
        errors.append("protocol version differs from campaign")
    eff = payload["effort"] if isinstance(payload["effort"], dict) else {}
    if eff.get("protocol") != c["protocol"] or eff.get("protocol_version") != c["protocol_version"]:
        errors.append("effort belongs to another protocol or version")
    if "publish" in b and not isinstance(b["publish"], bool):
        errors.append("publish must be true or false")
    if payload["zone"] not in json.loads(c["zones"]):
        errors.append("zone not in campaign")
    if payload["outcome"] not in OUTCOMES:
        errors.append("outcome unknown")
    errors += check("effort", payload["effort"])
    if errors:
        raise Bad("; ".join(errors))
    if not row:                                                  # first consent, given with a valid first delivery
        consent(con, u, {"campaign": cid, "grant": True})
    receipt = "R-" + hashlib.sha256(f"{sid}:{raw}".encode()).hexdigest()[:12]
    con.execute("insert into submissions values(?,?,?,?,?,?,?,?,?)",
                (sid, u["user"], cid, c["version"], now(), raw, "received", receipt, int(b.get("publish") is True)))
    return {"submission_id": sid, "receipt": receipt, "state": "received", "duplicate": False}


def set_publish(con, u: dict, sid: str, b: dict) -> dict:
    """The authorisation to count in published results, changed on its own by the author of the submission. Taking it
    back is journaled; it neither grants nor withdraws the scientific consent."""
    need(u, "participant")
    if not isinstance(b.get("publish"), bool):
        raise Bad("publish must be true or false")
    n = con.execute("update submissions set publish=? where submission_id=? and user=?", (int(b["publish"]), sid, u["user"])).rowcount
    if not n:
        raise Forbidden("not yours or unknown")
    if not b["publish"]:
        store.journal(con, "publish", sid)
    return {"submission_id": sid, "publish": b["publish"]}


def mine(con, u: dict) -> dict:
    rows = con.execute("select submission_id, campaign, state, receipt, received from submissions where user=? order by received",
                       (u["user"],)).fetchall()
    return {"submissions": [dict(r) for r in rows]}


def withdraw(con, u: dict, sid: str) -> dict:
    need(u, "participant")
    n = con.execute("update submissions set state='withdrawn' where submission_id=? and user=?", (sid, u["user"])).rowcount
    if not n:
        raise Forbidden("not yours or unknown")
    store.journal(con, "submission", sid)
    return {"submission_id": sid, "state": "withdrawn"}


def queue(con, u: dict) -> dict:
    need(u, "reviewer", "coordinator")
    rows = con.execute("select s.submission_id, s.campaign, s.payload, s.state from submissions s where s.state in "
                       "('received','in_review','disputed') and s.submission_id not in "
                       "(select submission_id from reviews where reviewer=?) order by received", (u["user"],)).fetchall()
    # Reviewers see the content, never who sent it.
    return {"queue": [{"submission_id": r["submission_id"], "campaign": r["campaign"], "state": r["state"],
                       "payload": json.loads(r["payload"])} for r in rows]}


def review(con, u: dict, sid: str, b: dict) -> dict:
    need(u, "reviewer", "coordinator")
    verdict = b.get("verdict")
    if verdict not in ("accept", "reject"):
        raise Bad("verdict must be accept or reject")
    s = con.execute("select * from submissions where submission_id=?", (sid,)).fetchone()
    if not s or s["state"] in ("withdrawn", "accepted", "rejected"):   # a closed submission takes no more verdicts
        raise Bad("not reviewable")
    if s["user"] == u["user"]:
        raise Forbidden("no review of own submission")
    if con.execute("select 1 from reviews where submission_id=? and reviewer=?", (sid, u["user"])).fetchone():
        raise Conflict("already reviewed by you")
    if s["state"] == "disputed" and u["role"] != "coordinator":
        raise Forbidden("a discrepancy is resolved by the coordinator")
    con.execute("insert into reviews values(?,?,?,?)", (sid, u["user"], verdict, now()))
    verdicts = [r[0] for r in con.execute("select verdict from reviews where submission_id=? order by at", (sid,))]
    if s["state"] == "disputed":
        state = "accepted" if verdict == "accept" else "rejected"
    elif len(verdicts) == 1:
        state = "in_review"
    else:
        state = ("accepted" if verdicts[0] == "accept" else "rejected") if verdicts[0] == verdicts[1] else "disputed"
    con.execute("update submissions set state=? where submission_id=?", (state, sid))
    return {"submission_id": sid, "state": state}


def cell(zone: str, mine: list[dict]) -> dict:
    """One zone of a published result: how many contributions, with how much effort and what they answered.

    Under the threshold the zone says nothing. The answers are given only when every answer that occurs reaches the
    threshold (a lone «detected» among five would be one person's record); otherwise the zone says how many
    contributions and minutes, and no more."""
    n = len(mine)
    hidden = 0 < n < POLICY["min_cell"]
    by: dict[str, int] = {}
    for p in mine:
        by[p.get("outcome") or "unknown"] = by.get(p.get("outcome") or "unknown", 0) + 1
    split_ok = not hidden and n > 0 and all(v >= POLICY["min_cell"] for v in by.values())
    return {"zone": zone, "n": None if hidden else n, "suppressed": hidden,
            "minutes": None if hidden else sum(int((p.get("effort") or {}).get("minutes") or 0) for p in mine),
            "outcomes": dict(sorted(by.items())) if split_ok else None,
            "outcomes_suppressed": bool(n) and not hidden and not split_ok}


def aggregate(con, u: dict, cid: str) -> dict:
    """Scientific result: only accepted submissions, with current consent and an explicit authorisation to publish.
    Cells under the threshold are suppressed and no total is given (a total would reveal a lone suppressed cell)."""
    rows = con.execute("select s.payload from submissions s join consents k on k.user=s.user and k.campaign=s.campaign "
                       "where s.campaign=? and s.state='accepted' and s.publish=1 and k.granted is not null and k.withdrawn is null",
                       (cid,)).fetchall()
    c = con.execute("select zones from campaigns where id=?", (cid,)).fetchone()
    if not c:
        raise Bad("unknown campaign")
    payloads = [json.loads(r["payload"]) for r in rows]
    cells = [cell(z, [p for p in payloads if p["zone"] == z]) for z in json.loads(c["zones"])]
    return {"campaign": cid, "policy": POLICY, "basis": "accepted, consent current, publication authorised", "cells": cells}


def participation(con, u: dict, cid: str) -> dict:
    """Operational indicators for the coordinator: submissions by state. Not a scientific result, never published."""
    need(u, "coordinator")
    rows = con.execute("select state, count(*) n from submissions where campaign=? group by state", (cid,)).fetchall()
    return {"campaign": cid, "operational": True, "by_state": {r["state"]: r["n"] for r in rows}}


def export(con, u: dict, cid: str) -> dict:
    """Analysis export: accepted submissions, pseudonymous observer per campaign, manifest with checksums."""
    need(u, "coordinator")
    salt = hashlib.sha256(f"lab:{cid}".encode()).hexdigest()[:8]
    rows = con.execute("select s.* from submissions s join consents k on k.user=s.user and k.campaign=s.campaign where s.campaign=? "
                       "and s.state='accepted' and k.granted is not null and k.withdrawn is null order by s.submission_id", (cid,)).fetchall()
    # origins: how the records of each visit came to be (fixed panel, suggestion, own initiative), as «kind:n» pairs,
    # so panel effort and volunteer effort can be told apart in the analysis; empty when the visit did not say it.
    lines = ["submission_id,campaign_version,observer,zone,protocol,protocol_version,outcome,minutes,complete,origins"]
    for r in rows:
        p = json.loads(r["payload"])
        obs = hashlib.sha256(f"{salt}:{r['user']}".encode()).hexdigest()[:10]
        origins = "|".join(f"{k}:{n}" for k, n in sorted((p["effort"].get("origins") or {}).items()))
        lines.append(",".join(map(str, [r["submission_id"], r["campaign_version"], obs, p["zone"], p["protocol"],
                                        p["protocol_version"], p["outcome"], p["effort"]["minutes"], p["effort"]["complete"], origins])))
    csv = "\n".join(lines) + "\n"
    manifest = {"schema": "terra-aperta/laboratorio/exportacion/1", "campaign": cid, "at": now(), "rows": len(rows),
                "csv_sha256": hashlib.sha256(csv.encode()).hexdigest(), "observer": "seudónimo por campaña",
                "excluded": "retiradas, rechazadas, en revisión y en discrepancia", "synthetic": True}
    return {"csv": csv, "manifest": manifest}


def submissions_count(con) -> int:
    return con.execute("select count(*) from submissions").fetchone()[0]

