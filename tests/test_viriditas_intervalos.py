"""Viriditas interval rule: the eleven synthetic series of the design package against the table written by hand in the
package (terra/viriditas/casos/FICTICIO_esperado_intervalos.csv), open ends, censoring, I and SV, damage, order by
instant, and the same cases against the browser twin (viriditasInterval in docs/plataforma.js, read only).

Every series here is synthetic (prefix F- or built inline): none of it is a field result.
"""
import csv
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from terra.viriditas import engine

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "terra" / "viriditas" / "casos"
PLATFORM_JS = ROOT / "docs" / "plataforma.js"


def rows(path):
    with Path(path).open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def v(date, state, time="10:30", damage="ninguno"):
    return {"date": date, "time": time, "state": state, "damage": damage}


# Extra synthetic sequences, each with the interval expected from the protocol rules (01-protocolo.md §4), written
# here by hand: (visits, turns without visit, expected fields).
EXTRA = {
    "left_open_first_visit_is_D": ([v("2027-04-01", "D"), v("2027-04-05", "D")], 0,
                                   {"ultimo_sin_d": "", "primero_con_d": "2027-04-01", "tipo": "censura_izquierda"}),
    "right_open_never_D": ([v("2027-04-01", "A"), v("2027-04-05", "C")], 0,
                           {"ultimo_sin_d": "2027-04-05", "primero_con_d": "", "tipo": "censura_derecha"}),
    "only_I_is_no_information": ([v("2027-04-01", "I"), v("2027-04-05", "I")], 2,
                                 {"ultimo_sin_d": "", "primero_con_d": "", "tipo": "sin_informacion",
                                  "visitas_validas": 0, "visitas_i": 2, "turnos_sv": 2}),
    "no_visit_at_all": ([], 3, {"ultimo_sin_d": "", "primero_con_d": "", "tipo": "sin_informacion", "turnos_sv": 3}),
    "I_between_does_not_move_the_ends": ([v("2027-04-01", "B"), v("2027-04-05", "I"), v("2027-04-08", "I"), v("2027-04-12", "D")], 0,
                                         {"ultimo_sin_d": "2027-04-01", "primero_con_d": "2027-04-12", "tipo": "completo",
                                          "visitas_validas": 2, "visitas_i": 2}),
    "I_before_D_does_not_close_the_left_end": ([v("2027-04-01", "I"), v("2027-04-05", "D")], 0,
                                               {"ultimo_sin_d": "", "primero_con_d": "2027-04-05", "tipo": "censura_izquierda"}),
    "unsorted_input_is_ordered": ([v("2027-04-12", "D"), v("2027-04-01", "A"), v("2027-04-05", "C")], 0,
                                  {"ultimo_sin_d": "2027-04-05", "primero_con_d": "2027-04-12", "tipo": "completo", "retenida": "no"}),
    "frost_after_D_keeps_the_first_D": ([v("2027-04-01", "C"), v("2027-04-05", "D"), v("2027-04-08", "D", damage="helada")], 0,
                                        {"ultimo_sin_d": "2027-04-01", "primero_con_d": "2027-04-05", "tipo": "completo",
                                         "dano": "si", "retenida": "no"}),
    "damage_does_not_change_the_state": ([v("2027-04-01", "C", damage="ramoneo")], 0,
                                         {"ultimo_sin_d": "2027-04-01", "tipo": "censura_derecha", "dano": "si"}),
    "non_D_after_D_is_held": ([v("2027-04-01", "A"), v("2027-04-05", "D"), v("2027-04-08", "B")], 0,
                              {"ultimo_sin_d": "2027-04-01", "primero_con_d": "2027-04-05", "tipo": "completo",
                               "retenida": "si", "motivo_retencion": "incoherencia_post_d"}),
    "step_back_is_held": ([v("2027-04-01", "C"), v("2027-04-05", "B")], 0,
                          {"ultimo_sin_d": "2027-04-05", "tipo": "censura_derecha", "retenida": "si", "motivo_retencion": "retroceso"}),
}

# The same day with no time, or with the same time: the order was not observed. The visit without D is ambiguous:
# it does not close the left end and the series is held, whatever the order of the rows. Expected by hand.
_OPEN = {"ultimo_sin_d": "", "primero_con_d": "2027-04-05", "tipo": "censura_izquierda", "retenida": "si", "motivo_retencion": "orden_indeterminado"}
AMBIGUOUS = {
    "no_time_C_and_D": ([v("2027-04-05", "C", time=""), v("2027-04-05", "D", time="")], 0, _OPEN),
    "tied_time_C_and_D": ([v("2027-04-05", "C", time="10:00"), v("2027-04-05", "D", time="10:00")], 0, _OPEN),
    "one_time_missing": ([v("2027-04-05", "C", time="09:00"), v("2027-04-05", "D", time="")], 0, _OPEN),
    "earlier_day_still_closes": ([v("2027-04-01", "B", time=""), v("2027-04-05", "C", time=""), v("2027-04-05", "D", time="")], 0,
                                 {"ultimo_sin_d": "2027-04-01", "primero_con_d": "2027-04-05", "tipo": "completo", "retenida": "si", "motivo_retencion": "orden_indeterminado"}),
    "tied_states_are_not_a_step_back": ([v("2027-04-05", "C", time=""), v("2027-04-05", "B", time="")], 0,
                                        {"tipo": "censura_derecha", "retenida": "no", "motivo_retencion": ""}),
}

# Two visits on the same day with different times: the order is the instant (ENCARGO-VIRIDITAS §3). Expected by hand.
SAME_DAY = {
    "same_day_C_then_D": ([v("2027-04-01", "A"), v("2027-04-05", "C", time="09:00"), v("2027-04-05", "D", time="17:00")], 0,
                          {"ultimo_sin_d": "2027-04-05", "primero_con_d": "2027-04-05", "tipo": "completo", "retenida": "no"}),
    "same_day_only_C_then_D": ([v("2027-04-05", "C", time="09:00"), v("2027-04-05", "D", time="17:00")], 0,
                               {"ultimo_sin_d": "2027-04-05", "primero_con_d": "2027-04-05", "tipo": "completo"}),
    "same_day_D_then_C": ([v("2027-04-05", "D", time="09:00"), v("2027-04-05", "C", time="17:00")], 0,
                          {"ultimo_sin_d": "", "primero_con_d": "2027-04-05", "tipo": "censura_izquierda",
                           "retenida": "si", "motivo_retencion": "incoherencia_post_d"}),
}


class PackageSeries(unittest.TestCase):
    """The eleven series of the package, field by field, against the table the package wrote by hand."""

    def test_eleven_series_equal_the_hand_written_table(self):
        expected = rows(CASES / "FICTICIO_esperado_intervalos.csv")
        self.assertEqual(len(expected), 11)
        got = engine.intervals_from_csv(CASES / "FICTICIO_visitas.csv", CASES / "FICTICIO_turnos.csv")
        self.assertEqual(sorted(got), sorted(e["serie_id"] for e in expected))
        for e in expected:
            with self.subTest(serie=e["serie_id"]):
                mine = got[e["serie_id"]]
                for field, value in e.items():
                    if field != "serie_id":
                        self.assertEqual(str(mine[field]), value, f"{e['serie_id']} {field}")

    def test_each_documented_case_of_the_package_readme(self):
        # ejemplos-sinteticos/LEEME.md: what each series rehearses and the interval it must give.
        got = engine.intervals_from_csv(CASES / "FICTICIO_visitas.csv", CASES / "FICTICIO_turnos.csv")
        table = {
            "F-PAS-B01": ("completo", "2027-04-05", "2027-04-12"), "F-PAS-B02": ("censura_izquierda", "", "2027-03-29"),
            "F-PAS-M01": ("completo", "2027-04-12", "2027-04-15"), "F-PAS-M02": ("censura_derecha", "2027-04-01", ""),
            "F-PAS-A01": ("censura_derecha", "2027-04-29", ""), "F-PAS-A04": ("sin_informacion", "", ""),
        }
        for sid, (kind, last, first) in table.items():
            self.assertEqual((got[sid]["tipo"], got[sid]["ultimo_sin_d"], got[sid]["primero_con_d"]), (kind, last, first), sid)
        self.assertEqual((got["F-PAS-B03"]["retenida"], got["F-PAS-B03"]["motivo_retencion"]), ("si", "retroceso"))
        self.assertEqual((got["F-PAS-A03"]["retenida"], got["F-PAS-A03"]["motivo_retencion"]), ("si", "incoherencia_post_d"))
        self.assertEqual(got["F-PAS-A02"]["dano"], "si")
        self.assertEqual(got["F-PAS-M01"]["visitas_i"], 1)


class Rule(unittest.TestCase):
    def check(self, cases):
        for name, (visits, sv, expected) in cases.items():
            with self.subTest(case=name):
                got = engine.interval(visits, sv)
                self.assertEqual({k: got[k] for k in expected}, expected)

    def test_open_ends_censoring_damage_and_holds(self):
        self.check(EXTRA)

    def test_same_day_visits_are_ordered_by_instant(self):
        self.check(SAME_DAY)

    def test_same_day_without_a_known_order_closes_nothing_is_held_and_does_not_depend_on_row_order(self):
        self.check(AMBIGUOUS)
        for name, (visits, sv, expected) in AMBIGUOUS.items():
            with self.subTest(case=name):
                self.assertEqual(engine.interval(list(reversed(visits)), sv), engine.interval(visits, sv))

    def test_same_day_instants_are_kept_in_the_detail(self):
        d = engine.interval_detail(SAME_DAY["same_day_C_then_D"][0])
        self.assertEqual(d["ultimo_sin_d_instante"], "2027-04-05T09:00")
        self.assertEqual(d["primero_con_d_instante"], "2027-04-05T17:00")
        self.assertEqual(d["amplitud_dias"], 0)

    def test_no_date_is_ever_imputed(self):
        for visits, sv, _ in list(EXTRA.values()) + list(SAME_DAY.values()):
            got = engine.interval_detail(visits, sv)
            dates = {x["date"] for x in visits} | {""}
            self.assertIn(got["ultimo_sin_d"], dates)
            self.assertIn(got["primero_con_d"], dates)
            for key in got:
                self.assertNotRegex(key, r"central|medio|imput|estimad")

    def test_width_only_for_complete_intervals(self):
        self.assertEqual(engine.interval_detail(EXTRA["I_between_does_not_move_the_ends"][0])["amplitud_dias"], 11)
        self.assertIsNone(engine.interval_detail(EXTRA["left_open_first_visit_is_D"][0])["amplitud_dias"])
        self.assertIsNone(engine.interval_detail(EXTRA["right_open_never_D"][0])["amplitud_dias"])
        self.assertIsNone(engine.interval_detail([])["amplitud_dias"])

    def test_damage_kinds_are_listed_apart(self):
        d = engine.interval_detail([v("2027-04-01", "C", damage="helada"), v("2027-04-05", "D", damage="no_evaluable")])
        self.assertEqual(d["dano_tipos"], ["helada", "no_evaluable"])
        self.assertEqual(d["tipo"], "completo")


@unittest.skipUnless(shutil.which("node") and PLATFORM_JS.exists(), "node or docs/plataforma.js not available")
class BrowserTwin(unittest.TestCase):
    """The Python engine and viriditasInterval (docs/plataforma.js) on the same cases. The JS file is never edited here."""

    @classmethod
    def js(cls, cases):
        script = ("const C=require(process.argv[1]);const c=JSON.parse(require('fs').readFileSync(0,'utf8'));const o={};"
                  "for(const k in c)o[k]=C.viriditasInterval(c[k].visits,c[k].sv);console.log(JSON.stringify(o))")
        payload = json.dumps({k: {"visits": vs, "sv": sv} for k, (vs, sv) in cases.items()})
        out = subprocess.run(["node", "-e", script, str(PLATFORM_JS)], input=payload, capture_output=True, text=True,
                             encoding="utf-8", check=True)
        return json.loads(out.stdout)

    def package_cases(self):
        visits, turns = rows(CASES / "FICTICIO_visitas.csv"), rows(CASES / "FICTICIO_turnos.csv")
        out = {}
        for sid in sorted({r["serie_id"] for r in visits} | {t["serie_id"] for t in turns}):
            vs = [{"date": r["fecha"], "time": r["hora_local"], "state": r["estado"], "damage": r["dano"]}
                  for r in visits if r["serie_id"] == sid]
            out[sid] = (vs, sum(t["serie_id"] == sid and t["resultado"] == "SV" for t in turns))
        return out

    def test_same_output_on_package_series_and_open_end_cases(self):
        cases = {**self.package_cases(), **{k: (vs, sv) for k, (vs, sv, _) in EXTRA.items()}}
        cases["damage_not_recorded"] = ([{"date": "2027-04-05", "time": "09:00", "state": "A", "damage": ""}], 0)
        cases["damage_key_missing"] = ([{"date": "2027-04-05", "time": "09:00", "state": "A"}], 0)
        theirs = self.js(cases)
        self.assertEqual(len(theirs), len(cases))
        for name, (visits, sv) in cases.items():
            with self.subTest(case=name):
                self.assertEqual(engine.interval(visits, sv), theirs[name])

    def test_same_day_cases_give_the_same_output_in_both_engines(self):
        """Same-day visits, with different times, with no time and with tied times, in both orders of the rows."""
        cases = {k: (vs, sv) for k, (vs, sv, _) in {**SAME_DAY, **AMBIGUOUS}.items()}
        cases.update({k + "_reversed": (list(reversed(vs)), sv) for k, (vs, sv) in list(cases.items())})
        theirs = self.js(cases)
        self.assertEqual(len(theirs), len(cases))
        for name, (visits, sv) in cases.items():
            with self.subTest(case=name):
                self.assertEqual(engine.interval(visits, sv), theirs[name])


if __name__ == "__main__":
    unittest.main()
