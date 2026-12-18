"""Milestone 1: the citable edition. Offline: a fake fetch stands in for the sibling projects."""
from __future__ import annotations

import json
import re
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest import mock

from terra import archive, edition
from terra.edition_web import render

BASE = "https://asensio94.github.io"
NOW = datetime(2026, 12, 18, 15, 5, tzinfo=timezone.utc)


def evaluated(days_below: int = 7, jucar_no_data: int = 42, generated: str = "2026-12-18T13:56Z") -> dict:
    units = [{"id": "cantabrico-1216", "country": "ES", "status": "evaluated", "value": days_below, "of": 30,
              "unit": "días", "signal": "cantabrico-1216" if days_below else None}]
    units += [{"id": f"cantabrico-{1300 + i}", "status": "evaluated", "value": 0, "of": 30, "signal": None} for i in range(32)]
    units += [{"id": f"jucar-08{i:03d}", "status": "no_data", "value": None, "of": None, "signal": None}
              for i in range(jucar_no_data)]
    units += [{"id": "guadiana-CR2-27", "status": "evaluated", "value": 30, "of": 30, "signal": "guadiana-CR2-27"},
              {"id": "cantabrico-1215", "status": "excluded", "reason": "cuenca distinta", "signal": None}]
    return {"source": "caudal-ecologico", "version": 1, "generated": generated, "kind": "river_flow",
            "period": {"start": "2026-11-18", "end": "2026-12-17"},
            "rule": "Días con media diaria < 0,95 × caudal mínimo del plan", "units": units}


def caudal_signals(days_below: int = 7, generated: str = "2026-12-18T13:56Z") -> dict:
    sig = [] if not days_below else [{
        "id": "cantabrico-1216", "kind": "river_flow", "date": "2026-12-17", "status": "ok",
        "value": {"amount": 6.6462, "unit": "m³/s"},
        "details": {"minimum": 2.65, "days_below": days_below, "days": 30, "below_now": False}}]
    return {"source": "caudal-ecologico", "version": 1, "generated": generated, "signals": sig}


def subnocte(night: str = "2026-12-18", status: str | None = None, generated: str = "2026-12-18T11:24Z") -> dict:
    sig = [] if status is None else [
        {"id": f"Santander-{night}", "kind": "migration", "date": night, "status": status,
         "municipality_names": ["Santander"], "details": {"city": "Santander"}},
        {"id": f"Madrid-{night}", "kind": "migration", "date": night, "status": "low",
         "municipality_names": ["Madrid"], "details": {"city": "Madrid"}}]
    return {"source": "sub-nocte", "version": 1, "generated": generated, "signals": sig}


def fetch(files: dict[str, dict | None]):
    def get(url: str) -> tuple[int, str]:
        for name, doc in files.items():
            if url == f"{BASE}/{name}":
                return (200, json.dumps(doc, ensure_ascii=False)) if doc is not None else (404, "")
        return 404, ""
    return get


def sources(**kw) -> dict:
    files = {"caudal-ecologico/evaluated.json": evaluated(), "caudal-ecologico/signals.json": caudal_signals(),
             "sub-nocte/signals.json": subnocte()}
    files.update(kw)
    return files


def build(now: datetime = NOW, **kw) -> dict:
    return edition.build(fetch(sources(**kw)), now)


def text(html: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))


def rec(ed: dict, key: str) -> dict:
    return next(r for r in ed["evidence"] if r["key"] == key)


class Archive(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "ediciones"

    def tearDown(self):
        self.tmp.cleanup()

    def test_edition_in_both_languages_and_reproducible(self):
        self.assertEqual(archive.publish(build(), self.root), ("2026-12-18", 1))
        folder = self.root / "2026-12-18" / "r1"
        es = text((folder / "index.html").read_text(encoding="utf-8"))
        fr = text((folder / "fr" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("7 de 30 días", es)
        self.assertIn("7 jours sur 30", fr)
        self.assertIn("6,65 m³/s", es)
        self.assertIn("https://asensio94.github.io/terra-aperta/ediciones/2026-12-18/r1/", es)
        self.assertIn("https://asensio94.github.io/terra-aperta/ediciones/2026-12-18/r1/fr/", fr)
        self.assertEqual(archive.reproduce(folder, self.root), [])
        index = json.loads((self.root / "index.json").read_text(encoding="utf-8"))
        self.assertEqual([r["revision"] for r in index["editions"]["2026-12-18"]["revisions"]], [1])
        self.assertTrue((self.root / "index.html").exists() and (self.root / "fr" / "index.html").exists())

    def test_same_facts_make_no_new_revision(self):
        archive.publish(build(), self.root)
        later = datetime(2026, 12, 18, 18, 0, tzinfo=timezone.utc)
        again = build(later, **{"caudal-ecologico/evaluated.json": evaluated(generated="2026-12-18T17:30Z")})
        self.assertIsNone(archive.publish(again, self.root))

    def test_source_revision_makes_a_correction_and_keeps_the_original(self):
        archive.publish(build(), self.root)
        r1 = self.root / "2026-12-18" / "r1"
        original = (r1 / "edicion.json").read_bytes()
        later = datetime(2026, 12, 18, 20, 0, tzinfo=timezone.utc)
        fixed = build(later, **{"caudal-ecologico/evaluated.json": evaluated(days_below=8),
                                "caudal-ecologico/signals.json": caudal_signals(days_below=8)})
        self.assertEqual(archive.publish(fixed, self.root), ("2026-12-18", 2))
        self.assertEqual((r1 / "edicion.json").read_bytes(), original)       # never rewritten
        es1 = text((r1 / "index.html").read_text(encoding="utf-8"))
        self.assertIn("Esta edición se ha corregido", es1)
        self.assertIn("7 de 30 días", es1)                                    # what was said stays
        fr1 = text((r1 / "fr" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("Cette édition a été corrigée", fr1)
        r2 = json.loads((self.root / "2026-12-18" / "r2" / "edicion.json").read_text(encoding="utf-8"))
        self.assertEqual(r2["supersedes"], {"revision": 1})
        self.assertIn("Carandía", r2["reason"]["es"])
        self.assertIn("Carandía", r2["reason"]["fr"])
        es2 = text((self.root / "2026-12-18" / "r2" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("Sustituye a la revisión 1", es2)
        self.assertIn("8 de 30 días", es2)
        for folder in (r1, self.root / "2026-12-18" / "r2"):
            self.assertEqual(archive.reproduce(folder, self.root), [])

    def test_hand_correction(self):
        archive.publish(build(), self.root)
        ed = archive.read_edition(self.root, "2026-12-18", 1)
        gauge = rec(ed, "caudal-ecologico/cantabrico-1216")
        gauge["magnitude"]["value"] = 6
        out = archive.correct("2026-12-18", {"es": "Error de transcripción.", "fr": "Erreur de transcription."},
                              [gauge], self.root)
        self.assertEqual(out, ("2026-12-18", 2))
        r2 = archive.read_edition(self.root, "2026-12-18", 2)
        self.assertEqual(r2["reason"]["es"], "Error de transcripción.")
        with self.assertRaises(ValueError):
            archive.correct("2026-12-18", {"es": "x", "fr": "x"}, [{"key": "nope"}], self.root)

    def test_failed_source_carries_the_last_valid_value_with_its_date(self):
        archive.publish(build(), self.root)
        next_day = datetime(2026, 12, 19, 15, 0, tzinfo=timezone.utc)
        down = build(next_day, **{"caudal-ecologico/evaluated.json": None, "caudal-ecologico/signals.json": None,
                                  "sub-nocte/signals.json": subnocte("2026-12-19", generated="2026-12-19T11:00Z")})
        self.assertEqual(archive.publish(down, self.root), ("2026-12-19", 1))
        ed = archive.read_edition(self.root, "2026-12-19", 1)
        gauge = rec(ed, "caudal-ecologico/cantabrico-1216")
        self.assertEqual(gauge["state"], "source_failed")
        self.assertEqual(gauge["carried_from"], {"date": "2026-12-18", "revision": 1, "state": "measured"})
        self.assertEqual(rec(ed, "caudal-ecologico/coverage")["state"], "source_failed")
        es = text((self.root / "2026-12-19" / "r1" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("No se pudo consultar la fuente", es)
        self.assertIn("Último dato válido, de la edición del 18 de diciembre de 2026", es)
        self.assertIn("no es de hoy", es)
        self.assertIn("Regla: Días con media diaria", es)
        self.assertIn("no da ceros de la red", es)

    def test_failed_source_without_archive_says_so(self):
        ed = build(**{"caudal-ecologico/evaluated.json": None, "caudal-ecologico/signals.json": None})
        archive.publish(ed, self.root)
        es = text((self.root / "2026-12-18" / "r1" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("No hay ningún dato anterior archivado", es)

    def test_a_stale_source_is_a_failure(self):
        ed = build(**{"caudal-ecologico/evaluated.json": evaluated(generated="2026-12-10T10:00Z"),
                      "caudal-ecologico/signals.json": caudal_signals(generated="2026-12-10T10:00Z")})
        self.assertEqual(rec(ed, "caudal-ecologico/cantabrico-1216")["state"], "source_failed")

    def test_nothing_is_published_if_the_edition_does_not_validate(self):
        archive.publish(build(), self.root)
        before = (self.root / "index.json").read_bytes()
        bad = build(datetime(2026, 12, 18, 20, 0, tzinfo=timezone.utc),
                    **{"caudal-ecologico/evaluated.json": evaluated(days_below=9)})
        with mock.patch.object(archive, "validate", side_effect=ValueError("boom")):
            with self.assertRaises(ValueError):
                archive.publish(bad, self.root)
        self.assertEqual((self.root / "index.json").read_bytes(), before)
        self.assertFalse((self.root / "2026-12-18" / "r2").exists())
        self.assertEqual([p.name for p in self.root.iterdir() if p.name.startswith(".tmp")], [])


class Water(unittest.TestCase):
    def test_jucar_without_data_is_never_zero(self):
        ed = build()
        cov = rec(ed, "caudal-ecologico/coverage")["magnitude"]["by_basin"]
        self.assertEqual(cov["jucar"], {"evaluated": 0, "no_data": 42, "excluded": 0, "with_signal": 0})
        for lang, phrase in (("es", "sin observación, no cero"), ("fr", "pas un zéro")):
            html = render({**ed, "revision": 1}, lang)
            row = re.search(r"<tr><td>Júcar.*?</tr>", html).group(0)
            self.assertIn(phrase, text(row))
            self.assertIn(">42<", row)

    def test_measured_zero_is_said_as_such(self):
        ed = build(**{"caudal-ecologico/evaluated.json": evaluated(days_below=0),
                      "caudal-ecologico/signals.json": caudal_signals(days_below=0)})
        self.assertEqual(rec(ed, "caudal-ecologico/cantabrico-1216")["magnitude"]["value"], 0)
        self.assertIn("Es un cero medido", text(render({**ed, "revision": 1}, "es")))

    def test_gauge_without_valid_reading(self):
        ev = evaluated()
        ev["units"][0].update(status="no_data", value=None, of=None, signal=None)
        ed = build(**{"caudal-ecologico/evaluated.json": ev, "caudal-ecologico/signals.json": caudal_signals(0)})
        gauge = rec(ed, "caudal-ecologico/cantabrico-1216")
        self.assertEqual(gauge["state"], "no_data")
        self.assertIsNone(gauge["magnitude"])
        self.assertIn("Sin lectura válida en este periodo", text(render({**ed, "revision": 1}, "es")))

    def test_signal_is_a_measurement_when_evaluated_is_missing(self):
        ed = build(**{"caudal-ecologico/evaluated.json": None})
        gauge = rec(ed, "caudal-ecologico/cantabrico-1216")
        self.assertEqual((gauge["state"], gauge["magnitude"]["value"]), ("measured", 7))
        self.assertEqual(rec(ed, "caudal-ecologico/coverage")["state"], "source_failed")

    def test_no_signal_and_no_evaluated_is_not_zero(self):
        ed = build(**{"caudal-ecologico/evaluated.json": None, "caudal-ecologico/signals.json": caudal_signals(0)})
        self.assertEqual(rec(ed, "caudal-ecologico/cantabrico-1216")["state"], "source_failed")


class Birds(unittest.TestCase):
    def test_out_of_season_is_not_a_zero(self):
        ed = build()                                         # 18 December: no season, nothing sent
        bird = rec(ed, "sub-nocte/2026-12-18")
        self.assertEqual(bird["state"], "out_of_season")
        self.assertIn("No es un cero", text(render({**ed, "revision": 1}, "es")))
        self.assertIn("Ce n’est ni un zéro", text(render({**ed, "revision": 1}, "fr")))

    def test_old_unrated_signals_out_of_season(self):
        doc = subnocte(status="no threshold")
        for sg in doc["signals"]:
            sg["status"] = "no threshold"
        ed = build(**{"sub-nocte/signals.json": doc})
        self.assertEqual(rec(ed, "sub-nocte/2026-12-18")["state"], "out_of_season")

    def test_in_season_forecast_and_unrated(self):
        now = datetime(2026, 10, 1, 9, 0, tzinfo=timezone.utc)
        files = {"caudal-ecologico/evaluated.json": evaluated(generated="2026-10-01T08:00Z"),
                 "caudal-ecologico/signals.json": caudal_signals(generated="2026-10-01T08:00Z")}
        ed = edition.build(fetch({**files, "sub-nocte/signals.json": subnocte("2026-10-01", "high", "2026-10-01T08:00Z")}), now)
        bird = rec(ed, "sub-nocte/2026-10-01")
        self.assertEqual(bird["state"], "forecast")
        self.assertEqual(bird["magnitude"]["cities"], [{"city": "Santander", "level": "high"},
                                                       {"city": "Madrid", "level": "low"}])
        html = text(render({**ed, "revision": 1}, "fr"))
        self.assertIn("Santander: forte", html.replace(" :", ":"))
        ed = edition.build(fetch({**files, "sub-nocte/signals.json": subnocte("2026-10-01", None, "2026-10-01T08:00Z")}), now)
        self.assertEqual(rec(ed, "sub-nocte/2026-10-01")["state"], "unrated")

    def test_a_later_night_is_never_tonight(self):
        now = datetime(2026, 10, 1, 9, 0, tzinfo=timezone.utc)
        doc = subnocte("2026-10-02", "very high", "2026-10-01T08:00Z")
        ed = edition.build(fetch({**sources(), "sub-nocte/signals.json": doc}), now)
        self.assertEqual(rec(ed, "sub-nocte/2026-10-01")["state"], "unrated")

    def test_sub_nocte_down(self):
        ed = build(**{"sub-nocte/signals.json": None})
        self.assertEqual(rec(ed, "sub-nocte/2026-12-18")["state"], "source_failed")

    def test_midnight_and_edition_date_are_local(self):
        late = datetime(2026, 10, 13, 23, 30, tzinfo=timezone.utc)      # 01:30 on the 14th in Madrid
        self.assertEqual(edition.edition_date(late), date(2026, 10, 14))
        self.assertEqual(edition.tonight(late), date(2026, 10, 13))    # the night still on
        morning = datetime(2026, 10, 14, 7, 0, tzinfo=timezone.utc)     # 09:00 in Madrid
        self.assertEqual(edition.tonight(morning), date(2026, 10, 14))
        # Clocks go back on 25 October 2026: 04:30 UTC is 05:30 local, still the night of the 24th.
        self.assertEqual(edition.tonight(datetime(2026, 10, 25, 4, 30, tzinfo=timezone.utc)), date(2026, 10, 24))


if __name__ == "__main__":
    unittest.main()
