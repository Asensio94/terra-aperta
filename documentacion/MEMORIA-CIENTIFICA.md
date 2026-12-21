# Terra Aperta · Memoria científica

Fecha: 20-dic-2026. Ámbito: la candidata local `naturaleza/terra-aperta-candidata`. Nada de lo descrito está desplegado ni en producción: corre en `127.0.0.1` y con datos de prueba. Este documento dice qué afirma la plataforma, con qué método y qué **no** permite concluir.

**Regla de lectura.** Cada afirmación cita un archivo (`ruta:línea`, líneas medidas el 20-dic-2026; el código se sigue modificando; `docs/plataforma.js` se editaba a las 14:14, así que sus líneas son orientativas y la función nombrada es la referencia) o dice «por verificar». Una prueba solo se llama «ejecutada» si existe su archivo de resultados; lo que solo se ha leído es «por lectura»; lo del laboratorio con datos ficticios es «simulado». Las cifras de pruebas aprobadas no se repiten aquí: «ver INFORME-TERRA-APERTA.md §0.2, §0.6 y §0.7».

## Siglas y términos

| Término | Significado |
|---|---|
| Atlas | El conjunto de Explorar: mapa, capas, control de tiempo, lista equivalente y calendario natural |
| CSV | Tabla de texto con valores separados por comas |
| D | Estado fenológico «primera lámina abierta» del haya (ver §3) |
| Edición, revisión | Documento citable y versionado con las cifras publicadas por los productores (`docs/ediciones/<fecha>/r<n>/edicion.json`) |
| HG103 | Código nacional francés de una masa de agua subterránea; la plataforma la trata como masa, nunca como medida de una vivienda ni de un río |
| IndexedDB | Base de datos del navegador, propia de cada origen |
| Laboratorio | Entorno local con datos ficticios (`lab/`), con la banda permanente «LABORATORIO DE ENSAYO» (`lab/build.py:31`) |
| Manifiesto | Archivo JSON que acompaña a una exportación y dice qué lleva, de cuándo es y cómo comprobarla |
| NDVI | Índice de verdor calculado con imágenes de satélite |
| SHA-256 | Función resumen criptográfica; detecta alteraciones accidentales, no es una firma |
| SV | «Sin visita»: turno previsto sin visita realizada |
| SVG | Formato de dibujo vectorial; todas las ilustraciones y mapas son SVG propios |

---

## 1. Qué afirma la plataforma y qué no

**Afirma, y solo esto:**

1. **Esfuerzo propio.** Cuántas visitas cerradas y cuántos minutos hay en este dispositivo, por lugar y por mes (`docs/analisis.js:12-49`). Es un registro de esfuerzo, no de lo que hay en el campo.
2. **Cifras publicadas por sus productores,** tal como estaban en una edición concreta, con la fecha de conocimiento (la revisión) y su suma SHA-256 (`terra/platform/pages.py:376-400`). La plataforma no las produce ni las corrige.
3. **Intervalos de la primera hoja del haya** por rama de referencia, con censura declarada y sin fecha imputada (§3).
4. **Guías de paisaje y fichas estacionales con fuente, ámbito, autoría, fecha de revisión y derechos** (`terra/platform/catalog.py:1-12`). Una ficha estacional describe una ventana general con su regla; no promete nada para un día ni para un lugar (`terra/platform/atlas.py:63`, texto `cal_lede`).
5. **Comparaciones entre visitas y entre años** campo a campo (`docs/seguimiento.js:47-68`): dicen qué difiere entre dos registros, no por qué.

**No afirma:**

- Presencia ni ausencia de ninguna especie. Ningún valor de `OUTCOMES` es prueba de ausencia biológica (`terra/platform/protocols.py:6`).
- Abundancia, tendencia, mortalidad, caudal medido a partir de fotos, ni estado de conservación.
- Posiciones de especies. No existen en ningún dato, página, copia, paquete ni exportación (§7).
- Esfuerzo colectivo. «¿Dónde faltan visitas?» mira solo las visitas de este dispositivo y esta identidad (§5).
- Relaciones territoriales no verificadas. La duda abierta de Carandía está en §8.
- Verdor de satélite trasladado a una yema: el verdor es de rodal (conjunto de árboles) y nunca se asigna a una rama (`terra/viriditas/engine.py:3-5`; `informe/REVISION-VIRIDITAS.md` §2).

---

## 2. Protocolos (`terra/platform/protocols.py`)

Un protocolo es un dato: versión, campos con unidad y validación, instrucciones, esfuerzo, exclusiones, evidencia, reglas de revisión, tipo de resultado y traducciones. La interfaz dibuja y valida cualquier protocolo desde esa descripción (`docs/plataforma.js:94` `validateRecord`, `:973` `protocolForm`); `tests/test_platform.py:59` (`Catalogue.test_new_protocol_needs_no_navigation_change`) añade uno y lo comprueba.

**Esfuerzo común** (`protocols.py:20-31`, salvo Custodia): origen de la visita (turno fijo, sugerencia, iniciativa propia), minutos de observación (1 a 600), condiciones (buenas, visibilidad parcial, malas) y completitud (completa, parcial).

**Vocabulario común de resultados** (`protocols.py:12-18`): Detectado · Busqué y no detecté · No busqué · No determinable · Sin visita. **«Busqué y no detecté» no es ausencia:** significa que, con ese esfuerzo, en esas condiciones y con esa completitud, el observador no detectó el organismo. «No busqué» y «Sin visita» no son observaciones de nada. «No determinable» es una observación que no se pudo verificar.

La clave `result` de cada protocolo declara el tipo de resultado esperado (`interval_D`, `count_per_effort`, `visits_per_10min`, `photo_series`, `none`). **Por verificar:** solo `interval_D` tiene cálculo localizado (`viriditasInterval`); no he encontrado código que calcule los otros tres tipos, de modo que hoy son una declaración, no una función.

| Protocolo (versión) | Unidad de observación | Esfuerzo registrado | Resultados posibles | Qué no permite concluir |
|---|---|---|---|---|
| `viriditas` 1.0, formal (`protocols.py:34-56`) | Una rama de referencia (serie, código `^[A-Za-z0-9-]{2,24}$`), vista desde un camino permitido, sin bridas ni marcas | Común, por visita | Estado A (escamas cerradas), B (escamas separadas), C (punta verde), D (primera lámina abierta) o I (indeterminada, con motivo obligatorio); daño aparte (ninguno, helada, ramoneo, rotura, otro, no evaluable). Un A, B o C es «D aún no observada en esa visita», no ausencia de brotación. SV: turno sin visita | La fecha de brotación del árbol, del rodal o del bosque; una fecha exacta (solo hay intervalo); nada sobre otra rama. Una rama perdida cierra la serie; una sustituta se analiza aparte |
| `birds-timed` 1.0 (`:57-74`) | Un punto en un camino, durante una duración conocida | Común | Lista completa o parcial; resultado del vocabulario común; individuos contados (obligatorio si «Detectado») y detecciones inciertas | Abundancia de población ni comparación con otro punto sin igual esfuerzo; una lista parcial no se compara como completa; «busqué y no detecté» no es ausencia. No se usan reclamos |
| `flower-visits` 1.0, práctica libre, no formal (`:75-94`) | Una flor visible desde el camino, durante el tiempo indicado | Común | Fase floral, recurso floral (planta), visitas (0 a 9999; **cero es un resultado válido**), grupo de insectos (incluye «ninguno») | Polinización eficaz, comunidad de visitantes ni abundancia; no es el protocolo formal verificado. Con lluvia o viento la parada se anota omitida |
| `water-photo` 1.0 (`:95-108`) | Un tramo de río, fotografiado repetidamente desde un acceso permitido | Común, más fotografía general | Continuidad aparente (continua, pozas aisladas, seco, no visible) y resultado común | Caudal, franqueabilidad ni paso de peces: «no es una medida de caudal ni de paso de peces». Lo visible se separa del caudal medido |
| `custody-casual` 1.0, sin envío (`:109-121`, `submit: False`) | Un hallazgo casual (fauna) | Ninguno | Solo si se contactó o no el canal oficial; no se envía nada ni se guarda posición | Mortalidad, causa ni tasa. Sin campaña con permisos, superficie, esfuerzo, persistencia y detectabilidad no se calcula mortalidad. Los canales oficiales de España y Francia figuran «por verificar» (`protocols.py:125-132`); solo se da el 112 |

**Revisión.** El registro declara, para Viriditas, segunda lectura ciega, tercera lectura en desacuerdo y resultado «I» si persiste (`protocols.py:55`). La pasarela del laboratorio implementa otra mecánica: dos veredictos de revisores distintos del autor, y un coordinador resuelve la discrepancia (`lab/gateway.py:196-220`); no he encontrado código del cliente ni de la pasarela que aplique «ciega» como tal (**por verificar**). Las reglas de segunda lectura del motor de Viriditas están en `terra/viriditas/` y se prueban en `tests/test_viriditas_validacion.py:159` y `:541`.

**Agregados colectivos (laboratorio, simulado).** Solo cuentan los envíos aceptados, con consentimiento vigente y autorización expresa de publicar; las celdas con menos de 3 envíos se suprimen y no se da total, porque un total delataría una celda suprimida (`lab/gateway.py:22-23`, `:223-236`). Ese umbral es una política de ensayo, **no un umbral científico** (el propio código lo declara). Ningún permiso de sincronizar implica permiso de aportar. Estos agregados no permiten concluir nada sobre una población: las zonas, los umbrales y los envíos son ficticios.

**Selección de visitas (Quaestiones).** El catálogo declara por pregunta zonas y capacidad de revisión (`catalog.py:559-578`). **No he encontrado código que rote las zonas menos cubiertas ni que mantenga un panel fijo independiente de las sugerencias** para estimar el sesgo de selección: el campo `origin` registra si la visita fue turno fijo, sugerencia o iniciativa propia, pero nada lo explota. Hasta que exista, un resultado agregado no puede separar el efecto de las sugerencias del efecto del observador (§9).

---

## 3. Intervalo de la primera hoja (Viriditas)

Una rama se visita varias veces y se anota su estado. El fenómeno de interés es el día en que la primera lámina se abre (estado D). Esa fecha **no se observa**: solo se sabe que ocurrió después de la última visita sin D y no después de la primera visita con D.

**Regla.** El intervalo de D es **(última visita válida sin D, primera visita válida con D]** (`terra/viriditas/engine.py:7-14`). Válidas: A, B, C y D. I (visitada, no verificable) y SV (sin visita) nunca cierran un extremo; se cuentan aparte (`visitas_i`, `turnos_sv`). El daño se informa aparte y nunca cambia un estado.

| Tipo | Cuándo | Qué significa |
|---|---|---|
| `completo` | Hay visita sin D antes de la primera D | D ocurrió entre las dos fechas. Solo aquí se da la amplitud en días (`engine.py:91-111`) |
| `censura_izquierda` | Hay D pero ninguna visita válida sin D antes | La hoja ya estaba abierta en la primera visita válida: solo se sabe que fue antes. El extremo izquierdo queda vacío |
| `censura_derecha` | Hay visitas sin D y ninguna D | Aún no había abierto en la última visita: solo se sabe que será después. El extremo derecho queda vacío |
| `sin_informacion` | Ninguna visita válida | Nada que decir |

**Sin imputación.** No se calcula punto medio, ni «día central», ni fecha estimada: un extremo no observado queda vacío (`engine.py:12-13`; `tests/test_viriditas_intervalos.py`, `Rule.test_no_date_is_ever_imputed`).

**Serie retenida.** La serie se marca `retenida` y no se interpreta cuando hay: `incoherencia_post_d` (una visita válida no-D posterior a la primera D; una D posterior no borra la primera), `retroceso` (el estado baja entre visitas sin D, p. ej. C y luego B) u `orden_indeterminado` (abajo).

**Criterio fijado el 20-dic-2026 para dos visitas el mismo día** (`engine.py:43-62`, `_ends`; gemelo del navegador `docs/plataforma.js:585-607`, `viriditasInterval`):

- El orden dentro del día solo cuenta si **ambas visitas tienen hora y son distintas**. Entonces el orden es el instante: C a las 09:00 y D a las 17:00 dan intervalo `completo` con ambos extremos en esa fecha y amplitud 0 días; D a las 09:00 y C a las 17:00 dan `censura_izquierda` retenida por `incoherencia_post_d` (casos `SAME_DAY` de `tests/test_viriditas_intervalos.py`).
- Si falta la hora de alguna de las dos, o coinciden, la visita sin D de ese día **no cierra el extremo izquierdo** y la serie queda retenida con motivo `orden_indeterminado`, sea cual sea el orden de las filas (casos `AMBIGUOUS`). Los días anteriores siguen cerrando: una visita sin D de un día anterior se conserva como extremo.
- Dos estados no-D empatados el mismo día no cuentan como retroceso.

El motor Python y el gemelo del navegador dan el mismo resultado; lo prueban `tests/test_viriditas_intervalos.py` (`BrowserTwin`, que ejecuta ambos sobre los mismos casos, también con las filas invertidas) y `tests/test_viriditas_diagnostico.py` (`ViriditasSameDay`). Antecedente: `informe/REVISION-VIRIDITAS.md` §4 recomendó este criterio y documentó la discrepancia previa entre motores; esa revisión es **anterior** a la corrección y no se ha repetido sobre el código corregido (**por verificar** por el revisor externo).

**Verdor de satélite.** El verdor (NDVI) se calcula como mediana de rodal sobre una escena y nunca se traslada a una yema; `fecha_rodal` es siempre nula; el motor rechaza claves de serie o rama en la escena (`terra/viriditas/satellite.py`; ver `REVISION-VIRIDITAS.md` §2). Los grados-día exigen temperatura base y fecha de inicio como argumentos, sin valor por defecto: no se inventa ningún umbral. **Saint-Germain está desactivado para trabajo real de Viriditas:** la pregunta `q-viriditas` solo admite `es-pas` y `es-luena` (`catalog.py:559-563`; `tests/test_platform.py:55`).

**Dos límites de la regla.** (a) La resolución es de días: no distingue fenómenos más rápidos que el intervalo entre visitas. (b) Una serie con una sola persona observando no tiene lectura independiente; la segunda lectura declarada en el registro no la aplica la interfaz (§2).

**Etiqueta de resultado (hallazgo I3 de Codex: corregido el 20-dic-2026; por lectura).** Antes, al cerrar una visita de Viriditas, el resumen guardaba `detected` para cualquier estado distinto de I: una visita con estado A figuraba con `detected:1` en las exportaciones propias (§6). Desde el 20-dic-2026 «detected» significa hoja desplegada (estado D); A, B y C se guardan como «searched_not_detected» y la parada conserva su estado. **Las visitas cerradas antes de esa fecha no se recodifican**: pueden llevar `detected` en A, B o C. El manifiesto de la exportación propia lo dice en `outcome_meaning` (`docs/analisis.js`). Esto nunca afectó al intervalo, que se calcula con el estado.

**Hora del día en la comparación de copias (por lectura).** Al restaurar una copia, la hora del día de cada visita entra en la comparación: dos series con las horas intercambiadas son conflicto, y una hora ausente no equivale a medianoche (regresión en `tests/seguimiento.test.js`).

---

## 4. Semántica temporal del atlas

El atlas ofrece dos lecturas del tiempo que **no se mezclan** (`terra/platform/atlas.py:7-9`; `ATLAS-ARQUITECTURA.md` §3 del paquete de diseño):

| Lectura | Pregunta que contesta | Regla (`docs/atlas.js`) |
|---|---|---|
| **Publicado hasta entonces** | ¿Qué se sabía el día X? | La última revisión emitida **el día X o antes**. El día de emisión se calcula en la hora de los pilotos (Europe/Madrid), no en UTC (`docs/atlas.js`, `revisionAt`). Una corrección posterior no entra |
| **Observado en ese periodo** | ¿Qué describe el periodo que contiene el día X? | La última revisión cuyo periodo observado, **para ese lugar**, contiene el día X; una corrección posterior del mismo periodo gana (`atlas.js:22-31`) |

Un lugar sin medida propia en la edición no hereda la cifra de otro: lo dice («Sin medida propia en la edición», `atlas.py:57`) y no la inventa (`tests/e2e/atlas.mjs` A4 «lugares sin medida propia no heredan cifra»). Si ninguna revisión responde, la pantalla lo dice.

**Capas del dispositivo** (visitas y esfuerzo): `localLayer` (`atlas.js:35-45`). En «observado» cuenta solo las visitas cerradas con fecha dentro del periodo (7, 30 o 365 días que terminan el día elegido). En «publicado» cuenta las visitas cerradas con fecha **hasta** el día elegido. Nunca cuentan las visitas borradas ni las de otra cuenta. Se dibujan por lugar, sobre la geometría acreditada, sin posición.

**Matiz que conviene saber (hallazgo I4 de Codex: corregido en parte; por lectura).** Para las visitas propias, «publicado hasta entonces» cuenta por la **fecha de la salida**, no por el día en que se anotó: ese instante no se guarda, y la pantalla lo dice. Una visita escrita hoy con fecha de la semana pasada aparece en la lectura «hasta el día pasado». Para las ediciones, en cambio, el criterio sí es la fecha de emisión. **No es una reconstrucción de «lo que se sabía entonces»**: las dos lecturas coinciden en forma, no en significado.

**Mapa.** Solo se dibuja geometría acreditada (`tests/test_atlas.py:38`, `Map.test_only_accredited_geometry_is_drawn_and_the_rest_is_said`): Luena y Saint-Germain como territorio, HG103 como masa de agua (`atlas.py:32`). El Pas no tiene geometría acreditada y no se dibuja; está en la lista equivalente. Las capas «Hábitat» y «Presiones» no tienen datos verificados y se declaran sin capa (`catalog.py:581-598`). No hay teselas ni recursos remotos.

---

## 5. Qué significa un hueco en «¿Dónde faltan visitas?»

La sección «Mis visitas» (`terra/platform/own_analysis.py`, `docs/analisis.js`) muestra, por lugar y por mes del año elegido, cuántas visitas cerradas hay en este dispositivo para la identidad en uso.

- **Un hueco es esfuerzo que falta, no ausencia.** El texto de la propia página lo dice: «un mes sin visita es esfuerzo que falta, nunca una ausencia» (`own_analysis.py:116-117`). Un mes sin visita no dice nada sobre lo que había en el lugar ese mes.
- **Qué cuenta como mes sin visita** (`analisis.js:44-49`): cada mes ya empezado del año elegido (en el año en curso, hasta el mes de hoy **incluido**; en años pasados, los doce; en años futuros, ninguno) en el que el lugar no tiene ninguna visita cerrada de esta identidad. **El mes en curso cuenta como hueco aunque no haya terminado.** La pantalla lo dice: «Meses del año, hasta el actual incluido» (`own_analysis.py`, `gaps_lede`); texto y código coinciden (por lectura).
- **Qué lugares se miran:** los guardados con esta identidad y los que tienen visitas (`analisis.js:100`). No es un mapa de zonas poco estudiadas del territorio: es el esfuerzo de una persona o de un dispositivo.
- **Qué visitas entran:** cerradas, con fecha, no borradas, de esta identidad. Las visitas recibidas de otro dispositivo solo traen su resumen de esfuerzo (`summaryOnly`) y se cuentan, marcadas. Las visitas abiertas no cuentan, y cada exclusión se cuenta con su motivo (`ownVisits`, `analisis.js:12-29`).
- Orden: primero los lugares con más meses sin visita.

Pruebas: `tests/analisis.test.js:17` y `:30` (núcleo, por lectura); `tests/e2e/analisis.mjs` B2–B3 (navegador; archivo `tests/e2e/resultado-analisis.json`; los datos de visitas los construye la propia prueba).

---

## 6. Exportaciones

Hay **dos** exportaciones distintas; solo la primera se reproduce fuera del navegador.

**6.1 Cobertura publicada (página Análisis, cifras de productores externos).** Tabla `cobertura.csv` por cuenca (evaluadas, sin dato, excluidas, total, con señal), `hg103.csv` y `manifiesto.json` con esquema `terra-aperta/exportacion/2` (`terra/platform/export.py:53-72`): edición y revisión, fecha de emisión, modo, ámbito, periodo, método (la procedencia de cada productor), esfuerzo («no aplicable: cifras publicadas por sus productores»), cobertura, exclusiones, confidencialidad, suma SHA-256 de cada archivo y la orden que lo reproduce. La comprobación interna es `evaluadas + sin dato + excluidas = total` (`export.py:70`). Dos modos: `published` (la revisión pedida, tal como se publicó) y `observed` (la última revisión que describe el mismo periodo observado, correcciones incluidas; `export.py:25-33`). `python -m terra.platform.export <fecha> <revisión> --mode published|observed` reproduce **byte a byte las dos tablas CSV** que descarga el navegador y el manifiesto con el mismo contenido y el mismo orden de claves (la prueba E2E compara el manifiesto tras volver a serializarlo; no compara los bytes del archivo JSON: sangría y escapes no están acreditados byte a byte) (`docs/plataforma.js:622-640`); lo prueban `tests/test_export.py` (`Export.test_browser_makes_the_same_tables_and_the_same_manifest`, todas las revisiones y los dos modos; por lectura, sin archivo de resultados) y `tests/e2e/analisis.mjs` A2 (archivo de resultados `tests/e2e/resultado-analisis.json`).

**6.2 Mis visitas (página Análisis, esfuerzo propio).** Tabla `mis-visitas.csv` y `mis-visitas-manifiesto.json` (`analisis.js:51-75`). Columnas: fecha, lugar, protocolo, versión del protocolo, minutos, condiciones, completitud, paradas hechas, resultados (recuento de paradas por resultado; para Viriditas, «detected» es hoja desplegada y las visitas anteriores al 20-dic-2026 no se recodifican) y si es solo resumen. El manifiesto declara ámbito (lugar o todos), periodo (año, primera y última fecha), protocolos con su versión y número de visitas, esfuerzo (visitas, minutos, completas), cobertura por lugar y mes, exclusiones con motivo, lo que nunca se exporta, la suma SHA-256 de la tabla y `outcome_meaning` (qué significa el resultado de Viriditas). Antes de descargar hay que marcar que se ha revisado qué lleva la tabla (`analisis.js:118-119`; E2E B4). **No se reproduce con la orden de Python:** la tabla depende de las visitas guardadas en el dispositivo y el manifiesto lleva la hora de creación (`created`). Lo que sí se puede comprobar fuera es la suma SHA-256 de la tabla contra `csv_sha256` del manifiesto.

---

## 7. Confidencialidad

- **Nunca posiciones de especies.** No hay campo para ellas en ningún protocolo ni en el contrato de sincronización (`terra/platform/sync_contract.py`, lista de permitidos, `:128-132`). Las actividades de observación fija no llevan trazado y no se guía hasta el punto: lo elige la persona (`catalog.py:507-545`).
- **Ninguna coordenada en los campos estructurados del exportador.** La exportación propia lleva «un lugar, que es un territorio, no un punto» y no lleva posiciones, notas libres, fotos, cuenta ni los campos de cada registro (`analisis.js:70-72`; E2E B6 comprueba que ni la tabla ni el manifiesto llevan notas, posiciones ni cuenta). La cobertura publicada no lleva ninguna observación, persona ni posición (`export.py:21-22`). **Límite:** el texto libre de una nota puede contener coordenadas que la persona escribió, y la copia local y el paquete llevan notas libres; no he encontrado ninguna comprobación que lo impida. La garantía vale para los campos estructurados, no para lo que alguien teclee.
- **Ubicación.** La plataforma no pide ubicación al arrancar. La única llamada a `navigator.geolocation` está en `docs/aqui.js`, dentro del manejador de un botón (`documentacion/ARQUITECTURA.md` §1, punto 6; `tests/test_platform.py:112`).
- **Fotos.** Se recodifican en el dispositivo (lienzo, JPEG, lado máximo 1600) y no conservan metadatos, posición incluida (`docs/seguimiento.js:264-269`). Una foto importada pasa por una lista blanca de segmentos JPEG en todo el archivo: cabecera JFIF, perfil de color `ICC_PROFILE` (que Edge añade a un lienzo; medido), tablas, cabecera de imagen y barridos. Comentarios, Exif, IPTC, otros segmentos y bytes tras el final se rechazan (`seguimiento.js`; regresión en `tests/seguimiento.test.js` y `tests/e2e/observar_integridad.mjs`). **Sin hacer:** límites conjuntos de tamaño de la copia y recodificación al importar. En Supabase **no hay comprobación de Exif ni de otros segmentos en el servidor**: Storage no lee los bytes (se midió que aceptaba un JPEG con Exif). Por eso la carga directa de evidencias está **cerrada** en ese motor y el laboratorio con Supabase no puede subir evidencias. Falta decidir qué componente inspecciona en el servidor (`INFORME-TERRA-APERTA.md` §0.6). Cliente: una escritura solo en memoria nunca se da por duradera, y una copia que reutiliza una serie borrada entre la vista previa y la aplicación se aborta sin añadir nada (§0.8; límites declarados allí).
- **Sincronización.** Solo viajan los campos permitidos del contrato, elegidos en una vista previa; nunca notas libres, fotos, trayectos ni posiciones. Sincronizar no envía nada a ninguna campaña.
- **Cuaderno de Campo.** Solo enlace, referencia copiable y ficha imprimible; la plataforma nunca lee ni escribe su almacén (prueba con un Cuaderno ficticio: `tests/e2e/dos_pestanas.mjs` P10, simulado).
- **Qué no protege.** Las copias locales y los paquetes llevan contenido personal (notas, fotos) en claro: la protección es que las guarda quien las descarga. La suma SHA-256 de una copia detecta daños, no manipulación intencionada: quien altera el archivo puede recalcularla.
- **Datos personales reales:** ninguno en la candidata; las cuentas y los datos son de ensayo.

---

## 8. Procedencia y estado de las fuentes del catálogo

Catálogo `terra/platform/catalog.py`, versión **2026-12-20.1**, revisión 19-12-2026: **35 fuentes** (2 sin verificar), **23 piezas de guía**, **6 tarjetas estacionales**, 4 rutas (ninguna documentada: `DOCUMENTED_ROUTES = []`, `catalog.py:547`), 4 preguntas y 6 capas. Dossiers y propuesta: `informe/fuentes/DOSSIER-ES.md`, `DOSSIER-FR.md`, `PROPUESTA-CATALOGO.md`.

**Qué significa «verificada».** Según `PROPUESTA-CATALOGO.md`, el 20-12-2026 se pidió cada dirección y se comprobó el código HTTP; en páginas HTML y JSON se buscaron además los términos clave; en los PDF se comprobó la disponibilidad y la cabecera binaria, pero **el contenido interno de cada PDF no se volvió a extraer** («disponibilidad verificada; contenido según dossier»). «Verificada» no equivale a «contenido contrastado línea a línea», ni a «derechos de reutilización confirmados»: la columna de derechos se lee aparte.

| Clave | Fuente | Verificada | Derechos declarados |
|---|---|---|---|
| `edition` | Edición citable de Terra Aperta | Sí | CC BY 4.0 |
| `chc` | Confederación Hidrográfica del Cantábrico (web) | Sí | Ver aviso legal del organismo |
| `chc-plan-2022` | CHC · Normativa del Plan Hidrológico 2022-2027 (RD 35/2023) | Sí (PDF; cifras derivadas pendientes de cotejo con el BOE) | Reutilización citando la fuente |
| `cnig` | IGN · Centro de Descargas del CNIG | Sí | CC BY 4.0 |
| `ign-bounds` | IGN · Unidades administrativas (límite de Luena) | Sí | CC BY 4.0 |
| `crea` | CREA Mont-Blanc · Ficha del haya (Phénoclim) | Sí | Consulta; sin reutilizar imágenes |
| `natura-pas` | Natura 2000 · ES1300010 Río Pas, formulario normalizado (09-2012, copia del Gobierno de Cantabria; sustituye a la ficha europea, que respondió 503) | Sí (PDF) | Sin licencia declarada; citar al Gobierno de Cantabria |
| `natura-pas-plan` | Gobierno de Cantabria · Anejo VII-D, LIC Río Pas | Sí (PDF) | Sin licencia declarada |
| `natura-escudo` | Gobierno de Cantabria · Anejo VII, LIC Sierra del Escudo | Sí (PDF) | Sin licencia declarada |
| `natura-montana-oriental` | Gobierno de Cantabria · Anejo VII, LIC Montaña Oriental | Sí (PDF) | Sin licencia declarada |
| `miteco-rn2000` | MITECO · Cartografía de la red Natura 2000 (dic. 2025) | Sí | Sin licencia declarada en la página; por verificar en metadatos |
| `igme-magna-84`, `-83`, `-59` | IGME · Mapa Geológico Nacional 1:50.000, hojas 84, 83 y 59 (memorias) | Sí (PDF) | Condiciones de uso del IGME por verificar |
| `cyg-somo-2023` | Santos-González (2023), Cuaternario y Geomorfología 37 | Sí | CC 3.0 según el artículo (variante por confirmar) |
| `aemet-feno` | AEMET · Datos fenológicos abiertos (generalidades) | Sí | Uso autorizado citando a AEMET |
| `seo-aves-clima` | SEO/BirdLife · Aves y Clima | Sí | Sin licencia declarada; solo consulta |
| `fcdme` | Federación Cántabra de Deportes de Montaña y Escalada · senderos homologados | Sí | Sin licencia; solo consulta |
| `cantabria-fauna` | Gobierno de Cantabria · nota de 14-03-2021 sobre fauna recuperada | Sí | Sin licencia; solo consulta |
| `onf-sgl` | ONF (Office national des forêts) · Ordenación del bosque domanial de Saint-Germain (08-01-2025) | Sí | Consulta; sin licencia de reutilización declarada |
| `onf-sgl-silviculture` | ONF · Selvicultura irregular (28-10-2021) | Sí | Ídem |
| `onf-sgl-hunt` | ONF · Días de caza 2026-2027 | Sí | Consulta; fechas indicativas |
| `lemesnil-hunt-2026` | Ayuntamiento de Le Mesnil-le-Roi · calendario de caza 2026-2027 | Sí | Consulta |
| `decree-sgl-2019` | Decreto n.º 2019-1136 (bosque de protección) | Sí | Texto oficial; reproducción en AIDA (INERIS) |
| `maa-sgl-2019` | Ministerio de Agricultura de Francia · comunicado 8-11-2019 | Sí | Consulta |
| `hubeau-piezo` | Hub'Eau · estaciones piezométricas | Sí | **Por verificar** |
| `siges-sn-meso` | SIGES Seine-Normandie · fichas de masas de agua subterránea | Sí | **Por verificar** |
| `oti-sgbs-oratoires` | Oficina de turismo · Sentier des Oratoires | Sí | Consulta; sin traza reutilizable |
| `mte-wildlife-care` | Ministerio de Transición Ecológica de Francia · fauna silvestre cautiva | Sí | Consulta |
| `ofb-contact`, `ofb-avian-flu` | OFB (Office français de la biodiversité) · contacto (Yvelines y Val-d'Oise) e información sobre gripe aviar | Sí | Consulta |
| `vigienature-stoc`, `vigienature-spipoll` | Vigie-Nature · STOC (aves comunes) y Spipoll | Sí | Consulta |
| **`inpn-znieff-sgl`** | INPN · ZNIEFF 110001359 | **No (sin verificar)** | Por verificar |
| **`brgm-geol-182`** | BRGM · Carta geológica 1/50 000, hoja 182 Versailles (noticia sin leer) | **No (sin verificar)** | Por verificar |

(Fuente de la tabla: `SOURCES` en `catalog.py:19-195`.)

**Estado de las piezas.** De las 23 piezas de guía, 18 constan «verificadas» y 5 «por verificar» (relieve e historia del Pas, una pieza de agua del Pas, la temporada de Luena y el relieve de Saint-Germain; recuento de `catalog.GUIDES`). Una pieza «por verificar» solo propone qué mirar. Las tarjetas estacionales usan el estado como regla con fechas y evidencia (habitual, previsto, observado recientemente, por confirmar): **ninguna guía estacional acredita presencia reciente**. Tres de las seis tarjetas no llevan evidencia específica y lo dicen. No hay ningún sendero homologado comprobado ni en los Valles Pasiegos ni en el bosque domanial de Saint-Germain; por eso no se ofrece navegación y solo hay observación fija sin trazado. **Custodia de fauna: «por verificar»** en España y Francia.

**Los 562 km² de Carandía.** `terra/edition.py:40` atribuye 562 km² (`catchment_km2`) a la estación de Carandía, con 619 km² (`basin_km2`) en la misma línea. Según el dictamen de Codex, la estación 1216 del anuario de aforos del CEDEX (Centro de Estudios y Experimentación de Obras Públicas) declara 562 km² de cuenca de estación, y la cifra se mantiene. La sesión principal **no ha abierto esa fuente**: es una afirmación de segunda mano, **por verificar**. La relación espacial entre la estación, la masa de agua y esa superficie sigue sin acreditar por una fuente leída por esta documentación. No debe citarse como propiedad verificada.

**Otras reglas.** Desconocido no equivale a accesible (una ruta sin trazado, acceso o revisión conocidos no se ordena nunca: `docs/plataforma.js:61`). Ninguna relación con Champigny se inventa. Las páginas heredadas de `terra/web.py` cargan Google Fonts (anterior a este trabajo, no tocado; `tests/test_platform.py:112` lo deja anotado).

---

## 9. Límites y sesgos conocidos

1. **Un solo observador por serie, sin lectura independiente aplicada** (§2, §3).
2. **Selección de visitas sin control.** Sin rotación de zonas ni panel fijo, la elección del lugar y del momento es de quien observa (§2). Las zonas más visitadas dominarán cualquier agregado futuro.
3. **Esfuerzo desigual.** Los protocolos registran minutos y condiciones; no hay corrección por esfuerzo en ningún cálculo (no hay modelo de detectabilidad). «Busqué y no detecté» no se convierte en probabilidad de ausencia.
4. **Resolución de días y de lugar.** Los intervalos son de días; los lugares son territorios, no puntos: no hay análisis intraterritorial.
5. **Viriditas:** una rama, no un árbol ni un rodal; solo haya; solo Pas y Luena activos; sin datos reales (todo lo disponible es ficticio: `terra/viriditas/casos/FICTICIO_*`).
6. **Datos del dispositivo.** Las visitas propias y las fotos viven en un solo dispositivo y una sola identidad; borrar los datos del navegador los pierde salvo copia descargada. Una visita recibida de otro dispositivo trae solo su resumen de esfuerzo.
7. **Datos de ensayo.** Todo recorrido completo (ladera, ribera, prado, hayedo, visita, intervalo, campaña) vive solo en el laboratorio sintético. Ningún resultado de la candidata es un resultado de campo.
8. **Fuentes.** Dos sin verificar; derechos de reutilización por confirmar en varias; el contenido de los PDF no se volvió a extraer (§8). Las cifras de caudal reconstruidas del plan hidrológico siguen sin cotejo con el BOE.
9. **Dispositivo.** El teléfono de las pruebas es **emulado** (métricas de dispositivo de Microsoft Edge por el protocolo de depuración de Chrome), no un teléfono real. No hay prueba con lector de pantalla real (`tests/e2e/resultado-observar-accesibilidad.json`, campo `method`: «no screen reader / physical device»).
10. **Segundo motor.** Supabase se ha ejecutado **en local, en una copia desechable**, el 20-dic-2026 (PostgreSQL 15.20 con PostGIS 3.3; permisos por fila en 13 de 13 tablas; bucket `evidencia` no público; pgTAP 199 de 199; fin de semana con ese motor: 50 ok, 0 fallos, 0 pendientes; `INFORME-TERRA-APERTA.md` §0.6). **No acredita un Supabase gestionado** (diferencias en `LIMITACIONES.md` A1). **Requisito no cumplido en ese motor:** la carga de evidencias por el usuario está cerrada porque Storage no inspecciona los bytes; falta una decisión de arquitectura sobre qué componente lo hace. SQLite sigue sin acreditar PostGIS, permisos ni Storage; lo que no se ha ejecutado sigue siendo «por lectura» (`informe/SUPABASE-REVISION-POR-LECTURA.md`).
11. **Reglas de método declaradas pero no aplicadas por código:** lectura ciega, rotación de zonas, panel fijo, y el cálculo de los resultados `count_per_effort`, `visits_per_10min` y `photo_series` (§2).
