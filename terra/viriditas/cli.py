"""Command line of the Viriditas engine: python -m terra.viriditas <subcomando> --help

Everything runs locally on files: nothing is downloaded, sent or published. Exit code 0: done; 1: the data were
refused (every reason is printed); 2: wrong usage.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import schema as S
from .agreement import agreement, blind_selection
from .forecast import degree_days, evaluate_predictions, fingerprint, read_daily_csv, seal, threshold_date, verify_seal
from .report_doc import LEVELS, build_report, render
from .satellite import INDICES, stand_index, stand_summary
from .summary import summarise
from .validation import Dataset, ValidationError

CASES = Path(__file__).with_name("casos")
SYNTHETIC_NOTE = {"es": "Ejemplo del paquete de diseño · DATOS SINTÉTICOS (FICTICIOS): no son resultados de campo.",
                  "fr": "Exemple du paquet de conception · DONNÉES SYNTHÉTIQUES (FICTIVES) : ce ne sont pas des résultats de terrain."}

DESCRIPTION = """Viriditas · motor de análisis local / moteur d’analyse local (protocolo / protocole {v}).

Seguimiento de la apertura de yemas de haya, rama a rama. El intervalo de D de una serie es
(última visita válida sin D, primera visita válida con D]: no se imputa ninguna fecha.
Suivi du débourrement du hêtre, rameau par rameau. L’intervalle de D d’une série est
(dernière visite valide sans D, première visite valide avec D] : aucune date n’est imputée.

CARPETA es una carpeta con los intercambios CSV (series.csv, turnos.csv, visitas.csv, fotos.csv,
segunda_lectura.csv, predicciones.csv, satelite_rodal.csv, intervalos.csv; o los mismos con el prefijo FICTICIO_).
--ejemplo usa los casos sintéticos del paquete de diseño, siempre rotulados como ficticios.
""".format(v=S.PROTOCOL_VERSION)

EPILOG = """Ejemplos / Exemples:
  python -m terra.viriditas validar --ejemplo
  python -m terra.viriditas intervalos --ejemplo --csv
  python -m terra.viriditas informe --ejemplo --lang fr --formato md
  python -m terra.viriditas grados-dia serie.csv --base-c 5 --inicio 2027-02-01 --emitida 2027-03-20T10:00
  python -m terra.viriditas verdor escena.json --indice NDVI

Salida: 0 hecho · 1 datos rechazados (se imprime cada motivo) · 2 uso incorrecto.
Nada se descarga, se envía ni se publica. Ningún parámetro científico tiene valor por defecto.
"""


def _source(p: argparse.ArgumentParser) -> None:
    p.add_argument("carpeta", nargs="?", help="carpeta con los intercambios CSV / dossier des échanges CSV")
    p.add_argument("--ejemplo", action="store_true", help="usar los casos sintéticos del paquete / utiliser les cas synthétiques du paquet")
    for kind in S.KINDS:
        p.add_argument("--" + kind.replace("_", "-"), dest="file_" + kind, metavar="CSV",
                       help=f"archivo {kind}.csv suelto (sustituye al de la carpeta) / fichier {kind}.csv isolé")
    p.add_argument("--correcciones", metavar="JSON",
                   help="registro de correcciones con motivo: se aplica en memoria, sin tocar los archivos / journal de corrections motivées")


def _lang(p: argparse.ArgumentParser) -> None:
    p.add_argument("--lang", choices=("es", "fr"), default="es", help="idioma de los textos / langue des textes (es)")


def _json(p: argparse.ArgumentParser) -> None:
    p.add_argument("--json", action="store_true", help="salida en JSON / sortie en JSON")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m terra.viriditas", description=DESCRIPTION, epilog=EPILOG,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", metavar="subcomando")

    def add(name, summary, *, source=True, lang=True, as_json=True):
        p = sub.add_parser(name, help=summary, description=summary, formatter_class=argparse.RawDescriptionHelpFormatter)
        if source:
            _source(p)
        if lang:
            _lang(p)
        if as_json:
            _json(p)
        return p

    add("validar", "Valida los intercambios fila a fila y lista cada rechazo con su motivo. / "
                   "Valide les échanges ligne à ligne et liste chaque rejet avec sa raison.")
    p = add("intervalos", "Intervalo de D de cada serie, recalculado (nunca leído de un archivo). / "
                          "Intervalle de D de chaque série, recalculé (jamais lu d’un fichier).")
    p.add_argument("--csv", action="store_true", help="salida con las columnas de la plantilla intervalos.csv / sortie au format du modèle")
    p.add_argument("pareja", nargs="*", metavar="VISITAS TURNOS",
                   help="forma antigua: visitas.csv y turnos.csv; sin argumentos, el ejemplo sintético / ancienne forme")
    add("resumen", "Resumen por región, franja y parcela, con universo y denominador y sin imputar. / "
                   "Résumé par région, tranche et parcelle, avec univers et dénominateur, sans imputation.")
    add("concordancia", "Acuerdo de la segunda lectura a ciegas: matriz, porcentaje y kappa de Cohen. / "
                        "Accord de la seconde lecture à l’aveugle : matrice, pourcentage et kappa de Cohen.")
    p = add("predicciones", "Evalúa las predicciones selladas contra los intervalos; las tardías o sin huella se excluyen y se cuentan. / "
                            "Évalue les prédictions scellées ; les tardives ou sans empreinte sont exclues et comptées.")
    p.add_argument("--sello", metavar="JSON", help="sello del modelo (subcomando sellar) / sceau du modèle")
    add("satelite", "Resumen de satelite_rodal.csv por rodal: escenas útiles y huecos. Nunca por serie ni por yema. / "
                    "Résumé par peuplement : scènes utiles et lacunes. Jamais par série ni par bourgeon.")
    p = add("verdor", "Índice de verdor de un rodal a partir de una rejilla pequeña Sentinel-2 L2A (JSON), sin bibliotecas. / "
                      "Indice de verdissement d’un peuplement à partir d’une petite grille Sentinel-2 L2A (JSON).", source=False)
    p.add_argument("escena", help="escena en JSON: stand, level, red, nir, scl… / scène en JSON")
    p.add_argument("--indice", required=True, choices=INDICES + ("ninguno",),
                   help="índice a calcular (exploratorio); «ninguno» da solo cobertura. Obligatorio: no hay índice por defecto. / "
                        "indice à calculer ; « ninguno » ne donne que la couverture. Obligatoire.")
    p.add_argument("--fraccion-minima", type=float, metavar="0–1",
                   help="fracción despejada mínima; si se omite no se aplica ninguna / fraction dégagée minimale ; aucune si omise")
    p = add("grados-dia", "Suma de grados-día con base, inicio y emisión explícitos; rechaza entradas posteriores a la emisión "
                          "y no cuenta los huecos como cero. / Somme de degrés-jours ; refuse les entrées postérieures à l’émission.",
            source=False)
    p.add_argument("serie", help="CSV diario: fecha,tmedia[,tipo,disponible] (tipo: observada|prevision) / CSV journalier")
    p.add_argument("--base-c", type=float, required=True, help="temperatura base en °C. Obligatoria / température de base, obligatoire")
    p.add_argument("--inicio", required=True, metavar="AAAA-MM-DD", help="primer día de la suma. Obligatorio / premier jour, obligatoire")
    p.add_argument("--emitida", required=True, metavar="AAAA-MM-DDTHH:MM", help="instante de emisión. Obligatorio / instant d’émission")
    p.add_argument("--fin", metavar="AAAA-MM-DD", help="último día de la suma (si se omite, el último aportado) / dernier jour")
    p.add_argument("--umbral", type=float, help="umbral de la suma: da el primer día que lo alcanza / seuil : premier jour qui l’atteint")
    p = add("sellar", "Sella localmente una configuración congelada (fecha y SHA-256). Es un sello interno, no un registro público. / "
                      "Scelle localement une configuration figée. Sceau interne, pas un enregistrement public.", source=False)
    p.add_argument("config", help="configuración en JSON, con «version» y sin valores «[fijar]» / configuration JSON")
    p.add_argument("--fecha", required=True, metavar="AAAA-MM-DDTHH:MM", help="instante del sello. Obligatorio / instant du sceau")
    p.add_argument("--salida", metavar="ARCHIVO", help="escribir en un archivo nuevo / écrire dans un nouveau fichier")
    p = add("informe", "Informe reproducible de la campaña en español o francés: versión, esfuerzo, exclusiones y manifiesto. / "
                       "Rapport reproductible de la campagne : version, effort, exclusions et manifeste.", as_json=False)
    p.add_argument("--formato", choices=("md", "json"), default="md", help="Markdown o JSON (md)")
    p.add_argument("--nivel", choices=LEVELS, default="agregado",
                   help="agregado (por defecto, sin datos individuales) o privado (copia completa) / agrégé ou privé")
    p.add_argument("--fecha", metavar="AAAA-MM-DD", help="fecha que figura en el informe; sin ella no lleva ninguna / date du rapport")
    p.add_argument("--sello", metavar="JSON", help="sello del modelo / sceau du modèle")
    p.add_argument("--salida", metavar="ARCHIVO", help="escribir en un archivo nuevo (nunca sobrescribe) / nouveau fichier")
    p = add("seleccion-lectura", "Lista reproducible de visitas para la segunda lectura a ciegas, con códigos opacos. / "
                                 "Liste reproductible de visites pour la seconde lecture à l’aveugle.")
    p.add_argument("--proporcion", type=float, required=True, help="proporción por franja, (0, 1]. Obligatoria / proportion, obligatoire")
    p.add_argument("--semilla", required=True, help="semilla. Obligatoria / graine, obligatoire")
    p = add("plantillas", "Escribe las ocho plantillas CSV vacías en una carpeta (no sobrescribe). / "
                          "Écrit les huit modèles CSV vides dans un dossier (sans écraser).", source=False, as_json=False)
    p.add_argument("destino", help="carpeta de destino / dossier de destination")
    add("vocabulario", "Diccionario: columnas, relaciones y vocabularios cerrados, con su procedencia. / "
                       "Dictionnaire : colonnes, relations et vocabulaires fermés, avec leur provenance.", source=False)
    return parser


class Usage(Exception):
    pass


def _dataset(args) -> Dataset:
    return _with_corrections(_read_dataset(args), args)


def _with_corrections(ds: Dataset, args) -> Dataset:
    if getattr(args, "correcciones", None):
        from .corrections import CorrectionError, apply_corrections
        try:
            ds = apply_corrections(ds, _load_json(args.correcciones))
        except CorrectionError as exc:
            raise Usage("correcciones rechazadas, no se aplica ninguna / corrections rejetées, aucune n’est appliquée: " + str(exc)) from None
    return ds


def _read_dataset(args) -> Dataset:
    overrides = {k: getattr(args, "file_" + k) for k in S.KINDS if getattr(args, "file_" + k, None)}
    folder = CASES if args.ejemplo else Path(args.carpeta) if args.carpeta else None
    if folder is None and not overrides:
        raise Usage("falta la carpeta de datos (o --ejemplo) / il manque le dossier de données (ou --ejemplo)")
    if folder is not None and not folder.is_dir():
        raise Usage(f"no es una carpeta / ce n’est pas un dossier: {folder}")
    if folder is None:
        return Dataset.load(overrides)
    base = Dataset.from_dir(folder)
    if not overrides:
        return base
    paths = {k: folder / base.sources[k]["nombre"] for k in base.sources}
    paths.update(overrides)
    return Dataset.load(paths)


def _print_issues(ds: Dataset, lang: str, stream) -> None:
    for issue in ds.issues:
        print(issue.text(lang), file=stream)


def _valid_or_exit(ds: Dataset, lang: str) -> None:
    if not ds.valid:
        _print_issues(ds, lang, sys.stderr)
        print({"es": f"RECHAZADO: {len(ds.errors())} error(es). No se calcula nada sobre datos rechazados.",
               "fr": f"REJETÉ : {len(ds.errors())} erreur(s). Rien n’est calculé sur des données rejetées."}[lang], file=sys.stderr)
        raise SystemExit(1)


def _emit(obj, args) -> None:
    print(json.dumps(obj, ensure_ascii=False, indent=1))


def _write_new(path: str, text: str) -> None:
    target = Path(path)
    if target.exists():
        raise Usage(f"ya existe y no se sobrescribe / existe déjà, non écrasé: {target}")
    with target.open("x", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def _load_json(path: str):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as exc:
        raise Usage(f"no se puede leer el JSON / JSON illisible: {path} ({exc})") from None


def _label(ds: Dataset, lang: str) -> None:
    if ds.synthetic:
        print(SYNTHETIC_NOTE[lang])


def cmd_validar(args) -> int:
    ds = _dataset(args)
    if args.json:
        _emit({"valido": ds.valid, "datos": "sinteticos" if ds.synthetic else "reales" if ds.synthetic is False else "sin_determinar",
               "archivos": [{"intercambio": k, **ds.sources[k]} for k in S.KINDS if k in ds.sources], "no_leidos": ds.ignored,
               "errores": [i.as_dict(args.lang) for i in ds.errors()], "avisos": [i.as_dict(args.lang) for i in ds.warnings()]}, args)
        return 0 if ds.valid else 1
    _label(ds, args.lang)
    for kind in S.KINDS:
        if kind in ds.sources:
            src = ds.sources[kind]
            print(f"{kind}: {src['nombre']} · {src['filas']} " + ("filas" if args.lang == "es" else "lignes") + f" · sha256 {src['sha256'][:12]}…")
    _print_issues(ds, args.lang, sys.stdout)
    errors, warnings = len(ds.errors()), len(ds.warnings())
    print({"es": f"{'VÁLIDO' if ds.valid else 'RECHAZADO'}: {errors} error(es), {warnings} aviso(s).",
           "fr": f"{'VALIDE' if ds.valid else 'REJETÉ'} : {errors} erreur(s), {warnings} avis."}[args.lang])
    return 0 if ds.valid else 1


def cmd_intervalos(args) -> int:
    if len(args.pareja) == 2 and not args.carpeta:                      # legacy: intervalos visitas.csv turnos.csv
        ds = _with_corrections(Dataset.load({"visitas": args.pareja[0], "turnos": args.pareja[1]}), args)
    elif args.carpeta and len(args.pareja) == 1:                        # argparse puts the first of two files in «carpeta»
        ds = _with_corrections(Dataset.load({"visitas": args.carpeta, "turnos": args.pareja[0]}), args)
    elif args.pareja:
        raise Usage("intervalos: CARPETA, o bien VISITAS y TURNOS / DOSSIER, ou bien VISITAS et TURNOS")
    else:
        if not args.carpeta and not any(getattr(args, "file_" + k) for k in S.KINDS):
            args.ejemplo = True                                         # as before: no arguments, the shared synthetic cases
        ds = _dataset(args)
    _valid_or_exit(ds, args.lang)
    rows = ds.intervals()
    if args.json:
        _emit(rows, args)
    elif args.csv:
        sys.stdout.write(S.template_header("intervalos"))
        for r in rows.values():
            print(",".join(str(r[c]) for c in S.TEMPLATES["intervalos"]))
    else:
        from .engine import report
        sys.stdout.write(report(rows, args.lang, synthetic=bool(ds.synthetic)))
    return 0


def _computed(function):
    def run(args) -> int:
        ds = _dataset(args)
        _valid_or_exit(ds, args.lang)
        try:
            result = function(ds, args)
        except ValidationError:
            raise
        except ValueError as exc:
            raise Usage(str(exc)) from None
        if isinstance(result, dict):
            result = {"datos": "sinteticos" if ds.synthetic else "reales" if ds.synthetic is False else "sin_determinar", **result}
        _emit(result, args)
        return 0
    return run


def cmd_informe(args) -> int:
    ds = _dataset(args)
    _valid_or_exit(ds, args.lang)
    sealed = _load_json(args.sello) if args.sello else None
    try:
        text = render(build_report(ds, lang=args.lang, level=args.nivel, date=args.fecha, sealed=sealed), args.formato)
    except ValueError as exc:
        raise Usage(str(exc)) from None
    if args.salida:
        _write_new(args.salida, text)
    else:
        sys.stdout.write(text)
    return 0


def cmd_verdor(args) -> int:
    scene = _load_json(args.escena)
    try:
        result = stand_index(scene, index=None if args.indice == "ninguno" else args.indice, min_clear_fraction=args.fraccion_minima)
    except (ValueError, KeyError, TypeError) as exc:
        print({"es": "RECHAZADO: ", "fr": "REJETÉ : "}[args.lang] + str(exc), file=sys.stderr)
        return 1
    _emit(result, args)
    return 0


def cmd_grados_dia(args) -> int:
    try:
        daily = read_daily_csv(args.serie)
        params = {"base_c": args.base_c, "start": args.inicio, "emitted": args.emitida}
        result = degree_days(daily, end=args.fin, **params)
        if args.umbral is not None:
            result["threshold"] = args.umbral
            result["threshold_date"] = threshold_date(daily, threshold=args.umbral, end=args.fin, **params)
        result["inputs_sha256"] = fingerprint({"daily": daily, "params": {**params, "end": args.fin, "threshold": args.umbral}})
        result["calibration"] = "sin calibración: no es una fecha operativa"
    except OSError as exc:
        raise Usage(str(exc)) from None
    except (ValueError, TypeError) as exc:
        print({"es": "RECHAZADO: ", "fr": "REJETÉ : "}[args.lang] + str(exc), file=sys.stderr)
        return 1
    _emit(result, args)
    return 0


def cmd_sellar(args) -> int:
    try:
        sealed = seal(_load_json(args.config), sealed_at=args.fecha)
    except ValueError as exc:
        print({"es": "RECHAZADO: ", "fr": "REJETÉ : "}[args.lang] + str(exc), file=sys.stderr)
        return 1
    text = json.dumps(sealed, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if args.salida:
        _write_new(args.salida, text)
    else:
        sys.stdout.write(text)
    return 0


def cmd_plantillas(args) -> int:
    target = Path(args.destino)
    existing = [k for k in S.KINDS if (target / f"{k}.csv").exists()]
    if existing:
        raise Usage("ya existen y no se sobrescriben / existent déjà, non écrasés: " + ", ".join(f"{k}.csv" for k in existing))
    target.mkdir(parents=True, exist_ok=True)
    for kind in S.KINDS:
        _write_new(str(target / f"{kind}.csv"), S.template_header(kind))
        print(target / f"{kind}.csv")
    return 0


def cmd_vocabulario(args) -> int:
    data = {"protocolo": S.PROTOCOL_VERSION, "motor": S.ENGINE_VERSION,
            "plantillas": {k: list(v) for k, v in S.TEMPLATES.items()},
            "relaciones": [{"de": a, "a": b} for a, b in S.RELATIONS],
            "vocabularios": {k: {"valores": list(values), "procedencia": origin} for k, (values, origin) in S.VOCABULARY.items()},
            "sin_visita": "SV es un resultado de turno, nunca un estado ni una observación",
            "regiones_desactivadas_para_trabajo_real": sorted(S.DISABLED_FOR_REAL_WORK)}
    if args.json:
        _emit(data, args)
        return 0
    print({"es": f"Viriditas · diccionario · protocolo {S.PROTOCOL_VERSION} · motor {S.ENGINE_VERSION}",
           "fr": f"Viriditas · dictionnaire · protocole {S.PROTOCOL_VERSION} · moteur {S.ENGINE_VERSION}"}[args.lang])
    for kind, cols in S.TEMPLATES.items():
        print(f"\n{kind}.csv\n  " + ", ".join(cols))
    print("\n" + {"es": "Relaciones", "fr": "Relations"}[args.lang])
    for a, b in S.RELATIONS:
        print(f"  {a} -> {b}")
    print("\n" + {"es": "Vocabularios (procedencia: package = paquete de diseño; engine = decisión del motor)",
                  "fr": "Vocabulaires (provenance : package = paquet de conception ; engine = décision du moteur)"}[args.lang])
    for name, (values, origin) in S.VOCABULARY.items():
        print(f"  {name}: {', '.join(v or '∅' for v in values)}  [{origin}]")
    return 0


COMMANDS = {
    "validar": cmd_validar, "intervalos": cmd_intervalos, "informe": cmd_informe, "verdor": cmd_verdor,
    "grados-dia": cmd_grados_dia, "sellar": cmd_sellar, "plantillas": cmd_plantillas, "vocabulario": cmd_vocabulario,
    "resumen": _computed(lambda ds, a: summarise(ds)),
    "concordancia": _computed(lambda ds, a: agreement(ds)),
    "predicciones": _computed(lambda ds, a: evaluate_predictions(ds, _load_json(a.sello) if a.sello else None)),
    "satelite": _computed(lambda ds, a: {"rodales": stand_summary(ds), "unidad": "rodal",
                                         "nota": "un valor de rodal nunca se traslada a una serie ni a una yema"}),
    "seleccion-lectura": _computed(lambda ds, a: blind_selection(ds, proportion=a.proporcion, seed=a.semilla)),
}


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", newline="\n")      # same bytes on every platform
    parser = build_parser()
    args = parser.parse_args(argv)
    if not args.command:
        parser.print_help()
        return 0
    try:
        return COMMANDS[args.command](args)
    except Usage as exc:
        print(f"{parser.prog} {args.command}: {exc}", file=sys.stderr)
        return 2
    except ValidationError as exc:
        for issue in exc.issues:
            print(issue.text(getattr(args, "lang", "es")), file=sys.stderr)
        return 1


__all__ = ["main", "build_parser", "verify_seal"]
