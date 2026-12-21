"""Platform pages and catalogue, the public build's exclusions, and the Viriditas Python engine on the shared cases."""
import csv
import json
import re
import unittest
from pathlib import Path
from unittest import mock

from terra import territory_web as tw
from terra.platform import catalog, pages, protocols
from terra.platform.sync_contract import check
from terra.viriditas import engine

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


class Shell(unittest.TestCase):
    def test_five_destinations_and_secondary(self):
        html = (DOCS / "lugares" / "es-pas" / "index.html").read_text(encoding="utf-8")
        nav = re.search(r'<nav class="main".*?</nav>', html, re.S).group(0)
        # the five destinations of Atlas.html (ENCARGO-TERRA-APERTA §1), recovered on 21-dic-2026 from «Salidas … Mapa»
        self.assertEqual(re.findall(r">([^<]+)</a>", nav), ["Hoy", "Explorar", "Observar", "Participar", "Mi mundo"])
        sub = re.search(r'<nav class="sub".*?</nav>', html, re.S).group(0)
        for word in ("Ediciones", "Directorio", "Método", "Fuentes", "Estado del servicio", "Atlas del Pas", "Estoy aquí", "Français"):
            self.assertIn(f">{word}", sub)
        self.assertIn('href="../../?general"', sub)
        fr = (DOCS / "fr" / "explorer" / "index.html").read_text(encoding="utf-8")
        self.assertIn(">Mon monde<", fr)
        self.assertIn('lang="fr"', fr)

    def test_install_identity_kept(self):
        m = json.loads((DOCS / "app.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual((m["start_url"], m["scope"], "id" in m), ("./", "./", False))


class Catalogue(unittest.TestCase):
    def test_every_piece_has_provenance(self):
        for g in catalog.GUIDES:
            for k in ("source", "scope", "author", "reviewed", "rights", "status"):
                self.assertTrue(g[k], (g["id"], k))
            if g["status"] == "verified":
                self.assertTrue(catalog.SOURCES[g["source"]]["verified"], g["id"])

    def test_no_edition_figures_in_content(self):
        blob = json.dumps(catalog.public_catalog(), ensure_ascii=False)
        for figure in ("9.5966", "9,5966", "2.65", "6 de 30", "6 sur 30"):
            self.assertNotIn(figure, blob)

    def test_unknown_routes_never_promise_navigation(self):
        for r in catalog.ROUTES:
            if r["access"] == "unknown":
                self.assertIsNone(r["trace_source"])
                self.assertIsNone(r["reviewed"])

    def test_saint_germain_not_open_for_real_viriditas(self):
        q = next(q for q in catalog.QUESTIONS if q["protocol"] == "viriditas")
        self.assertNotIn("fr-saint-germain", q["places"])

    def test_new_protocol_needs_no_navigation_change(self):
        new = {**protocols.PROTOCOLS[1], "id": "moth-light", "name": {"es": "Polillas en luz", "fr": "Papillons de nuit"}}
        with mock.patch.object(pages, "PROTOCOLS", [*protocols.PROTOCOLS, new]):
            html = pages.render_observe("es", None)
        self.assertIn('data-protocol="moth-light"', html)
        self.assertIn("Polillas en luz", html)


class Analysis(unittest.TestCase):
    def test_category_sums_and_reference_figures(self):
        data = pages.analysis_data(DOCS)
        rev = next(r for r in data["revisions"] if (r["date"], r["revision"]) == ("2026-12-19", 2))
        c = rev["coverage"]["by_basin"]["cantabrico"]
        self.assertEqual((c["evaluated"], c["no_data"], c["excluded"], c["with_signal"]), (30, 3, 75, 11))
        self.assertEqual(c["evaluated"] + c["no_data"] + c["excluded"], 108)
        hg = rev["hg103"]
        self.assertEqual((hg["points"], hg["classified"], hg["unclassified"], hg["low"], hg["very_low"]), (22, 15, 7, 2, 2))
        self.assertEqual(hg["classified"] + hg["unclassified"], hg["points"])

    def test_every_revision_is_a_knowledge_date_with_checksum(self):
        for r in pages.analysis_data(DOCS)["revisions"]:
            self.assertTrue((DOCS / r["file"]).exists())
            self.assertRegex(r["sha256"], r"^[0-9a-f]{64}$")


class Contract(unittest.TestCase):
    def test_allow_list(self):
        plan = {"place": "es-pas", "date": "2027-04-10", "route": "pas-fixed-point", "stops": ["winter-water"],
                "protocol": "birds-timed", "protocol_version": "1.0", "catalog_version": "2026-12-19.1", "state": "planned", "next_of": None}
        self.assertEqual(check("plan", plan), [])
        # Review I7: no impossible dates, no unknown vocabulary, no free text in structured fields.
        for bad in ({"date": "2027-02-30"}, {"protocol": "p"}, {"route": "cualquier texto"}, {"stops": ["x y"]},
                    {"protocol_version": "uno"}, {"catalog_version": "c"}, {"next_of": "texto libre con espacios"}):
            self.assertTrue(check("plan", {**plan, **bad}), bad)
        self.assertIn("field 'lat' not allowed", check("plan", {**plan, "lat": 1}))
        self.assertIn("field 'title' not allowed", check("plan", {**plan, "title": "texto libre"}), "R2: no free-text title travels")
        self.assertTrue(check("note", {"text": "x"}))
        self.assertTrue(check("plan", {**plan, "state": "lost"}))


class PublicBuild(unittest.TestCase):
    """Test G: the public build excludes synthetic data, restricted routes, private identifiers and the gateway."""

    def test_exclusions(self):
        self.assertFalse((DOCS / "lab-config.json").exists())
        self.assertFalse((DOCS / "laboratorio.js").exists())
        bad = re.compile(r"FICTICIO|ensayo-ana|ensayo-bruno|participante-1|revisor-1|coordinador-1|/sync/v1|/gateway/v1|"
                         r"127\.0\.0\.1|localhost:87|__lab")
        for f in DOCS.rglob("*"):
            if f.suffix in (".html", ".js", ".json", ".css", ".webmanifest"):
                hit = bad.search(f.read_text(encoding="utf-8", errors="replace"))
                self.assertIsNone(hit, f"{f.relative_to(DOCS)}: {hit and hit.group(0)}")

    def test_no_remote_fonts_or_trackers_and_no_geolocation_at_start(self):
        # Pre-existing, not introduced here: the general edition pages generated by terra/web.py load Google Fonts.
        # Reported in INFORME-TERRA-APERTA.md (proposal: self-hosted fonts); no new page may add it.
        legacy = {"index.html", "fr/index.html", "metodo.html", "fr/methode.html", "ediciones/index.html", "ediciones/fr/index.html"}
        remote = []
        for f in list(DOCS.rglob("*.html")) + list(DOCS.glob("*.js")):
            t = f.read_text(encoding="utf-8", errors="replace")
            self.assertNotRegex(t, r"googletagmanager|google-analytics|@font-face\s*{[^}]*url\(https?:")
            # No page asks for a font outside the site (the address may still be quoted in a CSS comment).
            self.assertNotRegex(t, r"<link[^>]+fonts\.(googleapis|gstatic)|@import[^;]*fonts\.googleapis", rel_name := f.name)
            rel = f.relative_to(DOCS).as_posix()
            if "fonts.googleapis" in t and rel not in legacy and not re.match(r"ediciones/\d{4}-\d{2}-\d{2}/r\d+/(fr/)?index\.html$", rel):
                remote.append(rel)
        self.assertEqual(remote, [])
        for js in ("plataforma.js", "lugares.js", "app.js"):
            self.assertNotIn("geolocation", (DOCS / js).read_text(encoding="utf-8"))


class Viriditas(unittest.TestCase):
    CASES = ROOT / "terra" / "viriditas" / "casos"

    def test_shared_cases(self):
        got = engine.intervals_from_csv(self.CASES / "FICTICIO_visitas.csv", self.CASES / "FICTICIO_turnos.csv")
        with (self.CASES / "FICTICIO_esperado_intervalos.csv").open(encoding="utf-8") as fh:
            expected = list(csv.DictReader(fh))
        for e in expected:
            row = {k: str(v) for k, v in got[e["serie_id"]].items()}
            self.assertEqual({k: row[k] for k in e if k != "serie_id"}, {k: v for k, v in e.items() if k != "serie_id"})

    def test_ndvi_stand_by_hand(self):
        # pixels: (0.8-0.1)/0.9 = 0.7778, (0.5-0.1)/0.6 = 0.6667, cloud (SCL 9) excluded, (0.3-0.2)/0.5 = 0.2
        r = engine.ndvi_stand({"stand": "R-PAS-1", "level": "L2A", "red": [[0.1, 0.1], [0.4, 0.2]],
                               "nir": [[0.8, 0.5], [0.9, 0.3]], "scl": [[4, 4], [9, 5]]})
        self.assertEqual(r, {"stand": "R-PAS-1", "clear_fraction": 0.75, "ndvi_median": 0.6667})
        with self.assertRaises(ValueError):
            engine.ndvi_stand({"stand": "R", "level": "L2A", "series": "F-PAS-B01", "red": [], "nir": [], "scl": []})
        with self.assertRaises(ValueError):
            engine.ndvi_stand({"stand": "R", "level": "L1C", "red": [], "nir": [], "scl": []})

    def test_degree_days_refuse_leakage_and_need_parameters(self):
        days = [{"date": "2027-03-01", "tmean": 6.0}, {"date": "2027-03-02", "tmean": 2.0}, {"date": "2027-03-03", "tmean": 9.5}]
        self.assertEqual(engine.degree_days(days, base_c=5.0, start="2027-03-01", emitted="2027-03-04T10:00")["sum"], 5.5)
        with self.assertRaises(ValueError):
            engine.degree_days(days, base_c=5.0, start="2027-03-01", emitted="2027-03-03T10:00")
        with self.assertRaises(TypeError):
            engine.degree_days(days, start="2027-03-01", emitted="2027-03-04")   # no invented base


if __name__ == "__main__":
    unittest.main()


class TodayLead(unittest.TestCase):
    """Review C3 and I13: a period evaluated with zero signals still builds the page; questions name their period."""

    def setUp(self):
        import copy
        import json as _json
        from terra.places import PLACES
        self.copy, self.places = copy, {p.id: p for p in PLACES}
        rev = sorted((DOCS / "ediciones").glob("*/r*/edicion.json"))[-1]
        self.ed = _json.loads(rev.read_text(encoding="utf-8"))

    def rec(self, ed, key):
        return next(x for x in ed["evidence"] if x["key"] == key)

    def test_zero_signals_builds_the_whole_page_in_both_languages(self):
        from terra import territory_web as tw
        z = self.copy.deepcopy(self.ed)
        r = self.rec(z, "caudal-ecologico/cantabrico-1216")
        r["state"], r["magnitude"] = "measured", {"value": 0, "of": 30, "unit": "días"}
        r.pop("series", None)
        for lang in ("es", "fr"):
            html = tw.render_place(self.places["es-pas"], z, lang)
            q = re.search(r'<h1 class="q[^"]*">([^<]*)', html).group(1)
            self.assertIn("2026", q, q)
        self.assertIn("0 de 30", tw.render_place(self.places["es-pas"], z, "es"))

    def test_measured_without_any_usable_figure_falls_back_to_landscape(self):
        from terra.platform.today import lead
        from terra.territory_web import evidence_for
        z = self.copy.deepcopy(self.ed)
        r = self.rec(z, "caudal-ecologico/cantabrico-1216")
        r["state"], r["magnitude"], r["time"] = "measured", {"unit": "días"}, {"timezone": "Europe/Madrid"}
        self.assertEqual(lead(self.places["es-pas"], z, "es", DOCS, evidence_for)["kind"], "landscape")

    def test_questions_name_the_observed_period(self):
        from terra.platform.today import lead
        from terra.territory_web import evidence_for
        pas = lead(self.places["es-pas"], self.ed, "es", DOCS, evidence_for)["question"]
        last = self.rec(self.ed, "caudal-ecologico/cantabrico-1216")["magnitude"]["last"]["date"]
        self.assertNotIn("hoy", pas)
        self.assertIn(str(int(last[8:])) + " de ", pas)
        hg = lead(self.places["fr-hg103"], self.ed, "es", DOCS, evidence_for)["question"]
        month = self.rec(self.ed, "acuiferos-francia/HG103")["time"]["month"]
        self.assertNotIn("este mes", hg)
        self.assertIn(month[:4], hg)
