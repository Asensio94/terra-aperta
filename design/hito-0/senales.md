# Señales y territorio

[Dictamen](README.md) · [Prototipo en papel](prototipo.md)

Lectura del `signals.json` publicado por cada hermano el 18-12-2026 (6.377 señales; medido). En la columna de denominador: **sí** quiere decir que el fichero permite distinguir «vigilado, sin novedades» de «no vigilado». **No** quiere decir que solo trae los casos que cruzan un umbral.

## Delimitación de la cuenca del Pas

| Pieza | Valor | Procedencia |
|---|---|---|
| Capa | «Cuencas vertientes a masa», demarcación del Cantábrico Occidental, servicio `PH3_Masas_de_Agua` (capa 9) de `nodoide.chcantabrico.es`. Es el plan hidrológico de tercer ciclo, 2022–2027. | Medido |
| Masas del río | Pas I a IV, Troja, Magdalena, Pisueña I y II (`ES088MAR000170` … `ES092MAR000250`) | Medido |
| Superficie del río | 619,3 km² (geodésica, elipsoide GRS80). El plan da 619 km² en el punto de control del Pas IV, según la nota de la estación en Caudal Ecológico. | Medido; cuadra |
| Ría de Mogro | 31,9 km² más (`ES092MAT000140`); 651,2 km² con la ría | Medido |
| Municipios | La suma de las intersecciones da 651,1 km² frente a 651,2 km² de la cuenca. Hay 12 municipios con el 95 % o más de su término dentro. Piélagos tiene el 72 %, Penagos el 49 %, Miengo el 43 % y Torrelavega el 9 %. Las diez astillas de menos de 1 km² son diferencias de digitalización entre capas ([tabla](datos/pas_municipios.csv)). | Medido; cuadra |
| Delimitación alternativa | Red Pfafstetter del MITECO (la que usa Flumina): 662 km², un 7 % más. | Leído en `flumina/FASE0.md` |

La relación entre señal y cuenca se escribe en cada caso. «Punto dentro» quiere decir que el punto que publica la señal cae en el polígono. «Por atributo» quiere decir que la fuente asigna el objeto a una masa de agua por código. «Municipio» quiere decir que solo hay término municipal. Una coincidencia de nombre nunca basta.

## Correspondencia por señal

| Señal (proyecto, versión) | Unidad publicada | Cuenca del Pas | Île-de-France | Denominador | Fecha del dato |
|---|---|---|---|---|---|
| `river_flow` (Caudal Ecológico, v1) | Estación como punto, más el código de su masa de agua | **Defendible por atributo.** Carandía (SAIH 1216) está en el Pas IV y recoge 562 de 619 km². Otras dos estaciones del Pas (Puente Viesgo, San Lorenzo) están excluidas por el proyecto porque su cuenca no coincide con ningún punto de control. | No cubre: el proyecto es solo España | **No.** Solo emite si hubo algún día bajo el mínimo en 30 días. Hoy Carandía tiene 7 de 30. | Media diaria de ayer, provisional |
| `fire` (Vigía de incendios, v2) | Punto representativo, municipio (en España, solo el nombre) y espacios Natura 2000 | **Defendible como punto dentro.** 2 en 365 días: Corvera de Toranzo, 13 de octubre, 9,1 ha, definitivo; Luena, 3 de diciembre, 18,5 ha, provisional. Otros 2 caen a menos de 5 km, fuera. La señal no trae el perímetro: un incendio puede cruzar la divisoria. | 5 por commune; uno de ellos, «Incendie à Paris», es dudoso | **Sí, implícito.** Cobertura total. Un cero es «ningún foco detectado por el satélite VIIRS», con su límite de detección. | Ventana de 365 días |
| `land_change` (Centinela Natura, v2) | Píxeles, espacio Natura 2000 y nombres de municipio | **Defendible solo dentro de Natura 2000.** 2 con el punto dentro: pérdida de vegetación (septiembre de 2025, 2,58 ha) y superficie quemada (marzo de 2026, 0,71 ha). Un tercero lleva la etiqueta «Luena» pero cae fuera. | No cubre (el piloto francés es Pyrénées-Atlantiques) | **Sí, por espacio.** `coverage.sites` lista los espacios vigilados. Fuera de Natura 2000 no se vigila. | Mensual |
| `notice`, `resolution` (Observatorio de alegaciones, v1) | Solo el municipio por su nombre; sin código del Instituto Nacional de Estadística (INE) ni punto | **Solo por municipio.** Ninguna en los 12 municipios con el 95 % o más dentro. Una resolución en Torrelavega, con el 9 % dentro, no se atribuye a la cuenca. | No cubre | **Sí, implícito.** Todos los anuncios ambientales del Boletín Oficial del Estado (BOE) y del Boletín Oficial de Cantabria (BOC) desde el 27-07-2026. El cruce se hace por nombre. | Diaria |
| `wastewater`, `bathing_water` (Depuración y baño, v2) | El punto va en el núcleo urbano, no en el vertido, más el municipio | **No se atribuye.** El vertido puede ir a otra cuenca. Hoy no hay ninguna aglomeración con punto en el Pas. | 49 aglomeraciones no conformes y 7 zonas de baño insuficientes, por commune | **No.** Solo publica incumplimientos. Que no haya ninguno no quiere decir que todas cumplan. | España: informe de 2022 a la Agencia Europea de Medio Ambiente (AEMA); Francia: conformidad de 2024. Fichero generado el 22-10-2026. |
| `groundwater_level` (Acuíferos de Francia, v2) | Piezómetro como punto, código INSEE (Instituto Nacional de Estadística francés) de su commune y nombre de la masa de agua | No aplica | **Defendible por atributo, como masa de agua subterránea.** En el Champigny (HG103): 4 de 15 clasificados, bajos o muy bajos, en noviembre de 2026 | **No en la señal.** Sí fuera del contrato, en `puntos.json` y `data/stations.csv` del proyecto. | Último mes completo |
| `migration` (Sub Nocte, v1) | Ciudad con radar | **Sin correspondencia.** Santander queda a 10,2 km de la divisoria. Según la regla del piloto, se omite. | No hay señales francesas hoy | No aplica | Esta noche |
| `flood_building` (Zona inundable, v1) | Municipio | Cobertura ausente (solo la Comunitat Valenciana) | No cubre | Sí: cobertura declarada | Catastro |
| `wetland_water` (Vigilancia de humedales, v1) | Espacio Natura 2000 | Cobertura ausente (seis humedales) | No cubre | Sí, por espacio | Mensual |
| `power_line` (Riesgo de tendidos) | No hay `signals.json` (404) | Fallo de fuente | Fallo de fuente | — | — |
| `night_light` (estado-iba) | La calcula el panel; no hay `signals.json` | Terra Aperta no puede leerla hoy | Igual | — | — |

## Títulos de uso

Cada fila indica qué licencia declara el proyecto para el código, para sus datos derivados y para la fuente original. «Por verificar» quiere decir que no he leído el aviso legal de primera mano en este hito.

| Proyecto | Código | Datos derivados (las señales) | Fuente original |
|---|---|---|---|
| Caudal Ecológico | MIT | **Sin licencia declarada** | SAIH Cantábrico: según el README del proyecto, su aviso legal permite reutilizar citando la fuente (por verificar). Mínimos: Real Decreto 35/2023, del BOE. Áreas: anuario de aforos del Centro de Estudios y Experimentación de Obras Públicas (CEDEX). |
| Vigía de incendios | MIT | **Sin licencia declarada** | NASA FIRMS: uso libre con atribución. EFFIS y Sentinel-2: © Unión Europea, Copernicus. OpenStreetMap: ODbL. |
| Centinela Natura | MIT | **Sin licencia declarada** | Copernicus Sentinel (datos modificados), Catastro, OpenStreetMap (ODbL). En Francia, IGN y Etalab bajo Licence Ouverte 2.0. |
| Sub Nocte | MIT | **Sin licencia declarada** | Aloft, ENRAM y BALTRAD, y radares de OPERA (por verificar) |
| Vigilancia de humedales | MIT | **Sin licencia declarada** | Sentinel-2; ICTS-Doñana, CC BY 4.0 |
| Observatorio de alegaciones | MIT | CC BY 4.0 | BOE y BOC: datos públicos |
| Depuración y baño | MIT | CC BY 4.0 | AEMA (Waterbase) y, en Francia, Licence Ouverte 2.0 |
| Acuíferos de Francia | MIT | CC BY 4.0 | Hub'Eau y ADES, Licence Ouverte 2.0 |
| Zona inundable | MIT | CC BY 4.0 | Catastro y SNCZI (Sistema Nacional de Cartografía de Zonas Inundables) |
| Capa de cuencas de la CHC | — | — | **El servicio no declara licencia** (campo `copyrightText` vacío). Se aplica el aviso legal general de la CHC (por verificar). Flumina lo anota igual, «por confirmar». |

Mientras Terra Aperta solo enlace, esto basta. En cuanto archive ediciones con cifras copiadas de los hermanos, cada uno tendrá que declarar la licencia de sus datos derivados. Es un cambio de una línea en cinco README, pero lo decide cada repositorio.

## Ámbito más preciso que se puede defender

- **España:** la cuenca del Pas-Pisueña según la CHC (619 km², o 651 km² con la ría), para caudal, incendios y cambios en Natura 2000. Para los trámites, los 12 municipios con el 95 % o más dentro, etiquetados como municipios.
- **Francia:** la masa de agua subterránea HG103, «Tertiaire – Champigny – en Brie et Soissonnais»: 22 piezómetros, 18 de ellos en Île-de-France. El resto de los datos franceses va por commune o departamento, sin «Alrededores» en el piloto. La versión del referencial de masas de agua (el del plan de cuenca Seine-Normandie, conocido por sus siglas SDAGE) está por confirmar.
