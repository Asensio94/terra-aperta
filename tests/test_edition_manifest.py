"""docs/edicion.json: the list the Android app reads to take a newer edition (review of 21-12-2026)."""
import hashlib
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from terra import edition_manifest

ROOT = Path(__file__).resolve().parents[1]


class EditionManifest(unittest.TestCase):
    def make(self, d: Path) -> None:
        (d / "lugares").mkdir()
        (d / "index.html").write_bytes(b"<h1>a</h1>\r\n")
        (d / "lugares" / "x.json").write_bytes(b'{"a": 1}\n')
        (d / "icon.png").write_bytes(b"\x89PNG\r\n\x1a\n")
        (d / "sw.js").write_bytes(b"// worker\n")
        (d / "estado.json").write_bytes(b'{"generated": "2026-12-21T09:00Z"}')

    def test_lists_every_file_as_pages_serves_it(self):
        with tempfile.TemporaryDirectory() as t:
            d = Path(t)
            self.make(d)
            m = edition_manifest.write(d, datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc))
            by = {f["path"]: f for f in m["files"]}
            self.assertEqual(sorted(by), ["estado.json", "icon.png", "index.html", "lugares/x.json"])     # not sw.js, not itself
            self.assertEqual(by["index.html"]["sha256"], hashlib.sha256(b"<h1>a</h1>\n").hexdigest())      # LF, as served
            self.assertEqual(by["index.html"]["bytes"], 11)
            self.assertEqual(by["icon.png"]["sha256"], hashlib.sha256(b"\x89PNG\r\n\x1a\n").hexdigest())  # binary untouched
            self.assertEqual((m["built"], m["data_date"]), ("2026-12-21T10:00:00Z", "2026-12-21T09:00Z"))
            self.assertEqual(m["bytes"], sum(f["bytes"] for f in m["files"]))

    def test_same_contents_same_file_and_a_change_gives_a_newer_one(self):
        with tempfile.TemporaryDirectory() as t:
            d = Path(t)
            self.make(d)
            a = edition_manifest.write(d, datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc))
            first = (d / "edicion.json").read_bytes()
            b = edition_manifest.write(d, datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc))
            self.assertEqual((a["id"], a["built"]), (b["id"], b["built"]))
            self.assertEqual(first, (d / "edicion.json").read_bytes())
            (d / "lugares" / "x.json").write_bytes(b'{"a": 2}\n')
            c = edition_manifest.write(d, datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc))
            self.assertNotEqual(c["id"], a["id"])
            self.assertGreater(c["built"], a["built"])

    def test_published_list_matches_docs(self):
        m = json.loads((ROOT / "docs" / "edicion.json").read_text(encoding="utf-8"))
        self.assertEqual(m["files"], edition_manifest.listing(ROOT / "docs"),
                         "docs/edicion.json is stale: run python -m terra.platform")

    def test_app_takes_downloaded_edition_before_the_package(self):
        java = (ROOT / "android/app/src/main/java/io/github/asensio94/terraaperta")
        main = (java / "MainActivity.java").read_text(encoding="utf-8")
        store = (java / "Editions.java").read_text(encoding="utf-8")
        self.assertLess(main.index("editions.open(path)"), main.index('getAssets().open("www" + path)'))
        self.assertIn("editions.start();", main)
        for call in ("editionInfo", "editionBegin", "editionPut", "editionKeep", "editionCommit", "editionAbort",
                     "editionChecked", "editionAuto", "editionApply"):
            self.assertIn(f"public {'String' if call == 'editionInfo' else 'boolean' if call in ('editionBegin', 'editionPut', 'editionKeep', 'editionCommit') else 'void'} {call}(", main)
            self.assertIn(f"A.{call}(", (ROOT / "docs" / "android-edicion.js").read_text(encoding="utf-8"))
        # commit checks every file again and only then names the edition; a failure wipes the half one
        self.assertLess(store.index("sha256(file).equals"), store.index("part.renameTo(whole)"))
        self.assertLess(store.index("part.renameTo(whole)"), store.index('putString("ready", id)'))
        self.assertIn("wipe(part);\n            return false;", store)


class PublishedSiteIsReachable(unittest.TestCase):
    def test_pages_carried_by_the_app_may_ask_the_published_site(self):
        """The app serves the pages under another origin: a policy with only 'self' blocks every look for an edition."""
        import re
        from pathlib import Path
        root = Path(__file__).resolve().parents[1]
        java = (root / "android/app/src/main/java/io/github/asensio94/terraaperta/Editions.java").read_text(encoding="utf-8")
        origin = "/".join(re.search(r'SOURCE = "([^"]+)"', java).group(1).split("/")[:3])
        seen = 0
        for page in (root / "docs").rglob("*.html"):
            m = re.search(r"connect-src ([^;\"]*)", page.read_text(encoding="utf-8"))
            if m:
                seen += 1
                self.assertIn(origin, m.group(1).split(), page.relative_to(root).as_posix())
        self.assertGreater(seen, 20)


if __name__ == "__main__":
    unittest.main()
