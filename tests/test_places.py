"""Terra Aperta by places (design/07-lugares.md). Offline, on isolated copies in tests/fixtures/."""
from __future__ import annotations

import copy
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from terra import archive, edition, places, territory_web
from terra.edition_web import render as render_edition
from terra.web import nav

FIX = Path(__file__).with_name("fixtures")
DOCS = Path(__file__).resolve().parent.parent / "docs"
BASE = "https://asensio94.github.io"
NOW = datetime(2026, 12, 19, 8, 15, tzinfo=timezone.utc)


def load(name: str) -> dict:
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def fr_files(**over) -> dict:
    return {f"{BASE}/acuiferos-francia/evaluated.json": over.get("evaluated", load("acuiferos-evaluated.json")),
            f"{BASE}/acuiferos-francia/signals.json": over.get("signals", load("acuiferos-signals.json"))}


def fetch(files: dict):
    def get(url: str):
        doc = files.get(url)
        return (200, json.dumps(doc, ensure_ascii=False)) if doc is not None else (404, "")
    return get


def text(html: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))


def visible(html: str) -> str:
    """What a reader sees without scripts: drop every element written `hidden`, and the data blocks."""
    html = re.sub(r'<script type="application/json".*?</script>', "", html, flags=re.S)
    for _ in range(5):
        html = re.sub(r"<(\w+)([^>]*)\shidden([^>]*)>.*?</\1>", "", html, flags=re.S)
    return text(html)


def full_edition() -> dict:
    """The published revision 1 of 18 December, plus the French evidence read from the copies."""
    ed = load("edicion-2026-12-18-r1.json")
    fr = edition.groundwater_fr(fetch(fr_files()), datetime(2026, 12, 18, 19, 20, tzinfo=timezone.utc))
    return {**ed, "evidence": ed["evidence"] + fr}


class Catalogue(unittest.TestCase):
    def test_five_public_identifiers(self):
        self.assertEqual([p.id for p in places.PLACES],
                         ["es-pas", "es-luena", "es-pisuena", "fr-saint-germain", "fr-hg103"])
        self.assertEqual(places.STORAGE_KEY, "terra-aperta.places.v1")

    def test_search_ignores_case_accents_hyphens_and_spaces(self):
        for q in ("vejoris", "Vejorís", "VEJORIS", "santiurde de toranzo"):
            self.assertEqual([p.id for p in places.search(q)], ["es-pas"], q)
        for q in ("saint germain", "SAINT-GERMAIN", "  Saint   Germain  ", "saint‑germain‑en‑laye"):
            self.assertEqual([p.id for p in places.search(q)], ["fr-saint-germain"], q)
        self.assertEqual([p.id for p in places.search("nappe du champigny")], ["fr-hg103"])
        self.assertEqual([p.id for p in places.search("francia")], ["fr-saint-germain", "fr-hg103"])
        self.assertEqual(len(places.search("")), 5)

    def test_no_result_is_outside_the_pilot_never_the_nearest(self):
        for q in ("santander", "madrid", "Versailles", "torrelavega"):
            self.assertEqual(places.search(q), [], q)

    def test_only_the_pas_and_champigny_carry_evidence(self):
        carried = {p.id: p.evidence for p in places.PLACES if p.evidence}
        self.assertEqual(carried, {"es-pas": ("caudal-ecologico/cantabrico-1216",),
                                   "fr-hg103": ("acuiferos-francia/HG103",)})


class FrenchGroundwater(unittest.TestCase):
    def rec(self, recs, key):
        return next(r for r in recs if r["key"] == key)

    def test_champigny_counts_over_the_classified_points(self):
        recs = edition.groundwater_fr(fetch(fr_files()), NOW)
        hg = self.rec(recs, "acuiferos-francia/HG103")
        self.assertEqual(hg["state"], "measured")
        m = hg["magnitude"]
        self.assertEqual((m["points"], m["classified"], m["unclassified"]), (22, 15, 7))
        self.assertEqual(m["points"], m["classified"] + m["unclassified"])
        self.assertEqual((m["low"], m["very_low"], m["value"], m["of"]), (2, 2, 4, 15))
        self.assertEqual(hg["time"]["month"], "2026-11")
        self.assertEqual(len(hg["provenance"]["files"]), 2)

    def test_points_near_saint_germain_keep_their_own_body(self):
        recs = edition.groundwater_fr(fetch(fr_files()), NOW)
        for key, body in (("acuiferos-francia/BSS000MWFU", "HG102"), ("acuiferos-francia/BSS000MVYP", "HG218")):
            r = self.rec(recs, key)
            self.assertEqual((r["state"], r["territory"]["code"], r["quality"]["reason"]), ("no_data", body, "short_record"))
            self.assertIsNone(r["magnitude"])

    def test_a_file_that_does_not_add_up_is_a_failed_source(self):
        ev = load("acuiferos-evaluated.json")
        next(t for t in ev["territories"] if t["code"] == "HG103")["units"] = 15     # the 7 silently dropped
        hg = self.rec(edition.groundwater_fr(fetch(fr_files(evaluated=ev)), NOW), "acuiferos-francia/HG103")
        self.assertEqual((hg["state"], hg["quality"]["failure"], hg["magnitude"]), ("source_failed", "inconsistent", None))

    def test_a_signal_without_its_classified_point_is_a_failed_source(self):
        sig = load("acuiferos-signals.json")
        sig["signals"] = [s for s in sig["signals"] if s["id"] != "BSS000PPPB"]
        hg = self.rec(edition.groundwater_fr(fetch(fr_files(signals=sig)), NOW), "acuiferos-francia/HG103")
        self.assertEqual(hg["state"], "source_failed")

    def test_a_month_not_over_or_a_stale_file_is_refused(self):
        early = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
        ev = copy.deepcopy(load("acuiferos-evaluated.json"))
        ev["generated"] = "2026-11-30T10:00Z"
        sig = copy.deepcopy(load("acuiferos-signals.json"))
        sig["generated"] = "2026-11-30T10:00Z"
        hg = self.rec(edition.groundwater_fr(fetch(fr_files(evaluated=ev, signals=sig)), early), "acuiferos-francia/HG103")
        self.assertEqual((hg["state"], hg["quality"]["failure"]), ("source_failed", "period"))
        late = datetime(2027, 1, 10, tzinfo=timezone.utc)
        hg = self.rec(edition.groundwater_fr(fetch(fr_files()), late), "acuiferos-francia/HG103")
        self.assertTrue(hg["quality"]["failure"].startswith("stale"))

    def test_unreadable_source_is_failed_not_zero(self):
        for r in edition.groundwater_fr(fetch({}), NOW):
            self.assertEqual(r["state"], "source_failed")
            self.assertIsNone(r["magnitude"])

    def test_the_edition_carries_them_and_its_page_says_4_of_15(self):
        ed = full_edition()
        ed["revision"] = 1
        archive.validate(ed)
        es, fr = text(render_edition(ed, "es")), text(render_edition(ed, "fr"))
        self.assertIn("4 de 15 piezómetros clasificados", es)
        self.assertIn("4 piézomètres classés sur 15", fr)
        self.assertNotIn("4 de 22", es)


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ed = full_edition()
        cls.r1 = load("edicion-2026-12-18-r1.json")

    def page(self, pid: str, lang: str = "es", ed: dict | None = None) -> str:
        return territory_web.render_place(places.BY_ID[pid], self.ed if ed is None else ed, lang)

    def test_pas_today_from_revision_1(self):
        es, fr = text(self.page("es-pas", ed=self.r1)), text(self.page("es-pas", "fr", ed=self.r1))
        self.assertIn("Emitida a las 19:20 UTC", es)            # the archive's emission, not the sketch's 16:05
        self.assertIn("Émise à 19:20 UTC", fr)
        self.assertIn("6,65 m³/s", es)
        self.assertIn("2,65 m³/s", es)
        self.assertIn("7 de 30 días", es)
        self.assertIn("562 de esos 619 km²", es)
        self.assertIn("no es el caudal de Vejorís", es)
        self.assertIn("no se dibuja curva", es)                  # no series in the edition: no curve, no trend
        self.assertNotIn("8 de 30", es)
        self.assertIn("https://asensio94.github.io/terra-aperta/ediciones/2026-12-18/r1/", es)

    def test_no_neighbour_lends_its_figure(self):
        for pid in ("es-pisuena", "es-luena", "fr-saint-germain"):
            for lang in ("es", "fr"):
                t = text(self.page(pid, lang))
                self.assertNotIn("m³/s", t, (pid, lang))
                self.assertNotIn("6,65", t, (pid, lang))
                self.assertNotIn("4 de 15", t, (pid, lang))
                self.assertNotIn("sur 15", t, (pid, lang))

    def test_saint_germain_shows_its_surroundings_as_such(self):
        es = text(self.page("fr-saint-germain"))
        self.assertIn("Sin dato", es)
        self.assertIn("Alrededores · noviembre de 2026", es)
        self.assertIn("Bois-d’Arcy BSS000MWFU HG102 Serie insuficiente", es)
        self.assertIn("Beynes BSS000MVYP HG218 Serie insuficiente", es)
        fr = text(self.page("fr-saint-germain", "fr"))
        self.assertIn("Bois-d’Arcy BSS000MWFU HG102 Série insuffisante", fr)
        self.assertIn("Aucune édition à citer", fr)

    def test_champigny_in_both_languages(self):
        es, fr = text(self.page("fr-hg103")), text(self.page("fr-hg103", "fr"))
        self.assertIn("4 de 15 piezómetros clasificados, bajos o muy bajos en noviembre de 2026", es)
        self.assertIn("Piezómetros de la masa 22 Clasificados 15 Sin clasificación 7 Bajos 2 Muy bajos 2", es)
        self.assertIn("no cuentan como normales", es)
        self.assertIn("4 piézomètres classés sur 15, bas ou très bas en novembre 2026", fr)
        self.assertNotIn("4 de 22", es)
        self.assertNotIn("Clase del último mes", fr)             # the producer's rule is Spanish: Spanish page only

    def test_an_edition_without_the_evidence_says_so(self):
        t = text(self.page("fr-hg103", ed=self.r1))
        self.assertIn("Sin edición citable", t)
        self.assertNotIn("piezómetros clasificados,", t)
        self.assertIn("Sin edición citable", text(territory_web.render_place(places.BY_ID["fr-hg103"], None, "es")))

    def test_citation_only_where_there_is_a_measured_record(self):
        pas = self.page("es-pas")
        cite = re.search(r'<p class="citetext" id="cite">(.*?)</p>', pas).group(1)
        self.assertIn("Valle del Pas · Carandía (cantabrico-1216)", cite)
        self.assertIn("Periodo: del 18 de noviembre de 2026 al 17 de diciembre de 2026", cite)
        self.assertNotRegex(cite, r"-?\d+\.\d{3,}")              # no coordinates
        luena = self.page("es-luena")
        self.assertIn("Sin edición citable", text(luena))
        self.assertNotIn("data-copy", luena)

    def test_without_scripts_nothing_inert_is_shown(self):
        for pid in ("es-pas", "fr-hg103"):
            html = self.page(pid)
            for b in re.findall(r"<button[^>]*>", html):
                self.assertIn("hidden", html[:html.index(b)].rsplit("<div", 1)[-1] + b, b)
            self.assertNotIn("Copiar cita", visible(html))
            self.assertNotIn("Guardar lugar", visible(html))
            self.assertIn("Terra Aperta · Valle del Pas" if pid == "es-pas" else "HG103", visible(html))
        for html in (territory_web.render_places(self.ed, "es"), territory_web.render_here(self.ed, "es")):
            v = visible(html)
            self.assertNotIn("Buscar un lugar", v)
            for p in places.PLACES:
                self.assertIn(p.name["es"], v)

    def test_cuaderno_without_parameters_in_a_new_tab(self):
        for html in (self.page("es-pas"), self.page("es-luena", "fr")):
            for a in re.findall(r'<a [^>]*cuaderno-campo[^>]*>', html):
                self.assertIn('href="https://asensio94.github.io/cuaderno-campo/"', a)
                self.assertIn('target="_blank"', a)
                self.assertIn("noreferrer", a)

    def test_no_coordinates_anywhere(self):
        pages = [self.page(p.id, lang) for p in places.PLACES for lang in ("es", "fr")]
        pages += [territory_web.render_atlas(self.ed, "es"), territory_web.render_places(self.ed, "fr")]
        for html in pages:
            self.assertNotRegex(html, r"\b(-?3\.9\d{3,}|43\.3\d{3,}|48\.\d{4,}|[12]\.\d{4,})\b")

    def test_atlas_order_and_french_label(self):
        es = territory_web.render_atlas(self.ed, "es")
        self.assertEqual(re.findall(r'data-tab="(\w+)"', es), ["pas", "pisuena", "luena"])
        self.assertIn("Cartografía pendiente", text(es))
        pis = re.search(r'id="rio-pisuena".*?</section>', es, re.S).group(0)
        self.assertNotIn("m³/s", pis)
        fr = territory_web.render_atlas(self.ed, "fr")
        self.assertIn(">Atlas du Pas<", fr)
        self.assertNotIn("zoom", fr.lower())                     # no inert zoom controls without a map
        self.assertNotIn("Réseau secondaire", fr)

    def test_language_switch_keeps_the_place(self):
        es = self.page("fr-saint-germain")
        self.assertIn('href="../../fr/lieux/fr-saint-germain/" hreflang="fr"', es)
        fr = self.page("fr-saint-germain", "fr")
        self.assertIn('href="../../../lugares/fr-saint-germain/" hreflang="es"', fr)

    def test_general_edition_keeps_a_visible_way_to_my_places(self):
        self.assertIn('href="lugares/">Mis lugares<', nav("es", "home"))
        self.assertIn('href="lieux/">Mes lieux<', nav("fr", "home"))


class Writing(unittest.TestCase):
    def test_writes_every_page_and_leaves_published_revisions_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            docs = Path(tmp)
            shutil.copytree(DOCS / "ediciones", docs / "ediciones")
            before = {p: p.read_bytes() for p in (docs / "ediciones").rglob("*") if p.is_file()}
            out = territory_web.write(docs)
            self.assertEqual(len(out), 2 * (3 + len(places.PLACES)))
            after = {p: p.read_bytes() for p in (docs / "ediciones").rglob("*") if p.is_file()}
            self.assertEqual(before, after)

    def test_published_revision_1_still_rebuilds_byte_for_byte(self):
        folder = DOCS / "ediciones" / "2026-12-18" / "r1"
        ed = json.loads((folder / "edicion.json").read_text(encoding="utf-8"))
        for lang, f in (("es", folder / "index.html"), ("fr", folder / "fr" / "index.html")):
            self.assertEqual(render_edition(ed, lang).encode(), f.read_bytes().replace(b"\r\n", b"\n"))


@unittest.skipUnless(shutil.which("node"), "node not installed")
class Script(unittest.TestCase):
    def test_state_rules_of_lugares_js(self):
        out = subprocess.run(["node", str(Path(__file__).with_name("places_state.test.js"))],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_service_worker_says_which_copy_it_served(self):
        out = subprocess.run(["node", str(Path(__file__).with_name("sw.test.js"))],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def test_notice_names_the_cause_with_either_markup(self):
        out = subprocess.run(["node", str(Path(__file__).with_name("app_notice.test.js"))],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)


class GeneralPages(unittest.TestCase):
    """revision-terra-aperta-aee917e.md, change 2: the home and method pages in docs/ kept the earlier notice
    markup although terra/web.py printed the new one. They must match what the code writes."""

    def test_committed_pages_carry_the_current_notice(self):
        import re
        from terra.web import T, render, render_method
        state = json.loads((DOCS / "estado.json").read_text(encoding="utf-8"))
        notice = re.compile(r'<p id="offline"[^>]*>')
        for lang, f, html in (("es", DOCS / "index.html", render(state, "es")),
                              ("fr", DOCS / "fr" / "index.html", render(state, "fr")),
                              ("es", DOCS / T["es"]["method_page"], render_method(state, "es")),
                              ("fr", DOCS / "fr" / T["fr"]["method_page"], render_method(state, "fr"))):
            committed = notice.search(f.read_text(encoding="utf-8")).group(0)
            self.assertEqual(committed, notice.search(html).group(0), f)
            self.assertIn("data-error=", committed)
            self.assertIn("data-saved=", committed)


if __name__ == "__main__":
    unittest.main()
