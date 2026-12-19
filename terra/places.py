"""The closed catalogue of places of the pilot (design/07-lugares.md, «Catálogo cerrado de la entrega»).

Five public identifiers, internal to the interface. A name or alias only helps to find a place:
it never attributes a datum. What each place may show is the list of evidence keys written
here, and nothing is inherited from a neighbour (the Pisueña never shows Carandía's flow).

The search is the same in Python (for the tests and the page without scripts) and in
docs/lugares.js: lower case, no accents, hyphens as spaces, repeated spaces collapsed. An
empty query lists everything; a query that matches nothing is «outside the pilot», never the
nearest place.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

STORAGE_KEY = "terra-aperta.places.v1"


@dataclass(frozen=True)
class Neighbour:
    """A point shown under «Alrededores»: its own municipality, body and state, never the place's."""
    key: str                  # evidence key
    municipality: str
    code: str                 # producer's code (BSS)


@dataclass(frozen=True)
class Place:
    id: str
    country: str              # ES | FR
    name: dict                # {"es": ..., "fr": ...}
    kind: dict                # type shown before choosing
    region: dict              # scope shown before choosing
    crumbs: dict              # upper labels of the page
    aliases: tuple[str, ...]
    scope: dict               # «¿Qué cubren estos datos?»
    evidence: tuple[str, ...] = ()            # the only evidence keys the place may show
    absent: dict = field(default_factory=dict)  # what is not measured here, said in words
    neighbours: tuple[Neighbour, ...] = ()
    river: str | None = None  # Atlas tab, if the place is one of the three rivers


PLACES: tuple[Place, ...] = (
    Place(
        id="es-pas", country="ES",
        name={"es": "Valle del Pas", "fr": "Vallée du Pas"},
        kind={"es": "Cuenca", "fr": "Bassin versant"},
        region={"es": "Vejorís · Cantabria", "fr": "Vejorís · Cantabrie"},
        crumbs={"es": ("Cantabria", "Cuenca del Pas-Pisueña"), "fr": ("Cantabrie", "Bassin du Pas-Pisueña")},
        aliases=("Vejorís", "Santiurde de Toranzo", "Pas-Pisueña", "Pas", "Cantabria", "España", "Espagne"),
        scope={
            "es": "Cuenca vertiente hasta Pas IV según el plan hidrológico 2022–2027 de la Confederación Hidrográfica "
                  "del Cantábrico, sin la ría de Mogro: 619 km², redondeados. La estación de aforo de Carandía "
                  "(cantabrico-1216, masa ES018MSPFES092MAR000230) recoge el agua de 562 de esos 619 km². La cifra "
                  "describe la estación, no cada arroyo del valle: no es el caudal de Vejorís.",
            "fr": "Bassin versant jusqu’à Pas IV selon le plan hydrologique 2022–2027 de la Confédération hydrographique "
                  "du Cantábrico, sans la ría de Mogro : 619 km², arrondis. La station hydrométrique de Carandía "
                  "(cantabrico-1216, masse ES018MSPFES092MAR000230) reçoit l’eau de 562 de ces 619 km². Le chiffre "
                  "décrit la station, pas chaque ruisseau de la vallée : ce n’est pas le débit à Vejorís.",
        },
        evidence=("caudal-ecologico/cantabrico-1216",),
        river="pas",
    ),
    Place(
        id="es-luena", country="ES",
        name={"es": "Luena", "fr": "Luena"},
        kind={"es": "Municipio", "fr": "Commune"},
        region={"es": "Cantabria · 39039", "fr": "Cantabrie · 39039"},
        crumbs={"es": ("Cantabria", "Municipio de Luena"), "fr": ("Cantabrie", "Commune de Luena")},
        aliases=("39039", "Cantabria", "España", "Espagne"),
        scope={
            "es": "El municipio de Luena (código 39039), no el río de Luena o de la Magdalena. Un dato del municipio no "
                  "describe el cauce, y un área quemada nunca se presenta como área del río.",
            "fr": "La commune de Luena (code 39039), pas la rivière de Luena ou de la Magdalena. Une donnée de la commune "
                  "ne décrit pas le cours d’eau, et une surface brûlée n’est jamais présentée comme celle de la rivière.",
        },
        absent={"es": "Esta edición no tiene ninguna medida atribuible al municipio.",
                "fr": "Cette édition ne contient aucune mesure attribuable à la commune."},
        river="luena",
    ),
    Place(
        id="es-pisuena", country="ES",
        name={"es": "Río Pisueña", "fr": "Rivière Pisueña"},
        kind={"es": "Río", "fr": "Rivière"},
        region={"es": "Afluente del Pas · Cantabria", "fr": "Affluent du Pas · Cantabrie"},
        crumbs={"es": ("Cantabria", "Afluente del Pas"), "fr": ("Cantabrie", "Affluent du Pas")},
        aliases=("Pisueña", "Cantabria", "España", "Espagne"),
        scope={
            "es": "El río Pisueña, afluente del Pas, hasta su confluencia. No tiene lectura propia en esta muestra, y el "
                  "caudal de Carandía no se traslada al afluente.",
            "fr": "La rivière Pisueña, affluent du Pas, jusqu’à la confluence. Elle n’a pas de relevé propre dans cet "
                  "échantillon, et le débit de Carandía ne lui est pas attribué.",
        },
        absent={"es": "Sin lectura propia en esta muestra.", "fr": "Pas de relevé propre dans cet échantillon."},
        river="pisuena",
    ),
    Place(
        id="fr-saint-germain", country="FR",
        name={"es": "Saint-Germain-en-Laye", "fr": "Saint-Germain-en-Laye"},
        kind={"es": "Municipio", "fr": "Commune"},
        region={"es": "Yvelines · Francia", "fr": "Yvelines · France"},
        crumbs={"es": ("Île-de-France", "Yvelines"), "fr": ("Île-de-France", "Yvelines")},
        aliases=("Yvelines", "Île-de-France", "Francia", "France"),
        scope={
            "es": "Ficha municipal. No hay ninguna medida municipal identificada en esta muestra. Los piezómetros de "
                  "«Alrededores» están en otros municipios y otras masas de agua: no describen Saint-Germain, y la masa "
                  "de Champigny no se le atribuye.",
            "fr": "Fiche communale. Aucune mesure communale n’est identifiée dans cet échantillon. Les piézomètres des "
                  "« Alentours » sont situés dans d’autres communes et d’autres masses d’eau : ils ne décrivent pas "
                  "Saint-Germain, et la masse du Champigny ne lui est pas attribuée.",
        },
        absent={"es": "Sin medida municipal identificada en esta muestra.",
                "fr": "Aucune mesure communale identifiée dans cet échantillon."},
        neighbours=(Neighbour("acuiferos-francia/BSS000MWFU", "Bois-d’Arcy", "BSS000MWFU"),
                    Neighbour("acuiferos-francia/BSS000MVYP", "Beynes", "BSS000MVYP")),
    ),
    Place(
        id="fr-hg103", country="FR",
        name={"es": "Acuífero de Champigny", "fr": "Nappe du Champigny"},
        kind={"es": "Masa de agua subterránea", "fr": "Masse d’eau souterraine"},
        region={"es": "HG103 · Francia", "fr": "HG103 · France"},
        crumbs={"es": ("Francia", "Masa HG103"), "fr": ("France", "Masse HG103")},
        aliases=("Champigny", "Nappe du Champigny", "HG103", "Francia", "France"),
        scope={
            "es": "La masa de agua subterránea HG103 completa, con los piezómetros que el productor le asigna, también "
                  "fuera de Île-de-France. Se compara el mes con el mismo mes de los demás años.",
            "fr": "La masse d’eau souterraine HG103 entière, avec les piézomètres que le producteur lui affecte, y compris "
                  "hors d’Île-de-France. Le mois est comparé au même mois des autres années.",
        },
        evidence=("acuiferos-francia/HG103",),
    ),
)

BY_ID = {p.id: p for p in PLACES}
RIVERS = ("pas", "pisuena", "luena")          # Atlas order


def normalize(text: str) -> str:
    """Case, accents, hyphens and repeated spaces do not matter."""
    t = unicodedata.normalize("NFD", text.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r"[\-‐‑‒–—’'_.]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def haystack(p: Place) -> str:
    words = [p.name["es"], p.name["fr"], *p.aliases, p.region["es"], p.region["fr"], p.kind["es"], p.kind["fr"]]
    return normalize(" | ".join(words))


def search(query: str) -> list[Place]:
    """Every place whose words contain the query. Never the nearest one."""
    q = normalize(query)
    return [p for p in PLACES if not q or q in haystack(p)]
