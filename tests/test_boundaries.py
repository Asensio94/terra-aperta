"""Boundaries of «Estoy aquí» (terra/boundaries.py, docs/territorios, docs/aqui.js).

No network: the published files are checked as they are, the Luena ingestion runs on a synthetic
CNIG-like shapefile written here, and the Pas check on synthetic polygons.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import shutil
import struct
import subprocess
import tempfile
import unittest
from unittest import mock
import zipfile
from pathlib import Path

from terra import boundaries as b

DOCS = Path(__file__).resolve().parent.parent / "docs"
TERR = DOCS / "territorios"
GEO = importlib.util.find_spec("shapely") is not None and importlib.util.find_spec("pyproj") is not None
REQUIRED = ("id", "status", "name", "selection", "producer", "product", "layer", "edition", "downloaded",
            "original_link", "request", "licence", "licence_url", "attribution", "crs", "raw_sha256",
            "raw_bytes", "uncertainty_m", "uncertainty_doc", "uncertainty_note", "validity_check", "files")


def write_shapefile(folder: Path, layer: str, records: list[tuple[dict, list[list]]]) -> None:
    """A minimal polygon shapefile (type 5) with .shx, .dbf (C fields), .prj and .cpg."""
    names = list(records[0][0])
    shp_recs, shx = b"", b""
    offset = 50                                        # 16-bit words after the 100-byte header
    for i, (_, rings) in enumerate(records, 1):
        pts = [p for r in rings for p in r]
        parts, k = [], 0
        for r in rings:
            parts.append(k)
            k += len(r)
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        content = struct.pack("<i4d2i", 5, min(xs), min(ys), max(xs), max(ys), len(rings), len(pts))
        content += struct.pack(f"<{len(parts)}i", *parts) + struct.pack(f"<{2 * len(pts)}d", *[c for p in pts for c in p])
        shp_recs += struct.pack(">2i", i, len(content) // 2) + content
        shx += struct.pack(">2i", offset, len(content) // 2)
        offset += 4 + len(content) // 2
    header = lambda length: struct.pack(">7i", 9994, 0, 0, 0, 0, 0, length) + struct.pack("<2i4d4d", 1000, 5, 0, 0, 0, 0, 0, 0, 0, 0)
    (folder / f"{layer}.shp").write_bytes(header(50 + len(shp_recs) // 2) + shp_recs)
    (folder / f"{layer}.shx").write_bytes(header(50 + len(shx) // 2) + shx)
    width = 60
    dbf = struct.pack("<4BIHH20x", 3, 126, 12, 19, len(records), 32 + 32 * len(names) + 1, 1 + width * len(names))
    for n in names:
        dbf += n.encode("ascii").ljust(11, b"\0") + b"C" + b"\0" * 4 + bytes([width, 0]) + b"\0" * 14
    dbf += b"\r"
    for props, _ in records:
        dbf += b" " + b"".join(str(props[n]).encode("utf-8").ljust(width) for n in names)
    (folder / f"{layer}.dbf").write_bytes(dbf + b"\x1a")
    (folder / f"{layer}.prj").write_text('GEOGCS["GCS_ETRS_1989",DATUM["D_ETRS_1989",SPHEROID["GRS_1980",6378137.0,298.257222101]]]')
    (folder / f"{layer}.cpg").write_text("UTF-8")


def ring(x0, y0, x1, y1, clockwise=True):
    r = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]]      # clockwise in x-right, y-up
    return r if clockwise else r[::-1]


class Published(unittest.TestCase):
    def setUp(self):
        f = TERR / "fuentes.json"
        if not f.exists():
            self.skipTest("docs/territorios not built")
        self.areas = json.loads(f.read_text(encoding="utf-8"))["areas"]

    def test_every_area_is_listed_and_the_pas_is_never_published(self):
        self.assertEqual(set(self.areas), {"es-luena", "fr-saint-germain", "fr-hg103", "es-pas"})
        self.assertEqual(self.areas["es-pas"]["status"], "pending")
        self.assertFalse(any("pas" in p.name for p in TERR.iterdir()))

    def test_provenance_is_complete(self):
        for aid, rec in self.areas.items():
            if rec["status"] != "verified":
                self.assertTrue(rec.get("reason"), aid)
                continue
            for k in REQUIRED:
                self.assertIn(k, rec, f"{aid}: {k}")
                if k != "uncertainty_m":
                    self.assertTrue(rec[k], f"{aid}: {k} empty")
            self.assertRegex(rec["raw_sha256"], r"^[0-9a-f]{64}$")
            self.assertTrue(rec["original_link"].startswith("https://"))
            self.assertTrue(rec["uncertainty_doc"].startswith("https://"))
            # a documented uncertainty is a number; otherwise it stays null and the choice stays manual
            self.assertTrue(rec["uncertainty_m"] is None or rec["uncertainty_m"] > 0)

    def test_uncertainties_as_documented(self):
        self.assertEqual(self.areas["fr-saint-germain"]["uncertainty_m"], 30)
        self.assertIsNone(self.areas["fr-hg103"]["uncertainty_m"])
        self.assertEqual(self.areas["es-luena"]["status"], "verified")
        self.assertEqual(self.areas["es-luena"]["uncertainty_m"], 40)
        self.assertEqual(self.areas["es-luena"]["attribution"], "BDLJE CC-BY 4.0 ign.es")

    def test_files_match_their_sha256_and_carry_the_uncertainty(self):
        for aid, rec in self.areas.items():
            if rec["status"] != "verified":
                continue
            for use, f in rec["files"].items():
                data = (DOCS / f["path"]).read_bytes().replace(b"\r\n", b"\n")   # as published, whatever autocrlf did
                self.assertEqual(hashlib.sha256(data).hexdigest(), f["sha256"], f["path"])
                feat = json.loads(data)
                self.assertEqual(feat["properties"]["use"], use)
                self.assertEqual(feat["properties"]["uncertainty_m"], rec["uncertainty_m"])
                b.basic_checks(feat["geometry"]["coordinates"])
            self.assertLess(rec["files"]["draw"]["points"], rec["files"]["resolve"]["points"])

    def test_hg103_is_the_national_code_without_prefix(self):
        rec = self.areas["fr-hg103"]
        self.assertEqual(rec.get("european_code"), "FRHG103")
        self.assertIn("FRHG103", rec["selection"])


class Hashing(unittest.TestCase):
    def test_sha256_of_raw_bytes(self):
        self.assertEqual(b.sha256(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")

    def test_geojson_needs_exactly_one_feature_with_the_code(self):
        fc = lambda *codes: json.dumps({"type": "FeatureCollection", "features": [
            {"type": "Feature", "properties": {"code_insee": c},
             "geometry": {"type": "Polygon", "coordinates": [ring(2, 48, 2.1, 48.1, False)]}} for c in codes]}).encode()
        polys, _ = b.from_geojson(fc("78551"), "code_insee", "78551")
        self.assertEqual(len(polys), 1)
        for bad in (fc(), fc("78550"), fc("78551", "78551"), fc("78551", "78550")):
            with self.assertRaises(ValueError):
                b.from_geojson(bad, "code_insee", "78551")


class LuenaIGN(unittest.TestCase):
    """The IGN WFS response for Luena, as obtained on 19 December 2026 (BDLJE CC-BY 4.0 ign.es)."""
    raw = (Path(__file__).with_name("fixtures") / "ign-luena-34063939039.geojson").read_bytes()

    def edited(self, change):
        fc = json.loads(self.raw)
        change(fc)
        return json.dumps(fc).encode()

    def test_the_control_of_19_december(self):
        self.assertEqual(len(self.raw), b.LUENA_CONTROL["bytes"])
        self.assertEqual(b.sha256(self.raw), b.LUENA_CONTROL["sha256"])
        polys, rec = b.from_ign_luena(self.raw)
        self.assertEqual(rec, {"id": "AU_ADMINISTRATIVEUNIT_34063939039", "nationalCode": "34063939039",
                               "localId": "34063939039", "name": "Luena", "level": "Municipio"})
        self.assertEqual(len(polys), 1)                       # one part
        self.assertEqual(b.points(polys), 461)

    @unittest.skipUnless(GEO, "shapely and pyproj")
    def test_area_and_provenance(self):
        with tempfile.TemporaryDirectory() as t:
            rec = b.luena_from_ign(self.raw, b.luena_url(), "2026-12-19T09:33:35Z", Path(t))
            self.assertAlmostEqual(b.area_km2(b.from_ign_luena(self.raw)[0]), 90.655354, places=3)
            self.assertAlmostEqual(rec["area_km2"], 90.66, places=2)
            self.assertTrue(rec["control"]["same_bytes"])
            self.assertEqual(rec["attribution"], "BDLJE CC-BY 4.0 ign.es")
            self.assertEqual(rec["uncertainty_m"], 40)
            self.assertIn("no prueba que ese día cambiara Luena", rec["edition"])
            self.assertIn("redondeadas", rec["transformations"])
            for k in REQUIRED:
                self.assertIn(k, rec)

    def other(self):
        return self.edited(lambda fc: fc["features"][0]["properties"].update({"upperLevelUnit": "x"}))

    def test_a_different_file_is_refused_until_reviewed(self):
        # revision-terra-aperta-aee917e.md, change 4: a new answer used to pass with the control's fixed edition.
        other = self.other()
        with tempfile.TemporaryDirectory() as t:
            with self.assertRaisesRegex(ValueError, "differs from the control"):
                b.luena_from_ign(other, "u", "2026-12-20T00:00:00Z", Path(t))
            with self.assertRaises(ValueError):                    # a review of other bytes does not count
                b.luena_from_ign(other, "u", "2026-12-20T00:00:00Z", Path(t), "0" * 64, "x")
            with self.assertRaises(ValueError):                    # nor a hash without its edition
                b.luena_from_ign(other, "u", "2026-12-20T00:00:00Z", Path(t), b.sha256(other), None)
            rec = b.luena_from_ign(other, "u", "2026-12-20T00:00:00Z", Path(t), b.sha256(other),
                                   "Divisiones Administrativas de España, revisión 2027-01-15")
            self.assertFalse(rec["control"]["same_bytes"])
            self.assertIn("revisada", rec["control"]["note"])
            self.assertEqual(rec["edition"], "Divisiones Administrativas de España, revisión 2027-01-15")
            self.assertEqual(list(Path(t).iterdir()), [], "nothing written before commit")

    def published(self, out: Path) -> dict:
        b.commit(out, {"es-luena": b.luena_from_ign(self.raw, b.luena_url(), "2026-12-19T09:33:35Z", out)})
        return {f.name: f.read_bytes() for f in out.iterdir()}

    def run_main(self, t: Path, out: Path, answer: bytes, *extra: str) -> None:
        with mock.patch.object(b, "fetch", lambda url, raw, name: (answer, "2026-12-20T00:00:00Z")):
            b.main(["--raw", str(t / "raw"), "--out", str(out), *extra])

    def test_a_refused_download_keeps_the_published_files(self):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t); out = t / "territorios"
            before = self.published(out)
            self.assertEqual(sorted(before), ["fuentes.json", "luena.dibujo.json", "luena.json"])
            with self.assertRaises(ValueError):
                self.run_main(t, out, self.other())
            self.assertEqual({f.name: f.read_bytes() for f in out.iterdir()}, before)

    def test_an_area_check_failing_keeps_the_published_files(self):
        # build_area used to write before the area was compared: the check now runs before any file changes.
        with tempfile.TemporaryDirectory() as t:
            t = Path(t); out = t / "territorios"
            before = self.published(out)
            def refuse(rec, expected, tol):
                raise ValueError(f"{rec['id']}: area check failed")
            with mock.patch.object(b, "_close", refuse), self.assertRaisesRegex(ValueError, "area check"):
                self.run_main(t, out, self.raw)
            self.assertEqual({f.name: f.read_bytes() for f in out.iterdir()}, before)

    def test_a_later_area_failing_keeps_luena_unchanged_too(self):
        # One run, one publication: Luena passing does not get written if Saint-Germain then fails.
        with tempfile.TemporaryDirectory() as t:
            t = Path(t); out = t / "territorios"
            before = self.published(out)
            with mock.patch.object(b, "build_saint_germain", side_effect=ValueError("saint-germain refused")), \
                    self.assertRaisesRegex(ValueError, "saint-germain"):
                self.run_main(t, out, self.raw)
            self.assertEqual({f.name: f.read_bytes() for f in out.iterdir()}, before)

    def test_review_flags_go_together(self):
        with tempfile.TemporaryDirectory() as t, self.assertRaises(SystemExit):
            b.main(["--raw", t, "--out", t, "--luena-reviewed-sha256", "0" * 64])

    def test_anything_but_luena_is_refused(self):
        for change in (lambda fc: fc["features"].append(fc["features"][0]),
                       lambda fc: fc.update(features=[]),
                       lambda fc: fc["features"][0].update(id="AU_ADMINISTRATIVEUNIT_34063939040"),
                       lambda fc: fc["features"][0]["properties"].update(nationalCode="34063939040"),
                       lambda fc: fc["features"][0]["properties"]["name"]["GeographicalName"]["spelling"]
                                    ["SpellingOfName"].update(text="Corvera de Toranzo")):
            with self.assertRaises(ValueError):
                b.from_ign_luena(self.edited(change))

    def test_swapped_axes_are_refused(self):
        def swap(fc):
            g = fc["features"][0]["geometry"]
            g["coordinates"] = [[[[y, x] for x, y in r] for r in p] for p in g["coordinates"]]
        polys, _ = b.from_ign_luena(self.edited(swap))
        with self.assertRaises(ValueError):
            b._within(polys, (-4.0, 43.0, -3.6, 43.3))

    def test_requested_by_identifier_never_by_position(self):
        u = b.luena_url()
        self.assertIn("resourceID=AU_ADMINISTRATIVEUNIT_34063939039", u)
        self.assertIn("srsName=EPSG%3A4326", u)
        self.assertNotRegex(u, r"BBOX|bbox|lat|lon|POINT")


class LuenaCommit(unittest.TestCase):
    """revision-terra-aperta-0619a41.md, change 2: the files and fuentes.json are published together or not at
    all. A write error in any replacement restores the folder as it was, temporaries included."""

    def setUp(self):
        self.raw = (Path(__file__).with_name("fixtures") / "ign-luena-34063939039.geojson").read_bytes()
        fc = json.loads(self.raw)
        g = fc["features"][0]["geometry"]
        g["coordinates"] = [[[[x + 0.00001, y] for x, y in r] for r in p] for p in g["coordinates"]]
        self.shifted = json.dumps(fc).encode()

    def rec(self, data: bytes, out: Path) -> dict:
        if data == self.raw:
            return b.luena_from_ign(data, "u", "2026-12-19T09:33:35Z", out)
        return b.luena_from_ign(data, "u", "2026-12-20T00:00:00Z", out, b.sha256(data), "edición de prueba")

    @staticmethod
    def folder(out: Path) -> dict:
        return {f.name: f.read_bytes() for f in out.iterdir()} if out.exists() else {}

    def failing(self, n: int):
        real, calls = os.replace, {"n": 0}
        def replace(src, dst):
            calls["n"] += 1
            if calls["n"] == n:
                raise PermissionError(f"injected on replacement {n}")
            return real(src, dst)
        return mock.patch.object(b.os, "replace", replace)

    def test_a_write_error_restores_the_folder(self):
        # three replacements: luena.json, luena.dibujo.json, fuentes.json; the second and the last fail
        for existing in (True, False):
            for n in (2, 3):
                with self.subTest(existing=existing, failing=n), tempfile.TemporaryDirectory() as t:
                    out = Path(t) / "territorios"
                    if existing:
                        b.commit(out, {"es-luena": self.rec(self.raw, out)})
                    before = self.folder(out)
                    with self.failing(n), self.assertRaises(PermissionError):
                        b.commit(out, {"es-luena": self.rec(self.shifted, out)})
                    self.assertEqual(self.folder(out), before)

    def test_a_wrong_hash_on_disk_restores_the_folder(self):
        real = os.replace
        def corrupt(src, dst):
            real(src, dst)
            if Path(dst).name == "luena.json":
                Path(dst).write_bytes(b"{}")
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / "territorios"
            b.commit(out, {"es-luena": self.rec(self.raw, out)})
            before = self.folder(out)
            with mock.patch.object(b.os, "replace", corrupt), self.assertRaisesRegex(ValueError, "luena.json"):
                b.commit(out, {"es-luena": self.rec(self.shifted, out)})
            self.assertEqual(self.folder(out), before)

    def test_a_failed_restore_still_removes_temporaries_and_says_so(self):
        # revision-terra-aperta-03ee66d.md, change 2: a second failure while restoring must not stop the cleanup
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / "territorios"
            b.commit(out, {"es-luena": self.rec(self.raw, out)})
            real_write = Path.write_bytes
            def write(path, data):
                if path.name == "luena.json":          # the restore of the first file swapped in
                    raise OSError("disk refuses the original")
                return real_write(path, data)
            with self.failing(3), mock.patch.object(Path, "write_bytes", write), \
                    self.assertRaises(PermissionError) as raised:
                b.commit(out, {"es-luena": self.rec(self.shifted, out)})
            self.assertIn("not restored: luena.json", " ".join(raised.exception.__notes__))
            self.assertEqual([f.name for f in out.iterdir() if f.name.endswith(".tmp")], [])

    def test_published_files_match_their_provenance(self):
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / "territorios"
            b.commit(out, {"es-luena": self.rec(self.shifted, out)})
            rec = json.loads((out / "fuentes.json").read_text(encoding="utf-8"))["areas"]["es-luena"]
            for f in rec["files"].values():
                self.assertEqual(hashlib.sha256((out.parent / f["path"]).read_bytes()).hexdigest(), f["sha256"])
            self.assertEqual(sorted(self.folder(out)), ["fuentes.json", "luena.dibujo.json", "luena.json"])


class LuenaFile(unittest.TestCase):
    """The path for the file Pablo downloads from the CNIG himself."""
    layer = b.LUENA_CNIG["layer"]

    def make(self, folder: Path, records) -> Path:
        src = folder / "SHP_ETRS89" / self.layer
        src.mkdir(parents=True)
        write_shapefile(src, self.layer, records)
        z = folder / "lineas_limite.zip"
        with zipfile.ZipFile(z, "w") as zf:
            for f in src.iterdir():
                zf.write(f, f"SHP_ETRS89/{self.layer}/{f.name}")
            zf.writestr("README.txt", "not a layer")
        return z

    def records(self):
        luena = [ring(-3.95, 43.05, -3.75, 43.2), ring(-3.9, 43.1, -3.85, 43.15, clockwise=False)]  # with a hole
        other = [ring(-3.75, 43.05, -3.6, 43.2)]
        return [({"NATCODE": "34063939039", "NAMEUNIT": "Luena"}, luena),
                ({"NATCODE": "34063939012", "NAMEUNIT": "Otro"}, other)]

    def test_ingest_zip_folder_and_shp(self):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            z = self.make(t, self.records())
            for path in (z, t / "SHP_ETRS89", t / "SHP_ETRS89" / self.layer / f"{self.layer}.shp"):
                polys, row, prj = b.from_cnig(path)
                self.assertEqual(row["NAMEUNIT"], "Luena")
                self.assertIn("ETRS", prj)
                self.assertEqual(len(polys), 1)
                self.assertEqual(len(polys[0]), 2)                  # outer ring and its hole
                self.assertGreater(b._signed_area(polys[0][0]), 0)  # GeoJSON: exterior counter-clockwise
                self.assertLess(b._signed_area(polys[0][1]), 0)

    def test_build_writes_files_and_provenance(self):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            z = self.make(t, self.records())
            out = t / "docs" / "territorios"
            b.main(["--raw", str(t / "raw"), "--out", str(out), "--skip-download", "--luena-file", str(z),
                    "--luena-edition", "Límites y Unidades Administrativas Actuales (prueba)",
                    "--luena-downloaded", "2026-12-19"])
            rec = json.loads((out / "fuentes.json").read_text(encoding="utf-8"))["areas"]["es-luena"]
            self.assertEqual(rec["status"], "verified")
            self.assertEqual(rec["raw_sha256"], hashlib.sha256(z.read_bytes()).hexdigest())
            self.assertEqual(rec["uncertainty_m"], 40)
            self.assertEqual(rec["producer_record"]["NATCODE"], "34063939039")
            for k in REQUIRED:
                self.assertIn(k, rec)
            full = json.loads((out / "luena.json").read_text(encoding="utf-8"))
            self.assertEqual(full["geometry"]["type"], "MultiPolygon")
            self.assertTrue((out / "luena.dibujo.json").exists())
            # the others were not built here: pending, never invented
            areas = json.loads((out / "fuentes.json").read_text(encoding="utf-8"))["areas"]
            self.assertEqual(areas["fr-saint-germain"]["status"], "pending")

    def test_requires_edition_and_date(self):
        with tempfile.TemporaryDirectory() as t, self.assertRaises(SystemExit):
            b.main(["--raw", t, "--out", t, "--skip-download", "--luena-file", str(Path(t) / "x.zip")])

    def test_zero_or_two_records_for_39039_are_errors(self):
        with tempfile.TemporaryDirectory() as t:
            recs = self.records()
            z = self.make(Path(t), [recs[1]])
            with self.assertRaises(ValueError):
                b.from_cnig(z)
        with tempfile.TemporaryDirectory() as t:
            recs = self.records()
            z = self.make(Path(t), [recs[0], recs[0]])
            with self.assertRaises(ValueError):
                b.from_cnig(z)

    def test_missing_layer(self):
        with tempfile.TemporaryDirectory() as t:
            z = Path(t) / "empty.zip"
            with zipfile.ZipFile(z, "w") as zf:
                zf.writestr("x.txt", "")
            with self.assertRaises(FileNotFoundError):
                b.from_cnig(z)


@unittest.skipUnless(GEO, "shapely and pyproj not installed")
class PasVerification(unittest.TestCase):
    """verify_pas on synthetic polygons: eight bodies side by side, plus the ría that must stay out."""

    def features(self, codes, width=0.02):
        feats = []
        for i, c in enumerate(codes):
            x = -4.0 + i * width
            feats.append({"properties": {"LocCodPH3": c},
                          "geometry": {"type": "Polygon", "coordinates": [ring(x, 43.0, x + width, 43.1, False)]}})
        return feats

    def expected(self, codes):
        polys = [f["geometry"]["coordinates"] for f in self.features(codes)]
        from shapely.geometry import shape
        from shapely.ops import unary_union
        from shapely.geometry import mapping
        u = unary_union([shape({"type": "Polygon", "coordinates": p}) for p in polys])
        return b.area_km2(b.as_multipolygon(mapping(u)))

    def test_union_of_exactly_the_eight_codes(self):
        feats = self.features(b.PAS_RIVER + b.PAS_EXCLUDED)
        km2 = self.expected(b.PAS_RIVER)
        res = b.verify_pas(feats, expected_km2=km2)
        self.assertEqual(res["codes"], sorted(b.PAS_RIVER))
        self.assertEqual(res["excluded_present"], ["ES092MAT000140"])
        self.assertEqual(res["km2"], round(km2, 1))
        # the ría would add area: had it entered, the check would fail
        self.assertGreater(self.expected(b.PAS_RIVER + b.PAS_EXCLUDED), km2 + 1)

    def test_missing_or_duplicated_code(self):
        with self.assertRaisesRegex(ValueError, "eight"):
            b.verify_pas(self.features(b.PAS_RIVER[:7]), expected_km2=1)
        with self.assertRaisesRegex(ValueError, "duplicated"):
            b.verify_pas(self.features(b.PAS_RIVER + b.PAS_RIVER[:1]), expected_km2=1)

    def test_area_must_round_to_the_expected(self):
        with self.assertRaisesRegex(ValueError, "does not round"):
            b.verify_pas(self.features(b.PAS_RIVER), expected_km2=b.PAS_RIVER_KM2)

    def test_invalid_geometry(self):
        feats = self.features(b.PAS_RIVER)
        feats[0]["geometry"]["coordinates"] = [[[-4, 43], [-3.98, 43.1], [-3.98, 43], [-4, 43.1], [-4, 43]]]  # bow tie
        with self.assertRaisesRegex(ValueError, "invalid"):
            b.verify_pas(feats, expected_km2=self.expected(b.PAS_RIVER))

    def test_the_default_target_is_the_river_geometry(self):
        self.assertEqual(b.PAS_RIVER_KM2, 619.3)
        self.assertEqual(len(set(b.PAS_RIVER)), 8)
        self.assertNotIn("ES092MAT000140", b.PAS_RIVER)


@unittest.skipUnless(shutil.which("node"), "node not installed")
class Script(unittest.TestCase):
    def test_resolver_of_aqui_js(self):
        out = subprocess.run(["node", str(Path(__file__).with_name("aqui.test.js"))],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)


if __name__ == "__main__":
    unittest.main()
