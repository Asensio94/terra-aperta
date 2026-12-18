# Hito 0 · Dictamen de viabilidad

**18 de diciembre de 2026 · Ejecución del «Primer encargo» de [06-delivery.md](../06-delivery.md) · Decidido: piloto reducido (opción A)**

[Índice del diseño](../README.md) · [Comprobación previa](comprobacion.md) · [Señales y territorio](senales.md) · [Prototipo en papel](prototipo.md) · [Coste y riesgos](coste-y-riesgos.md) · [Conjunto evaluado](conjunto-evaluado.md)

> **Decisión del 18-12-2026.** Pablo elige la opción A, el piloto reducido. Siguiente paso, antes del hito 1: que Caudal Ecológico y Acuíferos de Francia publiquen su conjunto evaluado según la [propuesta](conjunto-evaluado.md). Cada uno lo hace en su propio repositorio, con su rama y su PR. El hito 1 de Terra Aperta no empieza hasta que al menos Caudal Ecológico lo publique, porque esa es la condición de abandono (a).

## Respuesta corta

- **La cuenca del Pas se puede defender, con su delimitación declarada.** Las ocho cuencas vertientes de masa de agua del sistema Pas-Pisueña, según el plan hidrológico del Cantábrico Occidental 2022–2027 de la Confederación Hidrográfica del Cantábrico (CHC), suman 619,3 km². El plan da 619 km² en el punto de control del Pas IV (medido y cuadrado). La ría de Mogro añade 31,9 km². Flumina usa otra capa, la red Pfafstetter del Ministerio para la Transición Ecológica (MITECO), que da 662 km²: un 7 % más. La ficha tiene que decir cuál usa.
- **Hoy se pueden afirmar tres cosas sobre la cuenca.** El caudal en una estación, Carandía, que recoge 562 de los 619 km². Los incendios detectados por satélite cuyo punto cae dentro. Los cambios de cubierta confirmados dentro de los espacios Natura 2000 de la cuenca. Los trámites ambientales se pueden afirmar por municipio, pero no por cuenca. «Esta noche» no tiene correspondencia con el Pas: Sub Nocte prevé para Santander, a 10,2 km de la divisoria, con su radar.
- **En Île-de-France ninguna cuenca es defendible con lo publicado.** Ningún proyecto publica caudales en Francia. Lo más preciso que se puede defender es una **masa de agua subterránea**: la del Champigny (código HG103). El productor del dato, la base nacional de aguas subterráneas (ADES), asigna cada piezómetro a su masa. En noviembre de 2026, 4 de sus 15 piezómetros clasificados estaban bajos o muy bajos para la época. Los demás datos franceses (incendios, depuradoras, baño) se pueden afirmar por commune o por departamento, nunca por cuenca.
- **El parte de Carandía coincide con su fuente original.** Las medias diarias del Sistema Automático de Información Hidrológica (SAIH) del Cantábrico coinciden al diezmilésimo en 5 de 5 días contrastados. Al recontar la ventana salen 7 días bajo el mínimo con el margen del 5 % que aplica el proyecto, y 8 sin él. Uno de esos días, el 18 de noviembre, la estación repitió 1,66 m³/s en las 288 lecturas: un valor plano que conviene marcar.

## El dato que falta antes de proponer infraestructura

**El conjunto evaluado de cada fuente: qué estaciones, piezómetros o aglomeraciones se miraron ese día y con qué resultado, y no solo los que cruzaron un umbral.**

`signals.json` transporta selecciones. Caudal Ecológico emite una estación solo si tuvo algún día bajo el mínimo en 30 días. Acuíferos de Francia, solo los piezómetros bajos. Depuración y baño, solo los incumplimientos. Si mañana Carandía pasa a 0 días bajo el mínimo, desaparece del fichero, y la ficha no puede distinguir ese cero de una estación caída o de un robot que no corrió. Es exactamente el falso cero que prohíbe la estrategia editorial.

El dato existe, pero fuera del contrato: en `data/flows/` de Caudal Ecológico y en `puntos.json` de Acuíferos. Leerlo desde Terra Aperta ataría la portada a ficheros internos de los hermanos. Publicarlo bien es una decisión de cada proyecto, y probablemente un anexo del contrato. El diseño no autoriza ninguna de las dos cosas en este hito. Faltan además dos datos menores. Uno es el código del territorio con su versión dentro de la señal: Acuíferos manda el nombre de la masa, pero no su código. El otro es la licencia de los datos derivados: cinco de los nueve hermanos que publican señales no la declaran ([detalle](senales.md#títulos-de-uso)).

## Hallazgos que el diseño no preveía

1. **La «edición de la mañana» no llega por la mañana.** El robot está programado a las 07:40 UTC (tiempo universal coordinado). En las 58 ejecuciones programadas desde el 21 de octubre arrancó con una mediana de 8,6 h de retraso, un percentil 90 de 15,4 h y un máximo de 21,3 h. Solo una de ellas arrancó en las dos primeras horas (medido en la interfaz de programación de GitHub Actions). Esto afecta al recorrido «antes de salir» y a la regla de Sub Nocte que toma la fecha del día en UTC.
2. **El Cuaderno pide almacenamiento persistente para todo el origen.** Su paquete publicado llama a `navigator.storage.persist()`, y esa persistencia vale para todo `asensio94.github.io`. Lo que Terra Aperta descargue allí tampoco lo desalojará el navegador cuando falte espacio. Compite directamente con las fotos y los audios del Cuaderno ([revisión](prototipo.md#espacio-compartido)).
3. **Un municipio en la señal no basta.** Centinela etiqueta con «Luena» un cambio cuyo punto queda fuera de la cuenca, aunque Luena tenga el 99 % de su término dentro. Vigía titula «Incendie à Paris» un foco de 22,7 ha en pleno París. Es muy probablemente una fuente de calor que no es un incendio forestal, y un titular regional lo amplificaría.

## Recomendación

**Pilotar con un alcance reducido y declarado, y resolver primero el conjunto evaluado.** Para el Pas, una ficha con la delimitación de la CHC y tres señales con su relación espacial escrita, más los trámites por municipio. Para Francia, la masa de agua del Champigny, solo con piezómetros. Fuera quedan «Esta noche», depuración y baño, y cualquier «Alrededores». Antes del hito 1 hay que decidir cómo publica cada proyecto su conjunto evaluado. La [alternativa sencilla](coste-y-riesgos.md#alternativa-sencilla) cubre casi todo el recorrido sin archivo nuevo ni descargas, y es la vuelta atrás natural.

## Decisión que se pide a Pablo

| Opción | Qué supone | Coste incremental |
|---|---|---|
| **A · Piloto reducido** (recomendada) | El Pas según la CHC con tres señales y los trámites por municipio; el Champigny con piezómetros. Antes del hito 1, una propuesta de «conjunto evaluado» para Caudal Ecológico y Acuíferos, que decide cada repositorio. | 0 € al mes (estimado) |
| **B · Alternativa sencilla** | Un bloque estático del Pas en la portada actual y una cita por commit. Sin ediciones versionadas ni descargas. | 0 € al mes (estimado) |
| **C · No pilotar** | Conservar la portada general y archivar este dictamen. | 0 € |

Cifras reproducibles con [`medir.py`](medir.py); los resultados están en [`datos/`](datos/). No he pedido tu estimación previa de las cifras clave porque esta sesión trabajaba sin ti; si la quieres hacer a ciegas, no mires la tabla de [coste](coste-y-riesgos.md) antes.

*Límites respetados: no se ha modificado ninguna aplicación ni repositorio hermano, no se ha contratado nada, no se ha abierto ningún cuaderno real y no se publica ninguna observación ni ubicación de especies. Los repositorios de Flumina, Mare Viride y Amphibia solo se han leído.*
