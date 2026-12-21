"""Stand greenness from a small Sentinel-2 L2A grid, without libraries.

The unit is the stand («rodal»): a scene is never tied to a series, a branch or a bud, and no stand date is computed
(the dating method is «[fijar]» in the protocol and needs a recorded decision before any analysis). The index is an
explicit argument: without one, only coverage is returned. NDVI is offered as an exploratory option.

Two input forms:
- plain: "red", "nir", "scl" as equal-sized lists of rows holding reflectances; the whole grid is the stand;
- georeferenced: each band as {"data", "crs", "origin": [x, y] (top-left corner), "pixel": size}, plus explicit
  "scale", "offset" and "nodata" when the values are digital numbers, and an optional stand "polygon"
  {"crs", "ring": [[x, y], …]}. Projection, alignment, resolution, scale and offset are checked, never guessed:
  nothing is reprojected or resampled. The scene classification may be coarser by a whole factor on the same origin
  (20 m over 10 m): each band pixel then takes the class of the cell that contains it.
"""
from __future__ import annotations

import collections
import statistics

from . import schema as S

CLEAR_SCL = {4, 5}   # Sentinel-2 L2A scene classification: 4 vegetation, 5 not vegetated; everything else is excluded
SCL_REASON = {0: "sin_datos", 1: "defectuoso", 2: "sombra", 3: "sombra", 6: "agua", 7: "sin_clasificar",
              8: "nube", 9: "nube", 10: "cirro", 11: "nieve"}
INDICES = ("NDVI",)
FORBIDDEN_KEYS = ("series", "serie", "serie_id", "branch", "rama", "bud", "yema", "visita_id")


def _shape(grid, name):
    if not isinstance(grid, list) or any(not isinstance(row, list) for row in grid):
        raise ValueError(f"{name}: a grid is a list of rows")
    widths = {len(row) for row in grid}
    if len(widths) > 1:
        raise ValueError(f"{name}: rows of different length")
    return len(grid), (widths.pop() if widths else 0)


def _inside(x: float, y: float, ring: list) -> bool:
    """Even-odd rule on the pixel centre."""
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def _georeferenced(scene: dict):
    red, nir, scl = scene["red"], scene["nir"], scene["scl"]
    for name, band in (("red", red), ("nir", nir), ("scl", scl)):
        if not isinstance(band, dict) or any(k not in band for k in ("data", "crs", "origin", "pixel")):
            raise ValueError(f"{name}: a georeferenced band needs data, crs, origin and pixel")
        if not band["pixel"] > 0:
            raise ValueError(f"{name}: pixel size must be positive")
    if len({red["crs"], nir["crs"], scl["crs"]}) > 1:
        raise ValueError("bands in different projections: nothing is reprojected here")
    if list(red["origin"]) != list(nir["origin"]) or list(red["origin"]) != list(scl["origin"]):
        raise ValueError("bands not aligned: different origins")
    if red["pixel"] != nir["pixel"]:
        raise ValueError("red and near-infrared at different resolutions: nothing is resampled here")
    rows, cols = _shape(red["data"], "red")
    if _shape(nir["data"], "nir") != (rows, cols):
        raise ValueError("red and near-infrared grids of different size")
    factor = scl["pixel"] / red["pixel"]
    if factor != int(factor) or factor < 1:
        raise ValueError("scene classification resolution is not a whole multiple of the band resolution")
    factor = int(factor)
    srows, scols = _shape(scl["data"], "scl")
    if srows * factor != rows or scols * factor != cols:
        raise ValueError("scene classification does not cover the same extent as the bands")
    classes = [[scl["data"][i // factor][j // factor] for j in range(cols)] for i in range(rows)]
    if any(k not in scene for k in ("scale", "offset", "nodata")):
        raise ValueError("digital numbers need explicit scale, offset and nodata: none is assumed")
    scale, offset, nodata = scene["scale"], scene["offset"], scene["nodata"]
    def reflectance(grid):
        return [[None if value == nodata else value * scale + offset for value in row] for row in grid]
    member = [[True] * cols for _ in range(rows)]
    polygon = scene.get("polygon")
    if polygon is not None:
        if polygon.get("crs") != red["crs"]:
            raise ValueError("stand polygon in a different projection: nothing is reprojected here")
        ring = [tuple(p) for p in polygon["ring"]]
        if len(ring) < 3:
            raise ValueError("stand polygon needs at least three vertices")
        x0, y0, px = red["origin"][0], red["origin"][1], red["pixel"]
        member = [[_inside(x0 + (j + 0.5) * px, y0 - (i + 0.5) * px, ring) for j in range(cols)] for i in range(rows)]
    return reflectance(red["data"]), reflectance(nir["data"]), classes, member


def _plain(scene: dict):
    red, nir, scl = scene["red"], scene["nir"], scene["scl"]
    shape = _shape(red, "red")
    if _shape(nir, "nir") != shape or _shape(scl, "scl") != shape:
        raise ValueError("red, near-infrared and scene classification grids of different size")
    if "polygon" in scene:
        raise ValueError("a stand polygon needs georeferenced bands")
    return red, nir, scl, [[True] * shape[1] for _ in range(shape[0])]


def stand_index(scene: dict, *, index: str | None, min_clear_fraction: float | None = None) -> dict:
    """Median of `index` over the clear pixels of the stand, the clear fraction and why every other pixel was left out.

    index: "NDVI" (exploratory) or None for coverage only. min_clear_fraction: optional and explicit; the protocol
    fixes none, so none is applied unless given.
    """
    if scene.get("level") != S.SATELLITE_LEVEL:
        raise ValueError("only Sentinel-2 L2A surface reflectance")
    if any(k in scene for k in FORBIDDEN_KEYS):
        raise ValueError("a stand value is never assigned to a series or a bud")
    if index is not None and index not in INDICES:
        raise ValueError(f"index not available: {index!r} (available: {', '.join(INDICES)}; None gives coverage only)")
    if not scene.get("stand"):
        raise ValueError("the stand needs an identifier")
    geo = isinstance(scene.get("red"), dict) or isinstance(scene.get("nir"), dict) or isinstance(scene.get("scl"), dict)
    red, nir, scl, member = _georeferenced(scene) if geo else _plain(scene)
    values, excluded, total = [], collections.Counter(), 0
    for i, row in enumerate(scl):
        for j, cls in enumerate(row):
            if not member[i][j]:
                continue
            total += 1
            if cls not in CLEAR_SCL:
                if cls not in SCL_REASON:
                    raise ValueError(f"unknown scene classification value: {cls!r}")
                excluded[SCL_REASON[cls]] += 1
                continue
            r, n = red[i][j], nir[i][j]
            if r is None or n is None:
                excluded["sin_datos"] += 1
            elif r < 0 or n < 0:
                excluded["reflectancia_negativa"] += 1
            elif n + r < 1e-12:                      # numerical zero of the denominator, not a scientific threshold
                excluded["denominador_nulo"] += 1
            else:
                values.append((n - r) / (n + r))
    clear = len(values) / total if total else 0.0
    out = {"stand": scene["stand"], "unit": "rodal", "level": scene["level"], "index": index, "exploratory": True,
           "pixels_stand": total, "pixels_clear": len(values), "clear_fraction": round(clear, 4),
           "excluded": dict(sorted(excluded.items())), "value_median": None, "evaluable": False, "why_not": "",
           "stand_date": None, "synthetic": scene["synthetic"] if isinstance(scene.get("synthetic"), bool) else "sin_determinar"}
    if index is None:
        out["why_not"] = "indice_sin_fijar"
    elif not values:
        out["why_not"] = "sin_pixeles_validos"
    elif min_clear_fraction is not None and clear < min_clear_fraction:
        out["why_not"] = "fraccion_despejada_insuficiente"
    else:
        out["value_median"], out["evaluable"] = round(statistics.median(values), 4), True
    return out


def ndvi_stand(raster: dict) -> dict:
    """raster: {"stand": id, "level": "L2A", "red": [[...]], "nir": [[...]], "scl": [[...]]} with reflectances 0–1.
    Returns the median NDVI of clear pixels and the clear fraction. Refuses anything that is not a stand at L2A."""
    full = stand_index(raster, index="NDVI")
    return {"stand": full["stand"], "clear_fraction": full["clear_fraction"], "ndvi_median": full["value_median"]}


def stand_summary(ds) -> list[dict]:
    """satelite_rodal.csv by stand: scenes, useful scenes, gaps with their reasons. No interpolation, no stand date."""
    ds.require_valid()
    by = collections.OrderedDict()
    for r in ds.rows("satelite_rodal"):
        by.setdefault(r["rodal_id"], []).append(r)
    out = []
    for stand, scenes in by.items():
        scenes = sorted(scenes, key=lambda r: r["fecha_escena"])
        useful = [r for r in scenes if r["valor_mediana"] and not r["motivo_exclusion"]]
        mixed = any(r["mezcla_cubiertas"] == "si" for r in scenes)
        indices = sorted({r["indice"] for r in scenes})
        out.append({
            "rodal_id": stand, "unidad": "rodal", "region": scenes[0]["region"], "franja": scenes[0]["franja"],
            "escenas": len(scenes), "utiles": len(useful), "huecos": len(scenes) - len(useful),
            "motivos_hueco": dict(sorted(collections.Counter(r["motivo_exclusion"] for r in scenes if r not in useful).items())),
            "mezcla_cubiertas": mixed, "indice": indices, "indice_fijado": S.UNSET not in indices,
            "valores": [{"fecha_escena": r["fecha_escena"], "valor_mediana": float(r["valor_mediana"]),
                         "fraccion_despejada": float(r["fraccion_despejada"])} for r in useful],
            "evaluable": bool(useful) and not mixed,
            "estado": "contraste_retirado" if mixed else "no_evaluable" if not useful else "descriptivo",
            "fecha_rodal": None,          # no dating method is fixed: none is applied
        })
    return out
