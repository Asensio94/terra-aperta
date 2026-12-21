"""Viriditas, two visits on the same day: terra.viriditas.engine.interval, docs/plataforma.js::viriditasInterval and
docs/seguimiento.js::seriesYears on the cases of the diagnosis that found them apart."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from terra.viriditas import engine

ROOT = Path(__file__).resolve().parents[1]
PLATFORM_JS = ROOT / "docs" / "plataforma.js"
SEGUIMIENTO_JS = ROOT / "docs" / "seguimiento.js"


def _visit(date, state, time=None, damage="ninguno"):
    out = {"date": date, "state": state, "damage": damage}
    if time is not None:
        out["time"] = time
    return out


# Synthetic cases handed to Claude: same-day C->D, D->C, previous C + same-day C->D, missing times, tied times.
DIAGNOSTIC_CASES = {
    "same_day_C_then_D": [
        _visit("2027-04-05", "C", "09:00"),
        _visit("2027-04-05", "D", "17:00"),
    ],
    "same_day_D_then_C": [
        _visit("2027-04-05", "D", "09:00"),
        _visit("2027-04-05", "C", "17:00"),
    ],
    "prev_C_plus_same_day_C_then_D": [
        _visit("2027-04-01", "C", "10:00"),
        _visit("2027-04-05", "C", "09:00"),
        _visit("2027-04-05", "D", "17:00"),
    ],
    "missing_time_C_then_D": [
        _visit("2027-04-05", "C"),
        _visit("2027-04-05", "D"),
    ],
    "missing_time_D_then_C": [
        _visit("2027-04-05", "D"),
        _visit("2027-04-05", "C"),
    ],
    "tied_time_C_then_D": [
        _visit("2027-04-05", "C", "10:00"),
        _visit("2027-04-05", "D", "10:00"),
    ],
    "tied_time_D_then_C": [
        _visit("2027-04-05", "D", "10:00"),
        _visit("2027-04-05", "C", "10:00"),
    ],
}


def run_js_engines(cases: dict) -> dict:
    script = (
        "const P=require(process.argv[1]);"
        "const S=require(process.argv[2]);"
        "const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));"
        "(async()=>{"
        "  const out={interval:{}, seriesYears:{}, copyDroppedTime:null};"
        "  for (const [k, vs] of Object.entries(cases)) {"
        "    out.interval[k]=P.viriditasInterval(vs, 0);"
        "    out.seriesYears[k]=S.seriesYears({id:k, visits:vs});"
        "  }"
        "  const c=await S.buildCopy({now:'2027-04-06T00:00:00Z', series:[], photos:[], notes:[],"
        "    viriditas:[{id:'F-TIME', created:'2027-04-01', visits:cases.same_day_C_then_D}]});"
        "  const r=await S.readCopy(c);"
        "  out.copyDroppedTime={inHasTime: 'time' in cases.same_day_C_then_D[0],"
        "                       outHasTime: 'time' in r.viriditas[0].visits[0]};"
        "  console.log(JSON.stringify(out));"
        "})();"
    )
    res = subprocess.run(
        ["node", "-e", script, str(PLATFORM_JS), str(SEGUIMIENTO_JS)],
        input=json.dumps(cases),
        capture_output=True, text=True, encoding="utf-8", check=True,
    )
    return json.loads(res.stdout)


@unittest.skipUnless(shutil.which("node") and PLATFORM_JS.exists(), "node or docs/plataforma.js not available")
class ViriditasSameDay(unittest.TestCase):
    """The cases of the diagnosis of 20-12-2026, now as the agreed rule: both engines give the same answer, the order
    within a day only counts with two different times, and the local time survives capture, copy and restore."""

    @classmethod
    def setUpClass(cls):
        cls.py = {k: engine.interval(vs, 0) for k, vs in DIAGNOSTIC_CASES.items()}
        cls.js_all = run_js_engines(DIAGNOSTIC_CASES)
        cls.js = cls.js_all["interval"]
        cls.sy = cls.js_all["seriesYears"]

    def test_both_engines_agree_on_every_case(self):
        for name in DIAGNOSTIC_CASES:
            with self.subTest(case=name):
                self.assertEqual(self.py[name], self.js[name])

    def test_two_different_times_order_the_day(self):
        r = self.py["same_day_C_then_D"]
        self.assertEqual((r["tipo"], r["ultimo_sin_d"], r["retenida"]), ("completo", "2027-04-05", "no"))
        r = self.py["same_day_D_then_C"]
        self.assertEqual((r["tipo"], r["retenida"], r["motivo_retencion"]), ("censura_izquierda", "si", "incoherencia_post_d"))
        self.assertEqual(self.py["prev_C_plus_same_day_C_then_D"]["ultimo_sin_d"], "2027-04-05")

    def test_missing_or_tied_times_close_nothing_and_hold_the_series_whatever_the_row_order(self):
        for prefix in ("missing_time", "tied_time"):
            a, b = self.py[f"{prefix}_C_then_D"], self.py[f"{prefix}_D_then_C"]
            self.assertEqual(a, b, prefix)
            self.assertEqual((a["tipo"], a["ultimo_sin_d"], a["retenida"], a["motivo_retencion"]),
                             ("censura_izquierda", "", "si", "orden_indeterminado"), prefix)

    def test_local_time_survives_capture_copy_restore_and_the_yearly_comparison(self):
        pjs = PLATFORM_JS.read_text(encoding="utf-8")
        self.assertIn('<input type="time" name="time">', pjs)
        self.assertIn("...(f.time.value ? {time: f.time.value} : {})", pjs)
        self.assertTrue(self.js_all["copyDroppedTime"]["inHasTime"])
        self.assertTrue(self.js_all["copyDroppedTime"]["outHasTime"], "the restored copy keeps the time")
        row = self.sy["prev_C_plus_same_day_C_then_D"][0]
        self.assertEqual((row["last"], row["first"], row["type"]), ("2027-04-05", "2027-04-05", "completo"))


if __name__ == "__main__":
    unittest.main()
