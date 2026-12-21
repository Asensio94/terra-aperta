"""The public service configuration (terra/platform/service.py): off by default, and never publishable with a
privileged key, a plain address, free sign-up or a project outside the European Union."""
import base64
import json
import tempfile
import unittest
from pathlib import Path

from terra.platform import service
from terra.platform.service import Refused, validate


def jwt(role: str) -> str:
    body = base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).decode().rstrip("=")
    return f"eyJhbGciOiJIUzI1NiJ9.{body}.firma"


OK = {"v": 1, "engine": "supabase", "url": "https://abcdefghijklmnopqrst.supabase.co",
      "publishable_key": "sb_publishable_xyz", "region": "eu-west-3"}


class Service(unittest.TestCase):
    def test_source_in_the_repository_is_off_or_a_valid_public_configuration(self):
        # Off until a project exists; once Pablo configures one (2026-12-20), only what validate() lets through.
        raw = json.loads(service.SOURCE.read_text(encoding="utf-8"))
        cfg = service.load()
        if raw.get("engine") == "none":
            self.assertEqual(cfg, {"v": 1, "engine": "none"})
        else:
            self.assertEqual(cfg, validate(raw))
            self.assertEqual(set(cfg), {"v", "engine", "url", "publishable_key", "region", "invite_only"})
            self.assertTrue(cfg["url"].startswith("https://") and cfg["invite_only"] is True)
            self.assertRegex(cfg["publishable_key"], r"^sb_publishable_")

    def test_absent_source_is_off(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(service.load(Path(d) / "no.json"), {"v": 1, "engine": "none"})

    def test_valid_configuration_is_published_with_public_fields_only(self):
        out = validate({**OK, "url": OK["url"] + "/"})
        self.assertEqual(out, {"v": 1, "engine": "supabase", "url": OK["url"], "publishable_key": "sb_publishable_xyz",
                               "invite_only": True, "region": "eu-west-3"})
        self.assertEqual(validate({**OK, "publishable_key": jwt("anon")})["publishable_key"], jwt("anon"))

    def test_local_stack_needs_no_region(self):
        self.assertEqual(validate({"v": 1, "engine": "supabase", "url": "http://127.0.0.1:55331", "publishable_key": jwt("anon")})["url"],
                         "http://127.0.0.1:55331")

    def test_refusals(self):
        for bad in ({**OK, "v": 2}, {**OK, "engine": "lab"}, {**OK, "url": "http://abcdefghijklmnopqrst.supabase.co"},
                    {**OK, "url": "https://u:p@x.supabase.co"}, {**OK, "url": "https://x.supabase.co/?k=1"}, {**OK, "url": ""},
                    {**OK, "publishable_key": ""}, {**OK, "publishable_key": "sb_secret_abc"},
                    {**OK, "publishable_key": jwt("service_role")}, {**OK, "publishable_key": jwt("supabase_admin")},
                    {**OK, "publishable_key": "cualquier-cosa"}, {**OK, "invite_only": False},
                    {**OK, "region": "us-east-1"}, {**OK, "region": "eu-west-2"}, {k: v for k, v in OK.items() if k != "region"},
                    {**OK, "service_role_key": "x"}, {**OK, "db_password": "x"}, []):
            with self.assertRaises(Refused, msg=repr(bad)):
                validate(bad)

    def test_a_refused_configuration_is_not_written(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "servicio.json"
            src.write_text(json.dumps({**OK, "publishable_key": "sb_secret_abc"}), encoding="utf-8")
            with self.assertRaises(Refused):
                service.write(Path(d) / "docs", src)
            self.assertFalse((Path(d) / "docs" / "plataforma" / "servicio.json").exists())

    def test_diagnosis_names_what_is_missing_and_never_prints_a_value(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "servicio.json"
            src.write_text(json.dumps({"v": 1, "engine": "none"}), encoding="utf-8")
            rows = service.diagnose(src)
            self.assertEqual([r[0] for r in rows], ["APAGADO", "FALTA", "FALTA", "FALTA"])
            self.assertEqual([r[1] for r in rows][1:], ["url", "publishable_key", "region"])
            src.write_text(json.dumps({**OK, "publishable_key": "sb_secret_abc"}), encoding="utf-8")
            rows = service.diagnose(src)
            self.assertIn("RECHAZADA", [r[0] for r in rows])
            self.assertNotIn("sb_secret_abc", repr(rows))

    def test_published_build_carries_exactly_the_validated_source_and_is_installed(self):
        docs = Path(__file__).resolve().parents[1] / "docs"
        self.assertEqual(json.loads((docs / "plataforma" / "servicio.json").read_text(encoding="utf-8")), service.load())
        self.assertIn("'plataforma/servicio.json'", (docs / "sw.js").read_text(encoding="utf-8"))


class BetaLayers(unittest.TestCase):
    """The map and field layers are part of the generated pages and of the installed set, in both languages."""
    DOCS = Path(__file__).resolve().parents[1] / "docs"

    def test_pages_link_their_layer_after_everything_else(self):
        for page, layer, up in (("explorar", "beta-mapa", "../"), ("fr/explorer", "beta-mapa", "../../"),
                                ("observar", "beta-observar", "../"), ("fr/observer", "beta-observar", "../../")):
            html = (self.DOCS / page / "index.html").read_text(encoding="utf-8")
            head = html[:html.index("</head>")]
            css, js = f'<link rel="stylesheet" href="{up}{layer}.css">', f'<script defer src="{up}{layer}.js"></script>'
            self.assertEqual(head.count(css), 1, page)
            self.assertEqual(head.count(js), 1, page)
            self.assertGreater(head.index(css), head.index("</style>"), "sheet after the common style")
            self.assertEqual(head.rindex("<script"), head.index(js), "module after every other script")

    def test_other_pages_do_not_load_them(self):
        for page in ("lugares", "participar", "fr/lieux", "analisis"):
            self.assertNotIn("beta-", (self.DOCS / page / "index.html").read_text(encoding="utf-8"), page)

    def test_installed_set_holds_the_layers_and_the_destinations(self):
        from terra import worker
        files = worker.installed((self.DOCS / "sw.js").read_text(encoding="utf-8"))
        for f in ("beta-mapa.js", "beta-mapa.css", "beta-observar.js", "beta-observar.css", "lugares.js",
                  "explorar/index.html", "observar/index.html", "lugares/index.html",
                  "fr/explorer/index.html", "fr/observer/index.html", "fr/lieux/index.html"):
            self.assertIn(f, files)
            self.assertTrue((self.DOCS / f).is_file(), f)

    def test_map_layer_makes_no_request_and_names_its_sources(self):
        js = (self.DOCS / "beta-mapa.js").read_text(encoding="utf-8")
        code = js[:js.index("/*GEO*/")] + js[js.rindex("/*GEO*/"):]
        for word in ("fetch(", "XMLHttpRequest", "import(", "sendBeacon", "new Image", "WebSocket", "EventSource"):
            self.assertFalse(word in code, word)
        # the only absolute address in the code is the SVG namespace, which is a name, not a request
        import re
        self.assertEqual(set(re.findall(r"https?://[^\s'\"`]+", code)), {"http://www.w3.org/2000/svg"})
        src = json.loads((self.DOCS / "beta-geo" / "fuentes.json").read_text(encoding="utf-8"))
        self.assertTrue(src)

    def test_every_secondary_link_is_still_in_the_page_without_scripts(self):
        html = (self.DOCS / "observar" / "index.html").read_text(encoding="utf-8")
        self.assertIn('<nav class="sub" id="subnav"', html)
        self.assertIn('data-more hidden', html, "the menu button is shown by the script only")


if __name__ == "__main__":
    unittest.main()
