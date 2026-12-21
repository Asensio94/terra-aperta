"""Bilingual hygiene of the public pages: French pages read French, nobody reads a raw ISO date or a Spanish label.

Reads the built pages under docs/ (python -m terra.platform builds them), as the other page tests do.
"""
import re
import unittest
from pathlib import Path

from terra.platform import catalog, pages

DOCS = Path(__file__).resolve().parents[1] / "docs"

# Pages written by terra/platform/pages.py, in French.
FR_PAGES = sorted(pages.ROUTES["fr"].values())

# Words that are unmistakably Spanish; none belongs in the body of a French page (proper names of sources and
# of sibling projects are Spanish on purpose and never contain these).
SPANISH_ONLY = ("Por verificar", "Revisado el", "Descargar", "Lugar", "Derechos", "Ver aviso legal", "Sin licencia",
                "Consulta;", "Fecha de", "Reutilización", "Uso autorizado", "Texto oficial")

# «2026-12-20.1» is the catalogue version, not a date: a date is not followed by «.digit».
ISO_DATE = re.compile(r"\d{4}-\d\d-\d\d(?!\.\d)")

# (page, fragment) pairs tolerated on purpose. Empty means every case is fixed.
# 3.2 of informe/AUDITORIA-BILINGUE.md (the origin line of Análisis shows the edition file path) is out of scope of
# this round: the path is the address of the file the figure comes from, written in the link text by pages.py and
# docs/plataforma.js.
ISO_EXCEPTIONS = {
    ("fr/analyse/", "ediciones/"),
    ("analisis/", "ediciones/"),
}


def body_text(html: str) -> str:
    """Visible text of <main>: scripts and <code> removed, then every tag (so every attribute) dropped."""
    m = re.search(r"<main\b.*?</main>", html, re.S)
    assert m, "no <main>"
    main = re.sub(r"<script\b.*?</script>", " ", m.group(0), flags=re.S)
    main = re.sub(r"<code\b.*?</code>", " ", main, flags=re.S)
    return re.sub(r"<[^>]+>", " ", main)


class Rights(unittest.TestCase):
    def test_every_rights_string_has_a_french_translation(self):
        used = {s["rights"] for s in catalog.SOURCES.values()} | {g["rights"] for g in catalog.GUIDES}
        missing = sorted(r for r in used if not catalog.RIGHTS_FR.get(r))
        self.assertEqual(missing, [], "rights strings without French text in catalog.RIGHTS_FR")

    def test_no_stale_translation_and_the_catalogue_exports_them(self):
        used = {s["rights"] for s in catalog.SOURCES.values()} | {g["rights"] for g in catalog.GUIDES}
        self.assertEqual(sorted(set(catalog.RIGHTS_FR) - used), [])
        self.assertEqual(catalog.public_catalog()["rights_fr"], catalog.RIGHTS_FR)

    def test_french_sources_page_shows_them(self):
        html = (DOCS / "fr" / "sources" / "index.html").read_text(encoding="utf-8")
        self.assertIn(catalog.RIGHTS_FR["Por verificar"], html)
        self.assertNotIn("<td>Por verificar</td>", html)


class FrenchPages(unittest.TestCase):
    def test_no_spanish_words_in_french_bodies(self):
        for rel in FR_PAGES:
            text = body_text((DOCS / rel / "index.html").read_text(encoding="utf-8"))
            for w in SPANISH_ONLY:
                self.assertNotIn(w, text, f"{rel}: «{w}»")

    def test_french_place_page_gives_the_series_provenance_in_french(self):
        html = (DOCS / "fr" / "lieux" / "es-pas" / "index.html").read_text(encoding="utf-8")
        self.assertIn("à partir des données provisoires", html)
        self.assertNotIn("a partir de los datos provisionales", html)

    def test_no_iso_dates_in_french_bodies(self):
        for rel in FR_PAGES:
            text = body_text((DOCS / rel / "index.html").read_text(encoding="utf-8"))
            for m in ISO_DATE.finditer(text):
                around = text[max(0, m.start() - 60):m.end() + 20]
                if any(rel == page and frag in around for page, frag in ISO_EXCEPTIONS):
                    continue
                self.fail(f"{rel}: ISO date visible near «{around.strip()}»")

    def test_spanish_bodies_have_no_iso_dates_either(self):
        for rel in sorted(pages.ROUTES["es"].values()):
            text = body_text((DOCS / rel / "index.html").read_text(encoding="utf-8"))
            for m in ISO_DATE.finditer(text):
                around = text[max(0, m.start() - 60):m.end() + 20]
                if any(rel == page and frag in around for page, frag in ISO_EXCEPTIONS):
                    continue
                self.fail(f"{rel}: ISO date visible near «{around.strip()}»")


if __name__ == "__main__":
    unittest.main()
