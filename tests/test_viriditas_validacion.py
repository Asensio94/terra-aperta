"""Viriditas exchanges: the eight templates of the design package, the design checks that apply to the engine, the ten
invalid cases of the package (each rejected for its own reason) and the import rules of ENCARGO-VIRIDITAS §4.

The package's synthetic examples are read from terra/viriditas/casos (a literal copy of
viriditas-2027/ejemplos-sinteticos) and its templates from tests/viriditas/plantillas (see tests/viriditas/LEEME.md).
Everything is synthetic: no row here is a field observation.
"""
import ast
import csv
import re
import string
import tempfile
import unittest
from pathlib import Path

from terra.viriditas import engine, schema
from terra.viriditas.messages import MESSAGES
from terra.viriditas.validation import Dataset, ValidationError, detect_kind

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "terra" / "viriditas" / "casos"
INVALID = CASES / "invalidos"
TEMPLATES = ROOT / "tests" / "viriditas" / "plantillas"
DESIGN = ROOT.parent / "terra-aperta-diseno" / "viriditas-2027"
KINDS = ("series", "turnos", "visitas", "fotos", "segunda_lectura", "predicciones", "satelite_rodal")


def read(path):
    with Path(path).open(encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh)
        return reader.fieldnames, list(reader)


def package_paths(**replace):
    paths = {k: CASES / f"FICTICIO_{k}.csv" for k in KINDS}
    paths.update(replace)
    return paths


class Workbench(unittest.TestCase):
    """Builds variations of the package's synthetic campaign in a temporary folder."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)

    def tables(self):
        return {k: read(CASES / f"FICTICIO_{k}.csv")[1] for k in KINDS}

    def write(self, tables, prefix="FICTICIO_", headers=None, folder=None):
        folder = folder or self.tmp
        for kind, rows in tables.items():
            header = (headers or {}).get(kind, list(schema.TEMPLATES[kind]))
            with (folder / f"{prefix}{kind}.csv").open("w", encoding="utf-8", newline="") as fh:
                w = csv.writer(fh, lineterminator="\n")
                w.writerow(header)
                for r in rows:
                    w.writerow([r.get(c, "") for c in header])
        return folder

    def campaign(self, change=None, **kw):
        tables = self.tables()
        if change:
            change(tables)
        return Dataset.from_dir(self.write(tables, **kw))

    def assertRejected(self, ds, code, kind=None):
        hits = [i for i in ds.errors() if i.code == code and (kind is None or i.kind == kind)]
        self.assertTrue(hits, f"expected error {code}; got {ds.codes()}")
        self.assertFalse(ds.valid)
        with self.assertRaises(ValidationError):
            ds.intervals()
        for lang in ("es", "fr"):
            self.assertTrue(hits[0].reason(lang).strip())
        return hits


class Templates(unittest.TestCase):
    """Design checks 1–17: the eight templates."""

    def test_the_engine_contract_is_the_eight_package_templates(self):
        files = sorted(p.name for p in TEMPLATES.glob("*.csv"))
        self.assertEqual(files, sorted(f"{k}.csv" for k in schema.TEMPLATES))
        self.assertEqual(len(files), 8)
        for kind, columns in schema.TEMPLATES.items():
            header, rows = read(TEMPLATES / f"{kind}.csv")
            self.assertEqual(tuple(header), columns, kind)
            self.assertEqual(rows, [], f"{kind}: the template is empty")
            self.assertEqual((TEMPLATES / f"{kind}.csv").read_text(encoding="utf-8"), schema.template_header(kind))

    def test_no_template_has_location_identity_or_imputation_columns(self):
        forbidden = re.compile(r"(lat|lon|coord|utm|gps|x_|y_|nombre|email|telefono|dia_central|punto_medio|imput)", re.I)
        for kind in schema.TEMPLATES:
            header, _ = read(TEMPLATES / f"{kind}.csv")
            self.assertEqual([c for c in header if forbidden.search(c)], [], kind)
            self.assertEqual([c for c in schema.TEMPLATES[kind] if schema.FORBIDDEN.search(c)], [], kind)

    def test_satellite_template_has_no_series_column(self):
        header, _ = read(TEMPLATES / "satelite_rodal.csv")
        for unit in ("serie_id", "visita_id", "arbol", "rama", "yema"):
            self.assertNotIn(unit, header)

    def test_every_empty_template_loads_as_a_valid_empty_exchange(self):
        ds = Dataset.load({k: TEMPLATES / f"{k}.csv" for k in schema.TEMPLATES})
        self.assertEqual(ds.codes(), [])
        self.assertEqual({k: len(ds.rows(k)) for k in schema.TEMPLATES}, {k: 0 for k in schema.TEMPLATES})

    def test_each_template_is_recognised_by_its_header(self):
        for kind, columns in schema.TEMPLATES.items():
            self.assertEqual(detect_kind(list(columns)), kind)
        self.assertIsNone(detect_kind(["id", "name", "value"]))
        self.assertIsNone(detect_kind([]))

    @unittest.skipUnless(DESIGN.is_dir(), "design package folder not present next to the candidate")
    def test_the_copies_inside_the_candidate_are_the_design_package_byte_for_byte(self):
        for kind in schema.TEMPLATES:
            self.assertEqual((TEMPLATES / f"{kind}.csv").read_bytes(), (DESIGN / "plantillas" / f"{kind}.csv").read_bytes(), kind)
        originals = sorted(p for p in (DESIGN / "ejemplos-sinteticos").rglob("*.csv"))
        self.assertEqual(len(originals), 18)                      # 8 FICTICIO_ files and 10 invalid cases
        for original in originals:
            copy = CASES / original.relative_to(DESIGN / "ejemplos-sinteticos")
            self.assertEqual(copy.read_bytes(), original.read_bytes(), copy.name)


class PackageExamples(unittest.TestCase):
    """Design checks 18–22 and 34–36 on the synthetic campaign, and the engine reading it whole."""

    @classmethod
    def setUpClass(cls):
        cls.ds = Dataset.from_dir(CASES)
        cls.raw = {k: read(CASES / f"FICTICIO_{k}.csv")[1] for k in KINDS}

    def test_the_synthetic_campaign_is_read_whole_and_valid(self):
        self.assertEqual([i.text("es") for i in self.ds.errors()], [])
        self.assertEqual({k: len(self.ds.rows(k)) for k in KINDS},
                         {"series": 11, "turnos": 41, "visitas": 37, "fotos": 68, "segunda_lectura": 8, "predicciones": 2,
                          "satelite_rodal": 3})
        self.assertEqual(self.ds.ignored, ["FICTICIO_esperado_intervalos.csv"])     # expected results are never an input

    def test_every_synthetic_series_is_labelled_and_the_dataset_knows_it(self):
        self.assertTrue(all(s["serie_id"].startswith("F-") for s in self.raw["series"]))
        self.assertIs(self.ds.synthetic, True)

    def test_synthetic_visits_follow_the_rules(self):
        self.assertEqual([i for i in self.ds.issues if i.kind == "visitas"], [])
        self.assertTrue(all(v["estado"] in ("A", "B", "C", "D", "I") for v in self.raw["visitas"]))

    def test_no_turn_without_visit_creates_a_visit(self):
        sv = [t for t in self.raw["turnos"] if t["resultado"] == "SV"]
        self.assertEqual(len(sv), 4)
        self.assertTrue(all(t["visita_id"] == "" for t in sv))
        self.assertFalse({"sv_con_visita", "estado_sv"} & set(self.ds.codes()))

    def test_every_visit_comes_from_a_turn(self):
        self.assertLessEqual({v["visita_id"] for v in self.raw["visitas"]}, {t["visita_id"] for t in self.raw["turnos"]})
        self.assertNotIn("visita_sin_turno", self.ds.codes())

    def test_second_reading_is_blind_and_by_another_person(self):
        observer = {v["visita_id"]: v["observador"] for v in self.raw["visitas"]}
        for r in self.raw["segunda_lectura"]:
            self.assertEqual(r["ciega"], "si")
            self.assertNotEqual(observer[r["visita_id"]], r["lector"])
        self.assertFalse({"lectura_no_ciega", "lector_es_observador"} & set(self.ds.codes()))

    def test_the_whole_dataset_gives_the_hand_written_intervals(self):
        _, expected = read(CASES / "FICTICIO_esperado_intervalos.csv")
        got = self.ds.intervals()
        self.assertEqual(list(got), [e["serie_id"] for e in expected])          # same series, same order
        for e in expected:
            self.assertEqual({k: str(got[e["serie_id"]][k]) for k in e}, e)

    def test_the_legacy_entry_point_gives_the_same_intervals(self):
        legacy = engine.intervals_from_csv(CASES / "FICTICIO_visitas.csv", CASES / "FICTICIO_turnos.csv")
        for sid, row in self.ds.intervals().items():
            self.assertEqual(legacy[sid], {k: row[k] for k in legacy[sid]})

    def test_substitute_branch_is_a_new_code_analysed_apart(self):
        series = self.ds.series_of()
        self.assertEqual((series["F-PAS-M02b"]["serie_previa"], series["F-PAS-M02b"]["analisis"]), ("F-PAS-M02", "aparte"))
        got = self.ds.intervals()
        self.assertEqual((got["F-PAS-M02"]["tipo"], got["F-PAS-M02"]["primero_con_d"]), ("censura_derecha", ""))   # never joined
        self.assertEqual(got["F-PAS-M02"]["rama_perdida"], "si")
        self.assertEqual((got["F-PAS-M02b"]["tipo"], got["F-PAS-M02b"]["ultimo_sin_d"]), ("completo", "2027-04-08"))

    def test_french_replica_is_never_in_the_main_analysis(self):
        self.assertTrue(all(s["analisis"] == "replica" for s in self.raw["series"] if s["region"] == "SGL"))
        self.assertNotIn("replica_en_principal", self.ds.codes())

    def test_a_given_intervals_file_is_checked_against_the_recomputation(self):
        ok = Dataset.load(package_paths(intervalos=CASES / "FICTICIO_esperado_intervalos.csv"))
        self.assertEqual(ok.codes(), [])
        with tempfile.TemporaryDirectory() as tmp:
            text = (CASES / "FICTICIO_esperado_intervalos.csv").read_text(encoding="utf-8")
            wrong = Path(tmp) / "intervalos.csv"
            wrong.write_text(text.replace("F-PAS-B01,2027-04-05,2027-04-12", "F-PAS-B01,2027-04-08,2027-04-12"), encoding="utf-8")
            ds = Dataset.load(package_paths(intervalos=wrong))
            self.assertEqual(ds.codes(), ["intervalo_difiere"])
            self.assertIn("2027-04-05", ds.errors()[0].reason("es"))


# The ten broken files of the package: which exchange they are, the context they need and the one reason that
# must reject them (ejemplos-sinteticos/LEEME.md: «un caso roto por cada regla»).
CONTEXT = {"series": CASES / "FICTICIO_series.csv", "turnos": CASES / "FICTICIO_turnos.csv",
           "visitas": CASES / "FICTICIO_visitas.csv", "fotos": CASES / "FICTICIO_fotos.csv"}
INVALID_CASES = {
    "sv_como_estado": ("visitas", {}, "estado_sv"),
    "estado_desconocido": ("visitas", {}, "estado_desconocido"),
    "dano_en_estado": ("visitas", {}, "estado_es_dano"),
    "visita_tras_perdida": ("visitas", {}, "visita_tras_perdida"),
    "i_sin_motivo": ("visitas", {}, "i_sin_motivo"),
    "con_coordenadas": ("visitas", {}, "columna_prohibida_ubicacion"),
    "intervalo_imputado": ("intervalos", {}, "columna_prohibida_imputacion"),
    "satelite_por_serie": ("satelite_rodal", {}, "satelite_por_serie"),
    "lectura_no_ciega": ("segunda_lectura", CONTEXT, "lector_es_observador"),
    "prediccion_tardia_valida": ("predicciones", CONTEXT, "prediccion_tardia_valida"),
}


class InvalidCases(unittest.TestCase):
    def test_the_ten_invalid_files_of_the_package_are_all_covered(self):
        self.assertEqual(sorted(p.stem for p in INVALID.glob("*.csv")), sorted(INVALID_CASES))
        self.assertEqual(len(INVALID_CASES), 10)

    def test_each_invalid_case_is_rejected_for_its_own_reason_and_no_other(self):
        for name, (kind, context, code) in INVALID_CASES.items():
            with self.subTest(case=name):
                ds = Dataset.load({**context, kind: INVALID / f"{name}.csv"})
                self.assertFalse(ds.valid)
                self.assertEqual(ds.codes(), [code])
                self.assertTrue(all(i.kind == kind for i in ds.errors()))

    def test_each_rejection_is_legible_in_both_languages_and_points_at_the_row(self):
        for name, (kind, context, code) in INVALID_CASES.items():
            with self.subTest(case=name):
                issue = Dataset.load({**context, kind: INVALID / f"{name}.csv"}).errors()[0]
                es, fr = issue.text("es"), issue.text("fr")
                self.assertNotEqual(es, fr)
                for text in (es, fr):
                    self.assertIn(f"{kind}.csv", text)
                    self.assertIn(f"[{code}]", text)
                    self.assertGreater(len(issue.reason("es")), 30)
                self.assertIsNotNone(issue.line)

    def test_the_reasons_say_what_the_rule_is(self):
        reason = lambda name: Dataset.load({**INVALID_CASES[name][1], INVALID_CASES[name][0]: INVALID / f"{name}.csv"}).errors()[0]
        self.assertIn("SV no es un estado", reason("sv_como_estado").reason("es"))
        self.assertIn("SV n’est pas un stade", reason("sv_como_estado").reason("fr"))
        self.assertIn("«E»", reason("estado_desconocido").reason("es"))
        self.assertIn("«helada» es un daño", reason("dano_en_estado").reason("es"))
        lost = reason("visita_tras_perdida")
        self.assertEqual((lost.key, lost.line), ("X4", 5))
        self.assertIn("2027-04-05", lost.reason("es"))
        self.assertIn("motivo es obligatorio", reason("i_sin_motivo").reason("es"))
        self.assertIn("latitud", reason("con_coordenadas").reason("es"))
        self.assertIn("dia_central", reason("intervalo_imputado").reason("es"))
        self.assertIn("rodal", reason("satelite_por_serie").reason("es"))
        self.assertIn("lee quien observó", reason("lectura_no_ciega").reason("es"))
        late = reason("prediccion_tardia_valida")
        self.assertIn("2027-04-19", late.reason("es"))            # first D of PAS / alta in the synthetic visits
        self.assertEqual(late.key, "P-02")

    def test_both_coordinate_columns_are_named(self):
        ds = Dataset.load({"visitas": INVALID / "con_coordenadas.csv"})
        self.assertEqual(sorted(i.params["columna"] for i in ds.errors()), ["latitud", "longitud"])

    def test_inside_the_whole_campaign_each_case_still_blocks_every_computation(self):
        for name, (kind, _, code) in INVALID_CASES.items():
            with self.subTest(case=name):
                ds = Dataset.load(package_paths(**{kind: INVALID / f"{name}.csv"}))
                self.assertIn(code, ds.codes())
                with self.assertRaises(ValidationError) as caught:
                    ds.intervals()
                self.assertIn(code, {i.code for i in caught.exception.issues})
                self.assertIn("validation error", str(caught.exception))

    def test_the_legacy_entry_point_no_longer_reads_invalid_states_in_silence(self):
        for name in ("sv_como_estado", "estado_desconocido", "dano_en_estado", "i_sin_motivo", "visita_tras_perdida"):
            with self.subTest(case=name), self.assertRaises(ValueError):
                engine.intervals_from_csv(INVALID / f"{name}.csv", CASES / "FICTICIO_turnos.csv")

    def test_without_context_a_reading_or_a_prediction_is_not_passed_as_verified(self):
        alone = Dataset.load({"segunda_lectura": INVALID / "lectura_no_ciega.csv"})
        self.assertEqual(alone.codes("aviso"), ["lectura_sin_contexto"])
        alone = Dataset.load({"predicciones": INVALID / "prediccion_tardia_valida.csv"})
        self.assertEqual(alone.codes("aviso"), ["prediccion_sin_contexto"])


class ImportRules(Workbench):
    """ENCARGO §3–§4: what an import must refuse or flag, one rule per test, on variations of the synthetic campaign."""

    def test_the_unchanged_copy_is_valid(self):
        self.assertEqual(self.campaign().codes(), [])

    # ---- SV is a turn result, never an observation ----
    def test_a_turn_without_visit_cannot_carry_a_visit(self):
        def change(t):
            t["turnos"][3]["visita_id"] = "V001"
        self.assertRejected(self.campaign(change), "sv_con_visita", "turnos")

    def test_a_turn_without_visit_needs_its_reason(self):
        def change(t):
            t["turnos"][3]["motivo_sv"] = ""
        self.assertRejected(self.campaign(change), "sv_sin_motivo", "turnos")

    def test_a_scheduled_visit_needs_its_turn_and_a_visited_turn_its_visit(self):
        def change(t):
            t["turnos"] = [x for x in t["turnos"] if x["turno_id"] != "T001"]
        self.assertRejected(self.campaign(change), "visita_sin_turno", "visitas")
        def change(t):
            t["turnos"][0]["visita_id"] = "V999"
        self.assertRejected(self.campaign(change), "visita_inexistente", "turnos")

    def test_spontaneous_and_suggested_visits_stay_apart_from_turns(self):
        def change(t):
            t["visitas"][0]["origen"] = "espontanea"
        self.assertRejected(self.campaign(change), "origen_incoherente", "visitas")
        def change(t):
            t["visitas"][0]["origen"] = "paseo"
        self.assertRejected(self.campaign(change), "vocabulario", "visitas")

    # ---- orphans, duplicates, foreign files ----
    def test_orphan_keys_are_rejected(self):
        def change(t):
            t["visitas"][0]["serie_id"] = "F-PAS-ZZZ"
        self.assertRejected(self.campaign(change), "serie_huerfana", "visitas")
        def change(t):
            t["fotos"][0]["visita_id"] = "V999"
        self.assertRejected(self.campaign(change), "visita_inexistente", "fotos")
        def change(t):
            t["segunda_lectura"][0]["foto_id"] = "F999D"
        self.assertRejected(self.campaign(change), "foto_inexistente", "segunda_lectura")

    def test_an_identical_repeated_row_is_counted_once_and_reported(self):
        def change(t):
            t["visitas"].append(dict(t["visitas"][0]))
        ds = self.campaign(change)
        self.assertTrue(ds.valid)
        self.assertEqual(ds.codes("aviso"), ["fila_duplicada", "indice_sin_fijar"])
        self.assertEqual(len(ds.rows("visitas")), 37)
        self.assertEqual(ds.intervals()["F-PAS-B01"]["visitas_validas"], 4)

    def test_the_same_identifier_with_different_content_is_a_conflict(self):
        def change(t):
            t["visitas"].append({**t["visitas"][0], "estado": "B"})
        self.assertRejected(self.campaign(change), "clave_duplicada", "visitas")

    def test_two_visits_of_a_series_at_the_same_instant_are_a_conflict(self):
        def change(t):
            t["visitas"].append({**t["visitas"][0], "visita_id": "V900", "estado": "B", "origen": "espontanea",
                                 "foto_general_id": "", "foto_detalle_id": ""})
        self.assertRejected(self.campaign(change), "instante_duplicado", "visitas")

    def test_a_foreign_file_is_not_imported(self):
        (self.tmp / "visitas.csv").write_text("id,especie,conteo\n1,Fagus,3\n", encoding="utf-8")
        hits = self.assertRejected(Dataset.from_dir(self.tmp), "archivo_ajeno", "visitas")
        self.assertIn("ajeno", hits[0].reason("es"))
        swapped = Dataset.load({"visitas": CASES / "FICTICIO_turnos.csv"})
        self.assertEqual(swapped.codes(), ["archivo_ajeno"])
        self.assertIn("turnos.csv", swapped.errors()[0].reason("es"))

    def test_a_demonstration_is_never_mixed_with_a_campaign(self):
        folder = self.write(self.tables())
        (folder / "visitas.csv").write_bytes((folder / "FICTICIO_visitas.csv").read_bytes())
        self.assertRejected(Dataset.from_dir(folder), "archivos_duplicados", "visitas")
        def change(t):
            t["series"].append({**t["series"][0], "serie_id": "PAS-B09", "arbol": "B09"})
        self.assertRejected(self.campaign(change), "mezcla_ficticio_real")
        def change(t):
            for kind in ("series", "turnos", "visitas"):
                for r in t[kind]:
                    r["serie_id"] = r["serie_id"][2:]
            for r in t["series"]:
                r["serie_previa"] = r["serie_previa"][2:]
        self.assertRejected(self.campaign(change), "ficticio_sin_prefijo")

    def test_broken_files_are_refused_whole(self):
        folder = self.write(self.tables())
        text = (folder / "FICTICIO_visitas.csv").read_text(encoding="utf-8")
        (folder / "FICTICIO_visitas.csv").write_text(text.replace("V002,F-PAS-B01,2027-04-01,", "V002,F-PAS-B01,"), encoding="utf-8")
        self.assertRejected(Dataset.from_dir(folder), "fila_mal_formada", "visitas")
        (folder / "FICTICIO_visitas.csv").write_bytes("visita_id,serie_id\nV1,ñ\n".encode("latin-1"))
        self.assertRejected(Dataset.from_dir(folder), "no_utf8", "visitas")
        (folder / "FICTICIO_visitas.csv").write_bytes(b"")
        self.assertRejected(Dataset.from_dir(folder), "archivo_vacio", "visitas")
        header = [c for c in schema.TEMPLATES["visitas"] if c != "zona_horaria"]
        self.assertRejected(self.campaign(headers={"visitas": header}), "columna_ausente", "visitas")
        self.assertRejected(self.campaign(headers={"visitas": list(schema.TEMPLATES["visitas"]) + ["notas"]}), "columna_desconocida")
        self.assertRejected(self.campaign(headers={"visitas": list(schema.TEMPLATES["visitas"]) + ["nombre_observador"]}),
                            "columna_prohibida_identidad")
        self.assertRejected(self.campaign(headers={"intervalos": list(schema.TEMPLATES["intervalos"]) + ["punto_medio"]},
                                          change=lambda t: t.update(intervalos=[])), "columna_prohibida_imputacion")
        empty = tempfile.mkdtemp(dir=self.tmp)
        self.assertRejected(Dataset.from_dir(empty), "sin_archivos")

    # ---- order by instant, local time and zone ----
    def test_two_visits_on_the_same_day_are_ordered_by_instant_and_kept_in_the_detail(self):
        def change(t):
            # F-PAS-M01 already has C on 2027-04-12 at 10:30 and D on 2027-04-15: a spontaneous visit sees D at 17:45 on the 12th.
            t["visitas"].append({**next(v for v in t["visitas"] if v["visita_id"] == "V015"), "visita_id": "V901",
                                 "hora_local": "17:45", "estado": "D", "origen": "espontanea", "foto_general_id": "", "foto_detalle_id": ""})
        ds = self.campaign(change)
        self.assertEqual(ds.codes(), [])
        row = ds.intervals()["F-PAS-M01"]
        self.assertEqual((row["ultimo_sin_d"], row["primero_con_d"], row["tipo"]), ("2027-04-12", "2027-04-12", "completo"))
        self.assertEqual((row["ultimo_sin_d_instante"], row["primero_con_d_instante"]), ("2027-04-12T10:30", "2027-04-12T17:45"))
        self.assertEqual((row["ultimo_sin_d_visita"], row["primero_con_d_visita"], row["zona_horaria"]), ("V015", "V901", "Europe/Madrid"))
        self.assertEqual((row["amplitud_dias"], row["retenida"]), (0, "no"))

    def test_same_day_visits_without_an_hour_cannot_be_ordered(self):
        def change(t):
            t["visitas"].append({**t["visitas"][0], "visita_id": "V902", "hora_local": "", "origen": "espontanea",
                                 "foto_general_id": "", "foto_detalle_id": ""})
        self.assertRejected(self.campaign(change), "orden_indeterminado", "visitas")

    def test_a_missing_hour_alone_is_reported_not_invented(self):
        def change(t):
            t["visitas"][0]["hora_local"] = ""
        ds = self.campaign(change)
        self.assertTrue(ds.valid)
        self.assertIn("hora_ausente", ds.codes("aviso"))
        self.assertEqual(ds.intervals()["F-PAS-B01"]["ultimo_sin_d_instante"], "2027-04-05T10:30")

    def test_time_and_zone_are_checked(self):
        def change(t):
            t["visitas"][0]["hora_local"] = "9:5"
        self.assertRejected(self.campaign(change), "hora_invalida", "visitas")
        def change(t):
            t["visitas"][0]["zona_horaria"] = ""
        self.assertRejected(self.campaign(change), "zona_ausente", "visitas")
        def change(t):
            t["visitas"][1]["zona_horaria"] = "Europe/Paris"
        self.assertRejected(self.campaign(change), "zonas_mezcladas", "visitas")
        def change(t):
            t["visitas"][0]["fecha"] = "29/03/2027"
        self.assertRejected(self.campaign(change), "fecha_invalida", "visitas")
        def change(t):
            t["visitas"][0]["fecha"] = "2027-02-30"
        self.assertRejected(self.campaign(change), "fecha_invalida", "visitas")

    # ---- states, visibility, damage ----
    def test_a_state_cannot_be_given_without_seeing_the_branch(self):
        def change(t):
            t["visitas"][0]["visibilidad"] = "nula"
        self.assertRejected(self.campaign(change), "estado_sin_visibilidad", "visitas")

    def test_damage_has_its_own_closed_vocabulary(self):
        def change(t):
            t["visitas"][0]["dano"] = "granizo"
        self.assertRejected(self.campaign(change), "dano_desconocido", "visitas")
        def change(t):
            t["visitas"][0]["dano"] = ""
        self.assertRejected(self.campaign(change), "dano_desconocido", "visitas")

    def test_minutes_are_effort_never_zero_by_default(self):
        def change(t):
            t["visitas"][0]["minutos"] = "0"
        self.assertRejected(self.campaign(change), "minutos_invalidos", "visitas")
        def change(t):
            t["visitas"][0]["minutos"] = ""
        ds = self.campaign(change)
        self.assertTrue(ds.valid)
        self.assertIn("minutos_ausentes", ds.codes("aviso"))

    def test_only_local_codes_identify_people(self):
        def change(t):
            t["visitas"][0]["observador"] = "Ana Pérez"
        self.assertRejected(self.campaign(change), "codigo_personal_invalido", "visitas")
        def change(t):
            t["segunda_lectura"][0]["lector"] = "ana@example.org"
        self.assertRejected(self.campaign(change), "codigo_personal_invalido", "segunda_lectura")

    # ---- series: closure, substitutes, replica, one branch per tree ----
    def test_nothing_is_recorded_on_a_closed_or_not_yet_opened_series(self):
        def change(t):
            t["series"][0]["fecha_cierre"] = "2027-04-08"
        ds = self.campaign(change)
        self.assertRejected(ds, "visita_tras_cierre", "visitas")
        self.assertRejected(ds, "turno_tras_cierre", "turnos")
        def change(t):
            t["series"][0]["fecha_alta"] = "2027-03-30"
        self.assertRejected(self.campaign(change), "visita_antes_alta", "visitas")
        def change(t):
            t["series"][0]["motivo_cierre"] = ""
        self.assertRejected(self.campaign(change), "cierre_sin_motivo", "series")

    def test_a_substitute_branch_cannot_enter_the_main_analysis(self):
        def change(t):
            next(s for s in t["series"] if s["serie_id"] == "F-PAS-M02b")["analisis"] = "principal"
        self.assertRejected(self.campaign(change), "sustituta_no_aparte", "series")
        def change(t):
            next(s for s in t["series"] if s["serie_id"] == "F-PAS-M02b")["serie_previa"] = "F-PAS-NOPE"
        self.assertRejected(self.campaign(change), "serie_previa_inexistente", "series")

    def test_one_fixed_branch_per_tree(self):
        def change(t):
            b02 = next(s for s in t["series"] if s["serie_id"] == "F-PAS-B02")
            b02["arbol"] = "B01"
        hits = self.assertRejected(self.campaign(change), "arbol_repetido", "series")
        self.assertIn("F-PAS-B01", hits[0].reason("es"))

    def test_a_branch_that_was_not_recognised_does_not_enter(self):
        def change(t):
            t["series"][0]["reconocimiento_previo"] = "no reconocida"
        self.assertRejected(self.campaign(change), "rama_no_reconocida", "series")
        def change(t):
            t["series"][0]["reconocimiento_previo"] = "dudosa"
        ds = self.campaign(change)
        self.assertTrue(ds.valid)
        self.assertIn("reconocimiento_dudoso", ds.codes("aviso"))

    def test_the_replica_region_never_enters_the_main_analysis(self):
        def change(t):
            next(s for s in t["series"] if s["region"] == "SGL")["analisis"] = "principal"
        self.assertRejected(self.campaign(change), "replica_en_principal", "series")

    def test_saint_germain_stays_closed_for_real_work(self):
        self.assertIn("SGL", schema.DISABLED_FOR_REAL_WORK)
        def real(t):                                    # the same rows without the fictitious prefix: «real» series
            for kind in ("series", "turnos", "visitas"):
                for r in t[kind]:
                    r["serie_id"] = r["serie_id"][2:]
            for r in t["series"]:
                r["serie_previa"] = r["serie_previa"][2:]
        ds = self.campaign(real, prefix="")
        self.assertIs(ds.synthetic, False)
        self.assertEqual(ds.codes(), ["region_desactivada"])
        self.assertEqual([i.key for i in ds.errors()], ["SGL-U01"])
        self.assertIn("Saint-Germain-en-Laye", ds.errors()[0].reason("fr"))
        def real_pas_only(t):
            real(t)
            for kind in ("series", "turnos", "visitas"):
                t[kind] = [r for r in t[kind] if not r["serie_id"].startswith("SGL")]
            t["fotos"] = [p for p in t["fotos"] if p["visita_id"] not in ("V039", "V040", "V041")]
            t["segunda_lectura"] = [r for r in t["segunda_lectura"] if r["visita_id"] != "V040"]
        ds = self.campaign(real_pas_only, prefix="")
        self.assertEqual(ds.codes(), [])
        self.assertIs(ds.synthetic, False)

    # ---- second reading, predictions, satellite ----
    def test_second_reading_rules(self):
        def change(t):
            t["segunda_lectura"][0]["ciega"] = "no"
        self.assertRejected(self.campaign(change), "lectura_no_ciega", "segunda_lectura")
        def change(t):
            next(p for p in t["fotos"] if p["foto_id"] == "F001D")["metadatos_retirados"] = "no"
        self.assertRejected(self.campaign(change), "foto_con_metadatos", "segunda_lectura")
        def change(t):
            t["segunda_lectura"][0]["ronda"] = "3"
        self.assertRejected(self.campaign(change), "tercera_sin_segunda", "segunda_lectura")
        def change(t):
            t["segunda_lectura"].append({**t["segunda_lectura"][0], "lectura_id": "L99"})
        self.assertRejected(self.campaign(change), "ronda_repetida", "segunda_lectura")
        def change(t):
            t["segunda_lectura"][0]["estado_lectura"] = "SV"
        self.assertRejected(self.campaign(change), "estado_sv", "segunda_lectura")

    def test_prediction_rules(self):
        def change(t):
            t["predicciones"][0]["huella_entradas"] = ""
        self.assertRejected(self.campaign(change), "prediccion_sin_huella_valida", "predicciones")
        def change(t):
            t["predicciones"][1]["motivo_exclusion"] = ""
        self.assertRejected(self.campaign(change), "excluida_sin_motivo", "predicciones")
        def change(t):
            t["predicciones"][0]["emitida"] = "2027-03-29T08:00"      # the very day of the first D of PAS / baja
        self.assertRejected(self.campaign(change), "prediccion_tardia_valida", "predicciones")
        def change(t):
            t["predicciones"][0]["emitida"] = "2027-03-28T23:59"      # the day before: still in time
        self.assertEqual(self.campaign(change).codes(), [])
        def change(t):
            t["predicciones"][0]["d_predicho"] = "abril"
        self.assertRejected(self.campaign(change), "d_predicho_invalido", "predicciones")

    def test_satellite_rules(self):
        def change(t):
            t["satelite_rodal"][1]["nivel"] = "L1C"
        self.assertRejected(self.campaign(change), "nivel_no_l2a", "satelite_rodal")
        def change(t):
            t["satelite_rodal"][2]["valor_mediana"] = "0.61"
        self.assertRejected(self.campaign(change), "mezcla_con_valor", "satelite_rodal")
        def change(t):
            t["satelite_rodal"][0]["motivo_exclusion"] = ""
        self.assertRejected(self.campaign(change), "hueco_sin_motivo", "satelite_rodal")
        def change(t):
            t["satelite_rodal"][0]["fraccion_despejada"] = "1.4"
        self.assertRejected(self.campaign(change), "fraccion_invalida", "satelite_rodal")
        self.assertRejected(self.campaign(headers={"satelite_rodal": list(schema.TEMPLATES["satelite_rodal"]) + ["yema"]}),
                            "satelite_por_serie", "satelite_rodal")


class Messages(unittest.TestCase):
    def test_every_reason_exists_in_spanish_and_french_with_the_same_fields(self):
        fields = lambda text: sorted(name for _, name, _, _ in string.Formatter().parse(text) if name)
        self.assertGreater(len(MESSAGES), 60)
        for code, texts in MESSAGES.items():
            self.assertEqual(sorted(texts), ["es", "fr"], code)
            self.assertTrue(texts["es"].strip() and texts["fr"].strip(), code)
            self.assertNotEqual(texts["es"], texts["fr"], code)
            self.assertEqual(fields(texts["es"]), fields(texts["fr"]), code)

    def test_every_code_the_validator_uses_has_a_reason_and_no_reason_is_dead(self):
        source = (ROOT / "terra" / "viriditas" / "validation.py").read_text(encoding="utf-8")
        tree = ast.parse(source)
        used = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr in ("_add", "_vocab"):
                arg = node.args[1 if node.func.attr == "_add" else 4]
                if isinstance(arg, ast.Constant):
                    used.add(arg.value)
        literals = {n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str)}
        self.assertGreater(len(used), 60)
        self.assertEqual(sorted(used - set(MESSAGES)), [])
        self.assertEqual(sorted(set(MESSAGES) - literals), [])

if __name__ == "__main__":
    unittest.main()
