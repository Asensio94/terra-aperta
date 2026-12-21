# Integración de los aportes de Gemini · Terra Aperta

Fecha: 21-dic-2026. Alcance: lo entregado en `aportes-gemini/` (solo lectura). Regla: entra en el producto únicamente lo que la página de origen sostiene, leída hoy. «Integrado» = cambio en `terra/platform/catalog.py` (y un selector de estilo en `terra/lugares.css`); «documentado sin integrar» = se queda como material de referencia; «descartado» = no se usa.

Cómo se leyó la evidencia el 2026-12-21: fichas de data.gouv.fr por su interfaz de programación (licencia y productor tal como los declara la ficha), `GetCapabilities` del servicio de ortoimágenes del Instituto Geográfico Nacional (IGN), y los PDF y páginas citados, descargados y leídos en texto. Una fuente que no se pudo leer cuenta como no verificada.

## 1. Capas cartográficas (`aportes-gemini/cartografia/capas.json`)

Las capas integradas se añaden a `LAYERS` con `kind: "none"`: el atlas las lista, desactivadas, con su fuente, su licencia y lo que no permiten concluir. Ninguna lleva geometría en esta edición y no se carga ninguna tesela ni servicio remoto.

| id | Decisión | Evidencia (fecha 2026-12-21) | Por qué |
|---|---|---|---|
| `es-ign-pnoa-orto` | integrado como `pnoa-orto` (fuente existente `cnig`) | `https://www.ign.es/wms-inspire/pnoa-ma?service=WMS&request=GetCapabilities` responde 200; declara `AccessConstraints` «CC BY 4.0 scne.es» y `Fees` «No se aplican condiciones». `https://centrodedescargas.cnig.es/CentroDescargas/home`: «La descarga es libre y gratuita mencionando el origen y propiedad de los datos (licencia CC-BY 4.0)». | Licencia comprobada en dos páginas. Del texto de Gemini no se copia «0,25 m – 0,50 m» ni «fechada según la campaña de vuelo de Cantabria»: el servicio describe además imagen Sentinel-2 y fondo MODIS, y la resolución no consta en lo leído. Sin teselas remotas. |
| `fr-sandre-bd-topage` | integrado como `topage` (fuente nueva `sie-topage`) | `https://www.data.gouv.fr/datasets/bd-topage-r`: «BD Topage®», publicado por el Système d'Information sur l'Eau, editores OFB, IGN y Sandre; licencia `lov2` (Licence Ouverte / Open Licence versión 2.0); describe cursos de agua y láminas de agua («plans d'eau»). | Licencia y contenido sostenidos por la ficha. No se cita el «Étang du Corra» ni la escala 1:10 000 – 1:25 000: la ficha leída no los dice. |
| `fr-brgm-meso-2019` | integrado como `meso-2019` (fuente nueva `sie-meso-2019`) | `https://www.data.gouv.fr/datasets/masses-deau-souterraines-metropole-version-etat-des-lieux-2019`: título «Masses d'eau souterraines - Métropole - Version État des Lieux 2019»; proveedor BRGM, contacto Sandre; licencia con identificador `fr-lo` («Licence Ouverte / Open Licence»). | **Corrección a Gemini:** su ficha dice «Licence Ouverte 2.0» y la página declara la licencia sin indicar la versión 2.0 (identificador `fr-lo`, no `lov2`). Se registra tal cual. La frase sobre HG103 repite lo ya publicado en `hg103-relation`, no una afirmación nueva. |
| `fr-onf-forets-publiques-detail` | integrado como `onf-forets` (fuente nueva `onf-forets-publiques`) | `https://www.data.gouv.fr/datasets/forets-publiques-diffusion-publique`: «Forêts publiques (diffusion publique)», editor ONF, licencia `lov2` (Licence Ouverte 2.0); recursos `FOR_PUBL_FR` (WMS) y `PARC_PUBL_FR` (WFS). | Licencia y productor sostenidos. La ficha no afirma que el recurso sea «el perímetro de gestión», así que la leyenda no lo dice; tampoco «complementa fr-foret.json», que es juicio de Gemini. |
| `es-miteco-rn2000` | documentado sin integrar | Gemini: ficha de MITECO y WMS responden 200, sin licencia declarada. El catálogo ya recoge la misma fuente (`miteco-rn2000`) con «sin licencia declarada». | Sin licencia no se dibuja. La capa `habitat` sigue desactivada. No se releyó hoy. |
| `es-chc-plan-masas-presiones` | documentado sin integrar | Gemini: páginas de la Confederación Hidrográfica del Cantábrico (CHC) con 200, sin descarga vectorial con licencia abierta. | Falta servicio vectorial y licencia estándar. Las cifras del plan ya están en `pas-water-flows` (a cotejar con el BOE). No se releyó hoy. |
| `es-igme-magna-50` | documentado sin integrar | Gemini: WMS con 200, condiciones de uso no verificadas. El catálogo ya marca las memorias del Instituto Geológico y Minero de España (IGME) con «condiciones de uso por verificar». | Condiciones de uso sin comprobar. No se releyó hoy. |
| `fr-inpn-znieff` | documentado sin integrar | Gemini: la ficha 110001359 de inpn.mnhn.fr agotó el tiempo; la fuente `inpn-znieff-sgl` ya consta «sin verificar» en el catálogo. | No se ha leído el contenido del macizo; la cobertura de Saint-Germain queda por verificar. |
| `fr-siges-sdage-presiones` | documentado sin integrar | Gemini: siges.fr con 200, licencia de las fichas y servicio vectorial sin verificar. | Sin licencia comprobada; ya existe la fuente `siges-sn-meso` con derechos «por verificar». |

## 2. Calendario (`aportes-gemini/calendario/calendario.json`)

Los cinco textos ya estaban en el catálogo con su fuente: no se añade ninguna pieza nueva a `GUIDES` (duplicaría ids y contenido).

| id | Decisión | Evidencia (2026-12-21) | Por qué |
|---|---|---|---|
| `cal-pas-beech-phenoclim` | documentado; ya integrado como `pas-season` y la ficha `beech-budburst` | `https://spot.creamontblanc.org/fiches-especes/hetre-fagus-sylvatica` (PDF leído): «Débourrement : fin mars - début mai», «Feuillaison : début avril - fin mai». | La página sostiene la frase; no fecha el valle del Pas. |
| `cal-pas-aemet-seo-scope` | documentado; ya integrado como `pas-season-scope` | PDF de generalidades de la Agencia Estatal de Meteorología (AEMET) leído: dato cifrado con la norma del código BBCH, sección «Estaciones fenológicas seleccionadas» con listado de estaciones (Navacerrada, etc.). | El PDF sostiene lo de AEMET. El texto de Gemini añade que ninguna estación seleccionada está en Cantabria: coherente con el listado visto, pero la parte de Aves y Clima (SEO/BirdLife) no se releyó hoy y sigue como estaba en el catálogo. |
| `cal-pas-winter-water-plan` | documentado; ya integrado como `pas-water-flows` con estado «por verificar» | `https://www.chcantabrico.es/documents/d/guest/normativa-1-` (PDF del BOE-A-2023-3511 leído): la fila «Río Pas IV · 619,34» lleva 3,77 / 2,65 / 1,78 (y los mismos tres valores repetidos). | Las cifras existen en la tabla, pero la asignación de columnas a «enero–abril» y «julio–octubre» no se pudo comprobar en el texto extraído. Se mantiene «por verificar», como ya estaba. |
| `cal-sgl-martelage` | documentado; ya integrado como `sgl-forestry-calendar` y la ficha `tree-marking` | `https://www.onf.fr/produits-services/actualites/+/1246::la-sylviculture-en-foret-domaniale-de-saint-germain.html`: «Celle-ci se déroule entre octobre et mai» y «tous les 7 à 8 ans». | Sostenido. (La misma página trae otra cifra, «8 à 10 ans», en un pie de foto; no se usa.) |
| `cal-sgl-hunting-2026-2027` | documentado; ya integrado como `sgl-hunting-days` y los cierres de `sgl-fixed-point` | `https://www.ville-lemesnilleroi.fr/actualite/calendrier-de-chasse-2026-2027/`: 13 fechas, todas martes, del 17-11-2026 al 23-03-2027, en el bosque domanial de Saint-Germain. | Sostenido. Matiz: la página del ayuntamiento no dice «indicativas»; esa cautela viene del Office national des forêts (ONF) y de la prudencia de la pieza. |

## 3. Actividades (`aportes-gemini/itinerarios/actividades.json`)

Seis actividades: `pas-fixed-riparian-listen`, `pas-fixed-water-photo`, `pas-fixed-beech-branch`, `pas-fixed-flower-watch`, `sgl-fixed-forest-floor`, `sgl-fixed-tree-marking`.

| id | Decisión | Evidencia | Por qué |
|---|---|---|---|
| las seis | documentado sin integrar | Cada una remite a una ficha existente (`riparian-song`, `winter-water`, `beech-budburst`, `flower-visitors`, `forest-floor`, `tree-marking`); solo dos citan fuente (CREA y ONF, ambas releídas arriba). | El catálogo ya recoge esas prácticas como fichas, protocolos (`protocols.py`) y los puntos fijos `pas-fixed-point` y `sgl-fixed-point`. No existe una estructura de «actividad» y crearla duplicaría texto. Cuatro de ellas llevan estado «verificada» sin fuente: el estado no lo sostiene ninguna página. Detalles útiles para una revisión futura: la nota del estadio de yema A–D/I y la prohibición de bridas en la rama. |

## 4. Ruta documentada (`aportes-gemini/itinerarios/rutas-documentadas.json`)

| id | Decisión | Evidencia | Por qué |
|---|---|---|---|
| `fr-sgl-sentier-oratoires` | documentado sin integrar | La fuente `oti-sgbs-oratoires` ya consta en el catálogo («sin traza reutilizable»). | Sin traza verificada: no entra en `ROUTES` y `DOCUMENTED_ROUTES` sigue vacío, como se pidió. |

## 5. Cartera, glosario y correcciones editoriales

| Entregable | Decisión | Dónde queda | Por qué |
|---|---|---|---|
| `aportes-gemini/cartera/cartera.json` y `MATRIZ-CARTERA.md` (28 filas) | documentado | Se consulta en esas rutas; no se copia al sitio. | Material de referencia de planificación; la cartera no entra en la portada hasta contar con datos, licencia, contrato y piloto. |
| `aportes-gemini/editorial/glosario.json` (16 términos) | documentado | Se consulta en esa ruta; no se copia al sitio. | Referencia editorial; no hay hueco de glosario diseñado y copiarlo no se ha revisado término a término. |
| `aportes-gemini/editorial/AUDITORIA-EDITORIAL.md`, `correcciones.json` | documentado | Sin cambios en el producto. | Fuera del alcance de esta integración. |

## 6. Ilustraciones (`aportes-gemini/ilustraciones/`)

`caza-aviso.svg`, `custodia-distancia.svg` y `escucha-aves.svg`: no integradas en páginas. No hay un hueco de ilustración diseñado ni un SVG referenciado por las páginas existentes. Quedan como material en `aportes-gemini/ilustraciones/` con su `PROPUESTAS.md`.

## 7. Cambios en el código

- `terra/platform/catalog.py`: tres fuentes nuevas (`sie-topage`, `sie-meso-2019`, `onf-forets-publiques`), dos cadenas de derechos con su traducción al francés (`RIGHTS_FR`) y cuatro capas nuevas en `LAYERS` (`pnoa-orto`, `topage`, `meso-2019`, `onf-forets`), todas con `kind: "none"`.
- `terra/lugares.css`: las cuatro capas nuevas comparten el muestrario rayado de las capas sin dibujar.
- No se tocan: `ROUTES`, `QUESTIONS`, la ruta `sgl-fixed-point`, `tests/`, `revision-codex-*/`, `aportes-gemini/`, `docs/*.js`, `lab/`, `supabase/`.
