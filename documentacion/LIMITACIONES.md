# Terra Aperta · Limitaciones

Fecha: 20-dic-2026. Ámbito: la candidata local `naturaleza/terra-aperta-candidata`. Nada está desplegado. Esta lista recoge lo que **no se ha hecho** o **no se ha podido acreditar**, con su motivo y lo que haría falta. No es una lista de errores conocidos del código: es una lista de cosas que el lector no debe dar por buenas.

Cada punto cita su evidencia (`ruta:línea` o documento) o dice «por verificar». Las cifras de pruebas aprobadas no se repiten aquí: «ver INFORME-TERRA-APERTA.md §0.2». Detalle por requisito: `MATRIZ-REQUISITOS.md`. Detalle científico: `MEMORIA-CIENTIFICA.md`.

## Siglas y términos

| Término | Significado |
|---|---|
| CDP | Protocolo de depuración de Chrome, con el que Microsoft Edge emula un teléfono |
| CEDEX | Centro de Estudios y Experimentación de Obras Públicas (publica el anuario de aforos) |
| CLI | Interfaz de línea de órdenes (aquí, la de Supabase) |
| E2E | Prueba de extremo a extremo en navegador |
| EXIF | Metadatos que una foto puede llevar (hora, posición, cámara) |
| pgTAP | Pruebas unitarias de PostgreSQL |
| PostGIS | Extensión geográfica de PostgreSQL |
| RLS | Seguridad por fila de PostgreSQL |
| SMTP | Protocolo de envío de correo (*Simple Mail Transfer Protocol*) |
| BD TOPO | Base de datos topográfica del Instituto Geográfico Nacional francés (IGN) |
| WSL | Subsistema de Windows para Linux; Docker Desktop lo necesita |

---

## A. Lo que no se ha ejecutado

### A1. El segundo motor (Supabase) se ha ejecutado solo en local, en una copia desechable

- **Qué es.** Cinco migraciones, `seed.sql`, dos archivos pgTAP y `generate.py` en `supabase/`; las herramientas `supabase/backup_restore.py`, `supabase/recovery_check.py` y `supabase/concurrency_check.py`; `tests/test_supabase_artifacts.py`, `tests/test_supabase_backup_restore.py`, `tests/laboratorio_supabase.test.js` y el motor `supabase` de `tests/fin_de_semana.mjs`.
- **Qué se ha ejecutado (20-dic-2026, medido).** Docker Desktop actualizado por Pablo (motor 29.10.2), CLI de Supabase 3.7.0 por `npx`, PostgreSQL 15.20 con PostGIS 3.3, en una copia desechable con datos sintéticos (`INFORME-TERRA-APERTA.md` §0.6). Cinco migraciones desde cero y semilla; permisos por fila (RLS) activados en 13 de 13 tablas de `public`; bucket `evidencia` no público; pgTAP 199 de 199 (114 + 85); fin de semana con ese motor: 50 ok, 0 fallos, 0 pendientes. Con ese motor el fin de semana para y arranca la pila de verdad (`supabase stop` / `supabase start`; la variable `SUPABASE_CLI` indica cómo llamar a la CLI). Quedaron cerrados en local: el mismo enlace firmado antes y después de caducar (3 s: 200 y luego 400), copia y restauración de base y archivos por separado (incluida una copia anterior al borrado de una evidencia, sin resucitarla; con inventario y validación previa tras los dos fallos de §0.9, ensayo `supabase/recovery_check.py`, cifra del ensayo final: ver el acta; el total anterior al endurecimiento no vale para la herramienta actual), parada y arranque reales sin pérdida ni duplicados, y la carrera de dos reenvíos de `gw_submit` (dos transacciones reales; 5 de 7 antes de la corrección, 7 de 7 después con `pg_advisory_xact_lock`).
- **Requisito no cumplido en este motor: la carga de evidencias por el usuario.** Storage comprueba tamaño y tipo declarado, nunca los bytes; no inspecciona Exif ni otros segmentos. Se midió que un usuario autenticado subía a su carpeta un JPEG con segmento Exif y recibía `HTTP 200`. Por eso la carga directa está **cerrada**: la migración `supabase/migrations/20261219000004_storage.sql` no crea política de inserción en `storage.objects`. **El laboratorio con motor Supabase no puede subir evidencias**: el botón recibe un rechazo. Falta una decisión de arquitectura: qué componente inspecciona los bytes en el servidor y guarda la clave de servicio fuera del entorno del operador. No la he tomado. Mientras no se tome, la carga no segura sigue deshabilitada.
- **Herramienta de recuperación endurecida en esta revisión** (`supabase/backup_restore.py`): comprobaciones explícitas en lugar de `assert` (valen con `python -O`), diario obligatorio, bloqueo de reapertura `DO-NOT-REOPEN.json`, copia del diario aplicado en el registro de cada restauración y restauración parcial `--only db|files`. Pruebas unitarias de 11 a 24 (**simuladas**: llamadas externas sustituidas). Sigue siendo solo para la pila local.
- **Qué sigue sin acreditar.** Un servicio gestionado (ver la lista siguiente) y el desempeño real de la inspección en servidor, que no existe. Sin pendientes en el fin de semana local.
- **Límites de lo ejecutado.** **Nada de esto acredita un Supabase gestionado.** Tras trasladar los ajustes a la candidata (`[local_smtp]` en `supabase/config.toml`, puertos 55320 a 55324 porque Windows reservaba 54252 a 54351 en esta máquina, y la consulta de secuencias dentro de `case` en `supabase/tests/atlas_and_rls.test.sql`) la pila se levantó desde la copia desechable, no desde la candidata. El archivo `tests/resultado-fin-de-semana-supabase.json` de la candidata sigue diciendo `estado: pendiente`: es anterior; el resultado consta en la copia desechable y en `INFORME-TERRA-APERTA.md` §0.6.
- **Diferencias con un servicio gestionado** (nada de lo ejecutado las cubre; lista de `INFORME-TERRA-APERTA.md` §0.6):
  - En un proyecto gestionado `auth.sessions` y `storage.objects` pertenecen a otros roles. Crear el disparador del diario sobre `storage.objects` y borrar sesiones funcionó aquí como `postgres`; allí está **sin probar**.
  - La copia y la restauración usan `docker exec`, `pg_dump` como superusuario y el directorio de archivos del contenedor. En un proyecto gestionado no hay `docker exec` ni acceso al directorio de archivos: se hacen con las herramientas del proveedor. El inventario, la validación previa, el intercambio de carpetas y el código de salida son de esta herramienta y **no existen allí**; el procedimiento de después (reproducir el diario y retirar evidencias por la API) es el mismo, pero no está ensayado.
  - La CLI publica los puertos en todas las interfaces (0.0.0.0), no solo en 127.0.0.1.
  - La caducidad se midió con 3 s; no se ha medido el límite inferior ni el desfase de reloj de un servicio real.
  - Entre la restauración y la retirada de evidencias hay un intervalo en que la evidencia existe; todas las sesiones están cerradas en ese intervalo, pero el procedimiento debe hacerse con el servicio cerrado al público.
  - **La herramienta no cierra ni reabre el servicio: lo hace el operador.** Copiar con el servicio abierto puede dar filas y archivos de instantes distintos. El inventario detecta un objeto con fila y sin archivo; no detecta un archivo escrito más tarde que las filas.
  - **Diario antiguo.** Las retiradas que nunca se exportaron antes del incidente no están en ningún diario y la herramienta no puede detectarlas. Es un caso distinto del diario defectuoso, que sí se rechaza entero.
  - **La rama «DO NOT REOPEN» (código 1) está probada con la API de Storage sustituida**, no provocando un fallo real de Storage (**simulado**, `tests/test_supabase_backup_restore.py`).
  - **Las comprobaciones dentro de la transacción** (entradas omitidas, retiradas sin conciliar, recuentos, sesiones) están comprobadas por texto y por el fallo intermedio real. No se ha conseguido una entrada que pase la validación previa y que la base omita, que es lo que la validación impide.
  - Todo lo de recuperación es pila local. Un servicio gestionado no se ha ensayado, y **no hay herramienta** para él: el procedimiento es manual (`MANUAL-OPERACION-Y-RECUPERACION.md`, 4.3) y no tiene inventario, validación previa ni bloqueo de reapertura.
  - **Las restauraciones parciales (`--only`) pueden dejar filas y archivos que no coinciden**; por eso acaban siempre en bloqueo de reapertura. Son para ensayo, no para recuperar.
  - Durante el sondeo se imprimieron en la salida de una herramienta las variables de entorno del contenedor de archivos, con las claves S3 de la pila local. Son las de desarrollo de esa pila desechable, ya destruida; no están en ningún archivo.
  - La herramienta de copia no incluye el esquema `atlas` (se reconstruye con migraciones y semilla).
  - La pila no se ha levantado desde la carpeta de la candidata, sino desde la copia, con archivos de igual huella.
- **Qué haría falta.** Decidir la arquitectura de la inspección en servidor y ensayarla. Para un servicio gestionado, un proyecto de ensayo: crear proyectos remotos, cuentas o facturación **no está autorizado** y lo decide Pablo. Repetir la pila desde la candidata.

### A2. Ni teléfono real ni lector de pantalla real

- **No se ha probado nada en un teléfono Android físico.** Tampoco el menú «Más», la barra Mapa/Observar inferior, el foco en el recuento tras «Detectado», los borradores ni el paso del mapa a Observar.
- **El modo de desplazamiento táctil del mapa beta se probó solo por emulación** (eventos táctiles de Edge por CDP), no con un dedo.

- El teléfono de todas las pruebas es **emulado** (métricas de dispositivo de Edge por CDP, 390×844, agente Android, táctil): no se prueba cámara, memoria, almacenamiento ni rendimiento reales. Los archivos de resultados lo declaran (`telefono`/`phone`).
- La accesibilidad se ha probado con eventos de teclado por CDP, medidas de contraste y emulación de ampliación y de movimiento reducido (`tests/e2e/resultado-observar-accesibilidad.json`, campo `method`: «no screen reader / physical device»). No hay prueba con lector de pantalla.
- **Qué haría falta.** Un teléfono Android por cable (`MANUAL-INSTALACION-Y-DESPLIEGUE.md` A.6) y una sesión con un lector de pantalla, con persona que lo use.

### A3. Nada de la candidata está publicado ni desplegado

- No hay despliegue en GitHub Pages, ningún flujo de GitHub Actions se ha lanzado, no hay dominio, proyecto de Supabase ni cuenta de producción. Todo corre en `127.0.0.1`.
- **Qué haría falta.** Decisiones externas: dominio, origen dedicado separado del Cuaderno, proyecto gestionado, copia externa. Cuestan dinero o cuentas; no se han tomado.

### A4. La instalación de la aplicación y la actualización de una versión previa no se han probado en un navegador

- El trabajador de servicio está probado en Node con red y caché falsas (`tests/sw.test.js`, 25 casos, por lectura) y su sellado en Python (`tests/test_worker.py`). **No he encontrado** una prueba E2E que instale una versión previa, guarde un proyecto, actualice y reabra (prueba A del encargo), ni una que compruebe que el navegador ofrece la instalación.
- **Qué haría falta.** Un E2E con dos compilaciones sucesivas servidas por el mismo origen.

### A5. Proyecto gestionado de la Unión Europea: preparado, no creado

Lo que **no** está verificado, dicho sin matices:

- **No existe ningún proyecto gestionado.** Ni cuenta, ni organización, ni facturación (nunca debe activarse), ni dirección, ni clave publicable. `terra/platform/servicio.json` está apagado (`{"v":1,"engine":"none"}`). Lo único ensayado es el **árbol de configuración** que escribe `supabase/managed/prepare.py`, levantado en una pila **local** con cuentas ficticias: 29 comprobaciones, todas correctas (`tests/resultado-gestionado-local.json`). Eso no acredita ningún límite, rol, correo ni cuota del proveedor.
- **La entrega real de correo es desconocida.** Los límites por hora del remitente integrado del proveedor (pensado para pruebas) están **por confirmar en destino**. En local el correo se capturó en un buzón de pruebas; no se ha enviado ni recibido ningún correo real, ni se sabe si el de invitación llega a bandejas reales. Un SMTP propio (*Simple Mail Transfer Protocol*) es decisión de Pablo.
- **Cuotas y pausa del plan gratuito, por confirmar en destino.** El tope de coste es de 10 € al mes con la facturación sin activar; las cuotas exactas no se han comprobado en un proyecto.
- **Qué hace `supabase config push` en un proyecto real, y si el plan gratuito admite todos los ajustes** (registro cerrado, confirmación, contraseña de 12, direcciones de retorno), **no se ha comprobado**. Hallazgo del ensayo local: en `[auth.email]` `enable_signup` debe seguir en `true` (si no, se desactiva la entrada por correo); el registro libre se cierra en `[auth]`.
- **La vía de fallo de la API de Storage está solo simulada.** La rama «DO NOT REOPEN» y el bloqueo de reapertura se prueban con la API sustituida (`tests/test_supabase_backup_restore.py`), no provocando un fallo real de Storage.
- **Teléfono físico:** ver A2. Que el enlace del correo abra «Mi mundo» en el navegador de un teléfono real tampoco se ha comprobado.
- **El borrado de cuenta en cascada** (las filas privadas se van con la cuenta) se ensayó en la pila local; en el servicio gestionado no. No existe botón de «borrar mi cuenta» en el cliente: se pide al operador.
- **La exportación de los datos del servidor de una persona** no tiene orden en el repositorio.

### A6. Mapa beta: lo que no es un defecto

- **La «doble línea» del Sena** en la capa de contexto **no es un defecto**: es la geometría real de la fuente. La entidad «la Seine» de BD TOPO cierra 12 lazos alrededor de islas cerca de Saint-Germain-en-Laye y lleva 27 conectores cortos que tocan todos el objeto principal. No se añadió ni se quitó nada (`docs/beta-geo/fuentes.json`, `seine_arms`).
- **Licencias verificadas el 20-dic-2026** (`docs/beta-geo/fuentes.json`, `licence_check`): BD TOPO y ADMIN EXPRESS del IGN con Licence Ouverte 2.0 en data.gouv.fr (las condiciones de acceso del servicio WFS remiten a las condiciones generales de cartes.gouv.fr), y los productos españoles con uso libre con reconocimiento (Orden FOM/2807/2015; el reconocimiento de cada producto lo fija la tabla de productos del Sistema Cartográfico Nacional). Es una comprobación de **ese día**, hecha por lectura de la página y de los metadatos; no es un dictamen jurídico y habrá que repetirla si cambian las fuentes.
- **`docs/beta-geo/` no está en la lista del trabajador de servicio**: la geometría va incrustada en `beta-mapa.js`, que sí está; el enlace «fuentes» sin red depende de otra visita previa (por confirmar).

---

## B. Pruebas que fallan o que faltan

### B1. Pasos que constaban como no superados, ya resueltos

Dos pasos constaban como no superados en la lectura de las 14:06 del 20-dic-2026. Con la medición del mismo día sobre el árbol final ya no lo están (se puede comprobar en los dos archivos de resultados):

1. **A8** (`resultado-atlas.json`, ilustraciones propias por fenómeno): era una prueba obsoleta. Exigía cinco fichas y el catálogo tiene seis desde que se añadió la tarjeta `tree-marking`. La aserción es ahora seis (`tests/e2e/atlas.mjs:170`). Atlas: 72 de 72 pasos.
2. **C3** (`resultado-observar-aislamiento-copias.json`, agotamiento de almacenamiento a mitad de restaurar una copia): la prueba inyectaba el fallo en `put` y la restauración escribe con `add`. Ahora lo inyecta en `IDBObjectStore.prototype.add` y pasa: hay aviso de error, sin éxito falso, sin serie huérfana y sin pérdidas.
3. **C4** (paso nuevo: una clave aparece entre la vista previa y «Añadir a este dispositivo») destapó un defecto real, ya corregido en `docs/seguimiento.js`, función `run`: el error de una petición de IndexedDB sube a `transaction.onerror` con `transaction.error` aún nulo, y una copia obsoleta (`ConstraintError`) se anunciaba como «sin espacio». Ahora se lee `event.target.error` y sale `copy_stale`. Aislamiento y copias: 20 de 20 pasos.

Lo que sigue sin acreditar: guardar una foto **nueva** (no restaurar) con el almacenamiento agotado. Codex midió que con una cuota simulada de 1024 bytes la foto se guardó igualmente: el límite anunciado no produjo rechazo (`INFORME-TERRA-APERTA.md` §0.3). Que C4 falle si se retira la corrección **no se ha comprobado**.

Tras el dictamen de Codex del 20-dic-2026 se añadió `tests/e2e/observar_integridad.mjs` (restauración parcial, borrado concurrente, alta en serie borrada, comentario JPEG, y en §0.8 los casos B y A, en español y francés); sus cifras están en `INFORME-TERRA-APERTA.md` §0.2. Que fallen al retirar la corrección C1 e I1 consta solo por el subagente que la escribió (§0.7): no se ha repetido. Hallazgo I7 (dos pestañas sensibles a la recarga): **corregido en parte**; una pasada de mutaciones dio 38 de 39 por un tiempo de espera (§0.2) y no la doy por resuelta, solo por no reproducida. Hallazgos I6 (versión del lector en Estado del servicio) y M2 (pie español en la ficha francesa del Pas): **corregidos**, con regresión en `tests/test_worker.py` y `tests/test_bilingue.py`.

### B2. Pruebas de aceptación que no existen de extremo a extremo

- **A (reapertura), B (paseo libre en francés), C (serie desde Luena)**: sin prueba E2E. **D (participación)** solo existe a nivel de interfaz de programación (`fin_de_semana.mjs`, bloque «Ciencia»): no hay un recorrido en navegador que cree campaña, registre «busqué y no detecté» y una visita incompleta, cancele, reenvíe, resuelva discrepancia y retire. **F**: falta «falta de fuente» a nivel de sitio. Ver `MATRIZ-REQUISITOS.md` §4.
- **Qué haría falta.** Un E2E por prueba, con su archivo de resultados.

### B3. Otras comprobaciones sin prueba

- Custodia (`custody-casual` y sus canales): ninguna prueba nombra el protocolo.
- Banda permanente del laboratorio (`lab/build.py:31`): ninguna prueba la comprueba.
- Imprimir la ficha de un protocolo: sin prueba.
- Guardar una foto **nueva** sin espacio: sin prueba, y Codex midió que el límite anunciado no la rechazó (C3 cubre solo la restauración de una copia).
- Carga y concurrencia con muchos usuarios: sin prueba; solo se ha probado concurrencia de dos pestañas y dos cuentas.
- «Hoy → Cambiar lugar»: **por verificar** si existe como control; el inventario previo de carencias (`INVENTARIO-CARENCIAS.md`, anterior a esta sesión, hecho por un subagente) decía que no se mostraba, y no lo he vuelto a comprobar.

### B4. Las pruebas de Python y de Node no dejan archivo de resultados

- Su ejecución consta en `INFORME-TERRA-APERTA.md` §2, no en un archivo que se pueda comparar. Esta documentación las llama «por lectura» salvo que exista el archivo de resultados.
- La ejecución literal de las pruebas de Viriditas que figura en `informe/REVISION-VIRIDITAS.md` §1 es **anterior** a la corrección del criterio de mismo día.

---

## C. Funciones del encargo que no existen

| Función | Estado | Motivo y qué haría falta |
|---|---|---|
| Folia | No existe | No hay código ni catálogo. Hace falta su especificación y fuentes |
| Mare Viride y Amphibia dentro de la interfaz | No integrados | Conservan sus propias decisiones y no se han tocado. Integrarlos exige acordar contrato de datos |
| Flumina | Solo se nombra en una pieza de guía (`catalog.py:217-220`) | Sin integración |
| Itinera: un paseo documentado por piloto | No hay ninguno (`DOCUMENTED_ROUTES = []`) | Ningún sendero homologado comprobado en los Valles Pasiegos ni en el bosque domanial de Saint-Germain. Hace falta una fuente oficial del trazado con licencia |
| Itinera: acortar y sustituir | No existe | No he encontrado código. Hay que diseñarlo |
| Quaestiones: capacidad de revisión | No se usa | Desde el 20-dic-2026 existen la tarea por salida, el panel fijo semanal y la zona sugerida (§Adenda). `review_capacity` sigue sin uso: ninguna pregunta se oculta por saturación de revisores. Las zonas son etiquetas sin trazado |
| Resultados `count_per_effort`, `visits_per_10min`, `photo_series` | Declarados, sin cálculo | Solo `interval_D` se calcula (`viriditasInterval`) |
| Lectura ciega y tercera lectura (Viriditas) | Declaradas en datos (`protocols.py:55`), no aplicadas por la interfaz | La pasarela del laboratorio usa otra mecánica (`lab/gateway.py:196-220`) |
| Resultados colectivos científicamente válidos | No existen | Solo hay un agregado de laboratorio con datos ficticios y un umbral de ensayo que el código declara no científico (`lab/gateway.py:22-23`) |
| Zonas poco estudiadas del territorio (esfuerzo colectivo) | Solo en el laboratorio | La zona sugerida usa las celdas publicadas de una campaña del laboratorio (datos ficticios). En la compilación pública no hay datos colectivos y la página lo dice |
| Capas de hábitat y presiones | Sin capa | Sin datos verificados con licencia (`catalog.py:581-598`) |
| Geometría del Pas | No dibujada | Sin geometría acreditada; está en la lista |
| Teselas de mapa | No hay | Por diseño: sin recursos de terceros |
| Exportación completa del almacén local | Parcial | Sin exportación: compromisos y preferencias (`ARQUITECTURA.md` §13.8). Los favoritos de un paquete importado no se aplican |
| Fotografías e ilustraciones por ficha estacional con ejemplos documentados | Parcial | Tres de seis tarjetas sin evidencia específica |

---

## D. Fuentes y contenido

- **Dos fuentes sin verificar:** `brgm-geol-182` (BRGM, hoja 182 Versailles, noticia sin leer) e `inpn-znieff-sgl` (ZNIEFF 110001359).
- **Cinco piezas de guía «por verificar»:** relieve e historia del Pas, una pieza de agua del Pas, la temporada de Luena y el relieve de Saint-Germain (recuento de `catalog.GUIDES`).
- **El contenido de los PDF citados no se volvió a extraer**; solo se comprobó que la dirección responde y la cabecera `%PDF` (`informe/fuentes/PROPUESTA-CATALOGO.md`). Las cifras de caudal reconstruidas del plan hidrológico siguen sin cotejo con el Boletín Oficial del Estado.
- **Derechos por confirmar** en varias fuentes: IGME (tres memorias), MITECO (cartografía Natura 2000), Hub'Eau, SIGES, el artículo de Cuaternario y Geomorfología (variante de Creative Commons) y los documentos del Gobierno de Cantabria sin licencia declarada.
- **Custodia de fauna:** canal oficial «por verificar» en España y Francia; solo se da el 112 (`protocols.py:125-132`).
- **Los 562 km² de Carandía** (`terra/edition.py:40`). Según el dictamen de Codex, la estación 1216 del anuario de aforos del CEDEX declara 562 km² de cuenca de estación. La cifra se mantiene, pero la sesión principal **no ha abierto esa fuente**: **por verificar**. Falta además cotejarla con la de la CHC (Confederación Hidrográfica del Cantábrico).
- **Relieve de Saint-Germain:** sin verificar, y el relato propio de Saint-Germain depende de él en parte.
- Las páginas heredadas de `terra/web.py` cargan Google Fonts (anterior a este trabajo, no tocado). Hace falta alojar las fuentes en el propio sitio para cumplir «sin recursos de terceros» también ahí.

---

## E. Ciencia: lo que la regla no cubre

- **Viriditas.** Todo dato disponible es ficticio. Saint-Germain está desactivado para trabajo real. El criterio de mismo día es de hoy y se prueba entre motores con `tests/test_viriditas_intervalos.py` y `test_viriditas_diagnostico.py`; `informe/REVISION-VIRIDITAS.md` es anterior y no se ha repetido sobre el código corregido. **No sé si se han corregido** sus otros hallazgos (por ejemplo, el aviso con parámetros descartado en `report_doc.py:195`, o `--fin` ignorado en `threshold_date`): por verificar.
- **Etiqueta de resultado de Viriditas (hallazgo I3 de Codex: corregido desde el 20-dic-2026).** «detected» significa ahora hoja desplegada (estado D); A, B y C se guardan como «searched_not_detected» y la parada conserva su estado. **Las visitas cerradas antes de esa fecha no se recodifican**: pueden llevar «detected» en A, B o C. El manifiesto de la exportación propia lo dice (`outcome_meaning`). No altera el intervalo.
- **«Publicado hasta entonces» (hallazgo I4 de Codex: corregido en parte).** El día de emisión de una edición se calcula en la hora de los pilotos (Europe/Madrid), no en UTC. Las visitas propias cuentan por la **fecha de la salida**, no por cuándo se anotaron: ese instante no se guarda, y la pantalla lo dice. **No es una reconstrucción de «lo que se sabía entonces».**
- **El mes en curso cuenta como «mes sin visita»** en «¿Dónde faltan visitas?» (`docs/analisis.js`, `gaps`). Ya no contradice al texto: la pantalla dice «Meses del año, hasta el actual incluido».
- **La exportación propia no se reproduce por orden** (lleva hora de creación y depende del dispositivo); solo se comprueba su suma SHA-256.
- **Sin corrección por esfuerzo ni modelo de detectabilidad.** «Busqué y no detecté» no se convierte en probabilidad.
- **Unidades de lugar:** territorios, no puntos; sin análisis intraterritorial.

---

## F. Privacidad y seguridad: límites declarados

- Las copias locales y los paquetes llevan contenido personal en claro; la suma SHA-256 detecta daños, no manipulación intencionada.
- Las fotos importadas pasan por una lista blanca de segmentos JPEG en todo el archivo: cabecera JFIF, perfil de color `ICC_PROFILE` (que añade Edge a un lienzo), tablas, cabecera de imagen y barridos. Comentarios, Exif, IPTC, otros segmentos y bytes tras el final se rechazan (`docs/seguimiento.js`). **Sin hacer:** límites conjuntos de tamaño de la copia y recodificación al importar.
- La credencial de sesión se guarda en claro en IndexedDB, protegida por el origen y no por cifrado (`ARQUITECTURA.md` §3.1).
- En Supabase (`INFORME-TERRA-APERTA.md` §0.6): el diario de retiradas (`withdrawals`) tiene ahora el tipo `evidence`, escrito por un disparador sobre `storage.objects` (**ejecutado en local**; en un servicio gestionado, sin probar). Sigue por lectura que la clave de servicio puede leer el contenedor por la API de Storage y que no hay limpieza de subidas interrumpidas (`ARQUITECTURA.md` §13). **No hay comprobación de Exif ni de otros segmentos en el servidor**, y por eso la carga directa está cerrada (A1). La CLI local publica los puertos en todas las interfaces.
- Cliente, `commitDurable` (`docs/plataforma.js`): sin IndexedDB ni `localStorage`, una escritura solo en memoria nunca se da por duradera (`INFORME-TERRA-APERTA.md` §0.8, B). Probado con el bloqueo simulado de Codex, **no** con un navegador en modo privado real ni con el disco lleno de verdad.
- Cliente, `putAtomic` (`docs/seguimiento.js`): vuelve a leer dentro de la transacción las series que la vista previa dio por presentes y aborta con `copy_stale` si faltan o cambiaron (§0.8, A). Compara el registro entero de la serie; **un cambio en las fotos ya existentes de esa serie no invalida la copia**.
- La retención de operaciones de sincronización (`sync_ops`, `ops`) crece sin límite (`ARQUITECTURA.md` §13.7).
- El origen de ensayo y el Cuaderno se separan hoy por puerto local; en producción hará falta un origen propio. El traslado 8765 → 8766 → 8765 no se ha ensayado como tal.
- Con el Cuaderno **real** no se ha medido a propósito (no se toca); solo con uno ficticio en el mismo origen.

---

## G. Documentación

- `INFORME-TERRA-APERTA.md` lleva ahora una sección 0 de cierre que manda sobre las secciones del 19-dic-2026.
- `INVENTARIO-CARENCIAS.md` es **anterior** a esta sesión y está en inglés; varios de sus puntos (fotos solo en vista previa, tiempo del atlas, comparación de visitas) han cambiado. Úsese como mapa histórico.
- `PRESUPUESTO.md` no se ha revisado de nuevo. Los manuales de instalación y de operación, la arquitectura, la matriz y la memoria se actualizaron el 20-dic-2026 con los hechos de `INFORME-TERRA-APERTA.md` §0.6, §0.7 y §0.8. En la revisión posterior, los manuales, la arquitectura, esta lista y la matriz se actualizaron con la capa beta del mapa y de Observar, el servicio gestionado preparado y la herramienta de recuperación endurecida; `MEMORIA-CIENTIFICA.md` y `PRESUPUESTO.md` no se tocaron en esa revisión. Donde se citan totales del ensayo final de recuperación, ponen «ver el acta»: el número no se ha trasladado aquí.
- El dictamen de Codex del 20-dic-2026 ya se recibió y su respuesta está en `INFORME-TERRA-APERTA.md` §0.7. Falta revisar **las correcciones** de esa sección; ver `ENCARGO-REVISION-CODEX.md`.
- Líneas citadas (`ruta:línea`) son del 20-dic-2026 y se desplazan con cada cambio; las funciones son más estables.

### Adenda 2026-12-20 · proyecto gestionado conectado

El proyecto gestionado existe desde el 2026-12-20 (región `eu-west-1`, plan gratuito) con migraciones, semilla y
configuración aplicadas y el diagnóstico público en verde. El alta por invitación con correo real, el inicio de sesión
y una recuperación de contraseña los hizo Pablo después (acta §13, **declarado por él**, no medido). Sigue **sin
verificar en destino**: sincronización, restauración y cuotas. Estado consolidado, con fecha y autoridad de cada dato:
`ESTADO-SERVICIO.md`. La caducidad de sesiones
no está disponible en el plan gratuito. Detalle en `ACTA-TERRA-APERTA-BETA.md`, sección 12.


### Adenda 2026-12-20 (noche) · lo que sigue sin resolver tras la parte de Claude

- **Contenido delegado en Gemini sin entregar** al congelar esta candidata: cartografía y fuentes oficiales, itinerarios,
  calendario e ilustraciones, matriz de cartera (Mare Viride, Amphibia, Flumina), auditoría editorial ES/FR y las
  pruebas independientes B, C, foto sin espacio y referencia del Cuaderno. Las filas de §C y §D que dependen de ello
  siguen como estaban.
- **Foto nueva con almacenamiento agotado**: solo por lectura. La escritura es una transacción única sobre series y
  fotos; si se agota la cuota se anula entera y se avisa. Sin prueba de navegador.
- **Rectificar o reabrir una visita** no existe a propósito: se borra (lápida) y se registra de nuevo. Una visita
  borrada no se recupera desde la interfaz.
- **Comparación entre años de Viriditas** por día del año: en años bisiestos hay un día de desfase, igual que en el
  resto del motor.
- **Participación real en la compilación pública**: cerrada por diseño en esta candidata. Abrirla es una decisión
  pendiente de Pablo; no está en el acta §11 (corregido el 2026-12-21; ver `ESTADO-SERVICIO.md`).


### Adenda 2026-12-21 · revisión 4 corregida: lo que sigue abierto

- **Capacidad de revisión de Quaestiones (I7).** El catálogo da una cifra por pregunta (`review_capacity`) sin periodo
  ni responsable. Ahora una pregunta con capacidad 0 no invita a remitir y se ofrece como práctica local, pero **qué
  capacidad hay realmente, para qué periodo y quién revisa** es una decisión externa que no está tomada. Las cifras
  actuales no se han cambiado y no deben leerse como compromisos.
- **Rotación semanal del panel (I7).** Cuenta semanas desde el 2024-01-01 (`weekIndex`), sin el salto de los años de 53
  semanas. Un panel ya en marcha con la regla anterior cambiaría de zona la semana del cambio; no hay ninguno real.
- **Evidencia de permisos y trazados (I9).** Sigue sin existir: ningún itinerario se ofrece con navegación y la ruta de
  Saint-Germain es un punto fijo elegido por la persona. No se ha inventado ningún trazado ni permiso.
- **Cierres por caza en Saint-Germain.** Los trece martes vienen del calendario municipal catalogado
  (`lemesnil-hunt-2026`, leído el 2026-12-21). La página del Office national des forêts (ONF) muestra el calendario
  solo de forma interactiva y no se pudo leer como texto: no está contrastado con ella. El aviso descarta la ruta
  esos días; la zona cambia cada día y no se conoce.
- **Rechazo de metadatos de imagen en servidor (I9).** Las cargas directas al servicio gestionado siguen cerradas
  (`ESTADO-SERVICIO.md`).
- **Contenido delegado en Gemini.** Entregado el 2026-12-21 y verificado pieza a pieza; qué se ha integrado y qué no,
  con su evidencia: `APORTES-GEMINI-INTEGRACION.md`. La auditoría editorial se aplicó salvo dos propuestas (una ya
  hecha y otra ya resuelta).
- **Copia para compartir (C3).** El detector de posiciones avisa de decimales con hemisferio y de cuadrículas MGRS
  (sistema militar de referencia en cuadrícula), pero un texto puede situar un lugar de otras formas. Por eso la copia
  para compartir deja fuera, por defecto, todo texto libre y todo código local.
- **Genealogías de Viriditas (I5).** Una sustituta cuyo antecedente no está en el dispositivo se conserva marcada
  «incompleta» y se analiza aparte; no se reconstruye nada.
- **Migración de la revisión 4 (origen en la exportación).** Solo en local; no aplicada al proyecto gestionado
  (`ESTADO-SERVICIO.md`).
- **El ciclo completo por rama desde Luena (I9)** ya tiene prueba de navegador con datos sintéticos
  (`tests/e2e/revision4.mjs`, I9.1 a I9.3): serie, visita, pérdida confirmada, sustituta y seguimiento en Hoy. No
  acredita trabajo de campo real en Luena.

### Adenda 2026-12-21 (tarde) · revisión 5, diseño y menores: lo que sigue abierto

- **M-d (`durably` frente a una sincronización entrante).** Si una escritura falla mientras llega una sincronización,
  la restauración en memoria descarta lo recibido; lo recibido vuelve en la sincronización siguiente. No se ha
  corregido: no hay un arreglo pequeño que no arriesgue mezclar en disco una escritura fallida con lo recibido. Raro
  (dos sucesos en la misma fracción de segundo) y sin pérdida en el servidor.
- **Política de contenido y cambio de servicio.** `connect-src` se fija al generar, desde `terra/platform/servicio.json`.
  Cambiar el servicio exige regenerar las páginas; editar solo `docs/plataforma/servicio.json` deja la sincronización
  bloqueada por el navegador. Las páginas de la edición general (`terra/web.py`) siguen sin política y con su guion en
  línea y sus fuentes remotas (anterior a la beta).
- **Protocolo por defecto de una salida.** Sale de la primera parada en temporada con protocolo de su mismo grupo; las
  paradas de hábitat solo casan con la foto del agua en el tramo de agua (`winter-water`). Es una regla de interfaz,
  no una decisión científica: la persona puede cambiarlo antes de guardar.
- **Textos de los protocolos en el proyecto alojado.** `atlas.protocols` conserva las etiquetas anteriores
  («Completitud», «Lista») y no tiene las ayudas. Ninguna función la usa; la web lee el catálogo estático. Mismos
  identificadores, opciones y versión 1.0.
