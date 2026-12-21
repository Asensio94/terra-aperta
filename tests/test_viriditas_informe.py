"""Viriditas reproducible report (Spanish and French, Markdown and JSON) and the command line python -m terra.viriditas.

Inputs: the synthetic campaign of the design package (terra/viriditas/casos) and this team's synthetic fixtures
(tests/viriditas/SINTETICO_*). Expected counts are the ones worked out by hand in tests/test_viriditas_analisis.py.
"""
import contextlib
import csv
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from terra.viriditas import cli, forecast, report_doc, schema
from terra.viriditas.validation import Dataset, ValidationError

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "terra" / "viriditas" / "casos"
DATA = ROOT / "tests" / "viriditas"
KINDS = ("series", "turnos", "visitas", "fotos", "segunda_lectura", "predicciones", "satelite_rodal")
INDIVIDUAL = re.compile(r"\bV\d{3}\b|OBS-\d|F-PAS|F-SGL|\bF\d{3}[GD]\b|niebla|rama rota|\bP[BMAU0]\b")


def package():
    return Dataset.from_dir(CASES)


def run(*argv):
    """Runs the command line in process; returns (exit code, stdout, stderr)."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = cli.main(list(argv))
        except SystemExit as stop:
            code = stop.code
    return code, out.getvalue(), err.getvalue()


def real_campaign(folder: Path) -> Path:
    """The Pas rows of the synthetic campaign without the fictitious prefixes: stands in for «real» data in tests only."""
    for kind in KINDS:
        with (CASES / f"FICTICIO_{kind}.csv").open(encoding="utf-8", newline="") as fh:
            rows = list(csv.DictReader(fh))
        for r in rows:
            for col in ("serie_id", "serie_previa"):
                if r.get(col):
                    r[col] = r[col][2:]
        gone = {"V039", "V040", "V041"}
        rows = [r for r in rows if not r.get("serie_id", "").startswith("SGL") and r.get("visita_id") not in gone]
        with (folder / f"{kind}.csv").open("w", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=schema.TEMPLATES[kind], lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
    return folder


class Report(unittest.TestCase):
    def build(self, **kw):
        return report_doc.build_report(package(), **kw)

    def test_both_languages_carry_the_synthetic_label_at_the_top(self):
        es = report_doc.render(self.build(lang="es"), "md")
        fr = report_doc.render(self.build(lang="fr"), "md")
        self.assertIn("DATOS SINTÉTICOS (FICTICIOS)", "\n".join(es.splitlines()[:4]))
        self.assertIn("DONNÉES SYNTHÉTIQUES (FICTIVES)", "\n".join(fr.splitlines()[:4]))
        self.assertTrue(es.startswith("# Viriditas · Informe de campaña\n"))
        self.assertTrue(fr.startswith("# Viriditas · Rapport de campagne\n"))
        for lang in ("es", "fr"):
            data = json.loads(report_doc.render(self.build(lang=lang), "json"))
            self.assertEqual((data["datos"], data["idioma"]), ("sinteticos", lang))
            self.assertTrue(data["rotulo"])

    def test_the_french_report_is_in_french(self):
        fr = report_doc.render(self.build(lang="fr"), "md")
        for spanish in ("Franja", "Turnos previstos", "Retenidas", "Segunda lectura", "Límites", "Rodal", "censura izquierda",
                        "Exclusiones", "no definida", "retroceso", "helada"):
            self.assertNotIn(spanish, fr, spanish)
        for french in ("Tranche", "Créneaux prévus", "Retenues", "Seconde lecture à l’aveugle", "Limites", "Peuplement",
                       "Censure à gauche", "Aucune date n’est imputée", "recul", "gel"):
            self.assertIn(french, fr, french)
        self.assertEqual(len(report_doc.render(self.build(lang="es"), "md").splitlines()), len(fr.splitlines()))

    def test_every_text_exists_in_both_languages(self):
        for name, table in (("TEXT", report_doc.TEXT), ("VALUE", report_doc.VALUE)):
            for key, pair in table.items():
                self.assertEqual(len(pair), 2, f"{name}.{key}")
                self.assertTrue(pair[0].strip() and pair[1].strip(), f"{name}.{key}")
        self.assertTrue(all(len(pair) == 2 for pair in report_doc.LIMITS))

    def test_protocol_version_engine_version_and_open_status(self):
        data = self.build()
        self.assertEqual(data["protocolo"], {"version": "1.0", "estado": "para_revision_no_registrado_ni_sellado", "sello": None})
        self.assertEqual(data["motor"], {"nombre": "terra.viriditas", "version": schema.ENGINE_VERSION})
        md = report_doc.render(data, "md")
        self.assertIn("Protocolo: versión 1.0 · estado: para revisión; no registrado ni sellado", md)

    def test_a_local_seal_is_shown_as_internal_never_as_a_public_registration(self):
        sealed = forecast.seal({"version": "ficticio-0", "base_c": 5.0}, sealed_at="2027-03-01T09:00")
        data = self.build(sealed=sealed)
        self.assertEqual(data["protocolo"]["estado"], "sellado_localmente")
        self.assertEqual(data["protocolo"]["sello"]["sha256"], sealed["sha256"])
        md = report_doc.render(data, "md")
        self.assertIn("sello interno, no es un registro público", md)
        self.assertIn(sealed["sha256"], md)

    def test_manifest_lists_every_file_with_rows_size_and_sha256(self):
        m = self.build()["manifiesto"]
        self.assertEqual([f["intercambio"] for f in m["archivos"]], list(KINDS))
        for f in m["archivos"]:
            raw = (CASES / f["nombre"]).read_bytes()
            self.assertEqual((f["bytes"], f["sha256"]), (len(raw), hashlib.sha256(raw).hexdigest()), f["nombre"])
        self.assertEqual({f["intercambio"]: f["filas"] for f in m["archivos"]},
                         {"series": 11, "turnos": 41, "visitas": 37, "fotos": 68, "segunda_lectura": 8, "predicciones": 2, "satelite_rodal": 3})
        self.assertEqual(m["no_aportados"], ["intervalos"])
        self.assertEqual(m["no_leidos"], ["FICTICIO_esperado_intervalos.csv"])
        self.assertRegex(m["huella_conjunto"], r"^[0-9a-f]{64}$")
        md = report_doc.render(self.build(), "md")
        for f in m["archivos"]:
            self.assertIn(f["sha256"], md)

    def test_the_set_fingerprint_follows_the_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            for kind in KINDS:
                (Path(tmp) / f"FICTICIO_{kind}.csv").write_bytes((CASES / f"FICTICIO_{kind}.csv").read_bytes())
            same = report_doc.build_report(Dataset.from_dir(tmp))["manifiesto"]["huella_conjunto"]
            self.assertEqual(same, self.build()["manifiesto"]["huella_conjunto"])
            turns = Path(tmp) / "FICTICIO_turnos.csv"
            turns.write_text(turns.read_text(encoding="utf-8").replace("sin observador disponible", "camino cerrado", 1), encoding="utf-8")
            self.assertNotEqual(report_doc.build_report(Dataset.from_dir(tmp))["manifiesto"]["huella_conjunto"], same)

    def test_same_files_same_bytes_and_no_clock_or_path(self):
        for fmt in ("md", "json"):
            for lang in ("es", "fr"):
                one = report_doc.render(report_doc.build_report(package(), lang=lang), fmt)
                two = report_doc.render(report_doc.build_report(package(), lang=lang), fmt)
                self.assertEqual(one, two)
                self.assertNotIn(str(ROOT), one)
                self.assertNotRegex(one, r"[A-Z]:\\\\|/Users/|/home/")
                self.assertNotRegex(one, r"20(2[0-6]|2[89]|[3-9]\d)-\d\d-\d\d")     # no date but the synthetic 2027 season
        self.assertIsNone(self.build()["fecha_informe"])
        dated = report_doc.render(self.build(date="2026-12-20"), "md")
        self.assertIn("- Fecha del informe: 2026-12-20", dated)

    def test_effort_and_intervals_by_band_as_worked_out_by_hand(self):
        md = report_doc.render(self.build(), "md")
        # band | series (universe) | trees | substitutes | held | eligible | complete | left | right | no information | widths
        self.assertIn("| baja | 3 | 3 | 0 | 1 | 2 | 1 | 1 | 0 | 0 | 7 |", md)
        self.assertIn("| media | 2 | 2 | 1 | 0 | 2 | 1 | 0 | 1 | 0 | 3 |", md)
        self.assertIn("| alta | 4 | 4 | 0 | 1 | 3 | 1 | 0 | 1 | 1 | 7 |", md)
        self.assertIn("| unica | 1 | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 3 |", md)
        # band | turns | visited | SV | pending | visits | valid | I | origin | minutes (visits with data)
        self.assertIn("| baja | 10 | 9 | 1 | 0 | 9 | 9 | 0 | 9 / 0 / 0 | 72 (9) |", md)
        self.assertIn("| media | 11 | 11 | 0 | 0 | 11 | 9 | 2 | 11 / 0 / 0 | 88 (11) |", md)
        self.assertIn("| alta | 17 | 14 | 3 | 0 | 14 | 12 | 2 | 14 / 0 / 0 | 112 (14) |", md)
        self.assertIn("Universo: series de la franja que no son sustitutas. Denominador: series elegibles", md)
        self.assertIn("Lecturas: 7 · Acuerdos: 6 · % de acuerdo: 85.7 · Kappa de Cohen: 0.8", md)
        self.assertIn("Kappa de Cohen: no definida (una sola categoría)", md)
        self.assertIn("Emitidas: 2 · Válidas: 1 · Excluidas: 1", md)
        self.assertIn("| P-01 | PAS / baja | 2027-03-20T10:00 | 2027-04-10 | válida | 1 / 1 | 0 / 1 | 0, 12 | 1 / 0 |", md)

    def test_exclusions_are_listed_with_their_counts(self):
        x = {(e["region"], e["que"]): e for e in self.build()["exclusiones"]}
        self.assertEqual(x[("PAS", "series_retenidas")]["n"], 2)
        self.assertEqual(x[("PAS", "series_retenidas")]["detalle"], {"incoherencia_post_d": 1, "retroceso": 1})
        self.assertEqual(x[("PAS", "series_sustitutas_aparte")]["n"], 1)
        self.assertEqual(x[("PAS", "series_sin_informacion")]["n"], 1)
        self.assertEqual(x[("PAS", "visitas_i")]["n"], 4)
        self.assertEqual(x[("PAS", "turnos_sv")]["n"], 4)
        self.assertEqual(x[("SGL", "series_retenidas")]["n"], 0)
        self.assertEqual((x[("", "predicciones_excluidas")]["n"], x[("", "predicciones_excluidas")]["detalle"]), (1, {"tardia": 1}))
        self.assertEqual(x[("", "escenas_de_satelite_sin_valor")]["n"], 2)
        self.assertEqual(x[("", "rodales_no_evaluables")]["n"], 1)
        md = report_doc.render(self.build(), "md")
        self.assertIn("## 9. Exclusiones y lo que queda aparte", md)
        self.assertIn("| PAS | series retenidas para segunda lectura | 2 |", md)

    def test_the_aggregated_report_holds_no_individual_record(self):
        for lang in ("es", "fr"):
            for fmt in ("md", "json"):
                text = report_doc.render(self.build(lang=lang), fmt)
                self.assertIsNone(INDIVIDUAL.search(text), INDIVIDUAL.search(text))
        data = self.build()
        self.assertNotIn("privado", data)
        self.assertEqual(data["concordancia"]["desacuerdos"], {"pendiente_tercera_lectura": 1})
        self.assertEqual(data["concordancia"]["retenidas_sin_segunda_lectura"], 1)

    def test_the_private_report_keeps_the_detail(self):
        data = self.build(level="privado")
        self.assertEqual(len(data["privado"]["intervalos"]), 11)
        md = report_doc.render(data, "md")
        self.assertIn("| F-PAS-B01 | (2027-04-05, 2027-04-12] | completo | (2027-04-05T10:30, 2027-04-12T10:30] | Europe/Madrid | 4 | 0 | 1 |", md)
        self.assertIn("| F-PAS-M02 | (2027-04-01, —) | censura derecha |", md)        # an open end is written open
        self.assertIn("| F-PAS-B02 | (—, 2027-03-29] | censura izquierda |", md)
        self.assertIn("| F-PAS-A04 | — | sin información |", md)
        self.assertIn("| niebla: rama no visible | 3 |", md)
        self.assertIn("F-PAS-B03 (V008, V009, V010)", md)
        self.assertIn("privado: copia completa, no sale del dispositivo", md)

    def test_real_data_are_never_labelled_fictitious_and_fictitious_never_real(self):
        with tempfile.TemporaryDirectory() as tmp:
            ds = Dataset.from_dir(real_campaign(Path(tmp)))
            self.assertEqual(ds.codes(), [])
            data = report_doc.build_report(ds)
            md = report_doc.render(data, "md")
            self.assertEqual((data["datos"], data["rotulo"]), ("reales", ""))
            # the only mention left is the standing limit about rehearsals, which is not a label on these data
            mentions = [line for line in md.splitlines() if re.search(r"(?i)sintétic|fictici|DEMOSTRACIÓN", line)]
            self.assertEqual(mentions, ["- Un ensayo con datos sintéticos no prueba el campo, un dispositivo ni una predicción futura."])
            self.assertEqual([r["region"] for r in data["resumen"]["regiones"]], ["PAS"])
        self.assertEqual(self.build()["datos"], "sinteticos")

    def test_no_report_over_rejected_data(self):
        ds = Dataset.load({"series": CASES / "FICTICIO_series.csv", "turnos": CASES / "FICTICIO_turnos.csv",
                           "visitas": CASES / "invalidos" / "i_sin_motivo.csv"})
        with self.assertRaises(ValidationError):
            report_doc.build_report(ds)
        with self.assertRaises(ValueError):
            self.build(lang="en")
        with self.assertRaises(ValueError):
            self.build(level="publico")

    def test_a_partial_campaign_reports_what_is_missing(self):
        ds = Dataset.load({"visitas": CASES / "FICTICIO_visitas.csv", "turnos": CASES / "FICTICIO_turnos.csv"})
        data = report_doc.build_report(ds)
        self.assertEqual(data["manifiesto"]["no_aportados"], ["series", "fotos", "segunda_lectura", "intervalos", "predicciones", "satelite_rodal"])
        self.assertIsNone(data["resumen"])
        self.assertIn("No aportado: series, fotos", report_doc.render(data, "md"))

    def test_limits_are_always_stated(self):
        for lang, phrase in (("es", "No se imputa ninguna fecha"), ("fr", "Aucune date n’est imputée")):
            data = self.build(lang=lang)
            self.assertEqual(len(data["limites"]), len(report_doc.LIMITS))
            self.assertIn(phrase, data["limites"][0])


SUBCOMMANDS = ("validar", "intervalos", "resumen", "concordancia", "predicciones", "satelite", "verdor", "grados-dia", "sellar",
               "informe", "seleccion-lectura", "plantillas", "vocabulario")


class CommandLine(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)

    def test_help_documents_every_subcommand(self):
        code, out, _ = run("--help")
        self.assertEqual(code, 0)
        for name in SUBCOMMANDS:
            self.assertRegex(out, rf"(?m)^\s+{name}\s", name)
        self.assertIn("no se imputa ninguna fecha", out)
        self.assertIn("aucune date n’est imputée", out)
        self.assertEqual(sorted(cli.COMMANDS), sorted(SUBCOMMANDS))
        for name in SUBCOMMANDS:
            code, out, _ = run(name, "--help")
            self.assertEqual(code, 0, name)
            self.assertIn(" / ", out, name)                       # Spanish / French
        self.assertEqual(run()[0], 0)                             # no arguments: the help, as before

    def test_required_scientific_parameters_are_documented_and_have_no_default(self):
        parser = cli.build_parser()
        sub = next(a for a in parser._actions if a.dest == "command").choices
        required = lambda name: sorted(a.dest for a in sub[name]._actions if a.required)     # noqa: E731
        self.assertEqual(required("grados-dia"), ["base_c", "emitida", "inicio", "serie"])
        self.assertEqual(required("verdor"), ["escena", "indice"])
        self.assertEqual(required("sellar"), ["config", "fecha"])
        self.assertEqual(required("seleccion-lectura"), ["proporcion", "semilla"])
        for name in ("grados-dia", "verdor", "sellar", "seleccion-lectura"):
            for action in sub[name]._actions:
                if action.dest in ("base_c", "inicio", "emitida", "umbral", "fin", "indice", "fraccion_minima", "fecha", "proporcion", "semilla"):
                    self.assertIsNone(action.default, f"{name} --{action.dest}")
        self.assertEqual(run("grados-dia", str(DATA / "SINTETICO_meteo_diaria.csv"), "--inicio", "2027-03-01",
                             "--emitida", "2027-03-04T10:00")[0], 2)
        self.assertEqual(run("verdor", str(DATA / "SINTETICO_escena_rodal.json"))[0], 2)

    def test_module_entry_point(self):
        done = subprocess.run([sys.executable, "-m", "terra.viriditas", "intervalos", "--csv"], cwd=ROOT, capture_output=True)
        self.assertEqual(done.returncode, 0, done.stderr.decode("utf-8", "replace"))
        self.assertEqual(done.stdout, (CASES / "FICTICIO_esperado_intervalos.csv").read_bytes())     # byte for byte, on any platform

    def test_validar(self):
        code, out, _ = run("validar", "--ejemplo")
        self.assertEqual(code, 0)
        self.assertIn("DATOS SINTÉTICOS (FICTICIOS)", out.splitlines()[0])
        self.assertIn("VÁLIDO: 0 error(es), 3 aviso(s).", out)
        code, out, _ = run("validar", "--ejemplo", "--lang", "fr")
        self.assertIn("VALIDE : 0 erreur(s), 3 avis.", out)
        code, out, _ = run("validar", "--ejemplo", "--visitas", str(CASES / "invalidos" / "sv_como_estado.csv"))
        self.assertEqual(code, 1)
        self.assertIn("ERROR [estado_sv] visitas.csv, línea 2, V001: SV no es un estado", out)
        self.assertIn("RECHAZADO", out)
        code, out, _ = run("validar", "--visitas", str(CASES / "invalidos" / "con_coordenadas.csv"), "--json")
        self.assertEqual(code, 1)
        data = json.loads(out)
        self.assertEqual((data["valido"], [e["codigo"] for e in data["errores"]]), (False, ["columna_prohibida_ubicacion"] * 2))
        self.assertEqual(run("validar")[0], 2)                                   # no data named: usage, not a silent default
        self.assertEqual(run("validar", str(self.tmp / "no-existe"))[0], 2)

    def test_intervalos_in_every_form(self):
        expected = (CASES / "FICTICIO_esperado_intervalos.csv").read_text(encoding="utf-8")
        self.assertEqual(run("intervalos", "--csv")[1], expected)
        self.assertEqual(run("intervalos", "--ejemplo", "--csv")[1], expected)
        self.assertEqual(run("intervalos", str(CASES), "--csv")[1], expected)
        legacy = run("intervalos", str(CASES / "FICTICIO_visitas.csv"), str(CASES / "FICTICIO_turnos.csv"), "--csv")
        self.assertEqual((legacy[0], sorted(legacy[1].splitlines())), (0, sorted(expected.splitlines())))
        code, out, _ = run("intervalos")
        self.assertTrue(out.startswith("# Viriditas · intervalos de D (datos ficticios)"))
        self.assertIn("F-PAS-B01 | (2027-04-05, 2027-04-12] | completo | no", out)
        self.assertIn("F-PAS-M02 | (2027-04-01, —) | censura_derecha | no", out)
        for argv in (("intervalos", "--lang", "fr"), ("intervalos", "--lang", "fr", "--ejemplo"),
                     ("intervalos", "--lang", "fr", str(CASES / "FICTICIO_visitas.csv"), str(CASES / "FICTICIO_turnos.csv"))):
            self.assertTrue(run(*argv)[1].startswith("# Viriditas · intervalles de D (données fictives)"), argv)
        code, out, _ = run("intervalos", "--lang", "fr", "--json")              # the language flag no longer depends on its position
        self.assertEqual(json.loads(out)["F-PAS-B01"]["primero_con_d"], "2027-04-12")
        code, _, err = run("intervalos", str(CASES / "invalidos" / "dano_en_estado.csv"), str(CASES / "FICTICIO_turnos.csv"))
        self.assertEqual(code, 1)
        self.assertIn("[estado_es_dano]", err)

    def test_intervalos_never_labels_real_series_as_fictitious(self):
        code, out, _ = run("intervalos", str(real_campaign(self.tmp)))
        self.assertEqual(code, 0)
        self.assertEqual(out.splitlines()[0], "# Viriditas · intervalos de D")
        self.assertIn("PAS-B01 | (2027-04-05, 2027-04-12] | completo | no", out)

    def test_informe_writes_a_new_file_and_never_overwrites(self):
        target = self.tmp / "informe.md"
        self.assertEqual(run("informe", "--ejemplo", "--lang", "fr", "--salida", str(target))[0], 0)
        text = target.read_text(encoding="utf-8")
        self.assertEqual(text, report_doc.render(report_doc.build_report(Dataset.from_dir(CASES), lang="fr"), "md"))
        self.assertNotIn(b"\r", target.read_bytes())
        code, _, err = run("informe", "--ejemplo", "--salida", str(target))
        self.assertEqual(code, 2)
        self.assertIn("no se sobrescribe", err)
        self.assertEqual(target.read_text(encoding="utf-8"), text)
        code, out, _ = run("informe", "--ejemplo", "--formato", "json", "--nivel", "privado", "--fecha", "2026-12-20")
        data = json.loads(out)
        self.assertEqual((code, data["nivel"], data["fecha_informe"], len(data["privado"]["intervalos"])), (0, "privado", "2026-12-20", 11))
        code, _, err = run("informe", "--ejemplo", "--visitas", str(CASES / "invalidos" / "i_sin_motivo.csv"))
        self.assertEqual(code, 1)
        self.assertIn("[i_sin_motivo]", err)
        self.assertIn("No se calcula nada sobre datos rechazados", err)

    def test_resumen_concordancia_predicciones_satelite(self):
        code, out, _ = run("resumen", "--ejemplo")
        data = json.loads(out)
        self.assertEqual((code, data["datos"], [r["region"] for r in data["regiones"]]), (0, "sinteticos", ["PAS", "SGL"]))
        data = json.loads(run("concordancia", "--ejemplo")[1])
        self.assertEqual((data["datos"], data["regiones"][0]["kappa"]), ("sinteticos", 0.8))
        data = json.loads(run("predicciones", "--ejemplo")[1])
        self.assertEqual((data["validas"], data["excluidas"]), (1, 1))
        data = json.loads(run("satelite", "--ejemplo")[1])
        self.assertEqual(([s["rodal_id"] for s in data["rodales"]], data["unidad"]), (["R-PAS-1", "R-PAS-3"], "rodal"))
        code, _, err = run("resumen", "--visitas", str(CASES / "FICTICIO_visitas.csv"), "--turnos", str(CASES / "FICTICIO_turnos.csv"))
        self.assertEqual(code, 2)
        self.assertIn("series.csv", err)

    def test_sellar_and_predicciones_with_a_seal(self):
        config = self.tmp / "modelo.json"
        config.write_text(json.dumps({"version": "ficticio-0", "form": "thermal_sum", "base_c": 5.0, "start": "2027-02-01",
                                      "threshold": 150.0}), encoding="utf-8")
        sealed = self.tmp / "sello.json"
        self.assertEqual(run("sellar", str(config), "--fecha", "2027-03-01T09:00", "--salida", str(sealed))[0], 0)
        self.assertTrue(forecast.verify_seal(json.loads(sealed.read_text(encoding="utf-8"))))
        self.assertEqual(run("sellar", str(config), "--fecha", "2027-03-01T09:00", "--salida", str(sealed))[0], 2)   # never overwritten
        data = json.loads(run("predicciones", "--ejemplo", "--sello", str(sealed))[1])
        self.assertEqual((data["sello"]["estado"], data["validas"]), ("verificado", 1))
        self.assertEqual(run("sellar", str(config))[0], 2)                       # the date of the seal is never assumed
        config.write_text(json.dumps({"version": "ficticio-0", "threshold": "[fijar]"}), encoding="utf-8")
        code, _, err = run("sellar", str(config), "--fecha", "2027-03-01T09:00")
        self.assertEqual(code, 1)
        self.assertIn("threshold", err)
        tampered = json.loads(sealed.read_text(encoding="utf-8"))
        tampered["config"]["base_c"] = 3.0
        (self.tmp / "falso.json").write_text(json.dumps(tampered), encoding="utf-8")
        self.assertEqual(run("predicciones", "--ejemplo", "--sello", str(self.tmp / "falso.json"))[0], 2)

    def test_grados_dia(self):
        series = str(DATA / "SINTETICO_meteo_diaria.csv")
        base = ("grados-dia", series, "--base-c", "5", "--inicio", "2027-03-01", "--emitida", "2027-03-04T10:00")
        code, out, _ = run(*base, "--umbral", "7")
        data = json.loads(out)
        self.assertEqual((code, data["sum"], data["days"], data["gaps"], data["threshold_date"]["date"]), (0, 10.5, 5, [], "2027-03-04"))
        self.assertRegex(data["inputs_sha256"], r"^[0-9a-f]{64}$")
        self.assertIn("sin calibración", data["calibration"])
        self.assertEqual(json.loads(run(*base, "--umbral", "7")[1])["inputs_sha256"], data["inputs_sha256"])
        self.assertNotEqual(json.loads(run(*base, "--umbral", "8")[1])["inputs_sha256"], data["inputs_sha256"])
        code, _, err = run("grados-dia", series, "--base-c", "5", "--inicio", "2027-03-01", "--emitida", "2027-03-03T10:00")
        self.assertEqual(code, 1)
        self.assertIn("leakage", err)

    def test_verdor(self):
        scene = str(DATA / "SINTETICO_escena_rodal.json")
        code, out, _ = run("verdor", scene, "--indice", "NDVI")
        data = json.loads(out)
        self.assertEqual((code, data["value_median"], data["clear_fraction"], data["pixels_stand"], data["synthetic"]), (0, 0.6, 0.4167, 12, True))
        data = json.loads(run("verdor", scene, "--indice", "ninguno")[1])
        self.assertEqual((data["value_median"], data["why_not"]), (None, "indice_sin_fijar"))
        data = json.loads(run("verdor", scene, "--indice", "NDVI", "--fraccion-minima", "0.5")[1])
        self.assertEqual(data["why_not"], "fraccion_despejada_insuficiente")
        broken = json.loads(Path(scene).read_text(encoding="utf-8"))
        broken["serie_id"] = "F-PAS-B01"
        (self.tmp / "escena.json").write_text(json.dumps(broken), encoding="utf-8")
        code, _, err = run("verdor", str(self.tmp / "escena.json"), "--indice", "NDVI")
        self.assertEqual(code, 1)
        self.assertIn("never assigned to a series or a bud", err)

    def test_seleccion_lectura(self):
        code, out, _ = run("seleccion-lectura", "--ejemplo", "--proporcion", "0.5", "--semilla", "ensayo-1")
        data = json.loads(out)
        self.assertEqual((code, data["datos"], len(data["para_lectura"])), (0, "sinteticos", len(data["clave_privada"])))
        self.assertEqual(run("seleccion-lectura", "--ejemplo", "--proporcion", "0.5")[0], 2)
        self.assertEqual(run("seleccion-lectura", "--ejemplo", "--semilla", "x")[0], 2)
        self.assertEqual(run("seleccion-lectura", "--ejemplo", "--proporcion", "2", "--semilla", "x")[0], 2)

    def test_plantillas_writes_the_eight_package_templates_and_never_overwrites(self):
        target = self.tmp / "nuevas"
        self.assertEqual(run("plantillas", str(target))[0], 0)
        self.assertEqual(sorted(p.name for p in target.iterdir()), sorted(f"{k}.csv" for k in schema.TEMPLATES))
        for kind in schema.TEMPLATES:
            self.assertEqual((target / f"{kind}.csv").read_bytes(), (DATA / "plantillas" / f"{kind}.csv").read_bytes(), kind)
        (target / "visitas.csv").write_text("mis datos\n", encoding="utf-8")
        code, _, err = run("plantillas", str(target))
        self.assertEqual(code, 2)
        self.assertEqual((target / "visitas.csv").read_text(encoding="utf-8"), "mis datos\n")
        self.assertEqual(Dataset.from_dir(self.tmp / "nuevas").codes(), ["archivo_ajeno"])

    def test_vocabulario(self):
        code, out, _ = run("vocabulario", "--json")
        data = json.loads(out)
        self.assertEqual((code, data["protocolo"], sorted(data["plantillas"])), (0, "1.0", sorted(schema.TEMPLATES)))
        self.assertEqual(data["vocabularios"]["visitas.estado"], {"valores": ["A", "B", "C", "D", "I"], "procedencia": "package"})
        self.assertEqual(data["vocabularios"]["visitas.origen"]["procedencia"], "engine")
        self.assertNotIn("SV", data["vocabularios"]["visitas.estado"]["valores"])
        self.assertEqual(data["regiones_desactivadas_para_trabajo_real"], ["SGL"])
        code, out, _ = run("vocabulario", "--lang", "fr")
        self.assertIn("Viriditas · dictionnaire · protocole 1.0", out)
        self.assertIn("visitas.csv", out)


if __name__ == "__main__":
    unittest.main()
