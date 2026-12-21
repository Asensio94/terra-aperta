"""Observar's photographic monitoring and visit/year comparison as generated: sections, valid embedded JSON,
own bud-stages SVG illustration, localized scripts and shell, French translation, and zero location/remote calls."""
import json
import re
import unittest
from pathlib import Path

from terra import worker
from terra.places import PLACES
from terra.platform import illustrations, monitoring, pages
from terra.platform.protocols import OUTCOMES, PROTOCOLS

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def observe(lang: str) -> str:
    return pages.render_observe(lang, pages._latest_edition(DOCS))


def embedded_data(html: str) -> dict:
    m = re.search(r'<script type="application/json" id="seguimiento-data">(.*?)</script>', html, re.S)
    assert m is not None, "missing #seguimiento-data"
    return json.loads(m.group(1).replace("<\\/", "</"))


class Structure(unittest.TestCase):
    def test_observe_has_photos_compare_data_and_bud_stages_svg_in_both_languages(self):
        for lang in ("es", "fr"):
            html = observe(lang)
            self.assertIn('id="fotos"', html, lang)
            self.assertIn('id="comparar"', html, lang)
            self.assertIn('id="seguimiento-data"', html, lang)
            self.assertIn('data-photo-series', html, lang)
            self.assertIn('data-compare', html, lang)
            self.assertRegex(html, r'<figure class="art stages">.*?<svg\b.*?</svg>.*?</figure>', lang)

            data = embedded_data(html)
            self.assertEqual(data["schema"], "terra-aperta/seguimiento/1")
            self.assertEqual(data["lang"], lang)
            self.assertEqual(set(data["places"]), {p.id for p in PLACES})
            self.assertEqual(set(data["protocols"]), {p["id"] for p in PROTOCOLS})
            self.assertEqual(set(data["outcomes"]), set(OUTCOMES))
            self.assertTrue(data["conditions"])
            self.assertEqual(set(data["t"]), set(monitoring.L[lang]["t"]))

    def test_bud_stages_illustration_is_local_svg_without_third_party_resources(self):
        svg = illustrations.BUDS
        self.assertTrue(svg.startswith("<svg") and svg.endswith("</svg>"))
        self.assertNotRegex(svg, r"href=|url\(|<image|http")

    def test_same_structure_in_both_languages(self):
        es, fr = observe("es"), observe("fr")
        for marker in ('id="fotos"', 'id="comparar"', 'id="seguimiento-data"', 'class="art stages"',
                       'data-photo-series', 'data-compare', 'data-start='):
            self.assertEqual(es.count(marker), fr.count(marker), marker)


class French(unittest.TestCase):
    SPANISH = (
        "Seguimiento fotográfico", "Comparar visitas", "Los cuatro estados de la yema",
        "Foto de referencia", "Lado a lado", "Cortina", "Transparencia", "Fecha de la foto",
        "Hacer una foto", "Elegir una foto", "Crear la serie", "Borrar la serie",
        "Descargar una copia", "Abrir una copia", "Vista previa de la copia",
        "Añadir a este dispositivo", "Año a año", "Visitas por mes",
        "Primera hoja", "En esta página", "Hallazgo", "Anotar", "Encuadre",
        "Sin lugar", "Confirmar el borrado", "Cancelar", "Protocolos",
    )

    def test_the_french_observe_page_is_written_in_french(self):
        html = observe("fr")
        body = html[html.index("<main"):html.index("</main>")]
        for word in self.SPANISH:
            self.assertNotIn(word, body, word)
        self.assertIn("Suivi photographique", body)
        self.assertIn("Comparer les visites et les années", body)
        self.assertIn("Les quatre stades du bourgeon", body)


class Shell(unittest.TestCase):
    def test_seguimiento_script_only_on_observe_and_inside_installed_shell(self):
        self.assertIn('src="../seguimiento.js"', (DOCS / "observar" / "index.html").read_text(encoding="utf-8"))
        self.assertIn('src="../../seguimiento.js"', (DOCS / "fr" / "observer" / "index.html").read_text(encoding="utf-8"))
        self.assertNotIn('src="../seguimiento.js"', (DOCS / "explorar" / "index.html").read_text(encoding="utf-8"))
        sw = (DOCS / "sw.js").read_text(encoding="utf-8")
        self.assertIn("seguimiento.js", worker.installed(sw))

    def test_seguimiento_js_has_no_geolocation_or_http(self):
        js = (DOCS / "seguimiento.js").read_text(encoding="utf-8")
        self.assertNotRegex(js, r"geolocation|https?://|\bhttp\b", "no geolocation and no http in docs/seguimiento.js")


if __name__ == "__main__":
    unittest.main()
