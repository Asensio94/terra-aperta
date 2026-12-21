"""The Pas series read at one commit of Caudal Ecológico (design/07-lugares.md, resolution, point 3).

Control: commit a7c339c of Caudal Ecológico, saved in tests/fixtures (README there): from 18 November
to 17 December 2026, 30 complete rows, final mean 6.6462 m³/s, eight means below 2.65 and seven below
95 % of 2.65.
"""
from __future__ import annotations

import hashlib
import json
import unittest
from datetime import date
from pathlib import Path

from terra import archive, edition, series

FIX = Path(__file__).parent / "fixtures"
SHA = "a7c339ce44123ca4eaae0c0ed6f24c8ebb271924"


def bytes_of(name: str) -> str:
    return (FIX / name).read_bytes().decode("utf-8")   # exact bytes: .gitattributes keeps them -text


FLOWS, REQS = bytes_of("caudal-a7c339c-cantabrico-1216.csv"), bytes_of("caudal-a7c339c-cantabrico.csv")
RULE = "Días con media diaria < 0,95 × caudal mínimo del plan (margen del 5 % por error de medida)"
REPORT = {"station": "cantabrico-1216", "period_start": "2026-11-18", "period_end": "2026-12-17", "unit": "m³/s",
          "last": {"date": "2026-12-17", "value": 6.6462, "unit": "m³/s", "minimum": 2.65, "below_now": False},
          "rule": RULE, "value": 7, "of": 30}


def repo(flows: str = FLOWS, reqs: str = REQS, sha: str = SHA, calls: list | None = None):
    def get(url: str):
        if calls is not None:
            calls.append(url)
        if url == series.API_MAIN:
            return 200, json.dumps({"sha": sha})
        if url == series.raw(sha, "data/flows/cantabrico-1216.csv"):
            return 200, flows
        if url == series.raw(sha, "data/requirements/cantabrico.csv"):
            return 200, reqs
        return 404, ""
    return get


class Control(unittest.TestCase):
    def test_the_18_december_control_reproduces(self):
        s, files = series.read(repo(), date(2026, 12, 17), REPORT)
        days = s["days"]
        self.assertEqual((days[0]["date"], days[-1]["date"], len(days)), ("2026-11-18", "2026-12-17", 30))
        self.assertTrue(all(d["state"] == "complete" for d in days))
        self.assertEqual(days[-1]["q"], 6.6462)
        self.assertEqual(s["counts"], {"compared": 30, "below_minimum": 8, "below_margin": 7})
        self.assertEqual(s["descents"], {"from": 4.3988, "to": 6.6462, "rising": True, "falls_before": 4})

    def test_provenance_pins_the_commit_and_the_bytes(self):
        _, files = series.read(repo(), date(2026, 12, 17), REPORT)
        self.assertEqual([f["commit"] for f in files], [SHA, SHA])
        self.assertTrue(files[0]["url"].startswith(f"https://github.com/Asensio94/caudal-ecologico/blob/{SHA}/"))
        self.assertEqual(files[0]["sha256"], hashlib.sha256(FLOWS.encode()).hexdigest())
        self.assertEqual(files[0]["sha256"], "13dee7518a32290343af371a948e4e74ea279ca2456aa92bffbd614dc619bb8b")

    def test_only_the_build_reads_main_once_and_never_main_itself(self):
        calls = []
        series.read(repo(calls=calls), date(2026, 12, 17), REPORT)
        self.assertEqual(calls.count(series.API_MAIN), 1)
        self.assertFalse([u for u in calls if "/main/" in u])


class Rejections(unittest.TestCase):
    def fails(self, **kw):
        report = {**REPORT, **kw.pop("report", {})}
        with self.assertRaises(series.SeriesError):
            series.read(repo(**kw), date(2026, 12, 17), report)

    def test_duplicate_dates(self):
        self.fails(flows=FLOWS + "2026-12-17,6.6462,288,288,saih-cantabrico,2026-12-18T13:49Z\n")

    def test_values_that_are_not_finite(self):
        self.fails(flows=FLOWS.replace("2026-12-10,2.4099", "2026-12-10,nan"))
        self.fails(flows=FLOWS.replace("2026-12-10,2.4099", "2026-12-10,inf"))

    def test_a_report_that_does_not_match(self):
        self.fails(report={"last": {**REPORT["last"], "value": 6.65}})       # compared before rounding
        self.fails(report={"value": 8})                                       # 8 is without the margin
        self.fails(report={"period_end": "2026-12-16"})
        self.fails(report={"station": "cantabrico-1215"})
        self.fails(report={"unit": "hm³"})
        self.fails(report={"rule": "Días con media diaria < caudal mínimo"})

    def test_a_commit_id_that_is_not_full(self):
        self.fails(sha="a7c339c")


class Gaps(unittest.TestCase):
    def test_gaps_stay_partial_days_are_marked_and_nothing_is_interpolated(self):
        flows = (FLOWS.replace("2026-12-10,2.4099,288,288", "2026-12-10,,0,288")
                 .replace("2026-12-15,5.5638,288,288", "2026-12-15,5.5638,250,288"))
        flows = "\n".join(l for l in flows.splitlines() if not l.startswith("2026-12-01")) + "\n"
        report = {**REPORT, "of": 28, "value": 6}
        s, _ = series.read(repo(flows=flows), date(2026, 12, 17), report)
        by = {d["date"]: d for d in s["days"]}
        self.assertEqual((by["2026-12-10"]["state"], by["2026-12-10"]["q"]), ("missing", None))
        self.assertEqual((by["2026-12-01"]["state"], by["2026-12-01"]["q"]), ("missing", None))
        self.assertEqual(by["2026-12-15"]["state"], "partial")
        self.assertEqual(len(s["days"]), 30)
        # the falls are counted only across consecutive complete days: 15 Dec is partial
        self.assertEqual(s["descents"], {"from": 4.3988, "to": 6.6462, "rising": True, "falls_before": 0})

    def test_without_a_minimum_that_can_be_vouched_for_the_counts_are_left_out(self):
        drought = REQS.rstrip("\n") + "\n" + REQS.splitlines()[[i for i, l in enumerate(REQS.splitlines())
                                                                  if l.startswith("cantabrico-1216,")][0]].replace(
            ",ordinary,", ",drought,") + "\n"
        days = series.window(series.parse_flows(FLOWS), series.minimums(drought, "cantabrico-1216",
                             [date(2026, 12, 17)]), date(2026, 12, 17))
        self.assertIsNone(series.counts(days))


class InTheEdition(unittest.TestCase):
    def setUp(self):
        from tests.test_edition import BASE, NOW, sources
        files = sources()
        files["caudal-ecologico/evaluated.json"]["rule"] = RULE
        pages = repo()

        def get(url):
            for name, doc in files.items():
                if url == f"{BASE}/{name}":
                    return 200, json.dumps(doc, ensure_ascii=False)
            return pages(url)
        self.get, self.now = get, NOW

    def gauge(self, ed):
        return next(r for r in ed["evidence"] if r["key"] == "caudal-ecologico/cantabrico-1216")

    def test_the_window_goes_into_the_evidence_and_the_commit_only_into_the_files(self):
        ed = edition.build(self.get, self.now)
        g = self.gauge(ed)
        self.assertEqual(len(g["series"]["days"]), 30)
        self.assertIn(SHA, json.dumps(g["provenance"]["files"]))
        ed["revision"] = 1
        archive.validate(ed)

    def test_another_commit_with_the_same_window_makes_no_new_revision(self):
        a = edition.build(self.get, self.now)
        other = repo(sha="b" * 40)

        def get(url):
            code, body = self.get(url)
            return other(url) if code == 404 or url == series.API_MAIN else (code, body)
        b = edition.build(get, self.now)
        self.assertNotEqual(self.gauge(a)["provenance"]["files"], self.gauge(b)["provenance"]["files"])
        self.assertEqual(edition.substance(a["evidence"]), edition.substance(b["evidence"]))

    def test_the_gap_note_agrees_in_number(self):
        # 287 of 288 readings on the last day of the 19 December edition: «1 parcial», not «1 parciales»
        from terra import territory_web as tw
        ed = edition.build(self.get, self.now)
        g = self.gauge(ed)
        days = g["series"]["days"]
        for i, d in enumerate(days):
            d["state"] = "complete"
        days[-1]["state"] = "partial"
        pas = next(p for p in tw.PLACES if p.id == "es-pas")
        es, fr = tw._gauge_card(g, "es", pas), tw._gauge_card(g, "fr", pas)
        self.assertIn("0 días sin dato y 1 parcial en la serie", es)
        self.assertIn("0 jours sans donnée et 1 partiel dans la série", fr)
        days[0]["state"], days[0]["q"] = "missing", None
        days[1]["state"] = "partial"
        self.assertIn("1 día sin dato y 2 parciales", tw._gauge_card(g, "es", pas))
        self.assertIn("1 jour sans donnée et 2 partiels", tw._gauge_card(g, "fr", pas))

    def test_a_changed_day_does_make_a_new_revision(self):
        a = edition.build(self.get, self.now)
        changed = repo(flows=FLOWS.replace("2026-12-12,15.0689", "2026-12-12,15.1000"))

        def get(url):
            code, body = self.get(url)
            return changed(url) if url.startswith("https://raw.") or url == series.API_MAIN else (code, body)
        b = edition.build(get, self.now)
        self.assertNotEqual(edition.substance(a["evidence"]), edition.substance(b["evidence"]))

    def test_without_the_series_the_record_keeps_its_text_and_says_why(self):
        from tests.test_edition import fetch, sources
        ed = edition.build(fetch(sources()), self.now)   # the repository cannot be read
        g = self.gauge(ed)
        self.assertEqual(g["state"], "measured")
        self.assertIsNone(g["series"])
        self.assertIn("cantabrico-1216", g["quality"]["series_unavailable"])


if __name__ == "__main__":
    unittest.main()


class OnThePage(unittest.TestCase):
    def setUp(self):
        t = InTheEdition()
        t.setUp()
        self.ed = edition.build(t.get, t.now)
        self.ed["revision"] = 1

    def page(self, lang):
        from terra import territory_web as tw
        return tw.render_place(tw.BY_ID["es-pas"], self.ed, lang)

    def test_headline_counts_curve_and_table_in_spanish(self):
        from tests.test_edition import text
        html = self.page("es")
        t = text(html)
        self.assertIn("El Pas vuelve a subir tras cuatro días de descenso", t)
        self.assertIn("pasó de 4,40 a 6,65 m³/s entre el 16 y el 17 de diciembre", t)
        self.assertIn("Sigue por encima del mínimo ecológico de 2,65 m³/s", t)
        self.assertIn("8 días bajo el mínimo y 7 si se aplica el margen del 5 %", t)
        self.assertIn('class="minline"', html)
        self.assertIn('class="marginline"', html)      # the project's margin is its own line
        # the ten points of the evidence curve (the lead figure above it marks the day asked about with one more)
        self.assertEqual(html.split('id="evidencia"')[1].count("<circle"), 10)
        self.assertEqual(html.count('<tr><th scope="row">'), 30)
        self.assertIn(SHA[:7], html)
        self.assertNotIn("idéntic", t)                   # identical readings are not deduced from the means
        self.assertNotIn("288 lecturas", t)
        self.assertNotIn("incumpl", t.replace("no un incumplimiento", ""))

    def test_french(self):
        from tests.test_edition import text
        t = text(self.page("fr"))
        self.assertIn("Le Pas remonte après quatre jours de baisse", t)
        self.assertIn("8 jours sous le minimum et 7 en appliquant la marge de 5 %", t)

    def test_a_gap_breaks_the_line(self):
        from terra import territory_web as tw
        ser = json.loads(json.dumps(next(r for r in self.ed["evidence"] if r["key"] == "caudal-ecologico/cantabrico-1216")["series"]))
        ser["days"][-5]["q"], ser["days"][-5]["state"] = None, "missing"
        svg = tw._curve(ser, "es")
        self.assertEqual(svg.count('<polyline class="line"'), 2)
        self.assertEqual(svg.count("<circle"), 9)

    def test_without_series_the_card_names_the_missing_series(self):
        from tests.test_edition import fetch, sources, text
        from terra import territory_web as tw
        from tests.test_edition import NOW
        ed = edition.build(fetch(sources()), NOW)
        ed["revision"] = 1
        t = text(tw.render_place(tw.BY_ID["es-pas"], ed, "es"))
        self.assertIn("Serie diaria de Carandía (cantabrico-1216) no disponible", t)
        self.assertNotIn("<svg class=\"curve\"", tw.render_place(tw.BY_ID["es-pas"], ed, "es"))

    def test_mis_lugares_panel_has_the_bars(self):
        from terra import territory_web as tw
        html = tw.render_places(self.ed, "es")
        self.assertIn('data-chart="es-pas"', html)
        self.assertEqual(html.count('<rect'), 10)
        self.assertIn("6,65 m³/s de media el 17 de diciembre. El día anterior registró 4,40 m³/s.", html)
