"""The reproducible export: the command named in every manifest exists and gives the bytes the browser downloads."""
import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from terra.platform import export, own_analysis, pages

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


class Export(unittest.TestCase):
    def setUp(self):
        self.data = pages.analysis_data(DOCS)

    def test_table_adds_up_and_matches_the_edition(self):
        rev = export.pick(self.data, "2026-12-19", 2)
        lines = export.coverage_csv(rev).splitlines()
        self.assertEqual(lines[0], "basin,evaluated,no_data,excluded,total,with_signal")
        ed = json.loads((DOCS / rev["file"]).read_text(encoding="utf-8"))
        by = next(e for e in ed["evidence"] if e["key"] == "caudal-ecologico/coverage")["magnitude"]["by_basin"]
        self.assertEqual(len(lines) - 1, len(by))
        for line in lines[1:]:
            b, ev, nd, ex, tot, sig = line.split(",")
            self.assertEqual(int(ev) + int(nd) + int(ex), int(tot))
            self.assertEqual((int(ev), int(nd), int(ex), int(sig)), tuple(by[b][k] for k in ("evaluated", "no_data", "excluded", "with_signal")))

    def test_published_keeps_the_revision_and_observed_takes_the_correction(self):
        self.assertEqual(export.pick(self.data, "2026-12-19", 1, "published")["revision"], 1)
        self.assertEqual(export.pick(self.data, "2026-12-19", 1, "observed")["revision"], 2)
        with self.assertRaises(LookupError):
            export.pick(self.data, "2026-01-01", 1)

    def test_manifest_says_scope_period_method_exclusions_and_checks_itself(self):
        with tempfile.TemporaryDirectory() as t:
            m = export.write(DOCS, "2026-12-19", 2, "published", Path(t))
            csv = (Path(t) / "cobertura.csv").read_bytes()
            self.assertEqual(hashlib.sha256(csv).hexdigest(), m["csv_sha256"])
            self.assertEqual(m["files"]["cobertura.csv"]["sha256"], m["csv_sha256"])
            self.assertEqual(hashlib.sha256((DOCS / m["source"]).read_bytes()).hexdigest(), m["source_sha256"])
            self.assertEqual(json.loads((Path(t) / "manifiesto.json").read_text(encoding="utf-8")), m)
        for key in ("scope", "period", "method", "effort", "coverage", "exclusions", "confidentiality", "reproduce"):
            self.assertTrue(m[key], key)
        self.assertEqual(m["period"]["coverage"], ["2026-11-19", "2026-12-18"])
        self.assertEqual(m["reproduce"], "python -m terra.platform.export 2026-12-19 2 --mode published")
        self.assertEqual(export.main(["2026-01-01", "1", "--docs", str(DOCS)]), 2)

    @unittest.skipUnless(shutil.which("node"), "node is needed to run the browser's own export code")
    def test_browser_makes_the_same_tables_and_the_same_manifest(self):
        """Every revision, both modes: docs/plataforma.js and this module give identical bytes and manifest."""
        script = ("const C=require(process.argv[1]);const d=JSON.parse(require('fs').readFileSync(0,'utf8'));"
                  "(async()=>{const o=[];for(const [rev,mode] of d)o.push({csv:C.coverageCsv(rev),hg:C.hgCsv(rev),m:await C.exportManifest(rev,mode)});"
                  "process.stdout.write(JSON.stringify(o));})()")
        cases = []
        for r in self.data["revisions"]:
            for mode in ("published", "observed"):
                cases.append((export.pick(self.data, r["date"], r["revision"], mode), mode))
        out = subprocess.run(["node", "-e", script, str(DOCS / "plataforma.js")], input=json.dumps(cases), capture_output=True,
                             text=True, encoding="utf-8", check=True).stdout
        got = json.loads(out)
        self.assertEqual(len(got), 2 * len(self.data["revisions"]))
        for (rev, mode), g in zip(cases, got):
            self.assertEqual(g["csv"], export.coverage_csv(rev))
            self.assertEqual(g["hg"], export.hg_csv(rev))
            self.assertEqual(g["m"], export.manifest(rev, mode))


class OwnAnalysis(unittest.TestCase):
    def test_names_with_commas_quotes_and_line_breaks_keep_six_columns_in_both_generators(self):
        import csv
        import io
        c = {"evaluated": 1, "no_data": 2, "excluded": 3, "with_signal": 0}
        rev = {"coverage": {"by_basin": {"Pas, alto": c, 'el "Pas"': c, "dos\nlineas": c}}}
        table = export.coverage_csv(rev)
        rows = list(csv.reader(io.StringIO(table, newline="")))
        self.assertEqual({len(r) for r in rows}, {6})
        self.assertEqual([r[0] for r in rows[1:]], ["Pas, alto", 'el "Pas"', "dos\nlineas"])
        script = "const C=require(process.argv[1]);process.stdout.write(C.coverageCsv(JSON.parse(require('fs').readFileSync(0,'utf8'))))"
        out = subprocess.run(["node", "-e", script, str(ROOT / "docs" / "plataforma.js")], input=json.dumps(rev).encode(),
                             capture_output=True, check=True).stdout
        self.assertEqual(out, table.encode("utf-8"))

    def test_section_in_both_languages_with_the_same_keys(self):
        self.assertEqual(set(own_analysis.L["es"]["t"]), set(own_analysis.L["fr"]["t"]))
        for lang, page in (("es", "analisis"), ("fr", "fr/analyse")):
            html = (DOCS / page / "index.html").read_text(encoding="utf-8")
            self.assertIn('id="own-analysis-data"', html)
            self.assertIn("data-own-analysis", html)
            self.assertIn("analisis.js", html)
        fr = (DOCS / "fr" / "analyse" / "index.html").read_text(encoding="utf-8")
        body = fr[fr.index("<main"):fr.index("</main>")]
        for word in ("Mis visitas", "¿Dónde faltan", "Descargar", "Lugar<", "visitas cerradas"):
            self.assertNotIn(word, body, word)

    def test_module_asks_for_no_location_and_no_remote_resource(self):
        js = (DOCS / "analisis.js").read_text(encoding="utf-8")
        self.assertNotRegex(js, r"geolocation|https?://")


if __name__ == "__main__":
    unittest.main()
