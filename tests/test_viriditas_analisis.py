"""Viriditas analysis on the synthetic campaign of the design package: summaries by band without imputation, agreement
of the second blind reading, sealed predictions, degree days and stand greenness.

Where the expected numbers come from:
- intervals: the package's hand-written table (terra/viriditas/casos/FICTICIO_esperado_intervalos.csv);
- counts by band, agreement, kappa and prediction distances: worked out by hand in the comments below from the
  package's synthetic files and its rules. The package does not write these figures itself;
- degree days and the raster: synthetic fixtures of this team (tests/viriditas/SINTETICO_*), with example values that
  are not protocol parameters.
None of it is a field result.
"""
import copy
import inspect
import json
import re
import unittest
from pathlib import Path

from terra.viriditas import agreement as ag
from terra.viriditas import engine, forecast, satellite, summary
from terra.viriditas.validation import Dataset

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "terra" / "viriditas" / "casos"
DATA = ROOT / "tests" / "viriditas"


def package():
    return Dataset.from_dir(CASES)


class Summary(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = summary.summarise(package())
        cls.regions = {r["region"]: r for r in cls.s["regiones"]}
        cls.pas = {b["franja"]: b for b in cls.regions["PAS"]["franjas"]}

    def test_regions_and_bands_as_in_the_package(self):
        self.assertEqual(list(self.regions), ["PAS", "SGL"])
        self.assertEqual(list(self.pas), ["baja", "media", "alta"])
        self.assertEqual([b["franja"] for b in self.regions["SGL"]["franjas"]], ["unica"])

    def test_low_band(self):
        # B01 complete (04-05, 04-12] = 7 days; B02 left-censored; B03 held (step back): 3 series, 2 eligible.
        b = self.pas["baja"]
        self.assertEqual(b["series"], {"total": 3, "universo": 3, "sustitutas": 0, "principal": 3, "replica": 0, "iniciadas": 3, "cerradas": 3})
        self.assertEqual(b["retenidas"]["n"], 1)
        self.assertEqual(b["retenidas"]["motivos"], {"retroceso": 1})
        self.assertEqual(b["elegibles"], {"n": 2, "de": 3})
        self.assertEqual(b["intervalos"], {"completo": 1, "censura_izquierda": 1, "censura_derecha": 0, "sin_informacion": 0,
                                           "unilaterales": 1, "de": 2})
        self.assertEqual(b["amplitudes"]["valores"], [7])
        # turns: B01 5 (one SV), B02 2, B03 3; 9 visits of 8 minutes
        self.assertEqual(b["esfuerzo"]["turnos"], {"previstos": 10, "visitados": 9, "sv": 1, "pendientes": 0})
        self.assertEqual(b["esfuerzo"]["visitas"], {"total": 9, "validas": 9, "i": 0, "por_origen": {"turno": 9, "sugerida": 0, "espontanea": 0}})
        self.assertEqual(b["esfuerzo"]["minutos"], {"suma": 72, "visitas_con_minutos": 9, "visitas_sin_minutos": 0})

    def test_middle_band_keeps_the_substitute_apart_and_does_not_count_it_as_a_tree(self):
        # M01 complete (04-12, 04-15] = 3 days; M02 right-censored (branch lost); M02b is the substitute: (04-08, 04-12] = 4 days.
        b = self.pas["media"]
        self.assertEqual((b["series"]["total"], b["series"]["universo"], b["series"]["sustitutas"], b["arboles"]), (3, 2, 1, 2))
        self.assertEqual(b["elegibles"], {"n": 2, "de": 2})
        self.assertEqual(b["intervalos"], {"completo": 1, "censura_izquierda": 0, "censura_derecha": 1, "sin_informacion": 0,
                                           "unilaterales": 1, "de": 2})
        self.assertEqual(b["amplitudes"]["valores"], [3])                      # the substitute's 4 days are not here
        self.assertEqual(b["sustitutas"]["intervalos"]["completo"], 1)
        self.assertEqual(b["sustitutas"]["amplitudes"]["valores"], [4])
        self.assertEqual(b["ramas_perdidas"], {"n": 1, "de": 3})
        self.assertEqual(b["dano"]["tipos"], {"rotura": 1})
        self.assertEqual(b["esfuerzo"]["turnos"], {"previstos": 11, "visitados": 11, "sv": 0, "pendientes": 0})
        self.assertEqual((b["esfuerzo"]["visitas"]["total"], b["esfuerzo"]["visitas"]["validas"], b["esfuerzo"]["visitas"]["i"]), (11, 9, 2))
        self.assertEqual(b["esfuerzo"]["motivos_i"], {"niebla: rama no visible": 1, "rama rota, no reconocible": 1})
        self.assertEqual([(p["parcela"], p["series"]["total"]) for p in b["parcelas"]], [("PM", 2), ("P0", 1)])

    def test_high_band(self):
        # A01 right-censored; A02 complete (04-19, 04-26] = 7 days with frost; A03 held (C after D); A04 only I and SV.
        b = self.pas["alta"]
        self.assertEqual((b["series"]["universo"], b["retenidas"]["n"], b["elegibles"]["n"]), (4, 1, 3))
        self.assertEqual(b["retenidas"]["motivos"], {"incoherencia_post_d": 1})
        self.assertEqual(b["intervalos"], {"completo": 1, "censura_izquierda": 0, "censura_derecha": 1, "sin_informacion": 1,
                                           "unilaterales": 1, "de": 3})
        self.assertEqual(b["amplitudes"]["valores"], [7])
        self.assertEqual(b["dano"], {"series_con_dano": 1, "de": 4, "tipos": {"helada": 1}})
        self.assertEqual(b["esfuerzo"]["turnos"], {"previstos": 17, "visitados": 14, "sv": 3, "pendientes": 0})
        self.assertEqual((b["esfuerzo"]["visitas"]["total"], b["esfuerzo"]["visitas"]["validas"], b["esfuerzo"]["visitas"]["i"]), (14, 12, 2))

    def test_region_totals_reconcile_with_their_bands(self):
        total = self.regions["PAS"]["total_region"]
        bands = self.pas.values()
        for path in (("series", "total"), ("series", "universo"), ("series", "sustitutas"), ("retenidas", "n"), ("elegibles", "n"),
                     ("intervalos", "completo"), ("intervalos", "censura_izquierda"), ("intervalos", "censura_derecha"),
                     ("intervalos", "sin_informacion"), ("esfuerzo", "turnos", "previstos"), ("esfuerzo", "turnos", "sv"),
                     ("esfuerzo", "visitas", "total"), ("esfuerzo", "minutos", "suma")):
            get = lambda d: [d := d[k] for k in path][-1]                      # noqa: E731
            self.assertEqual(get(total), sum(get(b) for b in bands), path)
        self.assertEqual((total["series"]["total"], total["series"]["universo"], total["elegibles"]["n"]), (10, 9, 7))
        self.assertEqual(total["amplitudes"]["valores"], [3, 7, 7])
        self.assertEqual((total["amplitudes"]["min"], total["amplitudes"]["mediana"], total["amplitudes"]["max"]), (3, 7, 7))
        self.assertEqual(total["amplitudes"]["distribucion"], {"3": 1, "7": 2})
        # every series is in exactly one of: eligible, held, substitute
        self.assertEqual(total["elegibles"]["n"] + total["retenidas"]["n"] + total["sustitutas"]["n"], total["series"]["total"])
        # eligible series are split with nothing left over
        k = total["intervalos"]
        self.assertEqual(k["completo"] + k["censura_izquierda"] + k["censura_derecha"] + k["sin_informacion"], k["de"])
        # a turn is visited, without visit or pending; a visit is valid or I
        e = total["esfuerzo"]
        self.assertEqual(e["turnos"]["visitados"] + e["turnos"]["sv"] + e["turnos"]["pendientes"], e["turnos"]["previstos"])
        self.assertEqual(e["visitas"]["validas"] + e["visitas"]["i"], e["visitas"]["total"])

    def test_replica_is_reported_alone_and_never_pooled_with_the_pas(self):
        sgl = self.regions["SGL"]
        self.assertEqual(sgl["papel"], "replica")
        self.assertEqual(self.regions["PAS"]["papel"], "principal")
        self.assertEqual((sgl["total_region"]["series"]["total"], sgl["total_region"]["series"]["replica"]), (1, 1))
        self.assertEqual(sgl["franjas"][0]["amplitudes"]["valores"], [3])      # (04-05, 04-08]
        self.assertNotIn("total", self.s)                                       # no figure across regions
        self.assertIn("no se compara", self.s["entre_regiones"])
        self.assertEqual(sgl["comparacion_entre_franjas"], "no aplicable: franja única")
        self.assertTrue(all(r["gradiente_altitud"] == "no se presenta" for r in self.s["regiones"]))

    def test_nothing_is_imputed_or_modelled(self):
        text = json.dumps(self.s, ensure_ascii=False)
        self.assertNotRegex(text, r"dia_central|punto_medio|fecha_estimada|pendiente_altitud")
        self.assertIn("no calculado", self.s["turnbull"])
        self.assertIn("ninguna", self.s["imputacion"])
        for band in self.pas.values():                                          # every count names its universe and denominator
            self.assertTrue(band["universo"] and band["denominador"] and band["esfuerzo"]["universo"])

    def test_missing_minutes_are_not_summed_as_zero(self):
        ds = package()
        ds.tables["visitas"][0]["minutos"] = ""
        low = summary.summarise(ds)["regiones"][0]["franjas"][0]
        self.assertEqual(low["esfuerzo"]["minutos"], {"suma": 64, "visitas_con_minutos": 8, "visitas_sin_minutos": 1})

    def test_summary_refuses_invalid_data(self):
        ds = Dataset.load({"series": CASES / "FICTICIO_series.csv", "turnos": CASES / "FICTICIO_turnos.csv",
                           "visitas": CASES / "invalidos" / "sv_como_estado.csv"})
        with self.assertRaises(ValueError):
            summary.summarise(ds)


class Agreement(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.a = ag.agreement(package())
        cls.regions = {r["region"]: r for r in cls.a["regiones"]}

    def test_pas_agreement_by_hand(self):
        # Seven readings in the Pas. Original: A C D C A D C; second: A B D C A D C (the package generator plants one
        # disagreement: V003, original C read as B). Agreement 6/7 = 85.7 %.
        # Chance: (2·2 + 0·1 + 3·2 + 2·2) / 49 = 14/49; kappa = (6/7 − 2/7) / (1 − 2/7) = 0.8.
        pas = self.regions["PAS"]
        self.assertEqual((pas["n"], pas["acuerdos"], pas["porcentaje_acuerdo"], pas["kappa"]), (7, 6, 85.7, 0.8))
        self.assertEqual(pas["matriz"]["C"], {"A": 0, "B": 1, "C": 2, "D": 0, "I": 0})
        self.assertEqual(pas["matriz"]["A"]["A"] + pas["matriz"]["D"]["D"], 4)
        self.assertEqual(sum(n for row in pas["matriz"].values() for n in row.values()), 7)
        self.assertEqual(pas["cobertura"]["visitas_con_segunda_lectura"], 7)
        self.assertEqual(pas["cobertura"]["de"], 34)
        self.assertEqual(pas["cobertura"]["sin_segunda_lectura"], 27)

    def test_bands_by_hand(self):
        bands = {b["franja"]: b for b in self.regions["PAS"]["franjas"]}
        # baja: (A,A) (C,B) (D,D): 2/3; chance (1 + 0 + 0 + 1)/9 = 2/9; kappa = (2/3 − 2/9)/(7/9) = 4/7 = 0.5714
        self.assertEqual((bands["baja"]["n"], bands["baja"]["acuerdos"], bands["baja"]["kappa"]), (3, 2, 0.5714))
        # media: one reading (C,C): both readers used one category, kappa is undefined
        self.assertEqual((bands["media"]["n"], bands["media"]["kappa"], bands["media"]["kappa_no_definida"]), (1, None, "una_sola_categoria"))
        # alta: (A,A) (D,D) (C,C): 3/3; chance 3/9; kappa = 1
        self.assertEqual((bands["alta"]["n"], bands["alta"]["acuerdos"], bands["alta"]["kappa"]), (3, 3, 1.0))

    def test_kappa_is_undefined_not_invented(self):
        sgl = self.regions["SGL"]
        self.assertEqual((sgl["n"], sgl["porcentaje_acuerdo"], sgl["kappa"], sgl["kappa_no_definida"]), (1, 100.0, None, "una_sola_categoria"))
        self.assertEqual(ag.cohen_kappa([]), (None, "sin_lecturas"))

    def test_kappa_on_a_textbook_table(self):
        # 20 (A,A), 5 (A,B), 10 (B,A), 15 (B,B): observed 0.7, chance (25·30 + 25·20)/2500 = 0.5, kappa 0.4
        pairs = [("A", "A")] * 20 + [("A", "B")] * 5 + [("B", "A")] * 10 + [("B", "B")] * 15
        self.assertEqual(ag.cohen_kappa(pairs), (0.4, ""))

    def test_no_threshold_and_no_automatic_correction(self):
        self.assertEqual(self.a["umbral_de_aceptacion"], "ninguno fijado")
        self.assertEqual(self.a["desacuerdos"], [{"visita_id": "V003", "serie_id": "F-PAS-B01", "original": "C", "segunda": "B",
                                                  "tercera": None, "situacion": "pendiente_tercera_lectura", "correccion_automatica": False}])
        ds = package()
        ag.agreement(ds)
        self.assertEqual(next(v for v in ds.rows("visitas") if v["visita_id"] == "V003")["estado"], "C")   # the original stays

    def test_held_series_without_a_second_reading_are_listed(self):
        # F-PAS-A03 (held) has its three visits read; F-PAS-B03 (held) has none.
        self.assertEqual(self.a["retenidas_sin_segunda_lectura"],
                         [{"serie_id": "F-PAS-B03", "motivo_retencion": "retroceso", "visitas_sin_lectura": ["V008", "V009", "V010"]}])

    def test_third_reading_is_reported_and_writes_nothing_back(self):
        for state, expected in (("C", "tercera_coincide_con_original"), ("B", "tercera_coincide_con_segunda"), ("A", "persiste")):
            ds = package()
            ds.tables["segunda_lectura"].append({"lectura_id": "L90", "foto_id": "F003D", "visita_id": "V003", "lector": "OBS-03",
                                                 "ciega": "si", "estado_lectura": state, "ronda": "3", "_line": 99})
            result = ag.agreement(ds)
            self.assertEqual((result["desacuerdos"][0]["tercera"], result["desacuerdos"][0]["situacion"]), (state, expected))
            self.assertEqual(result["regiones"][0]["n"], 7)                     # the matrix is original against second only
            self.assertEqual(ds.intervals()["F-PAS-B01"]["ultimo_sin_d"], "2027-04-05")


class BlindSelection(unittest.TestCase):
    def test_parameters_are_required(self):
        signature = inspect.signature(ag.blind_selection)
        self.assertIs(signature.parameters["proportion"].default, inspect.Parameter.empty)
        self.assertIs(signature.parameters["seed"].default, inspect.Parameter.empty)
        with self.assertRaises(TypeError):
            ag.blind_selection(package())
        for bad in (0, 1.5, -0.1, True):
            with self.assertRaises(ValueError):
                ag.blind_selection(package(), proportion=bad, seed="s")
        with self.assertRaises(ValueError):
            ag.blind_selection(package(), proportion=0.5, seed="")

    def test_selection_by_band_plus_every_held_series(self):
        sel = ag.blind_selection(package(), proportion=0.5, seed="ensayo-1")
        key = {k["visita_id"]: k for k in sel["clave_privada"]}
        # visits with a photo: baja 9, media 10 (one I without photo), alta 12 (two I without photo), unica 3
        self.assertEqual([(b["franja"], b["visitas_con_foto"]) for b in sel["por_franja"]],
                         [("baja", 9), ("media", 10), ("alta", 12), ("unica", 3)])
        sampled = lambda band: sum(k["motivo"].startswith("muestra") for k in sel["clave_privada"]      # noqa: E731
                                   if k["visita_id"] in band)
        visits = {v["visita_id"]: v for v in package().rows("visitas")}
        of = lambda prefix: {vid for vid, v in visits.items() if v["serie_id"].startswith(prefix)}      # noqa: E731
        self.assertEqual((sampled(of("F-PAS-B")), sampled(of("F-PAS-M")), sampled(of("F-PAS-A")), sampled(of("F-SGL"))), (5, 5, 6, 2))
        for held in ("V008", "V009", "V010", "V033", "V034", "V035"):           # F-PAS-B03 and F-PAS-A03, whole
            self.assertIn(held, key)
        self.assertNotIn("V014", key)                                           # no photo, nothing to read

    def test_what_the_reader_gets_reveals_nothing(self):
        sel = ag.blind_selection(package(), proportion=0.5, seed="ensayo-1")
        self.assertEqual(len(sel["para_lectura"]), len(sel["clave_privada"]))
        for code in sel["para_lectura"]:
            self.assertRegex(code, r"^L-[0-9a-f]{12}$")
        text = json.dumps(sel["para_lectura"])
        self.assertNotRegex(text, r"V0\d\d|F0\d\d[GD]|2027|PAS|SGL|OBS|baja|media|alta")
        self.assertEqual(len(set(sel["para_lectura"])), len(sel["para_lectura"]))

    def test_same_seed_same_list_other_seed_other_codes(self):
        one = ag.blind_selection(package(), proportion=0.5, seed="ensayo-1")
        self.assertEqual(one, ag.blind_selection(package(), proportion=0.5, seed="ensayo-1"))
        other = ag.blind_selection(package(), proportion=0.5, seed="ensayo-2")
        self.assertFalse(set(one["para_lectura"]) & set(other["para_lectura"]))

    def test_a_photo_with_camera_metadata_is_not_exportable(self):
        ds = package()
        for p in ds.tables["fotos"]:
            if p["visita_id"] == "V001":
                p["metadatos_retirados"] = "no"
        sel = ag.blind_selection(ds, proportion=1, seed="s")
        self.assertEqual(sel["no_exportables_por_metadatos"], ["V001"])
        self.assertNotIn("V001", {k["visita_id"] for k in sel["clave_privada"]})


class Predictions(unittest.TestCase):
    def test_package_predictions_are_classified_as_the_package_says(self):
        # FICTICIO_predicciones.csv: P-01 «valida = si»; P-02 «valida = no», issued after the first D of its band.
        result = forecast.evaluate_predictions(package())
        self.assertEqual((result["emitidas"], result["validas"], result["excluidas"]), (2, 1, 1))
        self.assertEqual(result["motivos_exclusion"], {"tardia": 1})
        by = {p["prediccion_id"]: p for p in result["predicciones"]}
        self.assertEqual((by["P-01"]["estado"], by["P-01"]["motivos_exclusion"]), ("valida", []))
        self.assertEqual((by["P-02"]["estado"], by["P-02"]["motivos_exclusion"], by["P-02"]["comparacion"]), ("excluida", ["tardia"], None))
        self.assertFalse(result["validacion_independiente"])
        self.assertEqual(result["sello"], {"estado": "no_aportado"})

    def test_valid_prediction_against_the_intervals_of_its_band_by_hand(self):
        # P-01, PAS / baja, predicts 2027-04-10. Eligible series: B01 complete (04-05, 04-12]: inside, distance 0.
        # B02 left-censored (—, 03-29]: 04-10 is after the known end, 12 days. B03 is held: shown apart.
        k = {p["prediccion_id"]: p for p in forecast.evaluate_predictions(package())["predicciones"]}["P-01"]["comparacion"]
        self.assertEqual(k["series_elegibles"], 2)
        self.assertEqual(k["completos"], {"n": 1, "dentro": 1, "distancias_dias": [0]})
        self.assertEqual(k["censura_izquierda"], {"n": 1, "compatible_extremo_conocido": 0, "distancias_dias": [12]})
        self.assertEqual(k["censura_derecha"], {"n": 0, "compatible_extremo_conocido": 0, "distancias_dias": []})
        self.assertEqual(k["aparte"], {"retenidas": 1, "sustitutas": 0})
        self.assertEqual(sorted(d["serie_id"] for d in k["detalle"]), ["F-PAS-B01", "F-PAS-B02"])

    def test_inside_and_distance_are_two_magnitudes(self):
        complete = {"ultimo_sin_d": "2027-04-05", "primero_con_d": "2027-04-12", "tipo": "completo"}
        look = lambda day, iv: (lambda c: (c["dentro"], c["compatible_extremo_conocido"], c["distancia_dias"]))(forecast.compare(day, iv))   # noqa: E731
        self.assertEqual(look("2027-04-05", complete), (False, None, 0))       # on the open end: distance zero, not inside
        self.assertEqual(look("2027-04-06", complete), (True, None, 0))
        self.assertEqual(look("2027-04-12", complete), (True, None, 0))        # the closed end is inside
        self.assertEqual(look("2027-04-13", complete), (False, None, 1))
        self.assertEqual(look("2027-04-01", complete), (False, None, 4))
        right = {"ultimo_sin_d": "2027-04-29", "primero_con_d": "", "tipo": "censura_derecha"}
        self.assertEqual(look("2027-04-29", right), (None, False, 0))          # open end again
        self.assertEqual(look("2027-04-30", right), (None, True, 0))
        self.assertEqual(look("2027-04-20", right), (None, False, 9))
        left = {"ultimo_sin_d": "", "primero_con_d": "2027-03-29", "tipo": "censura_izquierda"}
        self.assertEqual(look("2027-03-29", left), (None, True, 0))
        self.assertEqual(look("2027-03-30", left), (None, False, 1))
        nothing = {"ultimo_sin_d": "", "primero_con_d": "", "tipo": "sin_informacion"}
        self.assertEqual(look("2027-04-10", nothing), (None, None, None))

    def test_an_excluded_prediction_is_counted_never_deleted(self):
        ds = package()
        ds.tables["predicciones"].append({"prediccion_id": "P-03", "region": "PAS", "franja": "media", "emitida": "2027-03-20T10:00",
                                          "modelo_version": "ficticio-0", "huella_entradas": "", "fuente_meteo": "AEMET (ficticio)",
                                          "d_predicho": "2027-04-14", "valida": "no", "motivo_exclusion": "sin huella", "_line": 4})
        result = forecast.evaluate_predictions(ds)
        self.assertEqual((result["emitidas"], result["validas"], result["excluidas"]), (3, 1, 2))
        self.assertEqual(result["motivos_exclusion"], {"sin_huella": 1, "tardia": 1})
        self.assertEqual([p["prediccion_id"] for p in result["predicciones"]], ["P-01", "P-02", "P-03"])

    def test_the_seal_must_precede_the_campaign_and_match_the_model(self):
        config = {"version": "ficticio-0", "form": "thermal_sum", "base_c": 5.0, "start": "2027-02-01", "threshold": 150.0,
                  "source": "AEMET (ficticio)"}
        in_time = forecast.seal(config, sealed_at="2027-03-01T09:00")
        self.assertTrue(forecast.verify_seal(in_time))
        self.assertRegex(in_time["sha256"], r"^[0-9a-f]{64}$")
        self.assertIn("no es un registro público", in_time["scope"])
        self.assertEqual(in_time, forecast.seal(copy.deepcopy(config), sealed_at="2027-03-01T09:00"))
        result = forecast.evaluate_predictions(package(), in_time)
        self.assertEqual((result["validas"], result["sello"]["estado"], result["sello"]["primera_visita"]), (1, "verificado", "2027-03-29"))
        late = forecast.seal(config, sealed_at="2027-03-29T08:00")             # the day of the first visit
        result = forecast.evaluate_predictions(package(), late)
        # both predictions use the sealed model: P-01 falls for the late seal, P-02 for the late seal and its own lateness
        self.assertEqual((result["validas"], result["motivos_exclusion"]), (0, {"sello_tardio": 2, "tardia": 1}))
        self.assertEqual({p["prediccion_id"]: p["motivos_exclusion"] for p in result["predicciones"]},
                         {"P-01": ["sello_tardio"], "P-02": ["tardia", "sello_tardio"]})
        other = forecast.seal({**config, "version": "ficticio-1"}, sealed_at="2027-03-01T09:00")
        self.assertEqual(forecast.evaluate_predictions(package(), other)["motivos_exclusion"], {"tardia": 1, "version_sin_sello": 2})

    def test_a_tampered_seal_is_refused(self):
        sealed = forecast.seal({"version": "ficticio-0", "base_c": 5.0}, sealed_at="2027-03-01T09:00")
        sealed["config"]["base_c"] = 4.0
        self.assertFalse(forecast.verify_seal(sealed))
        with self.assertRaises(ValueError):
            forecast.evaluate_predictions(package(), sealed)

    def test_open_decisions_cannot_be_sealed(self):
        with self.assertRaisesRegex(ValueError, "threshold"):
            forecast.seal({"version": "x", "base_c": 5.0, "threshold": "[fijar]"}, sealed_at="2027-03-01T09:00")
        with self.assertRaises(ValueError):
            forecast.seal({"base_c": 5.0}, sealed_at="2027-03-01T09:00")
        with self.assertRaises(ValueError):
            forecast.seal({"version": "x"}, sealed_at="marzo")
        with self.assertRaises(TypeError):
            forecast.seal({"version": "x"})                                    # no date assumed


# Example values, synthetic mode only: a base of 5 °C and thresholds of 7 and 20 are not protocol parameters.
BASE, START, EMITTED = 5.0, "2027-03-01", "2027-03-04T10:00"


class DegreeDays(unittest.TestCase):
    def daily(self):
        return forecast.read_daily_csv(DATA / "SINTETICO_meteo_diaria.csv")

    def test_the_fixture_is_read_with_its_availability_instants(self):
        d = self.daily()
        self.assertEqual(len(d), 5)
        self.assertEqual(d[0], {"date": "2027-03-01", "tmean": 6.0, "kind": "observed", "available": "2027-03-02T08:00"})
        self.assertEqual(d[4], {"date": "2027-03-05", "tmean": 8.0, "kind": "forecast", "available": "2027-03-04T06:00"})

    def test_sum_by_hand(self):
        # 6.0, 2.0, 9.5 observed; 7.0, 8.0 from a forecast archived before the emission. Above 5: 1 + 0 + 4.5 + 2 + 3 = 10.5
        r = forecast.degree_days(self.daily(), base_c=BASE, start=START, emitted=EMITTED)
        self.assertEqual((r["sum"], r["days"], r["expected_days"], r["gaps"], r["forecast_days"], r["end"]), (10.5, 5, 5, [], 2, "2027-03-05"))
        self.assertEqual(forecast.degree_days(self.daily(), base_c=BASE, start=START, emitted=EMITTED, end="2027-03-03")["sum"], 5.5)
        self.assertEqual(forecast.degree_days(self.daily(), base_c=BASE, start="2027-03-03", emitted=EMITTED)["sum"], 9.5)
        self.assertEqual(forecast.degree_days(self.daily(), base_c=0.0, start=START, emitted=EMITTED)["sum"], 32.5)
        self.assertIs(engine.degree_days, forecast.degree_days)                 # the public name is the same function

    def test_base_start_and_emission_have_no_default(self):
        for name in ("base_c", "start", "emitted"):
            parameter = inspect.signature(forecast.degree_days).parameters[name]
            self.assertIs(parameter.default, inspect.Parameter.empty, name)
            self.assertEqual(parameter.kind, inspect.Parameter.KEYWORD_ONLY, name)
        with self.assertRaises(TypeError):
            forecast.degree_days(self.daily(), start=START, emitted=EMITTED)
        with self.assertRaises(TypeError):
            forecast.degree_days(self.daily(), base_c=BASE, emitted=EMITTED)
        with self.assertRaises(TypeError):
            forecast.degree_days(self.daily(), base_c=BASE, start=START)
        with self.assertRaises(TypeError):
            forecast.degree_days(self.daily(), base_c=None, start=START, emitted=EMITTED)
        with self.assertRaises(ValueError):
            forecast.degree_days(self.daily(), base_c=BASE, start="marzo", emitted=EMITTED)
        for name in ("base_c", "start", "threshold", "emitted"):
            self.assertIs(inspect.signature(forecast.threshold_date).parameters[name].default, inspect.Parameter.empty, name)

    def test_inputs_not_available_at_the_emission_are_refused(self):
        with self.assertRaisesRegex(ValueError, "leakage"):                     # an observed day on the emission day
            forecast.degree_days(self.daily()[:3], base_c=BASE, start=START, emitted="2027-03-03T10:00")
        with self.assertRaisesRegex(ValueError, "leakage"):                     # a forecast archived after the emission
            forecast.degree_days(self.daily(), base_c=BASE, start=START, emitted="2027-03-04T05:00")
        with self.assertRaisesRegex(ValueError, "leakage"):                     # an observation published after the emission
            forecast.degree_days(self.daily()[:3] , base_c=BASE, start=START, emitted="2027-03-04T07:00")
        late_forecast = self.daily()
        del late_forecast[3]["available"]
        with self.assertRaisesRegex(ValueError, "availability"):                # a forecast must say when it existed
            forecast.degree_days(late_forecast, base_c=BASE, start=START, emitted=EMITTED)
        with self.assertRaisesRegex(ValueError, "conflicting"):
            forecast.degree_days(self.daily() + [self.daily()[0]], base_c=BASE, start=START, emitted=EMITTED)

    def test_a_gap_is_not_a_zero(self):
        missing_day = [d for d in self.daily() if d["date"] != "2027-03-02"]
        r = forecast.degree_days(missing_day, base_c=BASE, start=START, emitted=EMITTED)
        self.assertEqual((r["sum"], r["gaps"], r["days"], r["expected_days"]), (None, ["2027-03-02"], 4, 5))
        missing_value = self.daily()
        missing_value[1]["tmean"] = None
        self.assertEqual(forecast.degree_days(missing_value, base_c=BASE, start=START, emitted=EMITTED)["sum"], None)
        nothing = forecast.degree_days([], base_c=BASE, start=START, emitted=EMITTED)
        self.assertEqual((nothing["sum"], nothing["days"]), (None, 0))          # no data is not «0 degree days»
        before = forecast.degree_days(self.daily(), base_c=BASE, start="2027-02-27", emitted=EMITTED)
        self.assertEqual((before["sum"], before["gaps"]), (None, ["2027-02-27", "2027-02-28"]))

    def test_threshold_date_by_hand(self):
        # running sum: 1.0, 1.0, 5.5, 7.5, 10.5
        self.assertEqual(forecast.threshold_date(self.daily(), base_c=BASE, start=START, threshold=7.0, emitted=EMITTED),
                         {"date": "2027-03-04", "why_not": "", "gap": None, "sum": 7.5})
        self.assertEqual(forecast.threshold_date(self.daily(), base_c=BASE, start=START, threshold=5.5, emitted=EMITTED)["date"], "2027-03-03")
        never = forecast.threshold_date(self.daily(), base_c=BASE, start=START, threshold=20.0, emitted=EMITTED)
        self.assertEqual((never["date"], never["why_not"], never["sum"]), (None, "umbral_no_alcanzado", 10.5))
        gap = forecast.threshold_date([d for d in self.daily() if d["date"] != "2027-03-02"], base_c=BASE, start=START,
                                      threshold=7.0, emitted=EMITTED)
        self.assertEqual((gap["date"], gap["why_not"], gap["gap"]), (None, "hueco", "2027-03-02"))
        with self.assertRaises(ValueError):
            forecast.threshold_date(self.daily(), base_c=BASE, start=START, threshold=0, emitted=EMITTED)

    def emit(self, **change):
        args = dict(prediction_id="P-S1", region="PAS", band="baja", emitted=EMITTED, source="SINTÉTICO",
                    model={"version": "sintetico-0", "form": "thermal_sum", "base_c": BASE, "start": START, "threshold": 7.0},
                    calibration=None)
        args.update(change)
        return forecast.emit_prediction(self.daily(), **args)

    def test_an_uncalibrated_prediction_is_labelled_and_not_operational(self):
        out = self.emit()
        self.assertEqual(tuple(out["row"]), ("prediccion_id", "region", "franja", "emitida", "modelo_version", "huella_entradas",
                                             "fuente_meteo", "d_predicho", "valida", "motivo_exclusion"))
        self.assertEqual((out["label"], out["operational"]), ("sin calibración", False))
        self.assertEqual(out["row"]["modelo_version"], "sintetico-0 (sin calibración)")
        self.assertEqual((out["row"]["d_predicho"], out["row"]["valida"]), ("2027-03-04", "si"))
        self.assertRegex(out["row"]["huella_entradas"], r"^[0-9a-f]{64}$")
        self.assertEqual(out["row"]["huella_entradas"], forecast.fingerprint(out["snapshot"]))
        self.assertEqual(out["snapshot"]["emitted"], EMITTED)
        self.assertEqual(len(out["snapshot"]["daily"]), 5)

    def test_the_fingerprint_follows_the_inputs(self):
        same, changed = self.emit(), self.emit(model={"version": "sintetico-0", "form": "thermal_sum", "base_c": 4.0, "start": START,
                                                      "threshold": 7.0})
        self.assertEqual(same["row"]["huella_entradas"], self.emit()["row"]["huella_entradas"])
        self.assertNotEqual(same["row"]["huella_entradas"], changed["row"]["huella_entradas"])

    def test_no_date_when_the_inputs_do_not_reach_it(self):
        out = self.emit(model={"version": "sintetico-0", "form": "thermal_sum", "base_c": BASE, "start": START, "threshold": 20.0})
        self.assertEqual((out["row"]["d_predicho"], out["row"]["valida"], out["operational"]), ("", "no", False))
        self.assertIn("umbral_no_alcanzado", out["row"]["motivo_exclusion"])

    def test_model_and_calibration_are_explicit(self):
        with self.assertRaisesRegex(ValueError, "threshold"):
            self.emit(model={"version": "sintetico-0", "form": "thermal_sum", "base_c": BASE, "start": START})
        with self.assertRaises(ValueError):
            self.emit(model={"version": "sintetico-0", "form": "red neuronal"})
        with self.assertRaises(ValueError):                                     # calibrating with the season itself is not external
            self.emit(calibration={"source": "SINTÉTICO", "data_until": "2027-03-04"})
        with self.assertRaises(TypeError):
            forecast.emit_prediction(self.daily(), prediction_id="P", region="PAS", band="baja", emitted=EMITTED,
                                     model={}, source="x")                      # calibration must be stated, even as None
        calibrated = self.emit(calibration={"source": "SINTÉTICO externo", "data_until": "2026-06-30"})
        self.assertEqual((calibrated["label"], calibrated["operational"], calibrated["row"]["modelo_version"]),
                         ("calibración externa", True, "sintetico-0"))

    def test_calendar_reference_is_an_explicit_date(self):
        out = self.emit(model={"version": "calendario-0", "form": "calendar", "date": "2027-04-10"})
        self.assertEqual((out["row"]["d_predicho"], out["label"]), ("2027-04-10", "sin calibración"))
        with self.assertRaises(ValueError):
            self.emit(model={"version": "calendario-0", "form": "calendar"})


class StandGreenness(unittest.TestCase):
    def scene(self):
        return json.loads((DATA / "SINTETICO_escena_rodal.json").read_text(encoding="utf-8"))

    def test_fixture_by_hand(self):
        # Stand polygon: columns 0–2 of a 4 × 4 grid of 10 m = 12 pixels. Scene classification at 20 m: left half
        # vegetation (4), top right cloud (9), bottom right snow (11) → column 2 gives 2 cloud + 2 snow.
        # The 8 vegetation pixels, reflectance = DN × 0.0001 − 0.1:
        #   (0,0) red 0.05 nir 0.45 → 0.40/0.50 = 0.8      (0,1) red 0.10 nir 0.30 → 0.20/0.40 = 0.5
        #   (1,0) red DN 0: no data                         (1,1) red 0.10 nir 0.40 → 0.30/0.50 = 0.6
        #   (2,0) red 0 nir 0: zero denominator             (2,1) red 0.20 nir 0.20 → 0
        #   (3,0) red −0.05: negative reflectance           (3,1) red 0.04 nir 0.36 → 0.32/0.40 = 0.8
        # Clear values 0, 0.5, 0.6, 0.8, 0.8 → median 0.6; clear fraction 5/12 = 0.4167.
        r = satellite.stand_index(self.scene(), index="NDVI")
        self.assertEqual((r["pixels_stand"], r["pixels_clear"], r["clear_fraction"], r["value_median"]), (12, 5, 0.4167, 0.6))
        self.assertEqual(r["excluded"], {"denominador_nulo": 1, "nieve": 2, "nube": 2, "reflectancia_negativa": 1, "sin_datos": 1})
        self.assertEqual(r["pixels_clear"] + sum(r["excluded"].values()), r["pixels_stand"])
        self.assertEqual((r["stand"], r["unit"], r["index"], r["exploratory"], r["evaluable"], r["synthetic"]),
                         ("R-SINT-1", "rodal", "NDVI", True, True, True))

    def test_never_a_date_and_never_a_branch(self):
        r = satellite.stand_index(self.scene(), index="NDVI")
        self.assertIsNone(r["stand_date"])
        self.assertFalse({"serie_id", "series", "rama", "yema", "bud", "branch", "visita_id"} & set(r))
        for key in ("series", "serie_id", "branch", "rama", "yema", "bud", "visita_id"):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "never assigned"):
                satellite.stand_index({**self.scene(), key: "F-PAS-B01"}, index="NDVI")

    def test_the_index_is_an_explicit_choice(self):
        self.assertIs(inspect.signature(satellite.stand_index).parameters["index"].default, inspect.Parameter.empty)
        with self.assertRaises(TypeError):
            satellite.stand_index(self.scene())
        coverage = satellite.stand_index(self.scene(), index=None)              # no index fixed: coverage only
        self.assertEqual((coverage["value_median"], coverage["evaluable"], coverage["why_not"], coverage["clear_fraction"]),
                         (None, False, "indice_sin_fijar", 0.4167))
        with self.assertRaises(ValueError):
            satellite.stand_index(self.scene(), index="EVI")

    def test_no_threshold_unless_given(self):
        self.assertIsNone(inspect.signature(satellite.stand_index).parameters["min_clear_fraction"].default)
        r = satellite.stand_index(self.scene(), index="NDVI", min_clear_fraction=0.5)
        self.assertEqual((r["value_median"], r["evaluable"], r["why_not"]), (None, False, "fraccion_despejada_insuficiente"))
        self.assertEqual(satellite.stand_index(self.scene(), index="NDVI", min_clear_fraction=0.4)["value_median"], 0.6)

    def test_a_scene_without_valid_pixels_gives_no_value(self):
        scene = self.scene()
        scene["scl"]["data"] = [[9, 9], [3, 10]]
        r = satellite.stand_index(scene, index="NDVI")
        self.assertEqual((r["pixels_clear"], r["clear_fraction"], r["value_median"], r["evaluable"], r["why_not"]),
                         (0, 0.0, None, False, "sin_pixeles_validos"))
        self.assertEqual(r["excluded"], {"cirro": 2, "nube": 6, "sombra": 4})

    def test_whole_grid_when_no_polygon_is_given(self):
        scene = self.scene()
        del scene["polygon"]
        r = satellite.stand_index(scene, index="NDVI")
        self.assertEqual((r["pixels_stand"], r["pixels_clear"], r["clear_fraction"]), (16, 5, 0.3125))
        self.assertEqual((r["excluded"]["nube"], r["excluded"]["nieve"]), (4, 4))

    def test_projection_alignment_resolution_scale_and_offset_are_checked_not_guessed(self):
        def broken(change):
            scene = self.scene()
            change(scene)
            return scene
        cases = {
            "projection": lambda s: s["nir"].update(crs="EPSG:25830"),
            "alignment": lambda s: s["nir"].update(origin=[400005, 4780000]),
            "resolution": lambda s: s["nir"].update(pixel=20),
            "classification factor": lambda s: s["scl"].update(pixel=15),
            "classification extent": lambda s: s["scl"].update(data=[[4, 9]]),
            "scale": lambda s: s.pop("scale"),
            "offset": lambda s: s.pop("offset"),
            "nodata": lambda s: s.pop("nodata"),
            "polygon projection": lambda s: s["polygon"].update(crs="EPSG:4326"),
            "ragged": lambda s: s["red"]["data"][0].pop(),
            "size": lambda s: s["nir"]["data"].pop(),
            "level": lambda s: s.update(level="L1C"),
            "unknown class": lambda s: s["scl"].update(data=[[4, 42], [4, 11]]),
            "missing band metadata": lambda s: s["red"].pop("crs"),
        }
        for name, change in cases.items():
            with self.subTest(case=name), self.assertRaises(ValueError):
                satellite.stand_index(broken(change), index="NDVI")

    def test_plain_grids_must_have_the_same_shape(self):
        plain = {"stand": "R", "level": "L2A", "red": [[0.1, 0.1], [0.4, 0.2]], "nir": [[0.8, 0.5], [0.9, 0.3]], "scl": [[4, 4], [9, 5]]}
        self.assertEqual(engine.ndvi_stand(plain), {"stand": "R", "clear_fraction": 0.75, "ndvi_median": 0.6667})
        with self.assertRaises(ValueError):                                     # used to be cut to the shortest grid in silence
            engine.ndvi_stand({**plain, "scl": [[4, 4]]})
        with self.assertRaises(ValueError):
            engine.ndvi_stand({**plain, "nir": [[0.8], [0.9]]})

    def test_package_satellite_table_by_stand(self):
        # FICTICIO_satelite_rodal.csv: R-PAS-1 has a cloudy scene (no value) and a clear one (0.50); R-PAS-3 mixes meadow.
        stands = {s["rodal_id"]: s for s in satellite.stand_summary(package())}
        one = stands["R-PAS-1"]
        self.assertEqual((one["escenas"], one["utiles"], one["huecos"], one["estado"], one["evaluable"]), (2, 1, 1, "descriptivo", True))
        self.assertEqual(one["valores"], [{"fecha_escena": "2027-04-13", "valor_mediana": 0.5, "fraccion_despejada": 0.95}])
        self.assertEqual(one["motivos_hueco"], {"nube": 1})
        self.assertEqual((one["indice"], one["indice_fijado"]), (["[fijar]"], False))
        three = stands["R-PAS-3"]
        self.assertEqual((three["escenas"], three["utiles"], three["mezcla_cubiertas"], three["estado"], three["evaluable"]),
                         (1, 0, True, "contraste_retirado", False))
        for stand in stands.values():
            self.assertIsNone(stand["fecha_rodal"])                             # no dating method fixed, none applied
            self.assertEqual(stand["unidad"], "rodal")
            self.assertNotRegex(json.dumps(stand), r"F-PAS|serie_id|yema")

    def test_no_function_takes_a_stand_value_to_a_series(self):
        for module in (satellite, summary, engine):
            for name, function in inspect.getmembers(module, inspect.isfunction):
                if function.__module__ == satellite.__name__:
                    self.assertFalse({"series", "serie", "visits", "branch"} & set(inspect.signature(function).parameters), name)
        source = (ROOT / "terra" / "viriditas" / "summary.py").read_text(encoding="utf-8")
        self.assertNotRegex(source, re.compile(r"ndvi|satelite|stand_index", re.I))


if __name__ == "__main__":
    unittest.main()
