"""Milestone 0 measurements: reproduce every figure quoted in design/hito-0.

Reads only public sources, writes nothing outside design/hito-0/datos/, and never touches
the sibling repositories or any field notebook. Needs Python 3.11+, shapely 2 and pyproj.

    python design/hito-0/medir.py            # writes datos/*.csv and datos/medidas.json

Polite access: one request per source and day; the SAIH visor gets five daily requests
with a pause between them.
"""
from __future__ import annotations

import csv
import io
import json
import statistics
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, time as dtime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from pyproj import Geod
from shapely.geometry import Point, shape
from shapely.ops import nearest_points, unary_union

OUT = Path(__file__).parent / "datos"
UA = "terra-aperta milestone-0 (https://github.com/Asensio94/terra-aperta)"
PAGES = "https://asensio94.github.io"
RAW = "https://raw.githubusercontent.com/Asensio94"
CHC = "https://nodoide.chcantabrico.es/server/rest/services/Internet"
SAIH = "https://visor.saichcantabrico.es/wp-admin/admin-ajax.php"
SIBLINGS = ("sub-nocte", "vigia-incendios", "centinela-natura", "riesgo-tendidos-aves",
            "observatorio-alegaciones", "vigilancia-humedales", "caudal-ecologico",
            "acuiferos-francia", "depuracion-y-bano", "zona-inundable", "estado-iba")
# River water bodies of the Pas-Pisueña system (CHC plan 2022-2027) and its estuary.
PAS_RIVER = ("ES088MAR000170", "ES088MAR000180", "ES089MAR000190", "ES090MAR000200",
             "ES090MAR000210", "ES091MAR000220", "ES092MAR000230", "ES092MAR000250")
PAS_ESTUARY = ("ES092MAT000140",)
IDF = {"75", "77", "78", "91", "92", "93", "94", "95"}
SANTANDER = (-3.8044, 43.4623)            # Sub Nocte's city point, as it publishes it
CARANDIA_DAYS = ("2026-11-18", "2026-12-08", "2026-12-09", "2026-12-11", "2026-12-17")
GEOD = Geod(ellps="GRS80")


def get(url: str, data: dict | None = None) -> tuple[int, bytes]:
    body = urllib.parse.urlencode(data).encode() if data else None
    req = urllib.request.Request(url, data=body, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""


def area_km2(geom) -> float:
    return abs(GEOD.geometry_area_perimeter(geom)[0]) / 1e6


def chc_query(layer: str, **params) -> dict:
    q = urllib.parse.urlencode({"f": "geojson", "outSR": 4326, **params})
    return json.loads(get(f"{CHC}/{layer}/query?{q}")[1])


def signals() -> dict[str, dict | None]:
    out = {}
    for slug in SIBLINGS:
        code, body = get(f"{PAGES}/{slug}/signals.json")
        try:
            out[slug] = json.loads(body) if code == 200 else None
        except json.JSONDecodeError:
            out[slug] = None
    return out


def pas(sig: dict[str, dict | None]) -> dict:
    codes = ",".join(f"'{c}'" for c in PAS_RIVER + PAS_ESTUARY)
    feats = chc_query("PH3_Masas_de_Agua/MapServer/9", where=f"LocCodPH3 IN ({codes})",
                      outFields="LocCodPH3,NOM_MASA,Superficie")["features"]
    polys = {f["properties"]["LocCodPH3"]: shape(f["geometry"]) for f in feats}
    river = unary_union([polys[c] for c in PAS_RIVER])
    basin = unary_union(list(polys.values()))
    res = {"bodies": {c: round(area_km2(p), 2) for c, p in polys.items()},
           "river_km2": round(area_km2(river), 1), "basin_km2": round(area_km2(basin), 1)}

    munis = chc_query("InformacionAdministrativa/MapServer/1", geometry=",".join(map(str, basin.bounds)),
                      geometryType="esriGeometryEnvelope", inSR=4326, outFields="NATCODE,NAMEUNIT")["features"]
    rows = []
    for f in munis:
        g = shape(f["geometry"]).buffer(0)
        inside = area_km2(g.intersection(basin))
        if inside >= 0.05:
            rows.append({"ine": f["properties"]["NATCODE"][-5:], "municipio": f["properties"]["NAMEUNIT"],
                         "km2_municipio": round(area_km2(g), 1), "km2_en_cuenca": round(inside, 1),
                         "pct_municipio_en_cuenca": round(100 * inside / area_km2(g)),
                         "pct_de_la_cuenca": round(100 * inside / res["basin_km2"], 1)})
    rows.sort(key=lambda r: -r["km2_en_cuenca"])
    write_csv("pas_municipios.csv", rows)
    res["municipalities_sum_km2"] = round(sum(r["km2_en_cuenca"] for r in rows), 1)
    core = {r["ine"]: r["municipio"] for r in rows if r["pct_municipio_en_cuenca"] >= 95}
    res["core_municipalities"] = len(core)

    hits = []
    for slug, data in sig.items():
        for s in (data or {}).get("signals", []):
            if s.get("country", "ES") != "ES":
                continue
            pt = (s.get("details") or {}).get("point")
            names = set(s.get("municipality_names") or [])
            relation = None
            if pt and basin.contains(Point(pt)):
                relation = "punto dentro"
            elif pt and basin.buffer(0.05).contains(Point(pt)):
                relation = "punto fuera, a menos de 5 km"
            elif names & set(core.values()) or set(s.get("municipalities") or []) & set(core):
                relation = "municipio sin punto"
            if relation:
                hits.append({"source": slug, "id": s["id"], "kind": s["kind"], "date": s["date"],
                             "status": s.get("status"), "relation": relation, "title": s["title"]})
    write_csv("pas_senales.csv", hits)
    q = nearest_points(basin, Point(SANTANDER))[0]
    res["santander_to_basin_km"] = round(GEOD.inv(*SANTANDER, q.x, q.y)[2] / 1000, 1)
    return res


def carandia() -> dict:
    flows = list(csv.DictReader(io.StringIO(get(f"{RAW}/caudal-ecologico/HEAD/data/flows/cantabrico-1216.csv")[1].decode())))
    by_day = {r["date"]: r for r in flows}
    end = date.fromisoformat(max(by_day))
    window = [end - timedelta(days=i) for i in range(29, -1, -1)]
    minimum = {11: 2.65, 12: 2.65}            # RD 35/2023, Pas IV (ES018MSPFES092MAR000230)
    q = {d: float(by_day[d.isoformat()]["q_mean"]) for d in window if by_day.get(d.isoformat(), {}).get("q_mean")}
    res = {"window": [window[0].isoformat(), end.isoformat()], "days_with_mean": len(q),
           "below_with_5pct_margin": sum(v < 0.95 * minimum[d.month] for d, v in q.items()),
           "below_without_margin": sum(v < minimum[d.month] for d, v in q.items())}
    rows, tz = [], ZoneInfo("Europe/Madrid")
    for day in CARANDIA_DAYS:
        d = date.fromisoformat(day)
        _, body = get(SAIH, {"action": "ddh_descargar_historico", "cod_roea": "1216", "id_frecuencia": 1,
                             "id_parametro": 3, "tipo_dato": 1, "fechaInicio": day, "fechaFin": day,
                             "tipoArchivo": "csv"})
        start = datetime.combine(d, dtime(), tz).astimezone(timezone.utc)
        vals = []
        for line in body.decode().splitlines()[1:]:
            v, t = line.split(";")
            t = datetime.strptime(t, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            if start <= t < start + timedelta(days=1):
                vals.append(float(v))
        rows.append({"fecha": day, "lecturas_saih": len(vals), "media_saih": round(sum(vals) / len(vals), 4),
                     "minimo_5min": min(vals), "maximo_5min": max(vals),
                     "media_caudal_ecologico": by_day[day]["q_mean"],
                     "coincide": f"{sum(vals) / len(vals):.4f}" == by_day[day]["q_mean"]})
        time.sleep(2)
    write_csv("carandia_contraste.csv", rows)
    res["saih_days_matching"] = sum(r["coincide"] for r in rows)
    res["flat_days"] = [r["fecha"] for r in rows if r["minimo_5min"] == r["maximo_5min"]]
    return res


def groundwater() -> dict:
    points = {p[0]: p for p in json.loads(get(f"{PAGES}/acuiferos-francia/puntos.json")[1])}
    stations = list(csv.DictReader(io.StringIO(get(f"{RAW}/acuiferos-francia/HEAD/data/stations.csv")[1].decode("utf-8"))))
    out: dict[str, dict] = {}
    for s in stations:
        key = s["water_body"] or "(sin masa)"
        c = out.setdefault(key, {"masa": s["water_body_name"], "total": 0, "idf": 0, "clasificados": 0, "bajo_o_muy_bajo": 0})
        c["total"] += 1
        c["idf"] += s["department"] in IDF
        cls = (points.get(s["bss_id"]) or [None] * 4)[3]
        c["clasificados"] += bool(cls)
        c["bajo_o_muy_bajo"] += cls in ("low", "very_low")
    rows = [{"codigo": k, **v} for k, v in out.items() if v["idf"]]
    rows.sort(key=lambda r: -r["idf"])
    write_csv("idf_masas.csv", rows)
    return {"idf_piezometers": sum(r["idf"] for r in rows), "HG103": out.get("HG103")}


def schedule() -> dict:
    url = "https://api.github.com/repos/Asensio94/terra-aperta/actions/runs?per_page=100&event=schedule"
    runs = json.loads(get(url)[1])["workflow_runs"]
    delays = []
    for r in runs:
        t = datetime.fromisoformat(r["run_started_at"].replace("Z", "+00:00"))
        slot = t.replace(hour=7, minute=40, second=0, microsecond=0)
        if t < slot:
            slot -= timedelta(days=1)
        delays.append((t - slot).total_seconds() / 3600)
    delays.sort()
    return {"runs": len(delays), "median_h": round(statistics.median(delays), 1),
            "p90_h": round(delays[int(0.9 * len(delays)) - 1], 1), "max_h": round(delays[-1], 1),
            "within_2h": sum(d < 2 for d in delays)}


def shell_bytes() -> int:
    files = ("index.html", "fr/index.html", "metodo.html", "fr/methode.html", "app.js",
             "app.webmanifest", "icon-192.png", "icon-512.png", "estado.json")
    return sum(len(get(f"{PAGES}/terra-aperta/{f}")[1]) for f in files)


def write_csv(name: str, rows: list[dict]) -> None:
    if not rows:
        return
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    sig = signals()
    summary = {
        "measured_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "signals": {k: (None if v is None else {"version": v.get("version"), "generated": v.get("generated"),
                                                "n": len(v.get("signals", []))}) for k, v in sig.items()},
        "pas": pas(sig), "carandia": carandia(), "groundwater": groundwater(),
        "schedule": schedule(), "shell_bytes": shell_bytes(),
    }
    (OUT / "medidas.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
