"""«Hoy» of a place is where an outing starts (documentacion/DISENO-RECORRIDO.md): the place is the title, a real map
says where it is, and observing and preparing an outing are in sight. No geometry is invented."""
import json
import re
import unittest
from pathlib import Path

from terra import territory_web as tw
from terra.places import PLACES
from terra.platform import atlas, minimap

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

    def test_the_place_is_the_title_not_the_editorial_question(self):
        for pid, p in self.places.items():
            for lang in ("es", "fr"):
                html = self.page(pid, lang)
                h1 = re.findall(r"<h1[^>]*>([^<]*)</h1>", html)
                self.assertEqual(h1, [p.name[lang].replace("&", "&amp;").replace("'", "&#x27;")], (pid, lang))

    def test_observe_and_prepare_are_in_sight_and_carry_the_place(self):
        for pid in self.places:
            html = self.page(pid)
            self.assertRegex(html, rf'href="[^"]*observar/\?lugar={pid}" data-observe-here')
            self.assertRegex(html, rf'href="[^"]*explorar/\?lugar={pid}#salidas" data-prepare')
            self.assertLess(html.index("data-observe-here"), html.index('class="hoy-known"'), pid)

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

    def test_a_place_without_accredited_outline_gets_no_map_and_says_so(self):
        for pid in self.places:
            if pid in atlas.DRAWN:
                continue
            html = self.page(pid)
            self.assertNotIn('class="hoy-map"', html, pid)
            self.assertIn("Sin contorno acreditado", html, pid)
            self.assertEqual(minimap.place_map(self.places[pid], "es", DOCS, "../../"), "")

    def test_map_names_are_not_repeated(self):
        for pid in atlas.DRAWN:
            names = re.findall(r'<text class="mm-l[^>]*>([^<]*)</text>', self.page(pid))
            self.assertEqual(len(names), len(set(names)), (pid, names))
            self.assertLessEqual(len(names), 9)


if __name__ == "__main__":
    unittest.main()
