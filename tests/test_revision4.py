"""Independent review 4 (revision-codex-4/DICTAMEN.md), Python side: I2 (the analysis export keeps how each visit
came to be, in the SQLite lab and in the Supabase gateway) and B3 of Gemini's relay (announced hunting days discard
the Saint-Germain route on those dates only, from the catalogued municipal calendar)."""
import re
import unittest
from pathlib import Path

from lab import gateway
from terra.platform import catalog
from tests.test_lab import EFFORT, Gateway

ROOT = Path(__file__).resolve().parent.parent


class ExportOrigins(Gateway):
    def test_export_keeps_origins(self):
        coord, rev = self.u("coordinador-1"), self.u("revisor-1")
        gateway.create_campaign(self.g, coord, {"id": "c1", "title": "Escucha", "protocol": "birds-timed", "zones": ["Z-A"]})
        self.sub("s1", effort={**EFFORT, "origins": {"scheduled": 1, "suggested": 2}}, publish=True)
        gateway.review(self.g, rev, "s1", {"verdict": "accept"})
        gateway.review(self.g, coord, "s1", {"verdict": "accept"})
        csv = gateway.export(self.g, coord, "c1")["csv"].splitlines()
        self.assertEqual(csv[0].split(",")[-1], "origins")
        self.assertEqual(csv[1].split(",")[-1], "scheduled:1|suggested:2")

    def test_unknown_origin_refused(self):
        coord = self.u("coordinador-1")
        gateway.create_campaign(self.g, coord, {"id": "c1", "title": "Escucha", "protocol": "birds-timed", "zones": ["Z-A"]})
        with self.assertRaises(Exception):
            self.sub("s2", effort={**EFFORT, "origins": {"voluntario": 1}})


class SupabaseExportOrigins(unittest.TestCase):
    def test_latest_gw_export_carries_origins(self):
        sql = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
        last = [f for f in sql if "function public.gw_export" in f.read_text(encoding="utf-8")][-1].read_text(encoding="utf-8")
        body = last[last.index("function public.gw_export"):]
        self.assertIn("'origins', coalesce(s.payload #> '{effort,origins}'", body)
        self.assertIn("gw_has_role(p_campaign, 'coordinator')", body, "same permission as before")


class HuntingDays(unittest.TestCase):
    def test_sgl_route_lists_the_thirteen_tuesdays(self):
        r = next(x for x in catalog.ROUTES if x["id"] == "sgl-fixed-point")
        dates = [k["date"] for k in r["closures"]]
        self.assertEqual(len(dates), 13)
        from datetime import date
        self.assertTrue(all(date.fromisoformat(d).weekday() == 1 for d in dates), "all Tuesdays")
        self.assertEqual((dates[0], dates[-1]), ("2026-11-17", "2027-03-23"), "as the season piece says")
        self.assertTrue(all(k["source"] in catalog.SOURCES and k["zone"] == "variable" for k in r["closures"]))
        piece = next(p for p in catalog.GUIDES if p["id"] == "sgl-hunting-days")
        self.assertTrue(re.search(r"trece martes", piece["text"]["es"]))


if __name__ == "__main__":
    unittest.main()
