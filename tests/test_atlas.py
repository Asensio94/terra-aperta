"""Explorar's atlas and natural calendar as generated: geometry only where accredited, figures only from the editions,
an equivalent list, dates a person reads, and the same content in French."""
import json
import re
import unittest
from pathlib import Path

from terra import worker
from terra.places import PLACES
from terra.platform import atlas, catalog, pages

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def explore(lang: str) -> str:
    return pages.render_explore(lang, DOCS, pages._latest_edition(DOCS))


class Dates(unittest.TestCase):
    def test_windows_read_as_dates_not_codes(self):
        self.assertEqual(atlas.window_text({"from": "03-15", "to": "05-31"}, "es"), "15 de marzo – 31 de mayo")
        self.assertEqual(atlas.window_text({"from": "03-01", "to": "06-30"}, "fr"), "1er mars – 30 juin")
        self.assertEqual(atlas.window_text({"from": "01-01", "to": "12-31"}, "fr"), "Toute l’année")
        for lang in ("es", "fr"):
            cal = atlas.calendar_html(lang, "../", pages.src_link)
            self.assertNotRegex(re.sub(r'data-(from|to)="[^"]*"', "", cal), r">\s*\d\d-\d\d\b", "no raw month-day codes on the page")

    def test_ribbon_spans_the_window_and_wraps_over_new_year(self):
        winter = next(c for c in catalog.CARDS if c["id"] == "winter-water")
        rects = re.findall(r'<rect class="win[^"]*" x="(\d+)" y="3" width="(\d+)"', atlas._ribbon(winter))
        self.assertEqual(rects, [("304", "61"), ("0", "74")])          # 1 Nov → 31 Dec, 1 Jan → 15 Mar
        beech = next(c for c in catalog.CARDS if c["id"] == "beech-budburst")
        self.assertEqual(re.findall(r'x="(\d+)" y="3" width="(\d+)"', atlas._ribbon(beech)), [("73", "78")])


class Map(unittest.TestCase):
    def test_only_accredited_geometry_is_drawn_and_the_rest_is_said(self):
        html = explore("es")
        drawn = set(re.findall(r'<a href="#ent-[a-z0-9-]+" data-entity="([a-z0-9-]+)"', html))
        self.assertEqual(drawn, {"es-luena", "fr-saint-germain", "fr-hg103"})
        self.assertIn("Valle del Pas y Río Pisueña: sin geometría acreditada. No se dibujan; están en la lista.", html)
        for pid in ("es-pas", "es-pisuena"):
            self.assertIn(f'data-entity-row="{pid}"', html)

    def test_projection_keeps_shapes_inside_the_frame_and_gives_a_real_scale(self):
        feat = atlas.load_drawing(DOCS, "luena")
        p, kmpx = atlas.project([feat])
        x0, y0, x1, y1 = feat["bbox"]
        for lon, lat in ((x0, y0), (x1, y1)):
            x, y = p(lon, lat)
            self.assertTrue(0 <= x <= atlas.W and 0 <= y <= atlas.H)
        # Luena's bbox is 0.1456° of latitude ≈ 16.2 km: the same distance measured on the drawing.
        height_units = p(x0, y0)[1] - p(x0, y1)[1]
        self.assertAlmostEqual(height_units * kmpx, (y1 - y0) * 111.32, places=6)
        cx, cy = atlas.centroid(feat, p)
        self.assertTrue(p(x0, y1)[1] < cy < p(x0, y0)[1] and p(x0, y0)[0] < cx < p(x1, y0)[0])

    def test_every_layer_says_legend_and_source_and_drawn_layers_say_a_date(self):
        html = explore("es")
        for lay in catalog.LAYERS:
            self.assertIn(f'data-layer-toggle="{lay["id"]}"', html)
            self.assertIn(lay["legend"]["es"], html)
        self.assertIn("Fecha: 26 de noviembre de 2026", html)
        self.assertIn("Fecha: la de la edición elegida", html)
        self.assertRegex(html, r'data-layer-toggle="habitat" disabled')       # without a verified layer, nothing to switch on
        self.assertRegex(html, r'data-scale>.*?<text[^>]*>\d+ km</text>')

    def test_equivalent_list_carries_what_the_map_says(self):
        html = explore("es")
        rows = re.findall(r'<tr id="ent-([a-z0-9-]+)"', html)
        self.assertEqual(sorted(rows), sorted(p.id for p in PLACES))
        self.assertEqual(html.count('data-label="Agua"'), len(PLACES))
        self.assertNotRegex(html, r"<td>(territory|water)</td>", "layer identifiers are not shown raw")


class Time(unittest.TestCase):
    def test_figures_come_from_each_revision_and_from_nowhere_else(self):
        revs = atlas.timeline(DOCS, "es")
        # The daily robot adds an edition every day: the test pins the edition it checks, not «the latest».
        self.assertEqual([(r["date"], r["revision"]) for r in revs if r["date"] == "2026-12-19"], [("2026-12-19", 1), ("2026-12-19", 2)])
        last = next(r for r in revs if (r["date"], r["revision"]) == ("2026-12-19", 2))
        ed = json.loads((DOCS / "ediciones" / "2026-12-19" / "r2" / "edicion.json").read_text(encoding="utf-8"))
        pas = next(e for e in ed["evidence"] if e["key"] == "caudal-ecologico/cantabrico-1216")
        self.assertEqual(last["water"]["es-pas"]["period"], [pas["time"]["period_start"], pas["time"]["period_end"]])
        self.assertIn("9,60 m³/s", last["water"]["es-pas"]["text"])
        self.assertIn("2,65", last["water"]["es-pas"]["text"])
        self.assertIn("18 de diciembre de 2026", last["water"]["es-pas"]["text"])
        self.assertEqual(last["water"]["fr-hg103"]["text"], "2 bajos y 2 muy bajos de 15 piezómetros clasificados (22 puntos), noviembre de 2026")
        self.assertEqual(set(last["water"]), {"es-pas", "fr-hg103"}, "Luena and Saint-Germain inherit nothing")
        self.assertNotIn("9,60", json.dumps(catalog.public_catalog(), ensure_ascii=False))

    def test_an_observed_day_has_its_own_figure_from_the_latest_revision_that_covers_it(self):
        """Seen with the edition of 21-12: asking for the 18th showed the flood of the 20th (103,39 m³/s)."""
        revs = atlas.timeline(DOCS, "es")
        covering = [r["water"]["es-pas"] for r in revs if r["water"].get("es-pas", {}).get("period")
                    and r["water"]["es-pas"]["period"][0] <= "2026-12-18" <= r["water"]["es-pas"]["period"][1]]
        self.assertIn("18 de diciembre de 2026: 9,60 m³/s", covering[-1]["days"]["2026-12-18"])
        self.assertTrue(all("2026-12-18" not in w.get("days", {}) for w in covering[:-1]), "one text per day")
        for r in revs:
            for d in r["water"].get("es-pas", {}).get("days", {}):
                self.assertTrue(r["water"]["es-pas"]["period"][0] <= d <= r["water"]["es-pas"]["period"][1])

    def test_state_without_a_figure_is_said_not_invented(self):
        rec = {"state": "no_data", "magnitude": None, "time": {}}
        self.assertEqual(atlas._water(rec, "es-pas", "es")["text"], "Sin datos en esta edición")
        rec = {"state": "measured", "magnitude": {"unit": "días"}, "time": {}}
        self.assertEqual(atlas._water(rec, "es-pas", "fr")["text"], "Pas de mesure propre dans l’édition")
        self.assertIsNone(atlas._water(None, "es-pas", "es"))

    def test_both_readings_of_time_are_offered_and_named(self):
        for lang, a, b in (("es", "Publicado hasta entonces", "Observado en ese periodo"), ("fr", "Publié jusqu’alors", "Observé sur cette période")):
            html = explore(lang)
            self.assertIn(a, html)
            self.assertIn(b, html)
            self.assertRegex(html, r'<input type="radio" name="tmode" value="published" checked>')


class French(unittest.TestCase):
    SPANISH = ("Capas", "Lista equivalente", "Calendario natural", "Sin geometría", "Selección", "Fuente:", "Fecha:",
               "Mis visitas", "Todo el año", "Qué mirar", "Regla", "visitas", "Edición", "Hoy<", "bajos", "Por confirmar")

    def test_the_french_atlas_is_written_in_french(self):
        html = explore("fr")
        body = html[html.index('<main'):html.index('</main>')]
        for word in self.SPANISH:
            self.assertNotIn(word, body, word)
        self.assertIn("2 bas et 2 très bas sur 15 piézomètres classés (22 points), novembre 2026", body)
        self.assertIn("Sans géométrie accréditée", body)
        self.assertIn("19 décembre 2026, révision 2", body)

    def test_same_structure_in_both_languages(self):
        es, fr = explore("es"), explore("fr")
        for marker in ("data-map=", "data-layer-toggle=", "data-entity-row=", "data-cal-row=", "data-card=", "data-time"):
            self.assertEqual(es.count(marker), fr.count(marker), marker)


class Shell(unittest.TestCase):
    def test_atlas_module_only_where_the_atlas_is_and_inside_the_installed_shell(self):
        self.assertIn('src="../atlas.js"', (DOCS / "explorar" / "index.html").read_text(encoding="utf-8"))
        self.assertIn('src="../../atlas.js"', (DOCS / "fr" / "explorer" / "index.html").read_text(encoding="utf-8"))
        self.assertNotIn('src="../atlas.js"', (DOCS / "observar" / "index.html").read_text(encoding="utf-8"))
        sw = (DOCS / "sw.js").read_text(encoding="utf-8")
        self.assertIn("atlas.js", worker.installed(sw))
        js = (DOCS / "atlas.js").read_text(encoding="utf-8")
        self.assertNotRegex(js, r"geolocation|https?://(?!www\.w3\.org)", "no location and no remote resource")

    def test_own_illustrations_are_local_svg_without_third_party_resources(self):
        from terra.platform import illustrations
        for cid, svg in illustrations.CARD_ART.items():
            self.assertIn(cid, {c["id"] for c in catalog.CARDS})
            self.assertTrue(svg.startswith("<svg") and svg.endswith("</svg>"))
            self.assertNotRegex(svg, r"href=|url\(|<image|http")
        self.assertEqual(set(illustrations.CARD_ART), {c["id"] for c in catalog.CARDS})

    def test_no_internal_authoring_text_on_user_pages(self):
        for f in list(DOCS.rglob("*.html")):
            self.assertNotIn("borrador de Claude", f.read_text(encoding="utf-8"), f)


if __name__ == "__main__":
    unittest.main()
