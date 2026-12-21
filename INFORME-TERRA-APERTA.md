# Informe de entrega · Terra Aperta (candidata local)

Fecha: 19-dic-2026, cerrado el 20-dic-2026 (§0). Candidata: `naturaleza/terra-aperta-candidata`, rama `feat/terra-aperta-platform` sobre 58c267e, push desactivado (`DISABLED-no-push`). Nada se ha confirmado (*commit*), publicado ni subido. Encargos cubiertos: ENCARGO-TERRA-APERTA.md (con §6 bis) y ATLAS-ARQUITECTURA.md. Viriditas va dentro como protocolo.

Nada de esto está «desplegado». Todo corre en 127.0.0.1.

## 0. Cierre del encargo integral (20-dic-2026)

Esta sección manda sobre las demás: lo que sigue (§1 a §9) es el informe del 19-dic-2026, que se conserva con sus correcciones. Nada está desplegado, confirmado (*commit*) ni publicado. Todo corre en 127.0.0.1.

### 0.1 Qué se ha hecho en el encargo integral

| Bloque | Qué hay ahora | Dónde | Prueba |
|---|---|---|---|
| 1 · Explorar | Atlas con mapa propio (SVG, sin teselas ni fuentes remotas), capas, tiempo («publicado hasta entonces» y «observado en ese periodo»), lista equivalente, calendario natural con ilustraciones propias, salidas con qué mirar en cada parada | `terra/platform/atlas.py`, `illustrations.py`, `docs/atlas.js` | `tests/atlas.test.js`, `tests/test_atlas.py`, `tests/e2e/atlas.mjs` |
| 2 · Observar | Seguimiento fotográfico desde punto fijo (fotos recodificadas sin metadatos, solo en el dispositivo, aisladas por cuenta), tres modos de comparación, comparación entre visitas y entre años, copia local con suma de comprobación y restauración que nunca sobrescribe | `terra/platform/monitoring.py`, `docs/seguimiento.js` | `tests/seguimiento.test.js`, `tests/test_monitoring.py`, `tests/e2e/observar.mjs`, `tests/e2e/observar_aislamiento_copias.mjs` |
| 3 · Análisis y Participar | Cobertura de las visitas propias por lugar y mes, «¿Dónde faltan visitas?», exportación propia con manifiesto (ámbito, periodo, protocolos y versiones, esfuerzo, cobertura, exclusiones) y confirmación previa de lo que lleva; exportación publicada reproducible byte a byte con `python -m terra.platform.export`; fichas de Participar con dónde, cuándo y lo que ya llevas, y el recorrido de revisión explicado | `docs/analisis.js`, `terra/platform/own_analysis.py`, `terra/platform/export.py`, `terra/platform/pages.py` | `tests/analisis.test.js`, `tests/test_export.py`, `tests/e2e/analisis.mjs` |
| Fuentes | Catálogo 2026-12-20.1: 35 fuentes (2 sin verificar), 23 piezas, 6 fichas estacionales; ninguna ruta documentada; custodia de fauna «por verificar» | `terra/platform/catalog.py`, `informe/fuentes/` | `tests/test_platform.py`, `tests/test_bilingue.py` |
| Viriditas | Criterio de «dos visitas el mismo día» fijado y los dos motores (Python y navegador) alineados; hora opcional en el formulario y conservada en la copia local; seis defectos del motor corregidos | `terra/viriditas/`, `docs/plataforma.js` | `tests/test_viriditas_*.py` |
| Bilingüe y texto interno | Páginas francesas sin texto español, fechas legibles, nombres en vez de identificadores, conflictos de sincronización legibles | `terra/platform/*.py`, `docs/plataforma.js` | `tests/test_bilingue.py` |

Criterio de Viriditas para el mismo día: el orden dentro de un día solo cuenta si las dos visitas llevan hora y son distintas. Si falta la hora o coincide, la visita sin «D» de ese día no cierra el extremo izquierdo del intervalo y la serie queda retenida con el motivo `orden_indeterminado`. El resultado no depende del orden de las filas.

### 0.2 Batería final (repetida el 20-dic-2026 sobre el árbol final, de una en una)

| Prueba | Orden | Resultado |
|---|---|---|
| Unitarias de Python | `python -X utf8 -m unittest` | 385 pruebas, OK |
| Node (13 archivos) | `node --test tests/<archivo>.test.js` | 36 pruebas, 0 fallos |
| Atlas en navegador | `node tests/e2e/atlas.mjs` | 72/72 |
| Observar | `node tests/e2e/observar.mjs` | 26/26 |
| Observar, accesibilidad | `node tests/e2e/observar_accesibilidad.mjs` | 27/27 |
| Aislamiento por cuenta y copias | `node tests/e2e/observar_aislamiento_copias.mjs` | 20/20 |
| Integridad de restauración y borrado | `node tests/e2e/observar_integridad.mjs` | 21/21 (13/21 antes de corregir A y B de §0.8) |
| Análisis | `node tests/e2e/analisis.mjs` | 23/23 |
| Prueba H (escritorio y teléfono emulado) | `node tests/e2e/prueba_h.mjs` | 40/40 |
| Dos pestañas | `node tests/e2e/dos_pestanas.mjs` | 21/21 |
| Fin de semana, motor SQLite | `node tests/fin_de_semana.mjs sqlite` | 49 ok, 0 fallos, 0 pendientes |
| Capturas y medidas | `node tests/e2e/capturas.mjs` | sin desbordamiento horizontal |
| Mutaciones R2 | `python tests/mutaciones_r2.py --e2e` | 39/39 mutaciones detectadas |
| Fin de semana, motor Supabase | `node tests/fin_de_semana.mjs supabase` (copia desechable) | 50 ok, 0 fallos, 0 pendientes; `motor: supabase` |
| Pruebas de base de datos (pgTAP) | `supabase test db` (copia desechable) | `Files=2, Tests=199, Result: PASS` |
| Reenvíos simultáneos | `python -m supabase.concurrency_check <contenedor>` (copia desechable) | 7/7 (5/7 antes de corregir) |
| Recuperación: copias dañadas y diarios defectuosos | `python -m supabase.recovery_check <proyecto>` (copia desechable) | 20/20 (§0.9) |

Las pruebas de navegador de esta pasada corrieron en los puertos 18765 y 18766 (`PUBLIC_PORT`, `LAB_PORT`; por omisión siguen siendo 8765 y 8766), porque Codex reservaba los habituales. El laboratorio se arranca ahora con `--lab <puerto> --no-public`, en ese orden: el analizador de argumentos los agrupa por parejas.

Incidencias de la batería, dichas tal cual:

- La prueba nueva C4 (una clave aparece entre la vista previa y «Añadir a este dispositivo») destapó un defecto real: una copia obsoleta se anunciaba como «sin espacio». Corregido en `docs/seguimiento.js` (`run` lee el error de la petición).
- Una pasada del fin de semana dio 46 de 47: fallaba «`docs/` sin cambios» porque edité `docs/seguimiento.js` mientras corría. Repetida con el árbol quieto, pasa.
- El archivo de registro de Gemini afirmaba 17/17 en la prueba de copias cuando el resultado en disco era 2/3. La cifra de esta tabla es la medida por mí.
- Una pasada de mutaciones dio 38 de 39: la mutación R2-I2 no hizo fallar la comprobación esperada sino que agotó un tiempo de espera al iniciar sesión («timeout waiting for ensayo-ana signed in»). Repetida entera sobre el árbol final: 39 de 39. Es la misma clase de fragilidad que I7; no la doy por resuelta, solo por no reproducida.

Procedencia: todas las cifras de esta tabla son **medidas** en esta máquina por la orden indicada. El teléfono es **emulado** (métricas de dispositivo de Microsoft Edge); no se ha probado en un teléfono real ni con un lector de pantalla.

### 0.3 Lo que sigue sin acreditar

- **Supabase se ha ejecutado en local (§0.6), no en un servicio gestionado.** Los cuatro pendientes del fin de semana y la carrera de reenvíos están cerrados en la pila local. Lo que la pila local no acredita está en §0.6, «Diferencias con un servicio gestionado».
- **La carga de evidencias por el usuario está cerrada en Supabase**, a propósito: Storage no lee los bytes y falta decidir qué componente los inspecciona en el servidor (§0.6). Hasta entonces el botón de subir evidencia del laboratorio recibe un rechazo con ese motor.
- La página `/muestra/` del laboratorio y su panel de pasarela siguen solo en español y con identificadores a la vista. No son parte de la compilación pública.
- En Mi mundo quedan dos textos en crudo que fija la prueba H: los resultados de cada visita y la fecha de vigencia.
- La orden `python -m terra.platform.export` reproduce byte a byte las tablas de la cobertura publicada; el manifiesto coincide tras volver a serializarlo. La exportación «Mis visitas» depende del dispositivo y no es reproducible desde fuera.
- En las exportaciones propias, las visitas de Viriditas cerradas antes del 20-dic-2026 pueden figurar como «detectado» en estados A, B o C: no se recodifican y el manifiesto lo dice. Desde esa fecha «detectado» es hoja desplegada (estado D).
- Las pruebas A, B, C y F del encargo no tienen recorrido propio en navegador; la matriz las marca «sin prueba» o «en parte».
- No existen: Folia, acortar o sustituir un itinerario, paseos documentados, esfuerzo colectivo del territorio, rotación de zonas y panel fijo de Quaestiones.
- Sin corregir en `docs/seguimiento.js`: la importación no se coteja con la cuota ni tiene límite conjunto de tamaño, y las fotos no se trasladan al pasar de invitado a cuenta. Guardar una foto nueva con el almacenamiento agotado sigue sin prueba (Codex midió que el límite anunciado no produjo rechazo).
- Dos páginas de documentación del proveedor Supabase contenían texto dirigido a agentes de IA pidiendo enviar comentarios al proveedor. No se ha atendido.
- El resto, con su motivo, en `documentacion/LIMITACIONES.md`.

### 0.4 Entregables

| Entregable (§7 del encargo) | Archivo |
|---|---|
| Arquitectura | `documentacion/ARQUITECTURA.md` |
| Instalación y despliegue (no ejecutado) | `documentacion/MANUAL-INSTALACION-Y-DESPLIEGUE.md` |
| Operación y recuperación | `documentacion/MANUAL-OPERACION-Y-RECUPERACION.md` |
| Memoria científica | `documentacion/MEMORIA-CIENTIFICA.md` |
| Presupuesto (tope 10 € al mes, sin facturación) | `documentacion/PRESUPUESTO.md` |
| Matriz de requisitos | `documentacion/MATRIZ-REQUISITOS.md` |
| Limitaciones | `documentacion/LIMITACIONES.md` |
| Capturas frente a los ocho estados de la maqueta | `informe/comparativa.html`, `informe/capturas/` |
| Encargo de revisión para Codex | `ENCARGO-REVISION-CODEX.md` |
| Revisiones por lectura | `informe/SUPABASE-REVISION-POR-LECTURA.md`, `informe/REVISION-VIRIDITAS.md`, `informe/AUDITORIA-BILINGUE.md` |
| Procedencia de fuentes | `informe/fuentes/DOSSIER-ES.md`, `DOSSIER-FR.md`, `PROPUESTA-CATALOGO.md` |

### 0.5 Solicitud única: decisiones que solo puede tomar Pablo

1. **Docker.** Hecho el 20-dic-2026: Pablo actualizó Docker Desktop y el motor responde (29.10.2).
2. **Carandía, 562 km².** Resuelto según el dictamen de Codex: la estación 1216 del anuario de aforos declara 562 km² de cuenca de estación. La cifra se mantiene. Esa fuente no la he abierto yo.
3. **Geodatos oficiales.** Permiso para descargar la geometría oficial de Natura 2000 y de la cuenca del Pas. Hoy el Pas no tiene geometría acreditada y la capa de hábitat no se dibuja.
4. **Canal de fauna.** Confirmar el teléfono y el protocolo oficial de Cantabria y la consigna de Île-de-France antes de quitar «por verificar».
5. **Cuentas, dominio y publicación.** Proyecto remoto de Supabase, dominio y publicación en GitHub Pages: nada de eso se ha tocado ni está autorizado.
6. **Commit.** No se ha confirmado nada. Decir si se confirma en la rama `feat/terra-aperta-platform`.
7. **Revisión externa.** Pasar `ENCARGO-REVISION-CODEX.md` a Codex antes de dar nada por bueno.

### 0.6 Supabase en local (20-dic-2026)

Ejecutado en una copia desechable (`naturaleza/terra-aperta-ensayo-supabase-2026-12-20`), proyecto aislado `terra-aperta-ensayo-claude`, datos sintéticos, pila retirada al terminar (0 contenedores, 0 volúmenes). Motor Docker 29.10.2, CLI de Supabase 3.7.0 por `npx`, PostgreSQL 15.20, PostGIS 3.3.2. Todo lo de esta sección es **medido**. Las salidas literales, sin claves, están en `informe/supabase-ejecucion/20261220-cierre-claude/`; el archivo `07-huellas-sha256.txt` lista las huellas de las migraciones, las pruebas y las herramientas probadas, y coinciden con las de la candidata (11 de 11).

| Comprobación (versión final) | Resultado |
|---|---|
| Migraciones desde cero (`supabase db reset`) | las cinco aplicadas y la semilla cargada |
| Permisos por fila | activados en 13 de 13 tablas de `public` |
| Políticas del almacén | dos: leer y borrar lo propio. Ninguna de inserción |
| pgTAP | 199 de 199 |
| Reenvíos simultáneos de `gw_submit` | 7 de 7 |
| Fin de semana con ese motor | 50 ok, 0 fallos, 0 pendientes |

**Los cinco pendientes, uno a uno.** En cada uno se reprodujo primero el fallo o la ausencia.

1. **El mismo enlace firmado, antes y después de caducar.** Enlace pedido con 3 s de vida: `HTTP 200 → 400`; un enlace nuevo vuelve a abrir. Sondeo previo: 200 a los 0 y 1,5 s, 400 a los 4 s.
2. **Metadatos de cámara y carga directa.** Reproducido: un usuario autenticado subía a su carpeta un JPEG con segmento Exif y recibía `HTTP 200`. Storage comprueba tamaño y tipo declarado, nunca los bytes, y una política de fila tampoco puede leer un archivo. Inspeccionar en el servidor exige un componente nuevo que tenga la clave de servicio fuera del entorno del operador: es una **decisión de arquitectura que no he tomado**. Mientras, la carga directa queda **cerrada**: se retira la política de inserción (`supabase/migrations/20261219000004_storage.sql`). Medido después: con Exif `HTTP 400 (403)`, imagen limpia `HTTP 400`, objetos `2 → 2`, ningún enlace. La premisa también queda medida: ese mismo JPEG entra con la clave del operador (`HTTP 200`), así que la clave de servicio sigue siendo la única puerta y no inspecciona nada.
3. **Copia y restauración por separado de base y archivos.** Herramienta nueva `supabase/backup_restore.py` (solo pila local): filas a `bd.sql`, archivos del bucket aparte, diario de retiradas en un tercer archivo. Diario nuevo de **borrados de evidencias**: un disparador sobre `storage.objects` anota nombre y carpeta del dueño (tipo `evidence` en `withdrawals`). Tras restaurar, `sync_after_restore` devuelve las evidencias borradas después de la copia que la copia ha traído de vuelta, y la herramienta las retira por la API de Storage y comprueba que no queda fila ni archivo. La herramienta se endureció después por dos fallos que señaló Codex (§0.9). Medido en el fin de semana: `replayed 4, sessions_ended 14, evidence_removed 1, evidence_rows_left 0, evidence_files_left 0`; sesión abierta `401` y sesión cerrada tras la copia `401`; generación nueva; el plan posterior a la copia vuelve solo (`recuperados=1`); registros `7 → 7`. **Control negativo**: restaurar con el diario vacío resucita la evidencia (`GET 200`); con el diario, sigue borrada (`GET 400`).
4. **Parada y arranque reales.** `supabase stop` (volúmenes conservados) y `supabase start` desde la prueba, dos veces. Recuentos antes de parar y tras arrancar idénticos (`sync_records 7, sync_ops 12, gateway_submissions 3, evidence_objects 1`); lo escrito durante la parada se entrega una vez (`8, 13`) y repetir no cambia nada; la evidencia sigue descargándose.
5. **Reenvíos simultáneos.** Dos transacciones reales (`supabase/concurrency_check.py`). Antes: 5 de 7, el segundo reenvío fallaba por clave duplicada. Corregido con `pg_advisory_xact_lock` por identificador de envío en `gw_submit`. Después: mismo contenido, mismo recibo y `duplicate: true`; contenido distinto, `409`; una sola fila en ambos casos.

Cambios en la candidata dentro del alcance Supabase: migraciones `…0002` (tipo `evidence` en el diario), `…0003` (bloqueo en `gw_submit`), `…0004` (sin política de inserción, disparador del diario) y `…0005` (`gw_op_counts` con más recuentos y la generación; `sync_after_restore` devuelve `evidence_to_remove`); `supabase/backup_restore.py` y `supabase/concurrency_check.py`; cuatro casos nuevos en `supabase/tests/atlas_and_rls.test.sql`; `tests/test_supabase_artifacts.py`; y `tests/fin_de_semana.mjs`, donde el motor Supabase ya no tiene ningún paso pendiente. Ajustes anteriores que siguen: `[local_smtp]`, puertos 55320 a 55324 y la consulta de secuencias protegida con `case`.

**Diferencias con un servicio gestionado** (nada de lo anterior las cubre):

- En un proyecto gestionado `auth.sessions` y `storage.objects` pertenecen a otros roles. Crear el disparador del diario sobre `storage.objects` y borrar sesiones funcionó aquí como `postgres`; allí está **sin probar**.
- La copia y la restauración usan `docker exec`, `pg_dump` como superusuario y el directorio de archivos del contenedor. En un proyecto gestionado se hacen con las herramientas del proveedor; el procedimiento de después (reproducir el diario y retirar evidencias por la API) es el mismo, pero no está ensayado allí.
- La CLI publica los puertos en todas las interfaces (0.0.0.0), no solo en 127.0.0.1.
- La caducidad se midió con 3 s; no se ha medido el límite inferior ni el desfase de reloj de un servicio real.
- Entre la restauración y la retirada de evidencias hay un intervalo en que la evidencia existe; todas las sesiones están cerradas en ese intervalo, pero el procedimiento debe hacerse con el servicio cerrado al público.
- La herramienta de copia no incluye el esquema `atlas` (se reconstruye con migraciones y semilla).
- La pila no se ha levantado desde la carpeta de la candidata, sino desde la copia, con archivos de igual huella.

### 0.7 Dictamen independiente de Codex (20-dic-2026) y respuesta

Veredicto de Codex: admitir para revisión humana con datos ficticios; bloquear publicación y uso de campo con originales únicos. Lo comparto.

| Hallazgo | Estado | Qué se hizo |
|---|---|---|
| C1 · nota anunciada que se pierde al reabrir | **corregido** | `commitDurable` en `docs/plataforma.js`: el éxito se anuncia solo cuando la escritura está en disco y las otras pestañas se enteran después. Si falla, el cambio se retira de memoria y el aviso dice qué quedó guardado y qué no (`copy_partial`). Lo aparecido durante la vista previa se vuelve a clasificar. |
| C2 · dos historias de Viriditas dadas por idénticas | **corregido** | la hora entra en la comparación; una hora ausente no es medianoche. Regresión en `tests/seguimiento.test.js`. |
| I1 · borrado de serie en dos transacciones | **corregido** | borrar serie y fotos, y comprobar serie y añadir foto, van en una sola transacción sobre los dos almacenes. |
| I2 · metadatos que sobreviven al importar | **corregido en parte** | lista blanca de segmentos JPEG en todo el archivo: comentarios, segmentos de aplicación y bytes tras el final se rechazan. Se admite el perfil de color que Edge añade a un lienzo (medido). Sin hacer: límites conjuntos de tamaño y recodificación. |
| M1 · columnas variables en la cobertura | **corregido** | mismo escape en Python y en el navegador; regresión con igualdad de bytes. |
| Prados de Luena | **corregido** | «37 %». |
| I3 · «detectado» en estados A, B y C | **corregido** | `stageOutcome` en `docs/plataforma.js`: solo D es «detectado»; A, B y C son «buscado, no detectado» y la parada conserva el estado. Las visitas anteriores no se recodifican; el manifiesto lo dice. |
| I4 · tres relojes en la consulta histórica | **corregido en parte** | el día de emisión se calcula en la hora de los pilotos (`emitDay`, Europe/Madrid); la pantalla dice que las visitas propias cuentan por la fecha de la salida. No se guarda el instante de anotación: no es una reconstrucción de «lo que se sabía entonces». |
| I5 · carrera en `gw_submit`, diario de borrados | **corregido** en la pila local | §0.6, puntos 3 y 5. |
| I6 · versión del lector en Estado del servicio | **corregido** | `terra/worker.py` escribe el nombre sellado en las dos páginas de estado tras sellar; regresión en `tests/test_worker.py`. |
| I7 · dos pestañas sensible a la recarga | **corregido en parte** | la traza de la entrega retenida vive fuera de la página (`sessionStorage`), se espera a que la pestaña esté lista y se juzgan aparte la traza y lo escrito en disco (21 comprobaciones). Una pasada de mutaciones dio 38 de 39 por un tiempo de espera en otra mutación (§0.2). |
| M2 · pie español en la ficha francesa del Pas | **corregido** | la procedencia de la serie se traduce en `terra/territory_web.py`; regresión en `tests/test_bilingue.py`. |

Regresiones nuevas: `tests/seguimiento.test.js` (C2 e I2), `tests/test_export.py` (M1) y `tests/e2e/observar_integridad.mjs` (C1, I1 e I2 en Edge: 9 de 9 entonces, repetida por mí; hoy 21 de 21 con los casos de §0.8). Según el subagente que la escribió, al retirar la corrección de C1 da 8 de 9 (éxito falso sin alerta) y al retirar la de I1 da 8 de 9 (una foto huérfana); esas dos mutaciones no las he repetido yo.

Tras estas correcciones se repitió la batería de §0.2 entera. La primera pasada destapó que mi lista blanca rechazaba las fotos reales de Edge (Observar 14 de 16, copias 9 de 12): Edge añade un perfil de color. Admitido ese segmento, ambas pasan.

### 0.8 Dos fallos más confirmados por Codex en Edge (20-dic-2026)

Reproducciones de Codex leídas en `../revision-codex-correcciones-20/` (sin modificar). Integradas como R5 y R6 en `tests/e2e/observar_integridad.mjs`, en español y en francés, con las aserciones hechas **tras recargar**. Antes de corregir: 13 de 21 (fallan los ocho casos nuevos de fallo; los cuatro controles pasan). Después: 21 de 21.

| Fallo | Antes (medido) | Corrección | Después (medido) |
|---|---|---|---|
| **B · crítico.** `commitDurable` daba por duradera una escritura solo en memoria | con la base `terra-aperta` bloqueada y `localStorage` rechazando: «Copia añadida: 1 series de fotos, 1 fotos, 1 notas y 1 series de Viriditas nuevas.» (`role=status`); tras recargar, la nota no existe | `docs/plataforma.js`: sin IndexedDB ni `localStorage`, `commitDurable` rechaza siempre. El cambio se retira de memoria y el aviso dice lo guardado | «Copia añadida solo en parte: 1 series de fotos y 1 fotos guardadas. Las notas y las series de Viriditas de la copia NO se han guardado…» (`role=alert`); copia solo de notas: «…0 series de fotos y 0 fotos guardadas…»; al volver el almacenamiento, la misma copia ofrece `serie =1, foto =1, nota +1, Viriditas +1` y tras recargar todo está una vez |
| **A · integridad.** Foto huérfana al reutilizar una serie borrada entre la vista previa y la aplicación | vista previa `series +0 =1, fotos +1`; otra conexión borra la serie; «Copia añadida: 0 series de fotos, 1 fotos…»; tras recargar `series=0, fotos=1` | `docs/seguimiento.js`, `putAtomic`: las series que la vista previa dio por presentes se leen otra vez dentro de la misma transacción que escribe; si falta una o ya no es el mismo registro, se aborta sin añadir nada y se muestra `copy_stale` | «Este almacén ha cambiado mientras mirabas la vista previa: no se ha añadido nada…» (`role=alert`); tras recargar `series=0, fotos=0`. Serie sustituida por otra con el mismo identificador: mismo aviso, `fotos=0` y la serie nueva intacta |

Lo que no cubre: B se ha probado con el bloqueo simulado que usó Codex (apertura de la base y sonda de `localStorage`), no con un navegador en modo privado real ni con el disco lleno de verdad. A compara el registro entero de la serie; un cambio en las fotos ya existentes de esa serie no invalida la copia.


### 0.9 Dos fallos de recuperación que bloqueaban el cierre (Codex, 20-dic-2026)

Codex los halló simulando las llamadas externas de `supabase/backup_restore.py` (`../revision-codex-cierre-20/simular.py`, leído sin modificar). Los reproduje en la pila local real con la herramienta antigua antes de tocar nada. Salidas literales en `informe/supabase-ejecucion/20261220-recuperacion-claude/` (huellas de lo probado iguales a las de la candidata en 11 de 13: `backup_restore.py` y su prueba cambiaron después, solo en la orden `verify`, que el ensayo real no usa).

| Fallo | Antes (medido en la pila real) | Después (medido) |
|---|---|---|
| **1 · Copia incompleta.** Restaurar una copia sin su carpeta de evidencias confirmaba la base y borraba los archivos en uso | `exit 0`, `evidence_failed: []`, y el destino **cambiado**: el directorio de archivos del contenedor quedó vacío | `exit 2`, `"state": "refused", "touched": false`, «the folder archivos/evidencia is missing and the inventory lists 3 file(s)»; destino idéntico |
| **2 · Diario defectuoso.** Entradas que la base omite daban éxito | `"skipped": 2` y `exit 0` | `exit 2`, «the journal has entries that cannot be replayed (nothing was touched): entry 1: «at» is not a time»; destino idéntico |

Qué cambia en la herramienta:

- **Inventario verificable.** La copia lleva `inventario.json`, escrito el último: huella de `bd.sql`, filas contadas por tabla, lista de objetos y huella de cada archivo. Una copia sin inventario no es una copia. Una copia vacía legítima tiene inventario con cero archivos: así se distingue de una que ha perdido la carpeta. Si al copiar hay un objeto con fila y sin archivo, la copia falla y no se escribe inventario.
- **Validar antes de tocar.** `restore` lee primero la copia contra su inventario y cada entrada del diario con las mismas reglas que la base (tipo conocido, identificador, usuario con forma de UUID y obligatorio en retiradas de registro y de consentimiento, hora legible). Cualquier problema: código 2 sin una sola llamada que altere el destino. Orden nueva `verify <dir> [<diario>]` para comprobarlo en frío.
- **Conjunto anterior preservado.** Los archivos de la copia se dejan al lado de los que están en uso y se comprueban allí por huella. Después se intercambian las carpetas por renombrado y, en **una** transacción, vuelven las filas, se comparan los recuentos con el inventario, se reproduce el diario y se lanza error si algo se omitió, si una retirada no quedó en vigor o si queda una sesión. Si la transacción falla, se deshace el intercambio.
- **Sin éxito parcial.** Tras confirmar, se retiran por la API las evidencias borradas después de la copia y se comparan filas, archivos y contenido con el inventario. Si queda algo: código 1, `"state": "DO NOT REOPEN"`, los archivos anteriores se conservan aparte y repetir `restore` termina el trabajo. Solo responde `restored` (código 0) cuando todo cuadra.

Ensayo real `supabase/recovery_check.py`, 20 de 20. El destino se mide antes y después de cada intento (filas de cada tabla, sesiones, generación, filas de evidencia y huella de cada archivo, y carpetas presentes):

- rechazadas con el destino idéntico: copia sin carpeta, con un archivo de menos, con un archivo cambiado, con un archivo que no está en el inventario, con las filas cambiadas, sin inventario; diario con hora ilegible, tipo desconocido, sin identificador, usuario que no es UUID, retirada de registro sin usuario, entrada que no es objeto, y diario que no es JSON;
- fallo intermedio (las filas fallan al cargar cuando las carpetas ya están intercambiadas): rechazado y destino idéntico;
- copia y diario buenos: `restored`; las dos evidencias conservadas, byte a byte iguales; la borrada después de la copia no vuelve; el archivo añadido después de la copia desaparece; 0 sesiones; ninguna carpeta auxiliar;
- repetir la misma restauración no cambia nada; una copia vacía con inventario se restaura.

Regresiones sin Docker: `tests/test_supabase_backup_restore.py`, 11 pruebas con las llamadas externas sustituidas. Comprueban que ante copia o diario malos no se hace **ninguna** llamada, que el fallo intermedio deshace el intercambio y que una evidencia no retirada da «DO NOT REOPEN» con código 1. La simulación de Codex contra la herramienta nueva da `exit= 2 calls= []` en sus dos casos.

Lo que no cubre:

- La rama «DO NOT REOPEN» está probada con la API sustituida, no provocando un fallo real de Storage.
- Las comprobaciones dentro de la transacción (omitidas, sin conciliar, recuentos, sesiones) están comprobadas por texto y por el fallo intermedio real; no he conseguido una entrada que pase la validación previa y la base omita, que es precisamente lo que la validación impide.
- La herramienta no cierra ni reabre el servicio: lo hace el operador. Copiar con el servicio abierto puede dar filas y archivos de instantes distintos; el inventario detecta un objeto sin archivo, no un archivo de más reciente escritura.
- Un diario antiguo (retiradas nunca exportadas antes del incidente) sigue siendo la limitación conocida: es otro caso y la herramienta no puede detectarlo.
- Todo es pila local. En un servicio gestionado no hay `docker exec` ni acceso al directorio de archivos.
- Durante el sondeo imprimí en mi salida de herramienta las variables de entorno del contenedor de archivos, que incluyen las claves S3 de la pila local. Son las de desarrollo de esa pila desechable, ya destruida; no están en ningún archivo.

---

**Estado tras la segunda revisión independiente (Codex, 19-dic-2026):** dictamen favorable para revisión humana con datos ficticios; el despliegue sigue bloqueado. Los cinco defectos críticos y los quince importantes de esa segunda revisión están corregidos en el motor de laboratorio y en el cliente, cada uno con una regresión que falla al retirar la corrección (§2 quater, 39/39 mutaciones detectadas). Lo que toca a Supabase (SQL, permisos, Storage) está escrito y **comprobado solo por lectura**: no se ha ejecutado contra Postgres. Falta la tercera revisión independiente.

**Estado tras la primera revisión independiente (Codex, 19-dic-2026):** los seis defectos críticos y los trece importantes que reprodujo están corregidos, cada uno con su prueba de regresión (§2 ter). Esto no equivale a una aprobación: falta una nueva revisión independiente y sigue sin ensayarse el motor Supabase en vivo. Varias afirmaciones de la primera versión de este informe quedan rebajadas a «comprobado en parte»; la matriz lo dice fila a fila.

---

## 1. Qué hay y cómo verlo

### Arranque (PowerShell, desde la raíz de la candidata)

```powershell
python -m terra.platform
```
Regenera las páginas de lugares y de la plataforma y sella el *service worker*. No descarga ediciones.

```powershell
python -m lab build
```
```powershell
python -m lab reset
```
```powershell
python -m lab serve
```
Público (solo lectura) en http://127.0.0.1:8765/ · Laboratorio (banda permanente, datos sintéticos) en http://127.0.0.1:8766/. Identidades de ensayo en `lab/data/cuentas-ensayo.json`, que está en `.gitignore`.

### Rutas de entrada

| Destino | Público | Laboratorio |
|---|---|---|
| Hoy | `/lugares/es-pas/`, `/fr/lieux/fr-saint-germain/` | ídem, con la banda |
| Explorar | `/explorar/`, `/fr/explorer/` | ídem |
| Observar | `/observar/`, `/fr/observer/` | más la evidencia de prueba |
| Participar | `/participar/` (aviso: pasarela cerrada) | pasarela con roles |
| Mi mundo | `/lugares/`, `/fr/lieux/` | más sincronización y aportar copia |
| Análisis | `/analisis/` | `/muestra/#analisis` («¿Dónde faltan visitas?») |
| Muestra de primavera | — | `/muestra/` (recorrido completo del Atlas, ficticio) |

### Teléfono

En la prueba H y en las capturas el teléfono **fue emulado**: Edge sin ventana, 390×844, agente Android y táctil. Para probarlo en un teléfono real, por USB y sin abrir puertos:
1. Activa la depuración USB en el Android.
2. Abre `edge://inspect` en el ordenador y, en *Port forwarding*, reenvía `8766 → 127.0.0.1:8766`.
3. Abre http://127.0.0.1:8766/lugares/ en el Chrome del teléfono.

### Tres recorridos cortos

1. **Pas, escritorio.** Explorar: fecha 10-abr, Valle del Pas, 90 min. «Del río al hayedo» sale descartada con su motivo y queda el punto fijo. Guarda con «Aves a tiempo fijo». En Mi mundo, entra con `ensayo-ana`, marca «Salidas» y «Esfuerzo», y sincroniza.
2. **Pas, teléfono.** Mi mundo: la misma salida. Pulsa «Descargar» y verás la vigencia. Sin red, Observar → cerrar la visita con dos paradas hechas y una omitida. Al volver la red, se sincroniza sola.
3. **Saint-Germain, en francés.** `/fr/lieux/fr-saint-germain/`: la pregunta es si se pueden seguir las mismas hayas desde un camino abierto. No se ofrece ninguna ruta sin acceso verificado y Viriditas no abre trabajo real ahí.

---

## 2. Matriz de evidencias (separada por pantalla, motor y prueba)

Leyenda: ✔ comprobado · ◑ comprobado en parte · ◐ simulado · ⏳ pendiente.

| Prueba | Pantalla | Motor | Evidencia | Resultado | Límite |
|---|---|---|---|---|---|
| H (§6 bis) | escritorio + teléfono emulado | SQLite | `tests/e2e/prueba_h.mjs` → `resultado-prueba-h.json` | ✔ 40/40 | teléfono emulado; H9 retiene una respuesta válida ya recibida y la entrega tras cambiar de usuario |
| Viernes | — (clientes en memoria) | SQLite | `tests/fin_de_semana.mjs sqlite` → `resultado-fin-de-semana-sqlite.json` | ✔ 3/3 | integridad comprobada por sha256 del catálogo servido |
| Viernes | navegador | SQLite | H1–H2 | ✔ | — |
| Sábado | — | SQLite | parada real del servidor, reinicio y confirmación perdida | ✔ 3/3 | — |
| Sábado | navegador | SQLite | H3–H4 (servidor parado de verdad, perfil reiniciado; H4 comprueba ids, revisiones y operaciones aplicadas) | ✔ | — |
| Domingo | — / navegador | SQLite | fin de semana 4/4 + H5 (segunda visita comparable: «Minutos 10 → 0») | ◑ | la comparativa es de esfuerzo; cifra del 19-dic-2026; desde el 20-dic-2026 Observar guarda y compara fotos en el dispositivo (§0.1) |
| Ciencia | — | SQLite | sin revisar no cuenta; cada respuesta de revisión comprobada; agregado solo de aceptadas con consentimiento vigente y autorización de publicar; indicadores operativos aparte; retirada y recálculo | ✔ 9/9 | política de supresión de ensayo (n < 3), no científica |
| Aislamiento | — / navegador | SQLite | lectura, cambio, enumeración y descarga denegados; enlace falso y enlace válido que caduca (3 s en la prueba); conflicto; recuperación; cursor caducado con la cola intacta; revocación; H9: modo anónimo tras cerrar sesión, respuesta tardía descartada, exportación sin sesión vacía | ◑ 12/12 en SQLite | en el laboratorio la revocación es por cuenta; la revocación por sesión solo está escrita (pgTAP, Supabase) y sin ejecutar |
| Francia | — | SQLite | rutas no autorizadas, fecha del 28-mar intacta, acceso anónimo | ✔ 3/3 | — |
| Francia | navegador | — | capturas `francia-390/1220` | ✔ | el cambio de idioma se ve en la captura, sin prueba automática |
| Operación | — | SQLite | cuota (rechazo por tamaño), EXIF, restauración completa (identidad, generación de la base, archivos, consentimientos, registros, permisos del dispositivo), reenvío antiguo sin efecto, recuperación automática de `plan-tras-copia` sin edición manual, Atlas servido en estático con la sincronización parada, árbol `docs/` sin cambios | ✔ 13/13 | copia y restauración de Supabase sin ensayar |
| Todas | — | **Supabase** | `tests/fin_de_semana.mjs supabase` → `resultado-fin-de-semana-supabase.json` | ejecutado en pila local el 20-dic-2026: 50 ok, 0 fallos, 0 pendientes (§0.6) | el resultado está en `informe/supabase-ejecucion/20261220-cierre-claude/`; el archivo de `tests/` de la candidata sigue siendo el del 19-dic (`pendiente`), porque la pila se levantó desde la copia |
| PostGIS y RLS (seguridad por fila) | — | Supabase | `supabase/tests/atlas_and_rls.test.sql` (pgTAP, 86 comprobaciones) y `supabase/tests/contract_cases.test.sql` (85 casos del contrato común, generado) | ⏳ | comprobado por lectura; listo para `supabase test db` |
| Cliente Supabase | — | simulado | `tests/supabase_transport.test.js` | ◐ ✔ | Auth y PostgREST falsos: prueba el lado del cliente, no Supabase |
| Artefactos Supabase | — | estático | `tests/test_supabase_artifacts.py` | ✔ 18/18 | coherencia con el contrato, permisos revocados a los tres roles, políticas por sesión viva, parámetros `p_*`; no prueba que Postgres los acepte. La búsqueda de secretos lee todo texto del repositorio salvo `lab/data` y binarios, y no puede probar la ausencia de un secreto codificado de otro modo |
| Regresiones del cliente | — | Node | `tests/sync_regresiones.test.js` y `tests/r2_cliente.test.js` | ✔ | una por defecto reproducido (§2 ter y §2 quater) |
| Dos pestañas reales | escritorio, un perfil | SQLite | `tests/e2e/dos_pestanas.mjs` → `resultado-dos-pestanas.json` | ✔ 20/20 | Edge sin interfaz; incluye Cuaderno ficticio, migración de IndexedDB y fallo de escritura inducido |
| Mutaciones R2 | — | copia desechable | `tests/mutaciones_r2.py --e2e` → `resultado-mutaciones-r2.json` | ✔ 39/39 | las de SQL retiran texto de la migración y miden la prueba estática, no Postgres |
| Composición del Atlas | 390 / 1220 | — | `tests/e2e/capturas.mjs` → `informe/comparativa.html` | ✔ | ver §3 |

(Cifras del 19-dic-2026; las vigentes están en §0.2.) Unitarias: `python -m unittest`, 173 OK. Node: app_notice, aqui, inicio, laboratorio_supabase, places_state, platform, r2_cliente, supabase_transport, sw y sync_regresiones, todas ok. Fin de semana SQLite: 47 ok, 0 fallos, 0 pendientes. Prueba H: 40/40. Dos pestañas: 20/20. Capturas: 41 medidas, sin desbordamiento (un desbordamiento hace fallar la ejecución).

**SQLite no acredita PostGIS, permisos de Postgres ni Storage.** Esas tres cosas están escritas y listas para ejecutar, pero no se han ensayado.

## 2 bis. Bloques del encargo integral

| Bloque | Implementación | Prueba |
|---|---|---|
| Inicio en el lugar | `docs/lugares.js`: abre el lugar principal sin pasar por el directorio | `tests/inicio.test.js` (falla en 58c267e, pasa ahora) |
| Cinco destinos y catálogo | `terra/platform/catalog.py`, versión 2026-12-19.1, con procedencia; rutas sin acceso verificado nunca ofrecidas | `tests/test_platform.py` |
| Salidas estacionales y protocolos | `planRoutes`, `protocols.py` (un protocolo nuevo es un dato) | `tests/platform.test.js` |
| Atlas interactivo | Mapa SVG desde las geometrías verificadas, capas, tabla equivalente y calendario | `test_platform` y capturas |
| Vínculo con el Cuaderno | Solo enlace y referencia; nunca lee ni escribe el Cuaderno real | — |
| Participación y revisión | Pasarela del laboratorio | `test_lab` y Ciencia |
| Análisis profesional | Sumas cuadradas (Cantábrico 108; HG103 22/15/7/2/2), sha256 por revisión, exportación con manifiesto | `test_platform` |
| Viriditas | `terra/viriditas` (intervalos, NDVI por rodal, grados-día sin valores por defecto) y el mismo intervalo en JS; Saint-Germain cerrado | casos ficticios compartidos |
| §6 bis | Sincronización privada y aportar como permisos distintos; paquete manual | prueba H 40/40 |

## 2 ter. Revisión independiente y correcciones

Codex revisó la candidata en solo lectura y reprodujo los defectos siguientes. Cada uno tiene ahora una prueba que fallaba antes de la corrección.

| Id | Defecto reproducido | Corrección | Regresión |
|---|---|---|---|
| C1 | Tras cerrar sesión, lo privado seguía visible y exportable | Un almacén por identidad (`terra-aperta.field.v1` anónimo, `…@<cuenta>` por cuenta), también para los favoritos; al entrar ya no se adopta nada (R2-C3: el traslado es voluntario y reversible); sin sesión solo se ve y exporta lo nunca ligado a una cuenta | `sync_regresiones` (C1); H9 modo anónimo; H10 exportación sin sesión con 0 elementos |
| C2 | Una respuesta tardía podía mezclar dos cuentas | Generación de sesión: lo que llega de una sesión anterior se descarta | `sync_regresiones` (C2); H9 respuesta tardía con retraso de 2,5 s |
| C3 | La portada diaria fallaba (`KeyError 'last'`) con cero señales | Lectura del último día separada del periodo; si no hay cifra, pregunta de paisaje | `test_platform.TodayLead` (página entera en ES y FR con cero señales) |
| C4 | `pull` guardaba un estado viejo y `push` perdía los rechazos | Estado releído tras cada espera; rechazos guardados con su motivo y visibles | `sync_regresiones` (C4) |
| C5 | Políticas por token y no por sesión viva; `sync_compact` al alcance del cliente | `session_owner()` en todas las políticas, incluido Storage; permisos revocados a `anon`, `authenticated` y `service_role` y devueltos uno a uno; compactar solo con `service_role` | `test_supabase_artifacts`; pgTAP tras revocación real (cambios, envío, tabla y Storage) — sin ejecutar |
| C6 | Los resultados contaban envíos sin validar y daban totales | Solo aceptadas, con consentimiento vigente y autorización de publicar; sin totales; indicadores operativos aparte | `test_lab.Gateway`; Ciencia en el fin de semana |
| I1 | Reencolar lo mismo cambiaba el `op_id` | Mismo contenido, mismo `op_id` | `sync_regresiones` (I1) |
| I2 | Un `op_id` reutilizado con otro contenido pasaba por reintento | Huella del contenido en el laboratorio y en SQL; se rechaza | `test_lab.ReviewRegressions`; pgTAP |
| I3 | Instantánea limitada a 500 sin continuación | Páginas con `more` y continuación en modo instantánea | `test_lab` (501 registros); `sync_regresiones` (I3) |
| I4 | Un paquete viejo resucitaba un borrado desconocido | Lápida persistente | `sync_regresiones` (I4) |
| I5 | Credencial refrescada perdida si la llamada fallaba | Se guarda en `finally` | `sync_regresiones` (I5) |
| I6 | Escrituras de IndexedDB sin esperar; migración que borraba antes de confirmar | Migración escrita, confirmada y releída antes de borrar; error de escritura avisado | prueba H (IndexedDB) — sin prueba de fallo inducido |
| I7 | Contrato laxo (fechas imposibles, texto libre) | Fechas reales, vocabularios cerrados del catálogo, regex de versión y de catálogo, en Python, JS y SQL | `test_platform`, `sync_regresiones`, pgTAP |
| I8 | La compilación pública pedía `lab-config.json` | Solo si la página carga `laboratorio.js` | H11 (ninguna petición) |
| I9 | El navegador no podía usar Supabase | `LAB_ENGINE=supabase` en `lab build` con URL local y clave anónima (rechaza la de servicio) | ⏳ sin pila local |
| I10 | Parámetro `campaign` ambiguo en `gw_*` | Parámetros `p_*` y columnas calificadas | `test_supabase_artifacts` |
| I11 | Versión de protocolo y esfuerzo no casaban con la campaña | Comprobado en laboratorio y SQL | `test_lab.Gateway` |
| I12 | Favoritos y temas sincronizados no se aplicaban | `applyPulled` los aplica | H2 (llegan al teléfono) |
| I13 | «Hoy» y «este mes» sobre datos de otro periodo | La pregunta nombra el día o el mes medidos | `test_platform.TodayLead` |

Pruebas que prometían más de lo que medían, endurecidas: H4, H5, H9, las respuestas de revisión, la reconciliación del cursor (ahora por `pull`, con la cola intacta), la restauración (registro, fecha y revisión exactos) y la comprobación del Cuaderno, que pasa a pendiente porque no había nada que medir.

---

## 2 quater. Segunda revisión independiente (R2) y correcciones

Método seguido en cada defecto reproducible: reproducir, escribir la prueba que falla por esa causa, corregir, comprobar, y retirar la corrección en una copia desechable para ver que la prueba vuelve a fallar (`tests/mutaciones_r2.py`; la copia vive en un directorio temporal y se borra). Las pruebas anteriores se conservan; ninguna aserción se ha rebajado. Dos mutaciones sobrevivieron en la primera pasada y lo dicen todo sobre el método: una retiraba una defensa redundante (la fecha con salto de línea ya la rechaza el calendario) y se sustituyó por dos que sí son defectos; la otra destapó que `keep()` no tenía prueba directa, y se añadió.

Leyenda de la columna «Cómo»: **E** ejecutado · **S** simulado (servidor o navegador falsos) · **L** comprobado por lectura, sin ejecutar · **P** pendiente.

### Críticos

| Id | Corrección | Archivos | Prueba | Cómo | Resultado | Límite |
|---|---|---|---|---|---|---|
| R2-C1 | Diario de retiradas ampliado (sesiones, borrados, consentimientos, publicación, envíos, evidencias) fuera de la base y de las copias; al restaurar se reproduce, se invalidan **todas** las sesiones y la base estrena generación (`epoch`), que obliga al cliente a reconciliar. Una reactivación expresa que la propia copia contiene se respeta | `lab/store.py`, `lab/sync.py`, `lab/gateway.py` | `test_r2.RestoreKeepsWithdrawals`, `ReplayRespectsAnExpressReactivation`; fin de semana «restauración ·» (7 comprobaciones) | E | ✔ | el diario del laboratorio es un fichero local; las horas son de segundo entero (una retirada y una reactivación en el mismo segundo se resuelven a favor de la retirada) |
| R2-C1 (Supabase) | Tabla `withdrawals` de solo añadir, `sync_journal_since()` para exportarla fuera de las copias y `sync_after_restore()` que reproduce, cierra sesiones y cambia la época | `supabase/migrations/…0002`, `…0005` | `test_supabase_artifacts.test_epoch_journal_and_restore`; pgTAP | L | ⏳ | sin ejecutar; `delete from auth.sessions` depende de los permisos del propietario de la migración; lo no exportado antes del incidente no se puede reproducir |
| R2-C2 | Sello de identidad compartido por todas las pestañas (`terra-aperta.identity.v1`, síncrono): una respuesta solo se usa, y una credencial solo se guarda, si el sello sigue nombrando la sesión que preguntó. Las otras pestañas se recargan al cambiar la cuenta; una pestaña antigua que intenta escribir, entrar, salir, importar o trasladar datos se recarga en vez de hacerlo. Canal entre pestañas de la misma identidad para no pisarse | `docs/plataforma.js` | `r2_cliente` (R2-C2); `dos_pestanas` P1–P4 (seis comprobaciones); H9 | E | ✔ | navegadores sin `BroadcastChannel` no reciben el aviso inmediato entre pestañas de la misma cuenta (el sello sigue protegiendo) |
| R2-C3 | Un almacén por identidad; al entrar **no** se adopta nada. El almacén único anterior se reparte una vez sin pérdida (copia en `.pre-identity`). El traslado de lo anónimo es voluntario, resuelve colisiones (salidas y notas con el mismo id se conservan con otro id, series con el mismo código se unen, la respuesta de la cuenta a un compromiso se conserva y se informa) y se puede deshacer | `docs/plataforma.js` | `r2_cliente` (R2-C3); `dos_pestanas` P6; H1 | E | ✔ | deshacer vale hasta el siguiente traslado en ese dispositivo |
| R2-C4 | El reenvío se reconoce **antes** de leer o tocar ningún permiso. Tres actos separados: primer consentimiento, retirada (al diario) y reactivación expresa (`reactivate: true`); la autorización de publicar es otra (`set_publish`). Una petición de consentimiento mal formada no cambia nada | `lab/gateway.py`, `lab/server.py`; `supabase/migrations/…0003` | `test_r2.ConsentIsNotReactivatedByAResend`; fin de semana «reenviar un envío antiguo no reactiva nada» | E (laboratorio) · L (SQL) | ✔ / ⏳ | SQL sin ejecutar |
| R2-C5 | El permiso por categoría se comprueba al encolar y otra vez justo antes de enviar; desmarcar cancela lo que esperaba, y hay botón para cancelar pendientes | `docs/plataforma.js` | `r2_cliente` (R2-C5); `dos_pestanas` P7 | E | ✔ | — |

### Importantes

| Nº | Corrección | Archivos | Prueba | Cómo | Resultado | Límite |
|---|---|---|---|---|---|---|
| 1 | Favoritos por identidad (`terra-aperta.places.v1` anónimo, `…@<cuenta>`) | `docs/lugares.js`, `docs/plataforma.js` | `dos_pestanas` P5; H1, H2 | E | ✔ | — |
| 2 | La copia para deshacer una importación es de una identidad y de una fusión | `docs/plataforma.js` | `dos_pestanas` P12; H10 | E | ✔ | — |
| 3 | `?plan=` ajeno, inexistente o borrado: se avisa y no se crea visita independiente | `docs/plataforma.js` | `dos_pestanas` P8 (tres casos) | E | ✔ | — |
| 4 | Cambiar y volver al valor conocido cancela el cambio intermedio | `docs/plataforma.js` | `r2_cliente` (R2-I4) | E | ✔ | — |
| 5 | `push`, `pull` y `sync` en serie; cursor y revisiones solo avanzan | `docs/plataforma.js` | `r2_cliente` (R2-I5) | E | ✔ | — |
| 6 | El último favorito o tema retirado viaja como lista vacía y se aplica | `docs/plataforma.js` | `r2_cliente` (R2-I6) | E | ✔ | sin prueba de navegador propia |
| 7 | Migración a IndexedDB: discrepancias guardadas al lado (`.legacy-n`), escritura confirmada y releída, originales intactos si falla | `docs/plataforma.js` | `dos_pestanas` P11 (tres comprobaciones) | E | ✔ | fallo inducido sustituyendo `IDBObjectStore.put` |
| 8 | El plan sincronizado no lleva título: se reconstruye del catálogo. El contrato ya no tiene tipo de texto libre | `terra/platform/sync_contract.py`, `docs/plataforma.js`, `supabase/` | `test_platform.Contract`; casos comunes; fin de semana | E · L (SQL) | ✔ / ⏳ | — |
| 9 | Adaptador Supabase del navegador para pasarela y evidencias (`LabAdapters`) | `lab/static/laboratorio.js` | `tests/laboratorio_supabase.test.js` | S | ◐ ✔ | `fetch` falso: prueba el lado del cliente, no Supabase ni la interfaz |
| 10 | SQL: cada operación mal formada (ausente, nula, no entera, conversión fallida) se rechaza sola; el lote sigue | `supabase/migrations/…0002` (`sync_apply`, `sync_push`) | `test_supabase_artifacts`; pgTAP | L | ⏳ | sin ejecutar. Diferencia conocida: SQL rechaza un `base_rev` escrito `1.0` o de más de nueve cifras |
| 11 | `service_role` sin tablas: revocación explícita en todas las migraciones y solo cinco funciones de operación. **La versión anterior de este informe afirmaba esas revocaciones y no estaban en las migraciones; ahora están** | `supabase/migrations/*` | `test_supabase_artifacts.test_service_role_has_no_table_and_only_operation_functions` | L | ⏳ | no limita una conexión de propietario (psql, editor SQL); la clave de servicio sigue leyendo Storage |
| 12 | Regresión: aceptadas, consentimiento vigente y publicación rechazada no cuentan | `tests/test_r2.py` | `PublicationRefusedIsNotCounted` | E | ✔ | — |
| 13 | Recuperación automática: tras restaurar, el cliente detecta la época nueva, reconcilia y reenvía lo perdido, sin tocar lo borrado | `docs/plataforma.js` | `r2_cliente` (R2-I13); fin de semana «recuperación automática» | E | ✔ | solo recupera lo que ese dispositivo conocía y tiene permitido sincronizar |
| 14 | `_pas` valida que lectura y mínimo sean números | `terra/platform/today.py` | `test_r2.TodayNullMinimum` | E | ✔ | — |
| 15 | El almacén privado usa el id estable de Supabase; el correo es solo etiqueta | `docs/plataforma.js` | `supabase_transport.test.js` | S | ◐ ✔ | Auth falso |

### Contrato común y pruebas endurecidas

| Qué | Dónde | Cómo | Resultado |
|---|---|---|---|
| Un solo fichero de casos (85: fechas bisiestas, año cero, mapas y listas vacíos, referencias opcionales, saltos de línea, cifras de otras escrituras, versiones de catálogo imposibles, tipos erróneos, límites) con el resultado esperado de cada uno | `terra/platform/contrato-casos.json` | — | — |
| Python lo cumple | `test_r2.SharedContractCases` | E | ✔ 85/85 |
| JavaScript lo cumple | `r2_cliente` (casos comunes) | E | ✔ 85/85 |
| SQL lo cumple | `supabase/tests/contract_cases.test.sql` (generado) | L | ⏳ sin ejecutar |
| H9 retiene una respuesta válida ya recibida (lleva un cambio real) y la entrega tras cambiar de usuario | `tests/e2e/prueba_h.mjs` | E | ✔ |
| Dos pestañas reales del mismo perfil, además de los dos perfiles | `tests/e2e/dos_pestanas.mjs` | E | ✔ 20/20 |
| Storage: archivo propio accesible antes de revocar la sesión y no después | fin de semana (laboratorio); pgTAP (Supabase) | E · L | ✔ / ⏳ |
| Aviso visible de fallo de escritura (el evento ya tiene receptor) | `dos_pestanas` P9 y P11 | E | ✔ |
| Margen de Caudal Ecológico dicho en la pregunta de periodo: días por debajo del 95 % del caudal mínimo, con el 5 % por error de medida (`terra.series.TOLERANCE`), en español y francés | `test_r2.TodayNullMinimum` | E | ✔ |
| Restauración completa de identidad, permisos, registros y consentimientos | fin de semana «restauración ·» | E | ✔ 7/7 |
| Convivencia con un Cuaderno ficticio | `dos_pestanas` P10 | E | ✔ |

Causas de fondo que conviene recordar: `$` en Python acepta un salto de línea final y `\d` cifras de otras escrituras, y JavaScript no; por eso los patrones se aplican ahora a la cadena entera con `[0-9]`. Y la generación de sesión vivía en cada pestaña: dos pestañas no compartían nada con lo que detectar el cambio de cuenta.

Defectos encontrados de paso y corregidos: al resolver un conflicto con «la mía», la vista seguía mostrando la versión del servidor hasta la siguiente sincronización; en SQL, `sync_check` construía mal la lista de errores para registros de más de 4096 bytes y `gw_submit` dejaba pasar un envío sin zona (ambos por lectura).

---

## 3. Composición del Atlas y comparativa

`informe/comparativa.html` pone los ocho estados de `Atlas.html` (sin modificarlo) junto a su equivalente, a 390 y 1220 px. Medidas tomadas (`informe/capturas/medidas.json`):
- **Rejilla.** 1,6 : 1 exacta en escritorio: Hoy, Saint-Germain y la muestra.
- **Orden en el teléfono.** La pregunta va antes que cualquier lista en los ocho estados.
- **Desbordamiento.** Ninguno a 390 px ni al 200 % de zoom (610 px).
  - El primer pase encontró «Mon monde» desbordado en francés. Se corrigió: los cinco destinos van en una línea y los enlaces secundarios en una sola fila desplazable, sin quitar ninguno.
- **Foco.** Visible, con contorno sólido de 3 px.
- **Contraste (WCAG, pautas de accesibilidad web).** Tinta/fondo 11,36:1 · acento/fondo 5,97:1 · tinta/lateral 10,07:1 · blanco/botón 6,30:1. Todo pasa AA (el nivel intermedio de esas pautas).

**Regla de la pregunta pública (Hoy).** Si el lugar tiene evidencia propia en estado «medida» en la edición vigente, la pregunta y la figura salen de ella, con las cifras leídas de la edición al generar. Si no, sale una pregunta de paisaje de la guía del catálogo, con su fuente. El código está en `terra/platform/today.py`.

| Lugar | Pregunta y figura |
|---|---|
| Pas | Caudal de Carandía, sobre el perfil ribera–prado–ladera |
| Champigny | Piezómetros por clase, cuenta tomada de la edición |
| Luena | Contorno del municipio y por qué no hereda Carandía |
| Saint-Germain | Narrativa propia en francés: hayas, accesos y capacidad. Sin Champigny ni manantial ficticio |

| Estado | Diferencia con la maqueta | Por qué |
|---|---|---|
| hoy | Pregunta de caudal, no «¿Hasta dónde ha subido la primavera?» | La portada pública no puede mostrar fenología inventada; la pregunta de la maqueta vive en `/muestra/` del laboratorio |
| hoy | Botones redondeados, menú secundario | Se conserva el estilo común y el directorio; la evidencia (curva, tabla, cita) va plegada en «Evidencia» |
| ruta | Lista de rutas con motivos de descarte, sin paseo de tres paradas trazado | No hay trazado verificado: no se inventa navegación; el paseo ilustrativo está en la muestra |
| campo | Protocolos y ficha, no la hoja de un día | La visita ficticia solo existe en el laboratorio |
| resultado / analisis | Solo en el laboratorio, con datos calculados por el motor (4 de 10 series acotadas; priorizar la franja alta) | Datos ficticios: nunca en la compilación pública |
| campana | Público: aviso de pasarela cerrada | Participar en serio requiere la pasarela; solo existe en el laboratorio |
| mundo | Mis lugares más salidas, descargas y sincronización | Contenido real del dispositivo, no una selección de ejemplo |
| francia | Pregunta propia en francés | El encargo prohíbe reutilizar el manantial y relacionar con Champigny |

---

## 4. Componentes (ATLAS §2–§3)

**Cliente.**
- Mismos componentes en ordenador y teléfono.
- Salidas, borradores, visitas y colas por cuenta en IndexedDB (`terra-aperta`/`kv`), con migración única desde `localStorage` y alternativa si falta.
- Estados visibles: «guardado aquí / pendiente / sincronizado / aportado».
- Cursor caducado (410): se reconcilia desde una instantánea sin perder lo pendiente.
- Al cerrar sesión, la cola queda bajo la clave de su cuenta y es inaccesible para otra sesión.
- `plataforma.js`, el catálogo y el contrato entran en el conjunto de cada versión del *service worker*.
- Las descargas privadas van en cachés aparte por salida.

**Fotos.**
- En Observar, la foto se recodifica sin metadatos y se guarda solo en el dispositivo, aislada por cuenta; no se sincroniza nunca. Sale del dispositivo únicamente en la copia local que la persona descarga.
- En el laboratorio, la evidencia de prueba sigue este recorrido:
  1. copia sintética, recodificada en lienzo (*canvas*) para quitar metadatos;
  2. vista previa y autorización;
  3. el servidor valida tipo, tamaño (≤ 300 KiB) y ausencia de EXIF;
  4. enlace firmado de 60 s;
  5. retirada con borrado verificable;
  6. limpieza de subidas interrumpidas (`python -m lab clean`).

**Laboratorio SQLite** (motor 1).
- `lab/sync.py`: contrato, revisión base, idempotencia, lápidas y `compact()`.
- `lab/gateway.py`: roles, consentimiento, revisión doble y agregado.
- `lab/evidence.py`: almacenamiento de evidencias de prueba.
- Diario de retiradas `retiradas.jsonl`, fuera de las copias: una restauración lo reaplica.

**Supabase** (motor 2, `supabase/`):

| Artefacto | Contenido |
|---|---|
| `config.toml` | Solo local: correo capturado en Mailpit en 55324, tokens de 600 s con rotación, registro anónimo desactivado |
| `migrations/…0001_atlas_public.sql` | PostGIS, `atlas.places` en EPSG:4326 (WGS 84) con procedencia, vigencia e índice GIST; relaciones no probadas invisibles; lectura anónima |
| `migrations/…0002_private_sync.sql` | Registros por propietario con RLS de solo lectura; ninguna política de escritura. `sync_push` en una transacción con bloqueo por cuenta y `sync_changes` para lectura incremental (sin bloqueo por cuenta); validación en servidor, incluidos campos anidados; 410 por cursor caducado. Identidad solo por sesión viva (`auth.sessions`), así que una sesión revocada cae al instante |
| `migrations/…0003_gateway.sql` | Roles por campaña, nadie revisa lo suyo, exportación seudónima, supresión n < 3 |
| `migrations/…0004_storage.sql` | Bucket `evidencia` privado, carpeta por usuario, sin actualización ni acceso anónimo |
| `migrations/…0005_operation.sql` | Funciones de operación solo para `service_role` (`gw_op_set_role`, `gw_op_counts`, `sync_journal_since`, `sync_after_restore`), sin permisos sobre tablas privadas |
| `seed.sql` | Generado por `python -m supabase.generate` desde las mismas fuentes que la web: sin cuentas ni observaciones |

**Transporte.**
- `SupabaseTransport` (en `plataforma.js`) usa solo la clave anónima: inicio de sesión, refresco antes de caducar, cierre de sesión y RPC (llamadas a funciones de la base).
- `LabTransport` usa el mismo `SyncClient`.
- No hay clave de servicio en el cliente, el repositorio ni el informe; la prueba lo vigila.

**Flujo de datos:**

```
 Cuaderno real ── (nunca) ──╳
 Cuaderno ficticio ─ referencia ─┐
 teléfono / ordenador ── IndexedDB (planes, borradores, cola por cuenta)
     │  sincronizar (lista blanca, sin notas, fotos, trayectos ni posiciones)
     ▼
 motor 1: lab/sync.py (SQLite)   motor 2: RPC sync_* + RLS (Postgres)
     │                     aportar (permiso aparte, copia con su id)
     ▼
 pasarela (gw_*) ── revisión ── agregado autorizado ── solo laboratorio
 GitHub Actions (futuro) ─ generador Python ─ docs/ (estático, público) ←─ ningún proceso público lee la BD privada
```

---

## 5. Pendiente y por qué

**Supabase en vivo: pendiente.**
- Diagnóstico exacto: no hay Supabase CLI; Docker tiene la CLI pero el motor no arranca (`dockerDesktopLinuxEngine` ausente); faltan `psql` y `psycopg`.
- No he descargado la CLI ni imágenes ni he arrancado servicios globales, porque el encargo lo prohíbe.
- Comandos exactos, para cuando lo autorices:
  ```powershell
  npx supabase start
  ```
  ```powershell
  npx supabase db reset
  ```
  ```powershell
  npx supabase test db
  ```
  Después exporta `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` de `npx supabase status -o env` y ejecuta `node tests/fin_de_semana.mjs supabase`.
- Hasta entonces, las comprobaciones de PostGIS, RLS y Storage, la caducidad y revocación de Auth, el correo local y la copia `supabase db dump` siguen sin ensayar.

**Otros pendientes:**
- Tercera revisión independiente (traspaso en `TRASPASO-CODEX-R3.md`).
- Encargo de finalización integral (dos experiencias completas de escritorio y teléfono, cartografía con capas y tiempo, ecosistema Itinera, Calendarium, Quaestiones, Custodia, Viriditas y Folia, bilingüe completo, manuales de instalación y operación, memoria científica): **hecho el 20-dic-2026 con los límites de §0.3** (Folia y varias piezas de Itinera y Quaestiones no existen).
- Decisión externa única que desbloquea lo marcado «por lectura»: permiso para descargar la CLI de Supabase y sus imágenes de Docker y arrancar la pila local (gratuita, solo en esta máquina). Sin ella, SQL, RLS, PostGIS, Storage y Auth siguen sin ejecutar.
- Nueva revisión independiente de esta versión.
- Época de base de datos en Supabase: escrita (`sync_meta.epoch`, `sync_after_restore`), sin ejecutar. En el laboratorio está probada.
- Convivencia con el Cuaderno real: sin medir, a propósito (no se toca). Medida con un Cuaderno ficticio en el mismo origen (P10): base de datos, caché y ajustes intactos. El trabajador de servicio de la plataforma se registra en la raíz del origen de ensayo; el alcance respecto al Cuaderno real en producción queda comprobado por lectura.
- Motor Supabase desde el navegador (`LAB_ENGINE=supabase`): escrito, sin ensayar.
- Retiradas de evidencias en Supabase: no entran en el diario (Storage borra el objeto; una restauración de base no devuelve el archivo, pero sí la fila). La clave de servicio puede leer el *bucket* por la API de Storage: ninguna migración lo impide.
- Teléfono real.
- Ensayo explícito del traslado entre orígenes. El paquete con vista previa, fusión reversible y deshacer está probado entre perfiles del mismo origen (H10), y es independiente del origen. No he ensayado 8765 → 8766 → 8765 como tal.
- Origen dedicado separado del Cuaderno: hoy se separa por puerto local. En producción hará falta un subdominio propio.
- Las fuentes Natura 2000, ONF, SIGES, la fauna de Cantabria, OFB, el ayuntamiento de Saint-Germain, PoMS FIT y Géoportail siguen marcadas «por verificar».
- Las páginas heredadas de `terra/web.py` cargan Google Fonts. Es anterior a este trabajo y no lo he tocado; propongo alojar las fuentes en el propio sitio.
- El paquete local `supabase/` hace sombra a una posible librería `supabase` de pip: no se usa ninguna.

---

## 6. Presupuesto (tope conjunto 10 €/mes)

Tarifas de supabase.com/pricing, consultadas el 19-dic-2026 mediante extracción automática de la página; conviene revisarlas a mano.

| Partida | Servicio | Medida de ensayo | Coste |
|---|---|---|---|
| Lectura pública | GitHub Pages | `docs/` ≈ 1,8 MB; catálogo 45 KB; cliente 100 KiB (102 632 B) | 0 € |
| Cuentas | Supabase Free: 50 000 usuarios activos al mes | 2–6 cuentas de ensayo | 0 € |
| Datos | Free: 500 MB de BD | seed ≈ 326 KB; laboratorio ≈ 0,4 MB | 0 € |
| Archivos | Free: 1 GB; evidencias ≤ 300 KiB | unas pocas copias sintéticas | 0 € |
| Transferencia | Free: 5 GB de tráfico de salida | registros ≤ 4 KB, 200 operaciones por envío | 0 € |
| Copias | Free: sin copias automáticas | `lab backup` / `db dump` manual en local | 0 € |

- **Aviso.** El plan gratuito pausa el proyecto tras una semana sin actividad, no incluye copias ni restauración a un instante dado, y no garantiza continuidad.
- **Pro.** Cuesta 25 $/mes y rebasa el tope de 10 €: **no activar facturación**.
- **Regla operativa (propuesta, no implementada).** Antes de agotar cuotas se suspenderían las subidas nuevas, manteniendo lectura, exportación y pendientes. Lo único probado es el rechazo por tamaño de un archivo (400 en Operación), que no es una parada por presupuesto.
- **Región.** La página de precios no menciona regiones de la UE; hay que confirmarlo en la documentación antes de crear el proyecto.

## 7. Despliegue y retroceso (no ejecutados)

**Público:**
1. `python -m terra`.
2. Revisión del árbol `docs/`.
3. Fusión en `main`; GitHub Pages publica. Retroceso: revertir la confirmación. Cada versión trae su propio conjunto en caché, así que el *worker* anterior se mantiene íntegro si una actualización se corta.

**Cuentas, si llega a autorizarse:**
1. Proyecto Supabase en una región de la UE.
2. `supabase db push` con las migraciones.
3. Clave anónima en la configuración del origen dedicado.

Retroceso: migración inversa con copia previa (`supabase db dump`). Nada retirado se reenvía, porque el diario de retiradas se reaplica.

## 8. Cambios por repositorio

- **Candidata, sin confirmar:**
  - 23 ficheros modificados y unos 110 nuevos (incluidas las correcciones de la revisión);
  - `terra/platform/` (incluido `today.py`), `lab/`, `supabase/`;
  - `tests/` con las pruebas H, fin de semana, capturas y Supabase;
  - `informe/`, este informe.
- **`terra-aperta-diseno`:** solo lectura en esta fase.
- **`naturaleza/terra-aperta`:** intacto, en `feat/citable-edition`. Ni Cuaderno ni otros repositorios.

## 9. Comandos de prueba

```powershell
python -m unittest
```
```powershell
node --test tests/app_notice.test.js tests/aqui.test.js tests/atlas.test.js tests/inicio.test.js tests/laboratorio_supabase.test.js tests/places_state.test.js tests/platform.test.js tests/r2_cliente.test.js tests/seguimiento.test.js tests/supabase_transport.test.js tests/sw.test.js tests/sync_regresiones.test.js
```
```powershell
node tests/e2e/prueba_h.mjs
```
```powershell
node tests/e2e/dos_pestanas.mjs
```
```powershell
python tests/mutaciones_r2.py --e2e
```
```powershell
node tests/fin_de_semana.mjs sqlite
```
```powershell
node tests/e2e/capturas.mjs
```

Pruebas añadidas el 20-dic-2026 (de una en una: comparten los puertos 8765 y 8766):

```powershell
node tests/e2e/atlas.mjs
```
```powershell
node tests/e2e/observar.mjs
```
```powershell
node tests/e2e/observar_accesibilidad.mjs
```
```powershell
node tests/e2e/observar_aislamiento_copias.mjs
```
```powershell
node tests/e2e/analisis.mjs
```
```powershell
node --test tests/analisis.test.js
```

La entrega se detiene aquí, a la espera de tu revisión.
