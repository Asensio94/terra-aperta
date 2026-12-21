"""Regression tests for findings 1-6 of informe/REVISION-VIRIDITAS.md (section 3). Each fails without its correction.

Inputs: the synthetic campaign of the design package (terra/viriditas/casos) and this team's synthetic fixtures
(tests/viriditas/SINTETICO_*). No scientific value is introduced here.
"""
import contextlib
import io
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from terra.viriditas import cli, forecast, messages, report_doc, satellite
from terra.viriditas.validation import Dataset, Issue

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "terra" / "viriditas" / "casos"
DATA = ROOT / "tests" / "viriditas"


def run(*argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = cli.main(list(argv))
        except SystemExit as stop:
            code = stop.code
    return code, out.getvalue(), err.getvalue()


class Finding1WarningText(unittest.TestCase):
    CODES = ("motivo_i_sin_i", "estado_sin_foto", "franja_sin_series", "tercera_mismo_lector")

    def test_generic_text_for_codes_with_parameters(self):
        for code in self.CODES:
            for lang in ("es", "fr"):
                text = messages.generic_reason(code, lang)
                self.assertTrue(text, (code, lang))
                self.assertNotIn("{", text)

    def test_report_keeps_the_text_and_the_table_cell(self):
        ds = Dataset.from_dir(CASES)
        issues = [Issue("aviso", "motivo_i_sin_i", "visitas", 2, "V001", {"estado": "B"}),
                  Issue("aviso", "estado_sin_foto", "visitas", 3, "V002", {"estado": "C"}),
                  Issue("aviso", "franja_sin_series", "predicciones", 2, "P-01", {"region": "PAS", "franja": "baja"})]
        ds.warnings = lambda: issues
        for lang in ("es", "fr"):
            report = report_doc.build_report(ds, lang=lang, level="agregado")
            texts = report["validacion"]["avisos_texto"]
            self.assertEqual(sorted(texts), sorted(report["validacion"]["avisos_por_codigo"]))
            self.assertTrue(all(texts.values()), texts)
            self.assertNotIn("V001", json.dumps(texts))
            md = report_doc.render_markdown(report) if hasattr(report_doc, "render_markdown") else None
            if md is not None:
                self.assertNotRegex(md, r"\| motivo_i_sin_i \| 1 \| *\|")


class Finding2ThresholdEnd(unittest.TestCase):
    BASE = dict(base_c=5.0, start="2027-03-01", emitted="2027-03-04T10:00")

    def daily(self):
        return forecast.read_daily_csv(DATA / "SINTETICO_meteo_diaria.csv")

    def test_end_bounds_the_search(self):
        # running sum 1.0, 1.0, 5.5, 7.5, 10.5: threshold 5.5 is reached on 03-03 only if 03-03 is in range
        free = forecast.threshold_date(self.daily(), threshold=5.5, **self.BASE)
        self.assertEqual(free["date"], "2027-03-03")
        cut = forecast.threshold_date(self.daily(), threshold=5.5, end="2027-03-02", **self.BASE)
        self.assertEqual((cut["date"], cut["why_not"], cut["sum"]), (None, "umbral_no_alcanzado", 1.0))
        self.assertEqual(forecast.threshold_date(self.daily(), threshold=5.5, end="2027-03-03", **self.BASE)["date"], "2027-03-03")
        with self.assertRaises(ValueError):
            forecast.threshold_date(self.daily(), threshold=5.5, end="2027-02-01", **self.BASE)

    def test_cli_passes_fin(self):
        series = str(DATA / "SINTETICO_meteo_diaria.csv")
        argv = ("grados-dia", series, "--base-c", "5", "--inicio", "2027-03-01", "--emitida", "2027-03-04T10:00",
                "--umbral", "5.5", "--json")
        code, out, _ = run(*argv, "--fin", "2027-03-02")
        self.assertEqual(code, 0)
        self.assertIsNone(json.loads(out)["threshold_date"]["date"])
        code, out, _ = run(*argv)
        self.assertEqual(json.loads(out)["threshold_date"]["date"], "2027-03-03")


class Finding3SealByRegion(unittest.TestCase):
    CONFIG = {"version": "ficticio-0", "form": "thermal_sum", "base_c": 5.0, "start": "2027-02-01", "threshold": 150.0,
              "source": "AEMET (ficticio)"}

    def dataset_with_prediction_in_other_region(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp, True)
        for f in CASES.glob("*.csv"):
            shutil.copy(f, tmp / f.name)
        path = tmp / "FICTICIO_predicciones.csv"
        lines = path.read_text(encoding="utf-8").splitlines()
        lines[1] = lines[1].replace(",PAS,baja,", ",SGL,unica,", 1)            # P-01 now belongs to the replica region
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return Dataset.from_dir(tmp)

    def test_first_visit_is_per_region(self):
        ds = self.dataset_with_prediction_in_other_region()
        self.assertTrue(ds.valid, [i.text() for i in ds.errors()])
        first = forecast._first_visit_by_region(ds)[0]
        self.assertEqual((first("PAS"), first("SGL")), ("2027-03-29", "2027-04-01"))
        # sealed after the first visit of PAS but before the first visit of SGL
        sealed = forecast.seal(self.CONFIG, sealed_at="2027-03-30T09:00")
        result = forecast.evaluate_predictions(ds, sealed)
        p01 = next(p for p in result["predicciones"] if p["prediccion_id"] == "P-01")
        self.assertNotIn("sello_tardio", p01["motivos_exclusion"])
        self.assertEqual(result["sello"]["primera_visita_por_region"], {"PAS": "2027-03-29", "SGL": "2027-04-01"})
        late = forecast.seal(self.CONFIG, sealed_at="2027-04-01T08:00")
        p01 = next(p for p in forecast.evaluate_predictions(ds, late)["predicciones"] if p["prediccion_id"] == "P-01")
        self.assertIn("sello_tardio", p01["motivos_exclusion"])


class Finding4SyntheticUndeclared(unittest.TestCase):
    def scene(self):
        return json.loads((DATA / "SINTETICO_escena_rodal.json").read_text(encoding="utf-8-sig"))

    def test_missing_key_is_undetermined_never_real(self):
        scene = self.scene()
        scene.pop("synthetic", None)
        self.assertEqual(satellite.stand_index(scene, index="NDVI")["synthetic"], "sin_determinar")
        self.assertEqual(satellite.stand_index({**scene, "synthetic": None}, index="NDVI")["synthetic"], "sin_determinar")

    def test_declared_values_are_kept(self):
        scene = self.scene()
        self.assertIs(satellite.stand_index({**scene, "synthetic": True}, index="NDVI")["synthetic"], True)
        self.assertIs(satellite.stand_index({**scene, "synthetic": False}, index="NDVI")["synthetic"], False)


class Finding5LegacyIntervalsCorrections(unittest.TestCase):
    def test_legacy_syntax_applies_the_corrections(self):
        visits, shifts = str(CASES / "FICTICIO_visitas.csv"), str(CASES / "FICTICIO_turnos.csv")
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp, True)
        entry = json.loads((DATA / "SINTETICO_correcciones.json").read_text(encoding="utf-8"))
        entry["correcciones"][0].update(valor_anterior="D", valor_nuevo="C")      # V010 of the package is D
        (tmp / "corr.json").write_text(json.dumps(entry), encoding="utf-8")
        corr = str(tmp / "corr.json")
        _, plain, _ = run("intervalos", visits, shifts, "--csv")
        code, legacy, err = run("intervalos", visits, shifts, "--csv", "--correcciones", corr)
        self.assertEqual(code, 0, err)
        code, folder, err = run("intervalos", str(CASES), "--csv", "--correcciones", corr)
        self.assertEqual(code, 0, err)
        self.assertNotEqual(legacy, plain)
        self.assertEqual(legacy.splitlines()[0], folder.splitlines()[0])


class Finding6HueckoReasons(unittest.TestCase):
    def test_aggregate_keeps_counts_by_closed_category(self):
        ds = Dataset.from_dir(CASES)
        full = report_doc.build_report(ds, level="privado")
        for level in ("agregado", "privado"):
            report = report_doc.build_report(ds, level=level)
            for stand, original in zip(report["satelite"], full["satelite"]):
                self.assertIsInstance(stand["motivos_hueco"], dict)
                self.assertEqual(stand["motivos_hueco"], original["motivos_hueco"])
        self.assertEqual(report_doc.build_report(ds, level="agregado")["satelite"][0]["motivos_hueco"], {"nube": 1})


if __name__ == "__main__":
    unittest.main()
