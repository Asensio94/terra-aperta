"""Trial lab, server side: private sync (accounts, idempotence, conflicts, tombstones, cursor, revocation, backup) and
the citizen-science gateway (roles, consent, receipts, review, withdrawal, aggregates, export). Separate permissions."""
import json
import tempfile
import unittest
from pathlib import Path

from lab import gateway, store, sync

PLAN = {"place": "es-pas", "date": "2027-04-10", "route": "pas-fixed-point",
        "stops": ["winter-water"], "protocol": "water-photo", "protocol_version": "1.0", "catalog_version": "2026-12-19.1",
        "state": "planned", "next_of": None}
EFFORT = {"plan": None, "place": "es-pas", "date": "2027-04-10", "protocol": "birds-timed", "protocol_version": "1.0",
          "minutes": 10, "stops_done": 1, "stops_omitted": 0, "outcomes": {"searched_not_detected": 1}, "complete": True,
          "conditions": "good"}


class Lab(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = Path(self.tmp.name) / "data"
        self.creds = store.reset(self.data)
        self.s, self.g = store.connect("sync", self.data), store.connect("gateway", self.data)

    def tearDown(self):
        self.s.close(); self.g.close()
        self.tmp.cleanup()

    def login(self, acc):
        tok = sync.login(self.s, {"account": acc, "code": self.creds["sync"][acc]})["token"]
        return "Bearer " + tok

    def op(self, op_id, rid, base, data=PLAN, deleted=False, kind="plan"):
        return {"op_id": op_id, "id": rid, "kind": kind, "base_rev": base, "deleted": deleted, "data": data}


class Sync(Lab):
    def test_authorization_on_server(self):
        with self.assertRaises(sync.Denied):
            sync.login(self.s, {"account": "ensayo-ana", "code": "wrong"})
        with self.assertRaises(sync.Denied):
            sync.account_of(self.s, "Bearer nothing")
        a = self.login("ensayo-ana")
        self.assertEqual(sync.account_of(self.s, a), "ensayo-ana")
        sync.revoke(self.s, "ensayo-ana")
        with self.assertRaises(sync.Denied):
            sync.account_of(self.s, a)

    def test_round_trip_retry_conflict_delete(self):
        acc = "ensayo-ana"
        r = sync.push(self.s, acc, {"ops": [self.op("o1", "p1", 0)]})["results"][0]
        self.assertEqual((r["status"], r["rev"]), ("applied", 1))
        # the answer was lost: the same op again is the same result, not a copy
        r = sync.push(self.s, acc, {"ops": [self.op("o1", "p1", 0)]})["results"][0]
        self.assertEqual((r["status"], r["rev"]), ("duplicate", 1))
        self.assertEqual(self.s.execute("select count(*) from records").fetchone()[0], 1)
        # two devices edit revision 1: the second is a conflict carrying the server's version
        sync.push(self.s, acc, {"ops": [self.op("o2", "p1", 1, {**PLAN, "date": "2027-04-11"})]})
        r = sync.push(self.s, acc, {"ops": [self.op("o3", "p1", 1, {**PLAN, "date": "2027-04-12"})]})["results"][0]
        self.assertEqual(r["status"], "conflict")
        self.assertEqual(r["server"]["data"]["date"], "2027-04-11")
        # resolved by re-sending over revision 2
        r = sync.push(self.s, acc, {"ops": [self.op("o4", "p1", 2, {**PLAN, "date": "2027-04-12"})]})["results"][0]
        self.assertEqual((r["status"], r["rev"]), ("applied", 3))
        # deletion, then a stale edit from another device: refused as a conflict, never resurrected
        sync.push(self.s, acc, {"ops": [self.op("o5", "p1", 3, None, True)]})
        r = sync.push(self.s, acc, {"ops": [self.op("o6", "p1", 3, PLAN)]})["results"][0]
        self.assertEqual(r["status"], "conflict")
        self.assertTrue(r["server"]["deleted"])
        ch = sync.changes(self.s, acc, 0)
        self.assertEqual([(c["id"], c["rev"], c["deleted"]) for c in ch["changes"]], [("p1", 4, True)])
        self.assertEqual(sync.changes(self.s, acc, ch["cursor"])["changes"], [])

    def test_allow_list_and_account_separation(self):
        r = sync.push(self.s, "ensayo-ana", {"ops": [self.op("x", "e1", 0, {**EFFORT, "lat": 43.1}, kind="effort"),
                                                      self.op("y", "n1", 0, {"text": "nota"}, kind="note")]})["results"]
        self.assertEqual([x["status"] for x in r], ["rejected", "rejected"])
        sync.push(self.s, "ensayo-ana", {"ops": [self.op("o1", "p1", 0)]})
        self.assertEqual(sync.changes(self.s, "ensayo-bruno", 0)["changes"], [])
        # the same op id in another account is another operation
        r = sync.push(self.s, "ensayo-bruno", {"ops": [self.op("o1", "p1", 0)]})["results"][0]
        self.assertEqual(r["status"], "applied")

    def test_sync_never_writes_the_gateway(self):
        sync.push(self.s, "ensayo-ana", {"ops": [self.op("o1", "e1", 0, EFFORT, kind="effort")]})
        self.assertEqual(gateway.submissions_count(self.g), 0)

    def test_backup_and_restore_from_independent_copy(self):
        sync.push(self.s, "ensayo-ana", {"ops": [self.op("o1", "p1", 0)]})
        copy = Path(self.tmp.name) / "copia"
        store.backup(copy, self.data)
        sync.push(self.s, "ensayo-ana", {"ops": [self.op("o2", "p2", 0)]})
        self.s.close(); self.g.close()
        store.restore(copy, self.data)
        self.s, self.g = store.connect("sync", self.data), store.connect("gateway", self.data)
        ids = [c["id"] for c in sync.changes(self.s, "ensayo-ana", 0)["changes"]]
        self.assertEqual(ids, ["p1"])
        (copy / "sync.sqlite").write_bytes(b"damaged")
        with self.assertRaises(ValueError):
            store.restore(copy, self.data)


class Gateway(Lab):
    def tok(self, user):
        return "Bearer " + self.creds["gateway"][user]

    def u(self, user):
        return gateway.user_of(self.g, self.tok(user))

    def sub(self, sid, user="participante-1", zone="Z-A", outcome="searched_not_detected", effort=EFFORT, **kw):
        return gateway.submit(self.g, self.u(user), {"submission_id": sid, "campaign": "c1", "consent": True,
                                                    "protocol": "birds-timed", "protocol_version": "1.0", "zone": zone,
                                                    "outcome": outcome, "effort": effort, **kw})

    def test_full_cycle(self):
        coord, p1, rev = self.u("coordinador-1"), self.u("participante-1"), self.u("revisor-1")
        with self.assertRaises(gateway.Forbidden):
            gateway.create_campaign(self.g, p1, {"id": "c1", "protocol": "birds-timed", "zones": ["Z-A"]})
        gateway.create_campaign(self.g, coord, {"id": "c1", "title": "Escucha", "protocol": "birds-timed", "zones": ["Z-A", "Z-B"]})
        # consent is its own permission
        with self.assertRaises(gateway.Forbidden):
            gateway.submit(self.g, p1, {"submission_id": "s0", "campaign": "c1", "protocol": "birds-timed",
                                        "protocol_version": "1.0", "zone": "Z-A", "outcome": "not_searched", "effort": EFFORT})
        a = self.sub("s1")                                                  # search without detection
        again = self.sub("s1")                                              # a resend: same receipt
        self.assertEqual((again["receipt"], again["duplicate"]), (a["receipt"], True))
        with self.assertRaises(gateway.Conflict):
            self.sub("s1", zone="Z-B")
        self.sub("s2", effort={**EFFORT, "complete": False, "stops_omitted": 1})   # incomplete visit
        self.sub("s3", "participante-2", publish=True)
        with self.assertRaises(sync.Bad):
            self.sub("s4", effort={**EFFORT, "lat": 43.1})                 # never a position
        # review I11: the campaign's protocol version, and an effort of that same protocol
        with self.assertRaises(sync.Bad):
            self.sub("s5", protocol_version="2.0")
        with self.assertRaises(sync.Bad):
            self.sub("s6", effort={**EFFORT, "protocol": "water-photo"})
        # review C6: nothing unvalidated reaches a scientific result; operational counts are the coordinator's
        agg = gateway.aggregate(self.g, p1, "c1")
        self.assertEqual(agg["cells"][0], {"zone": "Z-A", "n": 0, "suppressed": False, "minutes": 0, "outcomes": None, "outcomes_suppressed": False})
        self.assertFalse([k for k in agg if "total" in k], "no total that could reveal a suppressed cell")
        self.assertEqual(gateway.participation(self.g, coord, "c1")["by_state"], {"received": 3})
        with self.assertRaises(gateway.Forbidden):
            gateway.participation(self.g, p1, "c1")
        # independent reviews disagree: discrepancy, resolved by the coordinator
        self.assertEqual(gateway.review(self.g, rev, "s1", {"verdict": "accept"})["state"], "in_review")
        self.assertEqual(gateway.review(self.g, coord, "s1", {"verdict": "reject"})["state"], "disputed")
        with self.assertRaises(gateway.Conflict):
            gateway.review(self.g, coord, "s1", {"verdict": "accept"})
        # withdrawal: the aggregate is recomputed and the cell falls below the lab's suppression rule
        gateway.withdraw(self.g, p1, "s2")
        self.assertEqual(gateway.participation(self.g, coord, "c1")["by_state"]["withdrawn"], 1)
        with self.assertRaises(gateway.Forbidden):
            gateway.withdraw(self.g, self.u("participante-2"), "s1")
        # export: accepted only, pseudonymous observer, manifest
        gateway.review(self.g, rev, "s3", {"verdict": "accept"})
        gateway.review(self.g, coord, "s3", {"verdict": "accept"})
        with self.assertRaises(sync.Bad):                                  # closed: no further verdict can reopen it
            gateway.review(self.g, rev, "s3", {"verdict": "reject"})
        # accepted, consent current and publication authorised: it counts, and under the threshold it is suppressed
        self.assertEqual(gateway.aggregate(self.g, p1, "c1")["cells"][0],
                         {"zone": "Z-A", "n": None, "suppressed": True, "minutes": None, "outcomes": None, "outcomes_suppressed": False})
        ex = gateway.export(self.g, coord, "c1")
        self.assertEqual(ex["manifest"]["rows"], 1)
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": False})
        self.assertEqual(gateway.aggregate(self.g, p1, "c1")["cells"][0]["n"], 0, "consent withdrawn: no longer counted")
        self.assertEqual(gateway.export(self.g, coord, "c1")["manifest"]["rows"], 0, "nor exported")
        self.assertNotIn("participante", ex["csv"])
        with self.assertRaises(gateway.Forbidden):
            gateway.export(self.g, p1, "c1")
        # a sync account is not a gateway identity
        with self.assertRaises(sync.Denied):
            gateway.user_of(self.g, "Bearer " + sync.login(self.s, {"account": "ensayo-ana",
                                                                    "code": self.creds["sync"]["ensayo-ana"]})["token"])


if __name__ == "__main__":
    unittest.main()


class ReviewRegressions(unittest.TestCase):
    """Defects reproduced by the independent review (I2, I3) on the lab engine."""

    def setUp(self):
        import tempfile
        from lab import store, sync as s
        self.s = s
        self.tmp = Path(tempfile.mkdtemp())
        store.reset(self.tmp)
        self.con = store.connect("sync", self.tmp)
        self.addCleanup(self.con.close)

    def op(self, i, op_id=None, title="Paseo"):
        return {"op_id": op_id or f"op-{i}", "id": f"r{i}", "kind": "topic", "base_rev": 0, "deleted": False,
                "data": {"topics": ["riparian"] if title == "Paseo" else ["forest"]}}

    def test_same_op_id_with_other_content_is_rejected(self):
        a = self.s.push(self.con, "ensayo-ana", {"ops": [self.op(1)]})["results"][0]
        self.assertEqual(a["status"], "applied")
        again = self.s.push(self.con, "ensayo-ana", {"ops": [self.op(1)]})["results"][0]
        self.assertEqual(again["status"], "duplicate")
        other = self.s.push(self.con, "ensayo-ana", {"ops": [self.op(1, title="otro")]})["results"][0]
        self.assertEqual(other["status"], "rejected")
        self.assertIn("op_id reused", other["errors"][0])

    def test_snapshot_after_compaction_pages_through_501_records(self):
        for chunk in range(0, 501, 200):
            self.s.push(self.con, "ensayo-ana", {"ops": [self.op(i) for i in range(chunk, min(chunk + 200, 501))]})
        self.s.compact(self.con)
        with self.assertRaises(self.s.Gone):
            self.s.changes(self.con, "ensayo-ana", 3)
        first = self.s.changes(self.con, "ensayo-ana", 0, snapshot=True)
        self.assertEqual((len(first["changes"]), first["more"]), (500, True))
        second = self.s.changes(self.con, "ensayo-ana", first["cursor"], snapshot=True)
        self.assertEqual((len(second["changes"]), second["more"]), (1, False))
        ids = {c["id"] for c in first["changes"] + second["changes"]}
        self.assertEqual(len(ids), 501)
