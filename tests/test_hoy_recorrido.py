"""«Hoy» of a place after Atlas.html (ATLAS-ARQUITECTURA §1, recovered on 21-dic-2026): the territorial question is
the headline and its figure answers it; the place and the real date sit above; preparing an outing and observing are
in sight before the side column; an outing under way comes before everything. No geometry is invented: a place
without an accredited outline keeps its landscape and its evidence, and says the limit.

Declared change: this file replaces the checks of acta §19 («the place is the title», the question under «Lo que se
sabe hoy»), which contradicted the binding reference. What §19 protected and still holds is kept below: real map
where there is an outline, none where there is not, both actions carrying the place."""
import json
import re
import unittest
from pathlib import Path

from terra import territory_web as tw
from terra.places import PLACES
from terra.platform import atlas, minimap
from terra.platform.today import lead

DOCS = Path(__file__).resolve().parents[1] / "docs"


def edition():
    idx = json.loads((DOCS / "ediciones" / "index.json").read_text(encoding="utf-8"))
    d, r = tw.latest(idx)
    return json.loads((DOCS / "ediciones" / d / f"r{r}" / "edicion.json").read_text(encoding="utf-8"))


class HoyOfAPlace(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ed = edition()
        cls.places = {p.id: p for p in PLACES}

    def page(self, pid, lang="es"):
        return tw.render_place(self.places[pid], self.ed, lang)

    def lead_block(self, html):
        return html[html.index('<div class="lead">'):html.index('<aside class="lat">')]

    def test_the_question_is_the_headline_with_place_and_real_date_above_it(self):
        from html import escape
        for pid, p in self.places.items():
            for lang in ("es", "fr"):
                html = self.page(pid, lang)
                ld = lead(p, self.ed, lang, DOCS, tw.evidence_for, "../../")
                h1 = re.findall(r"<h1[^>]*>([^<]*)</h1>", html)
                self.assertEqual(h1, [escape(ld["question"])], (pid, lang))
                at = html.index("<h1")
                self.assertLess(html.index("data-place-name"), at, (pid, lang))
                self.assertIn(escape(p.name[lang]), html[:at])
                self.assertRegex(html[:at], rf'<time datetime="{self.ed["date"]}">', (pid, lang))

    def test_reading_order_question_figure_action_then_the_side_column(self):
        for pid in self.places:
            html = self.page(pid)
            order = [html.index(x) for x in ("data-hoy-next", "<h1", "data-hoy-figure", "data-prepare", '<aside class="lat">',
                                             "data-since", "data-question", "data-hoy-week", 'id="evidencia"')]
            self.assertEqual(order, sorted(order), pid)
            self.assertLess(html.index("data-observe-here"), html.index('<aside class="lat">'), pid)

    def test_the_figure_answers_a_question_that_has_evidence(self):
        html = self.page("es-pas")
        fig = re.search(r'data-hoy-figure>(.*?)</div>\s*<p class="small hoy-src"', html, re.S).group(1)
        rec = tw.evidence_for(self.ed, "caudal-ecologico/cantabrico-1216")
        last = rec["magnitude"]["last"]
        self.assertIn(f"{last['value']:.2f}".replace(".", ","), fig)          # the figure of the day asked about
        self.assertIn(f"{last['minimum']:.2f}".replace(".", ","), fig)        # and the plan's minimum it is read against
        self.assertIn("<polyline", fig)
        self.assertIn("Carandía", fig)                                        # at the station's scale, said in the drawing
        hg = self.page("fr-hg103", "fr")
        self.assertEqual(self.lead_block(hg).count("<circle"), rec_points(self.ed) + 4)   # one dot per piezometer + legend

    def test_observe_and_prepare_are_in_sight_and_carry_the_place(self):
        for pid in self.places:
            html = self.page(pid)
            self.assertRegex(html, rf'href="[^"]*observar/\?lugar={pid}" data-observe-here')
            self.assertRegex(html, rf'href="[^"]*explorar/\?lugar={pid}#salidas" data-prepare')

    def test_a_drawn_place_has_its_map_with_context_and_attribution(self):
        for pid in atlas.DRAWN:
            html = self.page(pid)
            fig = re.search(r'<figure class="hoy-map">.*?</figure>', html, re.S)
            self.assertIsNotNone(fig, pid)
            fig = fig.group(0)
            self.assertIn("mm-region", fig)
            self.assertRegex(fig, r'class="mm-(place|water)"')
            self.assertIn("beta-geo/fuentes.json", fig)
            self.assertRegex(fig, r"\d+ km")
            self.assertNotIn("<script", fig)

    def test_a_place_without_accredited_outline_keeps_landscape_and_evidence_and_says_the_limit(self):
        for pid in self.places:
            if pid in atlas.DRAWN:
                continue
            html = self.page(pid)
            self.assertNotIn('class="hoy-map"', html, pid)
            self.assertNotRegex(html, r'class="mm-(place|water)"', pid)       # no boundary, real or invented
            self.assertIn("data-hoy-limit", html, pid)
            self.assertIn("no tiene contorno acreditado", html, pid)
            self.assertIn('<svg class="illus', self.lead_block(html), pid)    # the landscape stays
            self.assertEqual(minimap.place_map(self.places[pid], "es", DOCS, "../../"), "")

    def test_each_place_tells_its_own_story(self):
        luena = self.lead_block(self.page("es-luena"))
        self.assertNotIn("m³/s", luena)                                       # Luena does not inherit Carandía's figure
        sgl = self.lead_block(self.page("fr-saint-germain", "fr"))
        self.assertNotIn("Champigny", sgl)                                    # nor Saint-Germain the aquifer's
        self.assertNotIn("HG103", sgl)
        self.assertIn("hêtres", sgl)

    def test_map_names_are_not_repeated(self):
        for pid in atlas.DRAWN:
            names = re.findall(r'<text class="mm-l[^>]*>([^<]*)</text>', self.page(pid))
            self.assertEqual(len(names), len(set(names)), (pid, names))
            self.assertLessEqual(len(names), 9)


def rec_points(ed):
    return tw.evidence_for(ed, "acuiferos-francia/HG103")["magnitude"]["points"]


if __name__ == "__main__":
    unittest.main()
