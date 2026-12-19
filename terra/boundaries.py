"""Boundaries for «Estoy aquí» (design/07-lugares.md, «2 · Delimitaciones de "Estoy aquí"»).

A build-time tool, not part of the daily run: it fetches or ingests the public boundary of each
place, checks it, and writes under docs/territorios/

    <slug>.json          the full polygon in WGS84, the only geometry the device resolves against
    <slug>.dibujo.json   a simplified copy, only for drawing
    fuentes.json         the provenance of every area: edition, download date, original link,
                         conditions, attribution, CRS, sha256 of the raw bytes and the documented
                         positional uncertainty of the boundary with the document that states it

An area whose uncertainty is not documented keeps `uncertainty_m: null`, and the resolver
(docs/aqui.js) then always offers manual choice for it.

    python -m terra.boundaries --raw DIR                    # Saint-Germain-en-Laye and HG103
    python -m terra.boundaries --raw DIR --luena-file F \\
        --luena-edition "..." --luena-downloaded YYYY-MM-DD  # plus Luena, from the CNIG file

Luena comes only from a file of the CNIG download centre that Pablo downloads himself: the
centre serves all of Spain in one archive behind a form, and this tool neither fills it nor
uses another service instead. The file may be the archive (.zip), a folder or the .shp itself;
it is only read, never executed.

The Pas up to Pas IV is not published: its geometry is not authorised for public use yet. Only
`verify_pas` exists, the check the design asks for, and nothing writes its result.

Downloads, parsing and the outputs are standard library. Validity and geodesic areas use shapely
and pyproj when installed (the same method as design/hito-0/medir.py); the build records which
check it ran.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
import struct
import urllib.parse
import urllib.request
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path

UA = "terra-aperta boundaries (https://github.com/Asensio94/terra-aperta)"
DOCS = Path(__file__).resolve().parent.parent / "docs"
OUT_DIR = "territorios"
DECIMALS = 6                  # about 0.1 m: well below every documented uncertainty
DRAW_TOLERANCE = 0.0003       # degrees, about 25-35 m: the drawing copy only
MAX_BYTES = 50 * 1024 * 1024  # a request larger than this is a mistake, not a boundary

# --- Pas up to Pas IV: verification only (design/hito-0/medir.py) -------------------------------
PAS_RIVER = ("ES088MAR000170", "ES088MAR000180", "ES089MAR000190", "ES090MAR000200",
             "ES090MAR000210", "ES091MAR000220", "ES092MAR000230", "ES092MAR000250")
PAS_EXCLUDED = ("ES092MAT000140",)        # the ría de Mogro: the basin geometry, not the river one
PAS_RIVER_KM2 = 619.3

# --- the sources, fixed by the design ----------------------------------------------------------
GEOPF_WFS = "https://data.geopf.fr/wfs/ows"
SANDRE_WFS = "https://services.sandre.eaufrance.fr/geo/MasseDEau_VEDL2019"
CNIG_PAGE = "https://centrodedescargas.cnig.es/CentroDescargas/limites-municipales-provinciales-autonomicos"
IGN_WFS = "https://www.ign.es/wfs-inspire/unidades-administrativas"
IGN_CAPABILITIES = IGN_WFS + "?service=WFS&request=GetCapabilities&version=2.0.0"
IGN_RECORD = ("https://www.idee.es/csw-inspire-idee/srv/spa/csw?SERVICE=CSW&VERSION=2.0.2&REQUEST=GetRecordById"
              "&outputSchema=http://www.isotc211.org/2005/gmd&ElementSetName=full&ID=spaignLLM")
LUENA_RESOURCE = "AU_ADMINISTRATIVEUNIT_34063939039"
LUENA_NATIONAL_CODE = "34063939039"
# Control of 19 December 2026 on the original response (cierre-terra-aperta-2026-12-19.md). A different hash is
# refused until someone reviews what changed and names the hash and its edition (--luena-reviewed-sha256,
# --luena-ign-edition): the fixed edition below only describes these bytes.
LUENA_CONTROL = {"date": "2026-12-19", "bytes": 49425, "area_km2": 90.655354,
                 "sha256": "7f5d109f911e6ed0d25a3cd2976b5074da8edcf6f378906ddb16aec9950241ac"}
LUENA_HITO0_KM2 = 90.7
ADMIN_EXPRESS_YEAR = 2026

SOURCES = {
    "es-luena": {
        "slug": "luena",
        "name": "Luena",
        "selection": f"Entidad {LUENA_RESOURCE} (nationalCode {LUENA_NATIONAL_CODE}, municipio 39039, nombre "
                     "Luena), recinto municipal completo",
        "producer": "Instituto Geográfico Nacional (IGN)",
        "product": "Divisiones Administrativas de España (spaignLLM), servicio WFS INSPIRE de Unidades "
                   "Administrativas",
        "layer": "au:AdministrativeUnit",
        "code_field": "nationalCode",
        "code": LUENA_NATIONAL_CODE,
        "original_link": IGN_CAPABILITIES,
        "metadata": IGN_RECORD,
        "licence": "CC BY 4.0 (declarada en la descripción del servicio: «CC BY 4.0 ign.es»)",
        "licence_url": "https://creativecommons.org/licenses/by/4.0/deed.es",
        "attribution": "BDLJE CC-BY 4.0 ign.es",
        "crs": "WGS84 geográficas (EPSG:4326), orden longitud, latitud, pedido así al servicio (srsName)",
        "uncertainty_m": 40,
        "uncertainty_doc": IGN_RECORD,
        "uncertainty_note": "La ficha del conjunto estima unos 40 m de incertidumbre de las líneas límite; se suma "
                            "a la precisión del dispositivo.",
    },
    "fr-saint-germain": {
        "slug": "saint-germain",
        "name": "Saint-Germain-en-Laye",
        "selection": "Couche COMMUNE, code INSEE 78551, commune en vigueur entière (ni canton ni commune déléguée)",
        "producer": "Institut national de l’information géographique et forestière (IGN)",
        "product": f"ADMIN EXPRESS COG {ADMIN_EXPRESS_YEAR}, édition annuelle non généralisée",
        "layer": f"ADMINEXPRESS-COG.{ADMIN_EXPRESS_YEAR}:commune",
        "code_field": "code_insee",
        "code": "78551",
        "original_link": "https://www.data.gouv.fr/datasets/admin-express-admin-express-cog-admin-express-cog-carto-"
                         "admin-express-cog-carto-pe-admin-express-cog-carto-plus-pe",
        "licence": "Licence Ouverte 2.0 (Etalab)",
        "licence_url": "https://www.etalab.gouv.fr/licence-ouverte-open-licence/",
        "attribution": f"IGN – ADMIN EXPRESS COG {ADMIN_EXPRESS_YEAR}",
        "crs": "WGS84 (EPSG:4326), servi par la Géoplateforme à partir de la donnée en Lambert-93",
        "uncertainty_m": 30,
        "uncertainty_doc": "https://data.geopf.fr/annexes/ressources/documentation/DC_ADMIN_EXPRESS_4-0.pdf",
        "uncertainty_note": "Descriptif de contenu ADMIN EXPRESS 4.0 (mai 2025), § 3.3 : précision en erreur moyenne "
                            "quadratique « entre 2,5 et 30 m » pour ADMIN EXPRESS et ADMIN EXPRESS COG (grande "
                            "échelle). On retient la borne haute, 30 m.",
    },
    "fr-hg103": {
        "slug": "hg103",
        "name": "Tertiaire - Champigny - en Brie et Soissonnais",
        "selection": "Schéma fr-sandre-mesout-edl2019, CdMasseDEau HG103 (code européen FRHG103 : le même code "
                     "avec le préfixe national FR)",
        "producer": "Sandre – Service d’administration nationale des données et référentiels sur l’eau (OFB)",
        "product": "Masses d’eau souterraines – Métropole – Version État des lieux 2019",
        "layer": "sa:MasseDEauSouterraine_VEDL2019_FXX",
        "code_field": "CdMasseDEau",
        "code": "HG103",
        "original_link": "https://www.data.gouv.fr/datasets/masses-deau-souterraines-metropole-version-etat-des-lieux-2019",
        "licence": "Licence Ouverte (version 1.0 selon la fiche du producteur)",
        "licence_url": "https://www.etalab.gouv.fr/wp-content/uploads/2014/05/Licence_Ouverte.pdf",
        "attribution": "Sandre – Masses d’eau souterraines, État des lieux 2019",
        "crs": "WGS84 (EPSG:4326), servi par le WFS du Sandre à partir de la donnée en Lambert-93 (EPSG:2154)",
        "uncertainty_m": None,
        "uncertainty_doc": "https://data.ofb.fr/catalogue/data-eaufrance/api/records/84b3cbea-cdec-4d9c-9063-55a21fbeffbe",
        "uncertainty_note": "La fiche ISO du producteur donne une échelle de 1:100 000 mais aucune précision de "
                            "position en mètres : incertitude non documentée, choix toujours manuel.",
    },
}
LUENA_CNIG = {
    "slug": "luena",
    "name": "Luena",
    "selection": "Municipio 39039 (NATCODE terminado en 39039), recinto municipal completo",
    "producer": "Instituto Geográfico Nacional – Centro Nacional de Información Geográfica (CNIG)",
    "product": "Recintos municipales inscritos en el Registro Central de Cartografía "
               "(Límites municipales, provinciales y autonómicos)",
    "layer": "recintos_municipales_inspire_peninbal_etrs89",
    "code_field": "NATCODE",
    "code": "39039",
    "original_link": CNIG_PAGE,
    "licence": "Licencia de uso del IGN (Orden FOM/2807/2015), compatible con CC BY 4.0",
    "licence_url": "http://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf",
    "attribution": "© Instituto Geográfico Nacional de España",
    "crs": "ETRS89 geográficas (EPSG:4258); el productor lo declara compatible con WGS84 y se usa sin "
           "transformar",
    "uncertainty_m": 40,
    "uncertainty_doc": CNIG_PAGE,
    "uncertainty_note": "«Estas geometrías tienen una incertidumbre de unos 40 m», salvo líneas con trabajos "
                        "técnicos posteriores (descripción del producto en el Centro de Descargas).",
}
ORDER = ("es-luena", "fr-saint-germain", "fr-hg103")
PENDING = {
    "es-pas": {"status": "pending", "reason": "Uso público de la geometría pendiente de la respuesta de la "
                                              "Confederación Hidrográfica del Cantábrico: selección manual."},
}


# --- downloads ---------------------------------------------------------------------------------

def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, raw_dir: Path, name: str) -> tuple[bytes, str]:
    """One GET, kept as downloaded in raw_dir. Returns the bytes and the UTC download time."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise RuntimeError(f"{url}: more than {MAX_BYTES} bytes, stopped")
    raw_dir.mkdir(parents=True, exist_ok=True)
    (raw_dir / name).write_bytes(data)
    return data, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def saint_germain_url() -> str:
    src = SOURCES["fr-saint-germain"]
    return GEOPF_WFS + "?" + urllib.parse.urlencode({
        "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature", "TYPENAMES": src["layer"],
        "OUTPUTFORMAT": "application/json", "SRSNAME": "EPSG:4326",
        "CQL_FILTER": f"code_insee='{src['code']}'"})


def hg103_url() -> str:
    src = SOURCES["fr-hg103"]
    fes = ('<Filter xmlns="http://www.opengis.net/fes/2.0"><PropertyIsEqualTo><ValueReference>CdMasseDEau'
           f'</ValueReference><Literal>{src["code"]}</Literal></PropertyIsEqualTo></Filter>')
    return SANDRE_WFS + "?" + urllib.parse.urlencode({
        "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature", "TYPENAMES": src["layer"],
        "SRSNAME": "EPSG:4326", "OUTPUTFORMAT": "application/json; subtype=geojson", "FILTER": fes})


# --- geometry helpers (standard library) -------------------------------------------------------

def as_multipolygon(geom: dict) -> list:
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    raise ValueError(f"not a polygon: {geom['type']}")


def _round_ring(ring: list) -> list:
    out = []
    for x, y, *_ in ring:
        p = [round(x, DECIMALS), round(y, DECIMALS)]
        if not out or p != out[-1]:
            out.append(p)
    if out[0] != out[-1]:
        out.append(out[0])
    return out


def rounded(polys: list) -> list:
    return [[_round_ring(r) for r in poly] for poly in polys]


def _dp(points: list, tol: float) -> list:
    """Douglas–Peucker on an open list of points (iterative)."""
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm if norm else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if idx > 0 and best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def _simplify_ring(ring: list, tol: float) -> list | None:
    far = max(range(1, len(ring) - 1), key=lambda k: math.dist(ring[0], ring[k]))
    r = _dp(ring[:far + 1], tol)[:-1] + _dp(ring[far:], tol)
    return r if len(r) >= 4 else None


def simplified(polys: list, tol: float = DRAW_TOLERANCE) -> list:
    """For drawing only. shapely's topology-preserving simplification when installed, Douglas–Peucker
    per ring otherwise; a hole that collapses is dropped, and so is a polygon whose outer ring does."""
    try:
        from shapely.geometry import mapping, shape
        g = shape({"type": "MultiPolygon", "coordinates": polys}).simplify(tol, preserve_topology=True)
        return as_multipolygon(json.loads(json.dumps(mapping(g))))
    except ImportError:
        pass
    out = []
    for poly in polys:
        rings = []
        for i, ring in enumerate(poly):
            r = _simplify_ring(ring, tol)
            if r is None:
                if i == 0:
                    break
                continue
            rings.append(r)
        else:
            out.append(rings)
    return out


def bbox(polys: list) -> list:
    xs = [p[0] for poly in polys for p in poly[0]]
    ys = [p[1] for poly in polys for p in poly[0]]
    return [min(xs), min(ys), max(xs), max(ys)]


def basic_checks(polys: list) -> None:
    """What holds without shapely: closed rings of four or more finite WGS84 points."""
    if not polys:
        raise ValueError("empty geometry")
    for poly in polys:
        for ring in poly:
            if len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError("ring not closed or too short")
            for x, y in ring:
                if not (math.isfinite(x) and math.isfinite(y) and -180 <= x <= 180 and -90 <= y <= 90):
                    raise ValueError("coordinate outside WGS84")


def validate(polys: list) -> str:
    """Raises if the geometry is not valid. Returns the description of the check that was run."""
    basic_checks(polys)
    try:
        import shapely
        from shapely.geometry import shape
        from shapely.validation import explain_validity
    except ImportError:
        return "closed rings and finite WGS84 coordinates (shapely not installed)"
    g = shape({"type": "MultiPolygon", "coordinates": polys})
    if not g.is_valid:
        raise ValueError(f"invalid geometry: {explain_validity(g)}")
    return f"shapely {shapely.__version__} is_valid"


def area_km2(polys: list) -> float | None:
    """Geodesic area on GRS80, as design/hito-0/medir.py measures it. None without pyproj and shapely."""
    try:
        from pyproj import Geod
        from shapely.geometry import shape
    except ImportError:
        return None
    g = shape({"type": "MultiPolygon", "coordinates": polys})
    return abs(Geod(ellps="GRS80").geometry_area_perimeter(g)[0]) / 1e6


def points(polys: list) -> int:
    return sum(len(r) for poly in polys for r in poly)


# --- WFS answers -------------------------------------------------------------------------------

def from_geojson(data: bytes, code_field: str, code: str) -> tuple[list, dict]:
    """The single feature whose code is `code`; anything else is an error, never a guess."""
    fc = json.loads(data)
    feats = [f for f in fc.get("features", []) if str(f["properties"].get(code_field)) == code]
    if len(feats) != 1 or len(fc.get("features", [])) != 1:
        raise ValueError(f"expected exactly one feature {code_field}={code}, got {len(fc.get('features', []))}")
    return as_multipolygon(feats[0]["geometry"]), feats[0]["properties"]


def luena_url() -> str:
    """Only Luena, by its identifier: resolved while preparing the data, never from a visitor's position."""
    return (f"{IGN_WFS}?service=WFS&version=2.0.0&request=GetFeature&resourceID={LUENA_RESOURCE}"
            "&outputFormat=application%2Fgeo%2Bjson&srsName=EPSG%3A4326")


def from_ign_luena(data: bytes) -> tuple[list, dict]:
    """The IGN response must be Luena and nothing else: one feature, its identifier, codes and name."""
    fc = json.loads(data)
    feats = fc.get("features", [])
    if len(feats) != 1:
        raise ValueError(f"expected exactly one feature {LUENA_RESOURCE}, got {len(feats)}")
    f = feats[0]
    props = f.get("properties") or {}
    local = (((props.get("inspireId") or {}).get("Identifier") or {}).get("localId"))
    name = ((((props.get("name") or {}).get("GeographicalName") or {}).get("spelling") or {})
            .get("SpellingOfName") or {}).get("text")
    level = ((props.get("nationalLevelName") or {}).get("LocalisedCharacterString"))
    problems = [k for k, ok in (("id", f.get("id") == LUENA_RESOURCE),
                                ("nationalCode", props.get("nationalCode") == LUENA_NATIONAL_CODE),
                                ("localId", local == LUENA_NATIONAL_CODE),
                                ("municipio 39039", str(props.get("nationalCode", "")).endswith("39039")),
                                ("name", name == "Luena"),
                                ("level", level in (None, "Municipio"))) if not ok]
    if problems:
        raise ValueError(f"not Luena ({', '.join(problems)}): id={f.get('id')} code={props.get('nationalCode')} "
                         f"name={name}")
    return as_multipolygon(f["geometry"]), {"id": f.get("id"), "nationalCode": props.get("nationalCode"),
                                            "localId": local, "name": name, "level": level}


# --- CNIG shapefile (standard library reader, read only) ---------------------------------------

class _Layer:
    """The .shp/.shx/.dbf/.prj/.cpg of one layer, from a .zip, a folder or the .shp path."""

    def __init__(self, path: Path, layer: str):
        self.files: dict[str, bytes] = {}
        want = layer.lower()
        if path.suffix.lower() == ".zip":
            with zipfile.ZipFile(path) as z:
                for n in z.namelist():
                    stem, _, ext = Path(n).name.rpartition(".")
                    if stem.lower() == want and ext.lower() in ("shp", "shx", "dbf", "prj", "cpg"):
                        self.files[ext.lower()] = z.read(n)
        else:
            folder = path if path.is_dir() else path.parent
            for f in (folder.rglob("*") if path.is_dir() else folder.iterdir()):
                if f.is_file() and f.stem.lower() == want and f.suffix.lower()[1:] in ("shp", "shx", "dbf", "prj", "cpg"):
                    self.files[f.suffix.lower()[1:]] = f.read_bytes()
        missing = {"shp", "shx", "dbf"} - set(self.files)
        if missing:
            raise FileNotFoundError(f"layer {layer}: missing {', '.join(sorted(missing))} in {path}")

    def records(self):
        dbf = self.files["dbf"]
        n, header_len, rec_len = struct.unpack("<IHH", dbf[4:12])
        fields, off = [], 32
        while dbf[off] != 0x0D:
            name = dbf[off:off + 11].split(b"\0")[0].decode("ascii")
            fields.append((name, dbf[off + 16]))
            off += 32
        enc = (self.files.get("cpg") or b"").decode("ascii", "ignore").strip() or "latin-1"
        enc = {"UTF8": "utf-8", "UTF-8": "utf-8"}.get(enc.upper(), enc)
        for i in range(n):
            rec = dbf[header_len + i * rec_len: header_len + (i + 1) * rec_len]
            if rec[:1] == b"*":
                continue
            pos, row = 1, {}
            for name, size in fields:
                row[name] = rec[pos:pos + size].decode(enc, "replace").strip()
                pos += size
            yield i, row

    def polygon(self, index: int) -> list:
        offset = struct.unpack(">i", self.files["shx"][100 + 8 * index: 104 + 8 * index])[0] * 2
        shp = self.files["shp"]
        stype = struct.unpack("<i", shp[offset + 8: offset + 12])[0]
        if stype not in (5, 15, 25):
            raise ValueError(f"shape type {stype} is not a polygon")
        nparts, npoints = struct.unpack("<ii", shp[offset + 44: offset + 52])
        parts = list(struct.unpack(f"<{nparts}i", shp[offset + 52: offset + 52 + 4 * nparts])) + [npoints]
        base = offset + 52 + 4 * nparts
        xy = struct.unpack(f"<{2 * npoints}d", shp[base: base + 16 * npoints])
        rings = [[[xy[2 * k], xy[2 * k + 1]] for k in range(parts[j], parts[j + 1])] for j in range(nparts)]
        return _rings_to_polygons(rings)


def _signed_area(ring: list) -> float:
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])) / 2


def _inside(pt: list, ring: list) -> bool:
    x, y, c = pt[0], pt[1], False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def _rings_to_polygons(rings: list) -> list:
    """Shapefile rule: outer rings clockwise, holes counter-clockwise; a hole goes to the outer ring holding it."""
    outers = [[r] for r in rings if _signed_area(r) < 0]
    for r in rings:
        if _signed_area(r) >= 0:
            owner = next((o for o in outers if _inside(r[0], o[0])), None)
            if owner is None:
                raise ValueError("hole outside every outer ring")
            owner.append(r)
    # GeoJSON (RFC 7946): exterior counter-clockwise, holes clockwise
    return [[o[0][::-1], *[h[::-1] for h in o[1:]]] for o in outers]


def from_cnig(path: Path) -> tuple[list, dict, str]:
    src = LUENA_CNIG
    layer = _Layer(path, src["layer"])
    hits = [(i, row) for i, row in layer.records() if row.get(src["code_field"], "")[-5:] == src["code"]]
    if len(hits) != 1:
        raise ValueError(f"expected one record with NATCODE ending in {src['code']}, got {len(hits)}")
    prj = (layer.files.get("prj") or b"").decode("ascii", "ignore")
    if prj and "ETRS" not in prj.upper() and "4258" not in prj:
        raise ValueError(f"unexpected CRS in .prj: {prj[:120]}")
    return layer.polygon(hits[0][0]), hits[0][1], prj


# --- the Pas: verification only, never written ------------------------------------------------

def verify_pas(features: list[dict], expected_km2: float = PAS_RIVER_KM2) -> dict:
    """Union of exactly the eight PAS_RIVER water bodies by LocCodPH3 (CHC layer 9), as medir.py.

    Raises unless the eight codes are present once each, every part and the union are valid and
    the geodesic area rounds to `expected_km2`. ES092MAT000140 never enters the union.
    Returns the union as GeoJSON and its area; the caller must not publish it.
    """
    from shapely.geometry import mapping, shape
    from shapely.ops import unary_union

    codes = [f["properties"].get("LocCodPH3") for f in features]
    chosen = [f for f in features if f["properties"].get("LocCodPH3") in PAS_RIVER]
    got = [f["properties"]["LocCodPH3"] for f in chosen]
    if len(got) != len(set(got)):
        raise ValueError("duplicated LocCodPH3 among the Pas water bodies")
    if set(got) != set(PAS_RIVER) or len(set(got)) != 8:
        raise ValueError(f"expected the eight PAS_RIVER codes, missing {sorted(set(PAS_RIVER) - set(got))}")
    parts = [shape(f["geometry"]) for f in chosen]
    if not all(p.is_valid for p in parts):
        raise ValueError("invalid water body geometry")
    union = unary_union(parts)
    if not union.is_valid or union.is_empty:
        raise ValueError("invalid union")
    km2 = area_km2(as_multipolygon(mapping(union)))
    if round(km2, 1) != round(expected_km2, 1):
        raise ValueError(f"area {km2:.2f} km² does not round to {expected_km2} km²")
    return {"geometry": mapping(union), "km2": round(km2, 1), "codes": sorted(got),
            "ignored": sorted(c for c in codes if c not in PAS_RIVER),
            "excluded_present": sorted(c for c in codes if c in PAS_EXCLUDED)}


# --- writing -----------------------------------------------------------------------------------

def _dump(obj) -> bytes:
    return (json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def build_area(area_id: str, polys: list, raw: bytes, request: str, downloaded: str, edition: str,
               out: Path, extra: dict | None = None, src: dict | None = None) -> dict:
    """Prepare the full and the drawing copy of one area and return its provenance record. Nothing is written
    here: commit() replaces the published files only once every check of the run has passed."""
    src = src or SOURCES[area_id]
    full = rounded(polys)
    check = validate(full)
    draw = rounded(simplified(full))
    validate(draw)
    km2 = area_km2(full)
    feature = lambda g, use: {"type": "Feature", "id": area_id,
                              "properties": {"id": area_id, "use": use, "uncertainty_m": src["uncertainty_m"],
                                             "sources": "fuentes.json"},
                              "bbox": bbox(g), "geometry": {"type": "MultiPolygon", "coordinates": g}}
    full_bytes = _dump(feature(full, "resolve"))
    draw_bytes = _dump(feature(draw, "draw"))
    return {
        "_files": {f"{src['slug']}.json": full_bytes, f"{src['slug']}.dibujo.json": draw_bytes},
        "id": area_id, "status": "verified", "name": src["name"], "selection": src["selection"],
        "producer": src["producer"], "product": src["product"], "layer": src["layer"], "edition": edition,
        "downloaded": downloaded, "original_link": src["original_link"], "request": request,
        "licence": src["licence"], "licence_url": src["licence_url"], "attribution": src["attribution"],
        "crs": src["crs"], "raw_sha256": sha256(raw), "raw_bytes": len(raw),
        **({"metadata": src["metadata"]} if src.get("metadata") else {}),
        "uncertainty_m": src["uncertainty_m"], "uncertainty_doc": src["uncertainty_doc"],
        "uncertainty_note": src["uncertainty_note"], "validity_check": check,
        "area_km2": None if km2 is None else round(km2, 2),
        "transformations": f"coordenadas redondeadas a {DECIMALS} decimales; copia de dibujo simplificada con "
                           f"Douglas–Peucker, tolerancia {DRAW_TOLERANCE}°",
        "files": {
            "resolve": {"path": f"{OUT_DIR}/{src['slug']}.json", "sha256": sha256(full_bytes),
                        "bytes": len(full_bytes), "points": points(full)},
            "draw": {"path": f"{OUT_DIR}/{src['slug']}.dibujo.json", "sha256": sha256(draw_bytes),
                     "bytes": len(draw_bytes), "points": points(draw)},
        },
        **(extra or {}),
    }


def _sources(out: Path, records: dict[str, dict], incoming: set[str]) -> bytes:
    """fuentes.json: the records built now, those built before whose files still exist (or arrive in this same
    publication), and the pending ones."""
    f = out / "fuentes.json"
    old = json.loads(f.read_text(encoding="utf-8")).get("areas", {}) if f.exists() else {}
    areas = {}
    for aid in ORDER:
        rec = records.get(aid) or old.get(aid)
        if rec and rec.get("status") == "verified":
            path = rec["files"]["resolve"]["path"]
            if not ((out.parent / path).exists() or Path(path).name in incoming):
                rec = None
        areas[aid] = rec or {"id": aid, "status": "pending",
                             "reason": "Sin archivo verificado: selección manual."}
    areas.update({k: {"id": k, **v} for k, v in PENDING.items()})
    return (json.dumps({"schema": 1, "areas": areas}, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def _manifest_check(out: Path, files: dict[str, bytes]) -> None:
    """Before anything changes: every verified area of the new fuentes.json names files whose bytes (arriving now
    or already published) have exactly the hash and size it records."""
    for aid, rec in json.loads(files["fuentes.json"])["areas"].items():
        if rec.get("status") != "verified":
            continue
        for use, f in rec["files"].items():
            name = Path(f["path"]).name
            data = files[name] if name in files else (out.parent / f["path"]).read_bytes()
            if sha256(data) != f["sha256"] or len(data) != f["bytes"]:
                raise ValueError(f"{aid}: {name} does not match the hash recorded in fuentes.json")


def commit(out: Path, records: dict[str, dict]) -> Path:
    """Publish one run as a set: every area file and fuentes.json, or none of them.

    The whole manifest is prepared and its hashes checked in memory; then written as temporaries; then swapped in,
    fuentes.json last; then read back and checked again. Any error (a write refused, a hash on disk that differs)
    restores the files as they were, removes files that did not exist and every temporary, and is raised.
    This covers errors the generator sees, once: it is not transactional. It does not survive an abrupt stop between
    two swaps (that would need versioned files and a single reference changed last, which os.replace applied in a
    loop does not give), and restoring presumes the disk accepts the original bytes back. If a restore fails too,
    the temporaries are still removed and the first error is raised, naming the files left unrestored."""
    out.mkdir(parents=True, exist_ok=True)
    files: dict[str, bytes] = {}
    for rec in records.values():
        files.update(rec.pop("_files"))
    files["fuentes.json"] = _sources(out, records, set(files))
    _manifest_check(out, files)
    target = {name: out / name for name in files}
    tmp = {name: out / f".{name}.tmp" for name in files}
    original = {name: p.read_bytes() if p.exists() else None for name, p in target.items()}
    swapped = []
    try:
        for name, data in files.items():
            tmp[name].write_bytes(data)
        for name in files:                       # dict order: area files first, fuentes.json last
            os.replace(tmp[name], target[name])
            swapped.append(name)
        for name, data in files.items():
            if sha256(target[name].read_bytes()) != sha256(data):
                raise ValueError(f"{name}: hash on disk differs from the one prepared")
    except BaseException as e:
        unrestored = []
        try:
            for name in swapped:                 # each one tried, whatever happened to the previous
                try:
                    if original[name] is None:
                        target[name].unlink(missing_ok=True)
                    else:
                        target[name].write_bytes(original[name])
                except OSError:
                    unrestored.append(name)
        finally:
            for t in tmp.values():
                try:
                    t.unlink(missing_ok=True)
                except OSError:
                    unrestored.append(t.name)
        if unrestored:
            e.add_note(f"not restored: {', '.join(unrestored)}")
        raise
    return target["fuentes.json"]


def build_saint_germain(raw_dir: Path, out: Path) -> dict:
    url = saint_germain_url()
    data, when = fetch(url, raw_dir, "saint-germain.geojson")
    polys, props = from_geojson(data, "code_insee", "78551")
    _within(polys, (1.9, 48.8, 2.2, 49.0))
    rec = build_area("fr-saint-germain", polys, data, url, when,
                     f"ADMIN EXPRESS COG {ADMIN_EXPRESS_YEAR}, édition {ADMIN_EXPRESS_YEAR}-01-01", out,
                     {"producer_area_km2": props.get("superficie_cadastrale", 0) / 100,
                      "producer_area_note": "superficie_cadastrale (ha) del productor, no geodésica"})
    _close(rec, rec["producer_area_km2"], 0.05)
    return rec


def build_hg103(raw_dir: Path, out: Path) -> dict:
    url = hg103_url()
    data, when = fetch(url, raw_dir, "hg103.geojson")
    polys, props = from_geojson(data, "CdMasseDEau", "HG103")
    if props.get("CdEuMasseDEau") not in (None, "FRHG103"):
        raise ValueError(f"unexpected European code {props.get('CdEuMasseDEau')}")
    _within(polys, (1.5, 48.0, 4.5, 49.7))
    rec = build_area("fr-hg103", polys, data, url, when, "État des lieux 2019 (VEDL2019)", out,
                     {"european_code": props.get("CdEuMasseDEau"),
                      "producer_area_km2": props.get("SurfaceTotaleKm")})
    _close(rec, rec["producer_area_km2"], 0.01)
    return rec


def build_luena(path: Path, edition: str, downloaded: str, out: Path) -> dict:
    """Alternative: the national CNIG archive downloaded by the user (another format, same municipal boundary)."""
    raw = path.read_bytes()
    polys, row, _ = from_cnig(path)
    _within(polys, (-4.0, 43.0, -3.6, 43.3))
    return build_area("es-luena", polys, raw, f"archivo descargado por el usuario: {path.name}", downloaded,
                      edition, out, {"producer_record": {"NATCODE": row.get("NATCODE"), "NAMEUNIT": row.get("NAMEUNIT")}},
                      src=LUENA_CNIG)


LUENA_EDITION = ("Divisiones Administrativas de España, revisión del conjunto 2026-11-26 (fecha del conjunto: "
                 "no prueba que ese día cambiara Luena)")


def luena_from_ign(data: bytes, request: str, downloaded: str, out: Path,
                   reviewed_sha256: str | None = None, reviewed_edition: str | None = None) -> dict:
    """Luena from the IGN answer. The bytes of the control pass with its edition; any other bytes only when a
    person has reviewed them and named their hash and edition. Raises before anything is prepared otherwise."""
    raw_hash = sha256(data)
    same = raw_hash == LUENA_CONTROL["sha256"]
    if not same and not (reviewed_sha256 == raw_hash and reviewed_edition):
        raise ValueError(f"es-luena: sha256 {raw_hash} ({len(data)} B) differs from the control of "
                         f"{LUENA_CONTROL['date']} ({LUENA_CONTROL['sha256']}); the published files are kept. "
                         "Review what changed (bytes, geometry, attributes, edition) and rerun with "
                         "--luena-reviewed-sha256 <that hash> --luena-ign-edition \"<edition and date>\"")
    polys, record = from_ign_luena(data)
    _within(polys, (-4.0, 43.0, -3.6, 43.3))      # also catches latitude, longitude swapped
    rec = build_area("es-luena", polys, data, request, downloaded, LUENA_EDITION if same else reviewed_edition, out,
                     {"producer_record": record,
                      "control": {**LUENA_CONTROL, "same_bytes": same,
                                  "note": "Mismos bytes que la comprobación del 19 de diciembre de 2026." if same else
                                          "Huella distinta de la comprobación del 19 de diciembre de 2026, revisada "
                                          "y aceptada expresamente con su edición."},
                      "hito0_area_km2": LUENA_HITO0_KM2})
    _close(rec, LUENA_HITO0_KM2, 0.01)
    return rec


def build_luena_ign(raw_dir: Path, out: Path, reviewed_sha256: str | None = None,
                    reviewed_edition: str | None = None) -> dict:
    url = luena_url()
    data, when = fetch(url, raw_dir, "luena.geojson")
    return luena_from_ign(data, url, when, out, reviewed_sha256, reviewed_edition)


def _within(polys: list, box: tuple) -> None:
    """Guards against swapped axes or the wrong feature: the area must fall in a known box."""
    x0, y0, x1, y1 = bbox(polys)
    if not (box[0] <= x0 and x1 <= box[2] and box[1] <= y0 and y1 <= box[3]):
        raise ValueError(f"bbox {x0, y0, x1, y1} outside the expected {box}")


def _close(rec: dict, expected: float | None, tol: float) -> None:
    if rec["area_km2"] is not None and expected:
        if abs(rec["area_km2"] - expected) > tol * expected:
            raise ValueError(f"{rec['id']}: area {rec['area_km2']} km² far from the producer's {expected}")


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--raw", type=Path, required=True, help="new folder for the raw downloads")
    ap.add_argument("--out", type=Path, default=DOCS / OUT_DIR)
    ap.add_argument("--skip-download", action="store_true", help="only Luena, from --luena-file")
    ap.add_argument("--luena-file", type=Path, help="alternative to the IGN service: CNIG archive, folder or .shp "
                                                    "downloaded by the user")
    ap.add_argument("--luena-edition", help="edition as the download centre names it, with its date")
    ap.add_argument("--luena-downloaded", help="download date, YYYY-MM-DD")
    ap.add_argument("--luena-reviewed-sha256", help="IGN answer differing from the control: its hash, once reviewed")
    ap.add_argument("--luena-ign-edition", help="edition of that reviewed answer, with its date")
    a = ap.parse_args(argv)
    if bool(a.luena_reviewed_sha256) != bool(a.luena_ign_edition):
        ap.error("--luena-reviewed-sha256 and --luena-ign-edition go together")
    records = {}
    if a.luena_file:
        if not (a.luena_edition and a.luena_downloaded):
            ap.error("--luena-file needs --luena-edition and --luena-downloaded")
        date.fromisoformat(a.luena_downloaded)
        records["es-luena"] = build_luena(a.luena_file, a.luena_edition, a.luena_downloaded, a.out)
    if not a.skip_download:
        if not a.luena_file:
            records["es-luena"] = build_luena_ign(a.raw, a.out, a.luena_reviewed_sha256, a.luena_ign_edition)
        records["fr-saint-germain"] = build_saint_germain(a.raw, a.out)
        records["fr-hg103"] = build_hg103(a.raw, a.out)
    # Every area of the run has passed its checks: only now are the published files replaced.
    f = commit(a.out, records)
    for r in records.values():
        print(f"{r['id']}: {r['area_km2']} km², raw {r['raw_bytes']} B, "
              f"full {r['files']['resolve']['bytes']} B / {r['files']['resolve']['points']} pts, "
              f"draw {r['files']['draw']['bytes']} B / {r['files']['draw']['points']} pts")
    print(f"wrote {f}")


if __name__ == "__main__":
    main()
