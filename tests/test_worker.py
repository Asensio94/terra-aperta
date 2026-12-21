"""The service worker's set name follows what it installs (terra/worker.py; GUIA-CLAUDE-TERRA-APERTA.md §2:
the generation must notice a change in the installed files even when sw.js's logic does not change)."""
import re
import shutil
import tempfile
import unittest
from pathlib import Path

from terra import worker

DOCS = Path(__file__).resolve().parent.parent / "docs"


class WorkerRelease(unittest.TestCase):
    def copy(self, t: str) -> Path:
        d = Path(t) / "docs"
        d.mkdir()
        shutil.copy(DOCS / "sw.js", d / "sw.js")
        for f in worker.installed((DOCS / "sw.js").read_text(encoding="utf-8")):
            (d / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(DOCS / f, d / f)
        return d

    def test_published_worker_names_its_files(self):
        sw = (DOCS / "sw.js").read_text(encoding="utf-8")
        self.assertIn(f"const release = 'terra-aperta-release-{worker.release_of(DOCS)}';", sw,
                      "docs/ changed without python -m terra stamping sw.js")

    def test_any_installed_file_changes_the_name(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.copy(t)
            before = worker.stamp(d)
            for f in ("app.js", "metodo.html", "estado.json", "icon-192.png"):
                with self.subTest(f=f):
                    original = (d / f).read_bytes()
                    (d / f).write_bytes(original + b" ")
                    changed = worker.stamp(d)
                    self.assertNotEqual(changed, before)
                    self.assertIn(f"terra-aperta-release-{changed}", (d / "sw.js").read_text(encoding="utf-8"))
                    (d / f).write_bytes(original)
                    self.assertEqual(worker.stamp(d), before)

    def test_line_endings_and_restamping_do_not_change_it(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.copy(t)
            name = worker.stamp(d)
            sw = (d / "sw.js").read_bytes()
            self.assertEqual(worker.stamp(d), name)
            self.assertEqual((d / "sw.js").read_bytes(), sw, "stamping twice writes nothing new")
            (d / "app.js").write_bytes((d / "app.js").read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
            (d / "sw.js").write_bytes(sw.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
            self.assertEqual(worker.release_of(d), name, "a Windows checkout names the same set as Pages")

    def test_the_worker_logic_is_part_of_the_name(self):
        with tempfile.TemporaryDirectory() as t:
            d = self.copy(t)
            name = worker.stamp(d)
            (d / "sw.js").write_bytes((d / "sw.js").read_bytes() + b"\n// changed\n")
            self.assertNotEqual(worker.release_of(d), name)

    def test_service_state_pages_show_the_name_sealed_in_the_same_run(self):
        sealed = re.search(r"terra-aperta-release-([0-9a-f]{12})", (DOCS / "sw.js").read_text(encoding="utf-8")).group(1)
        for page in worker.HEALTH_PAGES:
            shown = re.search(r"<code data-release>([^<]*)</code>", (DOCS / page).read_text(encoding="utf-8"))
            self.assertIsNotNone(shown, page)
            self.assertEqual(shown.group(1), sealed, page)
        self.assertEqual(worker.release_of(DOCS), sealed, "telling the pages does not move the name")


if __name__ == "__main__":
    unittest.main()
