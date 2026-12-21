"""Second independent review (R2): regressions on the lab engine, each written to fail for the cause Codex reproduced.

R2-C1 a restore brought back a revoked session, a deleted plan and three observations whose consent was withdrawn.
R2-C4 resending an old submission after withdrawing consent re-granted it and the three observations counted again.
R2-I12 accepted, consent current, publication refused: it must not count (no test failed when that condition went).
"""
import tempfile
import unittest
from pathlib import Path

from lab import gateway, store, sync

PLAN = {"place": "es-pas", "date": "2027-04-10", "route": "pas-fixed-point", "stops": ["winter-water"],
        "protocol": "water-photo", "protocol_version": "1.0", "catalog_version": "2026-12-19.1", "state": "planned",
        "next_of": None}
EFFORT = {"plan": None, "place": "es-pas", "date": "2027-04-10", "protocol": "birds-timed", "protocol_version": "1.0",
          "minutes": 10, "stops_done": 1, "stops_omitted": 0, "outcomes": {"searched_not_detected": 1}, "complete": True,
          "conditions": "good"}


class R2Lab(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = Path(self.tmp.name) / "data"
        self.creds = store.reset(self.data)
        self.open()

    def open(self):
        self.s, self.g = store.connect("sync", self.data), store.connect("gateway", self.data)

    def close(self):
        self.s.close(); self.g.close()

    def tearDown(self):
        self.close()
        self.tmp.cleanup()

    def login(self, acc):
        return "Bearer " + sync.login(self.s, {"account": acc, "code": self.creds["sync"][acc]})["token"]

    def u(self, user):
        return gateway.user_of(self.g, "Bearer " + self.creds["gateway"][user])

    def campaign(self):
        gateway.create_campaign(self.g, self.u("coordinador-1"), {"id": "c1", "title": "Escucha", "protocol": "birds-timed",
                                                                  "zones": ["Z-A", "Z-B"]})

    def sub(self, sid, user="participante-2", consent=True, publish=True, **kw):
        body = {"submission_id": sid, "campaign": "c1", "protocol": "birds-timed", "protocol_version": "1.0", "zone": "Z-A",
                "outcome": "searched_not_detected", "effort": EFFORT, "publish": publish, **kw}
        if consent is not None:
            body["consent"] = consent
        return gateway.submit(self.g, self.u(user), body)

    def accept(self, sid):
        gateway.review(self.g, self.u("revisor-1"), sid, {"verdict": "accept"})
        gateway.review(self.g, self.u("coordinador-1"), sid, {"verdict": "accept"})

    def three_accepted(self, publish=True):
        self.campaign()
        for sid in ("s1", "s2", "s3"):
            self.sub(sid, publish=publish)
            self.accept(sid)

    def zone_a(self):
        return gateway.aggregate(self.g, self.u("participante-1"), "c1")["cells"][0]["n"]


class RestoreKeepsWithdrawals(R2Lab):
    """R2-C1."""

    def test_restore_keeps_revocation_deletion_consent_and_bumps_generation(self):
        ana = self.login("ensayo-ana")
        bruno = self.login("ensayo-bruno")
        sync.push(self.s, "ensayo-ana", {"ops": [{"op_id": "o1", "id": "p1", "kind": "plan", "base_rev": 0, "data": PLAN}]})
        self.three_accepted()
        self.assertEqual(self.zone_a(), 3)
        epoch_before = sync.changes(self.s, "ensayo-ana", 0)["epoch"]
        copy = Path(self.tmp.name) / "copia"
        store.backup(copy, self.data)
        # after the copy: Ana signs out, deletes p1 (from another device), and participante-2 withdraws consent
        sync.logout(self.s, "ensayo-ana", ana)
        sync.push(self.s, "ensayo-ana", {"ops": [{"op_id": "o2", "id": "p1", "kind": "plan", "base_rev": 1, "deleted": True}]})
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": False})
        self.assertEqual(self.zone_a(), 0)
        self.close()
        store.restore(copy, self.data)
        self.open()
        with self.assertRaises(sync.Denied):
            sync.account_of(self.s, ana)                          # the revoked session stays revoked
        with self.assertRaises(sync.Denied):
            sync.account_of(self.s, bruno)                        # every session is invalidated by a restore
        p1 = [c for c in sync.changes(self.s, "ensayo-ana", 0)["changes"] if c["id"] == "p1"]
        self.assertEqual(p1[0]["deleted"], True, "the deleted plan stays deleted")
        self.assertEqual(self.zone_a(), 0, "withdrawn consent stays withdrawn")
        self.assertEqual(gateway.export(self.g, self.u("coordinador-1"), "c1")["manifest"]["rows"], 0)
        self.assertNotEqual(sync.changes(self.s, "ensayo-ana", 0)["epoch"], epoch_before,
                            "a new database generation tells every client to reconcile")

    def test_restore_journal_lives_outside_the_backup(self):
        self.campaign()
        copy = Path(self.tmp.name) / "copia"
        store.backup(copy, self.data)
        self.assertFalse(any(p.name.startswith("retiradas") for p in copy.iterdir()))


class ConsentIsNotReactivatedByAResend(R2Lab):
    """R2-C4: duplicates are recognised before any permission changes; scientific consent, publication and the
    reactivation of a withdrawn use are three separate acts."""

    def test_resend_after_withdrawal_changes_nothing(self):
        self.three_accepted()
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": False})
        self.assertEqual(self.zone_a(), 0)
        again = self.sub("s1")                                 # the old delivery, resent with consent: true
        self.assertTrue(again["duplicate"])
        self.assertEqual(self.zone_a(), 0, "a resend never re-grants a withdrawn consent")
        k = self.g.execute("select withdrawn from consents where user='participante-2' and campaign='c1'").fetchone()
        self.assertIsNotNone(k["withdrawn"])

    def test_new_submission_after_withdrawal_needs_express_reactivation(self):
        self.three_accepted()
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": False})
        with self.assertRaises(gateway.Forbidden):
            self.sub("s4")                                      # consent: true is not a reactivation
        with self.assertRaises(gateway.Conflict):
            gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": True})
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": True, "reactivate": True})
        self.assertEqual(self.zone_a(), 3, "only an express reactivation brings the withdrawn use back")

    def test_publication_is_its_own_authorisation(self):
        self.three_accepted()
        gateway.set_publish(self.g, self.u("participante-2"), "s1", {"publish": False})
        self.assertIsNone(self.zone_a(), "two left: under the lab threshold, suppressed")
        with self.assertRaises(gateway.Forbidden):
            gateway.set_publish(self.g, self.u("participante-1"), "s2", {"publish": False})


class PublicationRefusedIsNotCounted(R2Lab):
    """R2-I12: accepted, consent current, publication refused."""

    def test_accepted_with_consent_but_no_publication(self):
        self.three_accepted(publish=False)
        self.assertEqual(self.zone_a(), 0)
        self.assertEqual(gateway.export(self.g, self.u("coordinador-1"), "c1")["manifest"]["rows"], 3,
                         "analysis export is a use under consent, not a publication")


class ReplayRespectsAnExpressReactivation(R2Lab):
    """The journal only narrows, but it must not undo an express reactivation that the copy itself holds."""

    def test_reactivation_before_the_copy_survives_and_a_later_withdrawal_still_wins(self):
        import time
        self.three_accepted()
        p2 = self.u("participante-2")
        gateway.consent(self.g, p2, {"campaign": "c1", "grant": False})
        time.sleep(1.1)                                           # journal times are whole seconds
        gateway.consent(self.g, p2, {"campaign": "c1", "grant": True, "reactivate": True})
        self.assertEqual(self.zone_a(), 3)
        copy = Path(self.tmp.name) / "copia"
        store.backup(copy, self.data)
        self.close(); store.restore(copy, self.data); self.open()
        self.assertEqual(self.zone_a(), 3, "the reactivation held by the copy is respected")
        time.sleep(1.1)
        gateway.consent(self.g, self.u("participante-2"), {"campaign": "c1", "grant": False})
        self.close(); store.restore(copy, self.data); self.open()
        self.assertEqual(self.zone_a(), 0, "a withdrawal made after the copy is replayed")

    def test_a_malformed_consent_request_changes_nothing(self):
        self.three_accepted()
        for body in ({"campaign": "c1"}, {"campaign": "c1", "grant": "false"}, {"campaign": "c1", "consent": False}):
            with self.assertRaises(gateway.Bad):
                gateway.consent(self.g, self.u("participante-2"), body)
        self.assertEqual(self.zone_a(), 3)


class TodayNullMinimum(unittest.TestCase):
    """R2-I14: a last reading with a null minimum raised TypeError in the daily build; and the period question now
    names the margin Caudal Ecológico applies."""

    def setUp(self):
        import copy
        import json
        from terra.places import PLACES
        self.docs = Path(__file__).resolve().parents[1] / "docs"
        self.place = {p.id: p for p in PLACES}["es-pas"]
        ed = json.loads(sorted((self.docs / "ediciones").glob("*/r*/edicion.json"))[-1].read_text(encoding="utf-8"))
        self.ed = copy.deepcopy(ed)
        self.rec = next(x for x in self.ed["evidence"] if x["key"] == "caudal-ecologico/cantabrico-1216")
        self.rec["state"] = "measured"

    def lead(self, lang="es"):
        from terra.platform.today import lead
        from terra.territory_web import evidence_for
        return lead(self.place, self.ed, lang, self.docs, evidence_for)

    def test_reading_with_null_minimum_does_not_raise_and_uses_the_period(self):
        self.rec["magnitude"]["last"]["minimum"] = None
        for lang in ("es", "fr"):
            r = self.lead(lang)
            self.assertEqual(r["kind"], "evidence")
            self.assertNotIn("None", r["question"] + r["lede"])
        for odd in ("2,65", True, float("nan")):
            self.rec["magnitude"]["last"]["minimum"] = odd
            self.assertNotIn(str(odd), self.lead()["lede"])
        self.rec["magnitude"]["last"]["value"] = None
        self.rec["magnitude"]["last"]["minimum"] = 2.65
        self.assertEqual(self.lead()["kind"], "evidence")

    def test_period_question_names_the_margin_of_the_project(self):
        from terra.series import TOLERANCE
        self.rec["magnitude"].pop("last")
        es, fr = self.lead("es"), self.lead("fr")
        pct, margin = round((1 - TOLERANCE) * 100), round(TOLERANCE * 100)
        self.assertIn(f"{pct} % del caudal mínimo", es["question"])
        self.assertIn(f"margen del {margin} %", es["lede"])
        self.assertIn(f"{pct} % du débit minimum", fr["question"])
        self.assertIn(self.rec["provenance"]["rule"].split("×")[0].split("<")[1].strip().replace(",", "."), str(1 - TOLERANCE),
                      "the margin said is the one the edition's own rule states")


class SharedContractCases(unittest.TestCase):
    """R2 §3: one file of cases; the Python validator gives the declared answer for each (JavaScript:
    tests/r2_cliente.test.js; SQL: supabase/tests/contract_cases.test.sql, generated, pending execution)."""

    def test_python_agrees_with_every_case(self):
        import json
        from terra.platform.sync_contract import check
        cases = json.loads((Path(__file__).resolve().parents[1] / "terra" / "platform" / "contrato-casos.json").read_text(encoding="utf-8"))["cases"]
        wrong = [c["name"] for c in cases if (not check(c["kind"], c["data"])) != c["ok"]]
        self.assertEqual(wrong, [])
        self.assertGreaterEqual(len(cases), 80)
        self.assertTrue(any(c["ok"] for c in cases) and any(not c["ok"] for c in cases))

    def test_record_and_submission_ids_are_whole_string(self):
        from lab import sync as lab_sync
        self.assertIsNone(lab_sync.ID.fullmatch("p1\n"))


if __name__ == "__main__":
    unittest.main()
