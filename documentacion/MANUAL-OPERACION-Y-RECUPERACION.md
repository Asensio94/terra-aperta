# Terra Aperta · Manual de operación y recuperación

Fecha: 20-dic-2026. Describe cómo operar lo que existe y cómo recuperarse de cada incidente previsto, con la orden, la comprobación y la prueba que lo acredita.

**Qué se opera hoy.** Solo el laboratorio local sobre SQLite, en `127.0.0.1`, con datos sintéticos. El sitio público no se ha publicado con esta candidata y el motor Supabase se ha ejecutado solo en local, en una copia desechable (20-dic-2026; `INFORME-TERRA-APERTA.md` §0.6): no hay ningún proyecto gestionado ni operación real, y sus apartados describen lo que el código prevé y van marcados. El proyecto gestionado de la Unión Europea está **preparado, no creado** (`MANUAL-INSTALACION-Y-DESPLIEGUE.md`, B.3). Su configuración se ensayó en una pila local (29 comprobaciones, todas correctas, `tests/resultado-gestionado-local.json`), que **no es el servicio gestionado**. Nada de lo ejecutado en local acredita un Supabase gestionado. **SQLite no acredita PostGIS, permisos ni Storage.**

## Marcas

| Marca | Significado |
|---|---|
| **E** | Ensayado en local. Si no se dice otra cosa, el 20-dic-2026 en una copia desechable, con los servidores en los puertos 8775 y 8776 |
| **E (informe)** | Ensayado el 19-dic-2026 según `INFORME-TERRA-APERTA.md`; no repetido hoy |
| **E (Supabase local)** | Ejecutado el 20-dic-2026 en la pila local de Supabase, en una copia desechable (medido por la sesión principal); no vale para un servicio gestionado |
| **L** | Verificado por lectura del código; no ejecutado |
| **P** | Pendiente: no existe en el código o no se ha ensayado |
| **simulado** | Ejecutado con las llamadas externas (Docker, Storage, base) sustituidas por código de prueba |
| **por confirmar en destino** | Solo un proyecto gestionado real puede resolverlo; hoy no existe ninguno |

## Siglas y términos

| Término | Significado |
|---|---|
| API | Interfaz de programación |
| CLI | Interfaz de línea de órdenes |
| EXIF | Bloque de metadatos de una fotografía |
| IndexedDB | Base de datos del navegador, por origen |
| RPC | Llamada a una función de la base a través de la API |
| SHA-256 | Función resumen criptográfica; aquí comprueba que una copia no se ha dañado |
| Storage | Servicio de archivos de Supabase |
| UUID | Identificador de 36 caracteres con guiones (8-4-4-4-12 cifras hexadecimales); así se identifican las cuentas |
| Trabajador de servicio | *Service worker*: programa del navegador que sirve copias guardadas |
| Lápida | Registro borrado que se conserva vacío para que el borrado no se deshaga |
| Época | Generación de la base de sincronización; cambia en cada restauración |
| Diario de retiradas | Fichero de solo añadir, fuera de las bases y de las copias, con cada retirada |
| Bloqueo de reapertura | Archivo `DO-NOT-REOPEN.json` que escribe `backup_restore.py` cuando una restauración deja algo sin conciliar; mientras exista, `verify` sale con código 1 |
| SMTP | Protocolo de envío de correo (*Simple Mail Transfer Protocol*) |
| Clave publicable | Clave del proyecto que el navegador necesita y cualquiera puede leer; no da más acceso que el que permiten las políticas por fila |

---

## 1. Órdenes de operación del laboratorio

Desde la raíz de la candidata (`lab/__main__.py`):

| Orden | Efecto | Marca |
|---|---|---|
| `python -m lab build` | Recrea `lab/build/` | **E** |
| `python -m lab reset` | Vacía las dos bases y crea identidades de ensayo nuevas | **E** |
| `python -m lab serve [--public N] [--lab N] [--no-public] [--no-lab]` | Arranca los servidores en `127.0.0.1` | **E** |
| `python -m lab accounts` | Muestra las identidades de ensayo | **L** |
| `python -m lab backup CARPETA` | Copia coherente de las dos bases, con manifiesto | **E** |
| `python -m lab restore CARPETA` | Restaura las dos bases, reproduce el diario, termina las sesiones y cambia la época | **E** |
| `python -m lab backup-files CARPETA` | Copia las evidencias, con manifiesto propio | **E** |
| `python -m lab restore-files CARPETA` | Restaura las evidencias y reproduce el diario | **E** |
| `python -m lab revoke CUENTA` | Revoca todas las sesiones de una cuenta | **E** |
| `python -m lab clean` | Elimina subidas de evidencia interrumpidas hace más de diez minutos | **E** |

Administración con el servidor en marcha, con la credencial `admin` de `lab/data/cuentas-ensayo.json` en la cabecera `Authorization: Bearer …` (`lab/server.py:_admin()`):

| Ruta | Efecto |
|---|---|
| `GET /__lab/counts` | Número de envíos de la pasarela, de registros sincronizados y de operaciones por resultado |
| `GET /__lab/epoch` | Época vigente |
| `POST /__lab/compact` | Olvida el registro de cambios: los cursores anteriores caducan (**E**) |
| `POST /__lab/revoke` | Revoca las sesiones de una cuenta |
| `POST /__lab/clean` | Limpieza de subidas interrumpidas |
| `POST /__lab/fault` | Inyecta fallos de ensayo: servicio caído o respuesta perdida |

---

## 2. Tareas periódicas

### 2.1 Laboratorio local (vigente)

| Cuándo | Tarea | Orden | Cómo comprobar |
|---|---|---|---|
| Antes de cada sesión de ensayo | Regenerar y compilar | `python -m terra.platform` · `python -m lab build` | Mensajes de A.2 del manual de instalación |
| Antes de cada sesión de ensayo | Pruebas | `python -m unittest` y las diez de Node | `OK` y `ok` |
| Tras una sesión con evidencias | Limpiar subidas interrumpidas | `python -m lab clean` | `removed 0` en la segunda pasada |
| Antes de un cambio en `lab/` o en el contrato | Copia de bases y de archivos | `python -m lab backup CARPETA` · `python -m lab backup-files CARPETA` | Existen `sync.sqlite`, `gateway.sqlite` y `manifiesto.json` |
| Tras cada `python -m lab reset` | Archivar el diario y vaciar las evidencias huérfanas | Apartado 4.4 | `lab/data/retiradas.jsonl` no existe; `lab/data/evidencias/` vacía |
| Tras regenerar la semilla o el contrato | Volver a generar los artefactos SQL | `python -m supabase.generate` | `python -m unittest tests.test_supabase_artifacts` |

### 2.2 Sitio público (cuando se publique; **P**)

| Cuándo | Tarea | Cómo comprobar |
|---|---|---|
| Diario, automático | `daily.yml` ejecuta `python -m terra` y confirma `docs/` | Ejecución en verde en *Actions*; fecha de la edición en la portada |
| Diario | Mirar la página «Estado del servicio» | Edad y caducidad de cada productor |
| Tras cada fusión en `main` | Comprobar la versión servida | La huella de `sw.js` servido coincide con la del repositorio |
| Mensual | Tamaño del sitio y del repositorio frente a los límites de GitHub Pages | `PRESUPUESTO.md`, apartado 5 |
| Al cambiar la interfaz | Repetir las pruebas de navegador | Manual de instalación, A.5 |

### 2.3 Proyecto Supabase (cuando exista; **P**: nada ensayado en un servicio gestionado; la pila local sí se ejecutó, ver 4.3)

| Cuándo | Tarea | Con qué | Estado |
|---|---|---|---|
| Semanal como mínimo | Actividad real en el proyecto, o asumir la pausa del plan gratuito | Uso normal | — |
| Semanal, y **a menudo**: tras cada retirada si se puede | Exportar el diario de retiradas y guardarlo **aparte de las copias** | `python -m supabase.backup_restore journal <archivo>` (**E (Supabase local)**; solo pila local; en un servicio gestionado, la consulta SQL de 4.3). Guardar cada exportación, sin sobrescribir la anterior o la RPC `sync_journal_since(<fecha de la última exportación>)` con la clave de servicio (**L**) | **E (Supabase local)** la herramienta; en un proyecto gestionado, **P** |
| Semanal | Copia de la base y de los archivos de evidencia, por separado | `python -m supabase.backup_restore backup <carpeta>` (**E (Supabase local)**: carpeta vacía; filas en `bd.sql`, archivos en `archivos/`, `inventario.json` el último), con el servicio cerrado al público. Antes de restaurar: `verify <carpeta> <diario>`. Para un proyecto gestionado: `npx supabase db dump --linked` y la API de Storage (4.3, apartado del servicio gestionado; **por confirmar en destino**) | Local **E (Supabase local)**; gestionado **P** |
| Mensual | Uso frente a cuotas | Panel del proveedor; `gw_op_counts()` | **P** |
| Cuando el registro de cambios crezca | Compactar | RPC `sync_compact()` con la clave de servicio | **L** |
| Trimestral | Ensayo de restauración en el proyecto de pruebas | Apartado 4.3; en la pila local, `python -m supabase.recovery_check <proyecto>` (cifra del ensayo final: ver el acta) | Local **E (Supabase local)**; gestionado **P** |

Lo que el código no prevé y habrá que decidir: retención de `sync_ops` (crece con cada operación y ninguna función la recorta) y caducidad de las copias antiguas, que conservan lo que después se retiró.

---

## 3. Vigilancia sin telemetría

Ninguna pieza envía mediciones a terceros ni registra a los visitantes. La vigilancia se hace mirando lo que el sistema ya publica o guarda.

| Qué vigilar | Dónde mirarlo | Marca |
|---|---|---|
| Que la portada es de hoy | La portada muestra un aviso de edición anterior si su fecha no es la del día (`docs/app.js:checkEdition()`) | **L** |
| Que cada productor está al día | `docs/estado.json` y la página «Estado del servicio» (`terra/platform/pages.py:render_health()`): contenido servido y su edad. La ejecución y el envío de cada robot no son observables desde ahí | **L** |
| Que el generador diario funciona | Estado de la ejecución en GitHub *Actions*. Si falla, `docs/` queda como estaba: `terra/build.py:main()` no escribe nada cuando no puede leer más de la mitad de los proyectos | **L** |
| Que una página viene de una copia | Atributos `data-copy` y `data-copy-saved` en `<html>` y aviso visible con la fecha de la copia (`docs/sw.js:marked()`, `docs/app.js:copyNotice()`) | **E** (`tests/sw.test.js`, `tests/app_notice.test.js`) |
| Qué versión tiene un dispositivo | Cabecera `x-terra-release` de las copias; nombre de la caché `terra-aperta-release-<huella>` en las herramientas del navegador | **L** |
| Estado de sincronización de un dispositivo | Mi mundo: cuenta, hora de la última confirmación, número de pendientes, conflictos y rechazados (`drawSync()`) | **E (informe)** |
| Dónde guarda un dispositivo | En la consola del navegador: `TerraAperta.backend` (`indexeddb`, `localstorage` o `memory`) y `TerraAperta.writeError` | **L** |
| Espacio del dispositivo | En la consola: `await navigator.storage.estimate()` | **L** |
| Actividad del laboratorio | `GET /__lab/counts`; líneas de `lab/data/retiradas.jsonl`; tamaño de `lab/data/` | **L** |
| Que sincronizar no aporta | `gateway_submissions` de `/__lab/counts` no cambia tras sincronizar | **E** (`tests/test_lab.py`, `Sync.test_sync_never_writes_the_gateway`) |
| Uso del proyecto Supabase | Panel del proveedor; `gw_op_counts()` devuelve solo recuentos | **P** |

El servidor local no escribe registro de accesos (`Static.log_message()` está vacío).

---

## 4. Copias y restauración

### 4.1 Qué hay que copiar y qué no

| Pieza | Copia | Observación |
|---|---|---|
| Sitio público y ediciones | El propio repositorio Git | Cada revisión de edición se escribe una vez |
| Bases del laboratorio | `python -m lab backup CARPETA` | Usa la API de copia de SQLite; escribe `manifiesto.json` con el SHA-256 de cada fichero |
| Evidencias del laboratorio | `python -m lab backup-files CARPETA` | Aparte de las bases, con su manifiesto |
| Diario de retiradas | **No se restaura desde una copia.** Es el fichero vivo `lab/data/retiradas.jsonl` y debe sobrevivir a cualquier restauración | Conviene guardar duplicados en otro soporte: si se pierde, una restauración puede devolver lo retirado |
| Identidades de ensayo | `lab/data/cuentas-ensayo.json` | Los códigos están en claro solo ahí; en la base hay resúmenes. No hay orden para volver a emitirlos (**P**) |
| Datos del navegador | No hay copia de servidor | El paquete manual lleva salidas, esfuerzos, temas y favoritos. Notas, series de Viriditas, compromisos y preferencias no tienen exportación (**P**) |

### 4.2 Restaurar el laboratorio

1. Parar el servidor (`Ctrl+C`). `restore()` borra y sustituye los ficheros `*.sqlite*`; con el servidor en marcha, Windows los tiene bloqueados.
2. `python -m lab restore CARPETA`. Comprueba el manifiesto y se niega si un fichero está dañado («backup damaged»). Después reproduce el diario, termina todas las sesiones y estrena época (`lab/store.py:restore()`, `replay()`, `after_restore()`).
3. Si también hay que restaurar archivos: `python -m lab restore-files CARPETA`. Sustituye el contenido de `lab/data/evidencias/` y vuelve a reproducir el diario.
4. Arrancar: `python -m lab serve`.

Cómo comprobar que quedó bien:

| Comprobación | Esperado |
|---|---|
| Una sesión anterior a la restauración | 401 |
| `GET /__lab/epoch` | Valor distinto del anterior |
| Un registro borrado después de la copia | Sigue borrado |
| Una evidencia retirada después de la copia | Estado `withdrawn`; su fichero no está en `lab/data/evidencias/` |
| Un consentimiento retirado después de la copia | Sigue retirado; el agregado no cuenta esos envíos |
| En cada dispositivo, tras entrar de nuevo y sincronizar | Lo que el dispositivo conocía y la copia no tenía vuelve a «sincronizado» |

**Qué prueba lo acredita.**

| Prueba | Qué demuestra | Marca |
|---|---|---|
| `tests/test_lab.py`, `Sync.test_backup_and_restore_from_independent_copy` | Copia independiente y restauración con manifiesto | **E** |
| `tests/test_r2.py`, `RestoreKeepsWithdrawals` (dos pruebas) | Tras restaurar siguen la revocación, el borrado y la retirada de consentimiento; cambia la época; el diario vive fuera de la copia | **E** |
| `tests/test_r2.py`, `ReplayRespectsAnExpressReactivation` | Una reactivación anterior a la copia se respeta; una retirada posterior prevalece | **E** |
| `tests/fin_de_semana.mjs sqlite`, «restauración ·» (7) y «Operación» (13) | Restauración completa de identidad, época, archivos, consentimientos, registros y permisos del dispositivo; recuperación automática del cliente | **E (informe)** |
| Ensayo de hoy con las órdenes de la CLI | Copia; después se borra un registro, se añade otro y se retira una evidencia; se restauran bases y archivos. Resultado: sesión anterior 401, época nueva, el registro borrado sigue borrado, el añadido después no está, la evidencia sigue retirada y su fichero no vuelve | **E** |

Lo que una restauración pierde de forma inevitable: las concesiones posteriores a la copia (se vuelven a pedir) y los registros posteriores a la copia de dispositivos que no vuelvan a sincronizar.

### 4.3 Restaurar el proyecto Supabase

Dos casos que no se deben mezclar. **Con contenedores locales** (pila local de Supabase en esta máquina): procedimiento automatizado por `supabase/backup_restore.py` y ensayado (**E (Supabase local)**). **En el servicio gestionado**: procedimiento manual, sin herramienta, no ensayado y con varios puntos por confirmar en destino (**P**). Ningún proyecto gestionado existe hoy: el de la Unión Europea está preparado, no creado (manual de instalación, B.3).

Ejecutado en local el 20-dic-2026 (**E (Supabase local)**; `INFORME-TERRA-APERTA.md` §0.6 y §0.9): cinco migraciones desde cero y semilla, pgTAP 199 de 199, fin de semana con ese motor 50 ok, 0 fallos, 0 pendientes. Entre esas pruebas: copia y restauración por separado de base y archivos, incluida una copia **anterior al borrado de una evidencia**, que no se resucita. **Nada de esto vale para un servicio gestionado** (diferencias en `LIMITACIONES.md` A1).

La herramienta se endureció dos veces. Primera, tras dos fallos que halló Codex (§0.9): restaurar una copia sin su carpeta de archivos daba éxito y vaciaba los archivos en uso, y un diario con entradas que la base omite también daba éxito. Segunda, en esta revisión: (1) las comprobaciones que eran `assert` son ahora pruebas explícitas que lanzan `Refused` o `Failed`, y la herramienta se comporta igual con `python -O`; (2) el diario es **obligatorio** en `restore`; (3) existe un **bloqueo de reapertura** (`DO-NOT-REOPEN.json`); (4) cada restauración guarda una **copia del diario** aplicado y un registro; (5) se puede restaurar solo la base o solo los archivos (`--only db|files`). Las pruebas unitarias pasaron de 11 a 24.

#### Con contenedores locales (automatizado y ensayado)

**Herramienta:** `supabase/backup_restore.py`, solo para la pila local (usa `docker exec`; se niega si `SUPABASE_URL` no es `127.0.0.1`, `localhost` o `::1`). Lee `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` del entorno y nunca los imprime. **No cierra ni reabre el servicio: lo hace el operador.** Toda orden acepta `--state <carpeta>` (por omisión, `$BACKUP_RESTORE_STATE` y, si no existe, `~/.terra-aperta/restore/<proyecto>`): ahí viven el bloqueo, los registros de restauración y las copias de bloqueos retirados. Esa carpeta contiene identificadores de usuario y nombres de evidencias: protegerla como al propio diario.

| Orden | Qué hace |
|---|---|
| `python -m supabase.backup_restore backup <carpeta>` | La carpeta debe estar vacía. Escribe `bd.sql` (tablas de `public`, cuentas y sesiones de `auth`, filas de `storage.objects`), `archivos/` (bucket `evidencia`) e `inventario.json`, **el último** |
| `python -m supabase.backup_restore journal <archivo>` | Exporta el diario de retiradas (`sync_journal_since()`). **Guárdalo aparte de las copias** |
| `python -m supabase.backup_restore verify [<carpeta> [<diario>]]` | Solo lee. Con carpeta, comprueba la copia contra su inventario y, si se da, cada entrada del diario: `"state": "restorable"`. **Informa del bloqueo de reapertura y sale con código 1 mientras exista.** Sin carpeta, solo comprueba el bloqueo: es lo que debe ejecutar cualquier automatismo antes de reabrir |
| `python -m supabase.backup_restore restore <carpeta> <diario> [--only db\|files]` | Valida, restaura filas y archivos, reproduce el diario y comprueba el resultado contra el inventario. El diario es **obligatorio** |
| `python -m supabase.backup_restore clear-lock --i-have-reconciled` | Retira el bloqueo de reapertura tras conciliar a mano (ver «Bloqueo de reapertura») |

**Códigos de salida.** 0: hecho (`copied`, `exported`, `restorable`, `unlocked`, `restored`, `lock cleared`, `no lock`). 1: **NO REABRIR** (una retirada no se pudo conciliar, restauración parcial, o `verify` encontró el bloqueo). 2: rechazado antes de tocar nada, o tras dejar exactamente como estaba lo tocado (`"touched": false`, y `"undone": true` en el segundo caso). 3: fallo; si el destino se había tocado, se escribe el bloqueo. Cada comprobación es una prueba explícita: nada depende de `assert`.

**Inventario.** `inventario.json` lleva la huella SHA-256 de `bd.sql`, las filas contadas por tabla, la lista de objetos de evidencia y la huella de cada archivo. Se escribe el último: una carpeta sin inventario no es una copia. Si al copiar hay un objeto con fila y sin archivo, la copia falla (código 3) y no se escribe inventario. Una copia vacía legítima (cero evidencias) **sí** tiene inventario, con cero archivos; una copia que ha perdido la carpeta `archivos/evidencia` tiene un inventario que lista archivos que no están. Así se distinguen por lo que dice el inventario, no por lo que haya en la carpeta. Al restaurar se rechaza una copia con la carpeta ausente, un archivo de menos, un archivo cambiado o de otro tamaño, un archivo que el inventario no lista, un `bd.sql` distinto del inventariado, sin inventario o con un inventario mal formado (JSON ilegible, formato desconocido, ruta que sale de la copia, recuento que no es entero no negativo, nombre de tabla que no es `esquema.tabla`).

**Diario de evidencias.** El diario `withdrawals` tiene un tipo `evidence`: un disparador sobre `storage.objects` anota el nombre y la carpeta del dueño de cada objeto borrado. `sync_after_restore` devuelve `evidence_to_remove` (las evidencias borradas después de la copia). La herramienta las retira por la API de Storage, porque Storage prohíbe borrar filas por SQL.

**Por qué el diario es obligatorio.** La copia devuelve todas las tablas al momento de la copia, la de retiradas incluida: restaurar sin diario devolvería en silencio lo retirado desde entonces. Si no se retiró nada, se pasa un archivo que contenga `[]` (lo que `journal` exporta en ese caso). Omitir el argumento da código 2 antes de tocar nada. Lo que la herramienta **no puede saber** es si el diario se exportó demasiado pronto: exportarlo justo antes de restaurar.

**Procedimiento de copia (local).**
1. **Cierra el servicio al público.** Copiar con el servicio abierto puede dar filas y archivos de instantes distintos: el inventario detecta un objeto sin archivo, no un archivo escrito más tarde.
2. `python -m supabase.backup_restore backup <carpeta>` con una carpeta vacía. Salida esperada: `"state": "copied"`, con `objects` y `files` iguales. Si falla, no hay inventario y la carpeta no sirve: bórrala, corrige la causa y repite.
3. Reabre el servicio.
4. `python -m supabase.backup_restore journal <archivo>`: **a menudo** (tras cada retirada si se puede). Guarda cada exportación aparte de las copias y no sobrescribas las anteriores.

**Procedimiento de restauración (local).**
1. **Cierra el servicio al público** antes de empezar. Entre el intercambio de los archivos y la retirada de evidencias hay un intervalo en que una evidencia ya borrada existe de nuevo; todas las sesiones están cerradas en ese intervalo, pero el cierre es la garantía.
2. Tener la carpeta de la copia y un diario exportado **después** de la copia y **lo más reciente posible** (justo antes de restaurar).
3. `python -m supabase.backup_restore verify <carpeta> <diario>`. Debe responder `restorable`. Si responde otra cosa (incluido `locked`), no sigas (apartados «Diario defectuoso» y «Bloqueo de reapertura»).
4. `python -m supabase.backup_restore restore <carpeta> <diario>`. Lee la salida y el código de salida:

| Código | `state` | Qué significa | Qué hacer |
|---|---|---|---|
| 0 | `restored` | Todo cuadra: filas, archivos y contenido contra el inventario; diario reproducido; ninguna sesión abierta. Si había bloqueo, se ha retirado (`lock_cleared`) | Comprobar (paso 5) y reabrir |
| 2 | `refused` | No se ha tocado nada, o lo que se tocó se ha deshecho (`"undone": true`). `why` dice el motivo; `touched` es `false` | Corregir el motivo y repetir. El servicio sigue como estaba |
| 1 | `DO NOT REOPEN` | La copia está puesta, pero quedan retiradas sin conciliar (por ejemplo una evidencia que Storage no ha dejado retirar). `problems` las lista. **Se escribe el bloqueo de reapertura** | **No reabrir.** Corregir la causa y repetir `restore` con la **misma** copia y el **mismo** diario. Los archivos anteriores quedan en la carpeta de `previous_files` |
| 1 | `partial` | Restauración de una sola mitad (`--only`): filas y archivos pueden no coincidir. **Se escribe el bloqueo** | Ver «Restauraciones parciales» |
| 3 | `failed` | Fallo inesperado (Docker, disco, la propia herramienta). Si el destino se había tocado, `lock_written` | Tratar como «no reabrir» hasta entender la causa. No se sabe en qué punto quedó |

   Qué hace `restore`, en orden, y se detiene en lo primero que falla: (a) lee la copia contra su inventario y cada entrada del diario con las reglas de la base (tipo conocido, identificador, usuario con forma de UUID y obligatorio en retiradas de registro y de consentimiento, hora legible, sin la cadena `$journal$` que usa el SQL de reproducción), lee la lista de tablas de la base, construye el SQL y **abre el registro de la restauración**: código 2 sin una sola llamada que altere el destino; (b) deja los archivos de la copia **al lado** de los que están en uso y los comprueba allí por huella; (c) intercambia las carpetas por renombrado y, en **una** transacción, carga las filas, compara los recuentos con el inventario, reproduce el diario y falla si se omitió una entrada, si una retirada no quedó en vigor o si queda una sesión (si falla, se deshace el intercambio: código 2 con `undone`; si la transacción se confirmó pero no se puede leer su respuesta, **no** se deshace nada, porque filas y archivos discreparían: código 3 y bloqueo); (d) retira por la API las evidencias borradas después de la copia y compara filas, archivos y contenido con el inventario. Solo entonces responde `restored`.
5. Comprobar como en 4.2: una sesión anterior da `401`, la generación es nueva, lo retirado sigue retirado. Medido en el fin de semana: sesión abierta `401` y sesión cerrada tras la copia `401`; el plan posterior a la copia vuelve solo (`recuperados=1`); registros `7 → 7`.
6. Reabrir el servicio **solo** si la salida fue código 0 y `"state": "restored"`, y si `verify` sin carpeta responde `unlocked`.

**Registro de la restauración y copia del diario aplicado.** Toda restauración que supera la lectura inicial escribe `<estado>/restores/<hora>-<marca>/` con `journal.json` (el diario **tal como se leyó, byte a byte**) y `record.json` (huella SHA-256 de ese diario, sus entradas por tipo, huella del inventario, modo y resultado). Sirve para demostrar después qué retiradas se conciliaron. Si no se puede escribir el registro, la restauración se rechaza antes de tocar nada. Este registro **no sustituye** al diario original: conservar ambos.

**Bloqueo de reapertura.**
- *Cuándo se escribe.* En código 1 (`DO NOT REOPEN` o restauración parcial) y en código 3 si el destino se había tocado. No se escribe en el código 2. El archivo es `<estado>/DO-NOT-REOPEN.json` y lleva el motivo, la hora, el código de salida, el modo, el número de retiradas pendientes y de problemas, el nombre del registro de la restauración y la carpeta de archivos anteriores apartados. **Nunca** nombres, identificadores ni contenido de archivos.
- *Qué hace `verify`.* Lo informa y sale con código 1 mientras exista (`"state": "locked"`). Sin carpeta, solo comprueba el bloqueo.
- *Cómo se levanta.* (1) Una restauración **completa** posterior que responda `restored` lo retira por sí sola, y una copia del bloqueo va al registro de esa restauración. (2) `clear-lock --i-have-reconciled`, **solo** después de revisar a mano lo que el bloqueo dice (retiradas pendientes, carpeta de archivos anteriores, registro) y de comprobar que filas, archivos y retiradas coinciden. Sin el parámetro, la orden se rechaza. Deja una copia del bloqueo en `<estado>/cleared-locks/`.
- *Qué no se hace nunca.* Borrar `DO-NOT-REOPEN.json` a mano: se pierde la constancia de que había algo sin conciliar y de dónde estaban los archivos anteriores.

**Restauraciones parciales (`--only db` y `--only files`).** Pasan la misma validación previa de la copia y del diario. `--only db` no llama nunca al contenedor de Storage ni a su API; `--only files` no llama nunca a la base. Son una herramienta de **ensayo**, porque filas y archivos restaurados por separado pueden discrepar:
- Tras `--only db`: filas que apuntan a archivos que no están, y vuelven las filas de las evidencias retiradas después de la copia (Storage prohíbe borrarlas por SQL; solo la API de Storage, que también borra el archivo, las quita).
- Tras `--only files`: filas que apuntan a archivos que ya no existen y archivos sin fila; los archivos de las evidencias retiradas después de la copia quedan fuera de la carpeta puesta. Los archivos anteriores se **conservan aparte** (`previous_files`), no se borran.
- Por eso una restauración parcial **nunca** responde con un éxito simple: acaba en `"partial": true`, código 1 y bloqueo de reapertura. Solo una restauración completa que responda `restored`, o `clear-lock`, lo retira. Para una recuperación real, usar siempre la restauración completa.

**Diario defectuoso.** `verify` y `restore` rechazan el diario **entero** si una sola entrada no se puede reproducir (código 2, «nothing was touched»). No lo edites a mano para saltar la entrada: quitar una retirada es dejar que algo retirado reviva. Busca una exportación anterior íntegra o, si la base de origen sigue viva, vuelve a exportar con `journal`. Es un caso distinto de la **limitación conocida del diario antiguo**: retiradas que nunca se exportaron antes del incidente. Un diario así es válido, la herramienta lo acepta y **no puede detectar** lo que falta. Lo retirado y no exportado no se reproduce (`LIMITACIONES.md`).

**Ensayo y regresiones.**
- `python -m supabase.recovery_check <proyecto>` (pila local en marcha; copia desechable; necesita `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno). Mide el destino antes y después de cada intento (filas de cada tabla, sesiones, época, filas de evidencia y huella de cada archivo). Comprueba: rechazos con el destino idéntico (copia sin carpeta de archivos, con un archivo de menos, con uno cambiado, con uno de más, con filas cambiadas, sin inventario; diarios con hora ilegible, tipo desconocido, sin identificador, usuario que no es UUID, retirada de registro sin usuario, entrada que no es objeto o que no es JSON), un fallo intermedio con el intercambio ya hecho (deshecho), una restauración buena, el diario guardado con su huella, las dos mitades por separado (`--only files`, `--only db`) con el bloqueo que dejan, `clear-lock`, una restauración completa que lo levanta y una copia vacía con inventario. Total del ensayo final: (cifra del ensayo final: ver el acta). **E (Supabase local)**; el total anterior a esta revisión no vale para la herramienta actual.
- `tests/test_supabase_backup_restore.py`: **24** pruebas sin Docker, con las llamadas externas **sustituidas** (**simulado**). Comprueban que ante copia o diario malos no se hace ninguna llamada, que el diario es obligatorio, que el fallo intermedio deshace el intercambio, que una evidencia no retirada da «DO NOT REOPEN» con código 1 y que el bloqueo se escribe y se levanta como se describe arriba. (La lista exacta de lo que cubre cada prueba está en el archivo; este manual no la repite.)

**Control negativo (medido).** Restaurar con el diario vacío resucita la evidencia (`GET 200`); con el diario, sigue borrada (`GET 400`). El diario es lo que impide la resurrección: sin exportarlo antes, no hay protección.

**Límites declarados.** La rama «DO NOT REOPEN» está probada con la API sustituida, no con un fallo real de Storage (**simulado**). Las comprobaciones dentro de la transacción (omitidas, sin conciliar, recuentos, sesiones) están comprobadas por texto y por el fallo intermedio real. La herramienta no copia el esquema `atlas` (se reconstruye con migraciones y semilla). Una copia antigua conserva lo que después se retiró: caducarla a mano (4.4).

#### En el servicio gestionado (procedimiento manual, por confirmar en destino)

**Nada de lo anterior está automatizado ni acreditado para un servicio gestionado, y no existe ningún proyecto gestionado.** Esta tabla es lo que el código y los procedimientos previstos permiten afirmar; cada punto marcado «por confirmar en destino» solo puede resolverse con un proyecto real. **No apuntar `backup_restore.py` a un servicio gestionado**: se niega ante una `SUPABASE_URL` que no sea de esta máquina.

| Asunto | Local (automatizado) | Servicio gestionado |
|---|---|---|
| Base: copia | `pg_dump` por `docker exec` | Copias del proveedor (qué tipos, con qué frecuencia y hasta cuándo dependen del plan: **por confirmar en destino**) o `npx supabase db dump --linked` / `pg_dump` con una cadena de conexión que guarda el operador y nunca se sube al repositorio |
| Base: carga y borrado de tablas | Rol de superusuario | Si el rol que da el proveedor permite `set session_replication_role = replica` (carga con disparadores apagados) y vaciar las tablas de `auth` y `storage`: **por confirmar en destino** |
| Archivos de evidencia | Carpeta del contenedor de Storage, intercambiada por renombrado | Solo por la API HTTP de Storage (listar, descargar, subir, borrar) con la clave de servicio. No hay carpeta que renombrar: el paso «al lado y luego intercambiar» no tiene equivalente directo y la restauración de archivos **no es atómica** salvo que el destino ofrezca algo para ello (**por confirmar en destino**). En el motor Supabase la carga de evidencias está cerrada, de modo que en la práctica el contenedor debería estar vacío (**por confirmar en destino**) |
| Diario: exportar y reproducir | `journal` y `restore` | Las funciones SQL `public.sync_journal_since()` y `public.sync_after_restore()` son de las migraciones y valen por cualquier conexión SQL con el rol adecuado; el procedimiento no está ensayado en destino |
| Validación del diario e inventario | Sí | **No existen**: hay que comprobar a mano que el diario es el más reciente y que las filas y archivos son los de la copia |
| Bloqueo de reapertura | `DO-NOT-REOPEN.json` | **No existe**: el operador debe apuntar y respetar el «no reabrir» por su cuenta |
| Cerrar y reabrir el servicio | El operador | El operador, con lo que ofrezca el proveedor para pausar el proyecto o cortar el acceso público (**por confirmar en destino**). Retirar la configuración del sitio (`"engine": "none"`) apaga el **cliente**, no el servicio: quien tenga la clave publicable aún podría llamarlo |
| Disparador del diario sobre `storage.objects` y borrado de `auth.sessions` | Probados como `postgres` | `auth.sessions` y `storage.objects` pertenecen a otros roles: **sin probar** (**L**) |

Procedimiento previsto (**no ensayado en el servicio gestionado**; cada paso, **por confirmar en destino**):
1. Cerrar el acceso público de la manera que el proveedor permita y apuntar la hora.
2. Exportar el diario de retiradas del proyecto **en uso** (`select public.sync_journal_since();` con una conexión que lo permita) y guardarlo aparte de las copias. Si el proyecto ya no responde, usar la exportación más reciente que exista; lo retirado y no exportado no se podrá reproducir.
3. Cargar la copia de la base en el proyecto de destino (restauración del proveedor o `psql` con el volcado). Anotar si el proveedor admitió la carga tal cual.
4. Ejecutar `select public.sync_after_restore('<diario>'::jsonb);` con la clave de servicio: reproduce el diario, termina las sesiones, cambia la época y devuelve `evidence_to_remove`.
5. Retirar por la API de Storage cada evidencia de `evidence_to_remove` y, si había archivos en la copia, subirlos antes. Comprobar que no queda ninguna retirada sin conciliar.
6. Reabrir **solo** tras comprobar a mano: una sesión anterior da `401`, la época es nueva y lo retirado sigue retirado (como en 4.2). Si algo no cuadra, el servicio sigue cerrado.

El plan gratuito no incluye copias automáticas según lo documentado hasta ahora (`PRESUPUESTO.md`), **por confirmar en destino**: la copia es manual.

### 4.4 Precauciones (hallazgos de hoy)

- **`python -m lab reset` no borra el diario ni las evidencias** (`lab/store.py:reset()` solo elimina `*.sqlite*`). **E** hoy: tras un reinicio, un envío nuevo con el mismo identificador que uno retirado en la vida anterior pasó a `withdrawn` al hacer una copia y restaurarla, porque el diario antiguo se reprodujo sobre los datos nuevos. Con datos sintéticos: después de cada reinicio, mover `lab/data/retiradas.jsonl` a un archivo fechado y vaciar `lab/data/evidencias/`.
- **Reinicio entre copia y restauración.** Las bases restauradas llevan los resúmenes de los códigos antiguos; `cuentas-ensayo.json` lleva los nuevos. Guardar ese fichero junto a cada copia.
- **Las copias conservan lo que luego se retiró.** Una evidencia retirada sigue en las copias de archivos anteriores. El borrado verificable alcanza al almacén vivo; las copias antiguas hay que caducarlas a mano.

### 4.5 Copia local de fotos y notas (Observar)

Añadido el 20-dic-2026. Marcas de este apartado: **E (archivo)** si existe un archivo de resultados de navegador que lo acredite (se cita); **L** verificado por lectura; **P** pendiente. Teléfono: siempre emulado en esas pruebas.

**Para qué sirve.** Las fotos del seguimiento, las series de fotos, las notas libres y las series de Viriditas viven solo en este dispositivo: no se sincronizan ni entran en el paquete manual. La copia local es la única manera de guardarlas o de llevarlas a otro dispositivo. Está en Observar, bloque «Copia de lo que solo vive aquí» (en francés, el mismo bloque en `/fr/observer/`).

**Qué lleva y qué no.** Lleva, de la identidad en uso (invitado o cuenta): series de fotos, fotos (recodificadas, sin metadatos, lado máximo 1600 px), notas libres y series de Viriditas, con una suma SHA-256 del conjunto. **No lleva** la cuenta, las salidas, las visitas cerradas, los favoritos, los temas ni los compromisos: eso viaja por la sincronización o por el paquete manual de Mi mundo (§4.1). No toca nada del Cuaderno de Campo. La copia contiene fotos y notas en claro: guárdala solo donde decidas. La suma detecta daños, no una alteración intencionada (quien edite el archivo puede recalcularla).

#### Guardar la copia

1. Abre Observar con la **identidad cuyas fotos quieres guardar**: la copia lleva solo lo de la identidad en uso.
2. En «Copia de lo que solo vive aquí», pulsa «Descargar una copia». Se descarga `terra-aperta-copia-local-AAAA-MM-DD.json` (la fecha es la del día **local** del dispositivo, no la de UTC).
3. Aparece el mensaje «Copia descargada: <archivo>. Guárdala donde tú decidas; contiene tus fotos y notas.». Guarda el archivo fuera del navegador (disco, memoria externa). Si hay una cuenta de por medio, haz una copia por identidad.
4. Si el mensaje de identidad aparece («La identidad ha cambiado mientras se completaba la operación. No se ha guardado nada.»), nada se descargó: repite con una sola pestaña activa.

Comprobación: abrir la copia en un perfil limpio y ver en la vista previa los `+` esperados. **E (archivo)** `tests/e2e/resultado-observar.json`, paso O6 («copia local descargada», «perfil limpio: vista previa muestra «+»», «tras añadir la copia… están en el perfil limpio»).

#### Restaurar una copia (en este dispositivo o en otro)

1. Lleva el archivo al dispositivo de destino por un medio tuyo. No hay envío a ningún servidor.
2. Abre Observar con la **identidad de destino**. La copia no nombra la cuenta: lo que se añada pasa a la identidad vigente (**L**, `buildCopy` no la incluye; **E (archivo)** `resultado-observar-aislamiento-copias.json` I1: una cuenta puede importar una copia con los mismos identificadores que el invitado sin colisión).
3. Pulsa «Abrir una copia» y elige el archivo.
4. **Antes de escribir nada** se lee la copia entera y se enseña una vista previa por tipo (series de fotos, fotos, notas libres, series de Viriditas): `+n` se añade, `=n` coincide exactamente con lo que ya hay, `!n` es un conflicto, más «Elementos rechazados por no cumplir el formato: n». Cada foto se decodifica de verdad antes de ofrecerse y pasa por una lista blanca de segmentos JPEG en todo el archivo (cabecera JFIF, perfil de color `ICC_PROFILE` que añade Edge, tablas, cabecera de imagen y barridos): comentarios, Exif, IPTC, otros segmentos y bytes tras el final se rechazan (**E (archivo)** `resultado-observar-integridad.json`, comentario JPEG). **Sin hacer:** límites conjuntos de tamaño de la copia y recodificación al importar.
5. Si la copia no se puede leer, la página lo dice y no añade nada; **no repara** nada:
   - «Ese archivo no es una copia de Terra Aperta.» (no es JSON)
   - «Ese archivo no es una copia local de Terra Aperta.» (esquema distinto)
   - «La copia está alterada o incompleta: su suma de comprobación no coincide. No se añade nada.»
   **E (archivo)** `resultado-observar.json` O6 («copia alterada rechazada con aviso de suma de comprobación»); `resultado-observar-aislamiento-copias.json` C1 (fotos falsas, JPEG corrupto, miniatura dañada, foto huérfana y duplicados se rechazan y la vista previa no promete de más).
6. Pulsa «Añadir a este dispositivo» o «Cancelar». Al terminar: «Copia añadida: X series de fotos, Y fotos, N notas y V series de Viriditas nuevas.» y, si los hubo, «Se han dejado sin sobrescribir C conflictos.». El éxito de notas y series de Viriditas se anuncia **solo cuando la escritura está en disco** (`commitDurable`, `docs/plataforma.js`). Si esa escritura falla, el aviso es: «Copia añadida solo en parte: … Las notas y las series de Viriditas de la copia NO se han guardado. Vuelve a abrir la copia para añadirlas: lo ya guardado no se duplica.» (**E (archivo)** `tests/e2e/resultado-observar-integridad.json`, restauración parcial). **Una escritura solo en memoria nunca se da por duradera** (`INFORME-TERRA-APERTA.md` §0.8, B): si no hay IndexedDB ni `localStorage` (por ejemplo, la base `terra-aperta` bloqueada y la sonda de `localStorage` rechazada), `commitDurable` rechaza, el cambio se retira de memoria y el aviso dice exactamente lo guardado («Copia añadida solo en parte: … guardadas. Las notas y las series de Viriditas de la copia NO se han guardado…», `role=alert`; con una copia solo de notas, «0 series de fotos y 0 fotos guardadas»). No se borra ningún dato previo. Cuando vuelve el almacenamiento, la misma copia se ofrece de nuevo y se añade una sola vez (**E (archivo)**, español y francés, aserciones tras recargar). **Límite:** probado con el bloqueo simulado de Codex, no con un navegador en modo privado real ni con el disco lleno de verdad.
7. Una segunda importación de la misma copia da todo `=` y ningún conflicto (**E (archivo)** `resultado-observar-aislamiento-copias.json` C2). Tras un «Copia añadida solo en parte», el segundo intento añade solo lo que faltó y no duplica (**E (archivo)** `resultado-observar-integridad.json`).

#### Qué pasa en un conflicto: nunca se sobrescribe

- Un conflicto es un elemento de la copia con **el mismo identificador y distinto contenido** que otro que ya existe en el dispositivo. Se deja **fuera**: lo que hay no se toca, lo de la copia no entra. Una foto cuya serie está en conflicto también se cuenta como conflicto. Las series de Viriditas con el mismo código y visitas distintas son conflicto, y la hora del día entra en la comparación: dos series con las horas intercambiadas son conflicto (**E (archivo)** `resultado-observar-aislamiento-copias.json` C2: «no sobrescribe ni pierde serie, nota ni visitas de Viriditas»; el mensaje y la regla, en francés también).
- No hay una herramienta que fusione dos versiones. Si prefieres la versión de la copia: descarga **antes** una copia del dispositivo (para no perder la que hay), borra el elemento en conflicto del dispositivo (el borrado pide confirmación) y vuelve a abrir la copia. Si prefieres la del dispositivo, no hagas nada.
- Una copia añadida no cambia lo que ya existía, ni siquiera en elementos idénticos (`=`).

#### Mensaje `copy_stale`

- **Texto:** «Este almacén ha cambiado mientras mirabas la vista previa: no se ha añadido nada. Vuelve a abrir la copia.» (en francés: «Ce stockage a changé pendant l’aperçu : rien n’a été ajouté. Rouvre la copie.»).
- **Cuándo ocurre:** (1) entre la vista previa y «Añadir a este dispositivo», el almacén ya tiene un elemento con un identificador que la vista previa daba por nuevo (por ejemplo, otra pestaña lo creó); (2) la vista previa daba por presentes series que ya no están o han cambiado: otra conexión borró la serie, o la sustituyó por otra con el mismo identificador. En ese caso `putAtomic` vuelve a leer esas series **dentro de la misma transacción** que añade las fotos y, si faltan o ya no son el mismo registro, aborta sin añadir nada (**E (archivo)** `resultado-observar-integridad.json`, caso A de `INFORME-TERRA-APERTA.md` §0.8, en español y francés; tras recargar, `series=0, fotos=0` y la serie nueva intacta). **Límite:** se compara el registro entero de la serie; un cambio en las fotos ya existentes de esa serie no invalida la copia. La escritura de series y fotos usa `add` en una sola transacción (`putAtomic`, `docs/seguimiento.js`): si cualquier identificador ya existe, falla con `ConstraintError`, **no se añade nada** y se muestra este mensaje (**E (archivo)** `resultado-observar-aislamiento-copias.json` C4: sale `copy_stale`, no «sin espacio»).
- **Qué hacer:** cierra las demás pestañas de Terra Aperta, vuelve a abrir la copia y mira la nueva vista previa; ahora esos elementos aparecerán como `=` o `!`. No se pierde ni se sobrescribe nada.
- Otros fallos de escritura muestran «No queda espacio suficiente en este dispositivo. No se ha guardado. Descarga una copia y borra fotos antiguas antes de seguir.». Si el almacén cambió mientras mirabas la vista previa, el aviso es otro («Este almacén ha cambiado mientras mirabas la vista previa: no se ha añadido nada. Vuelve a abrir la copia.»). **E:** la restauración con el espacio agotado a mitad está probada (paso C3 de `tests/e2e/observar_aislamiento_copias.mjs`): aviso de error, sin serie huérfana ni pérdidas. Guardar una foto nueva sin espacio sigue sin prueba (`documentacion/LIMITACIONES.md` B).
- Las notas y las series de Viriditas de la copia se escriben **después** de series y fotos, en el almacén de campo (`terra-aperta.field.v1`). Si falla ahí, las fotos ya están añadidas, pero el aviso lo dice («Copia añadida solo en parte…», 4.5 paso 6) y un segundo intento no duplica (**E (archivo)** `resultado-observar-integridad.json`).
- **Guardar una foto nueva con el almacenamiento agotado: sin prueba.** Codex midió que con una cuota simulada de 1024 bytes la foto se guardó igualmente: el límite anunciado no produjo rechazo (`documentacion/LIMITACIONES.md` B1).

#### Borrar una serie y añadir una foto a la vez

Desde el 20-dic-2026, borrar una serie y sus fotos va en **una sola transacción** sobre los dos almacenes, y comprobar que la serie existe y añadir la foto también. Si otra pestaña borró la serie mientras se añadía una foto, el aviso es «Esa serie ya no existe en este dispositivo. No se ha guardado la foto.» y no queda ninguna foto huérfana (**E (archivo)** `resultado-observar-integridad.json`: borrado concurrente y alta en serie borrada).

#### Restaurar en otro dispositivo, en resumen

Descarga en el primero → lleva el archivo → abre Observar en el segundo con la identidad que corresponda → «Abrir una copia» → revisa `+`, `=` y `!` → «Añadir a este dispositivo». Las fotos son propias de cada dispositivo; la copia no las sincroniza después.

### 4.6 Reproducir una exportación de cobertura

Añadido el 20-dic-2026. Sirve para comprobar, fuera del navegador, la tabla y el manifiesto que descarga la página **Análisis** (cobertura publicada de agua). **No sirve** para la exportación «Mis visitas» (sección «Mis visitas» de Análisis, esfuerzo propio): esa depende de las visitas guardadas en el dispositivo y su manifiesto lleva la hora de creación; de ella solo se puede comprobar que la suma SHA-256 de `mis-visitas.csv` coincide con `csv_sha256` del manifiesto.

1. En Análisis (`/analisis/`), elige la revisión (la fecha de conocimiento) y el modo, y pulsa descargar. Se descargan `cobertura.csv`, `hg103.csv` y `manifiesto.json`. El manifiesto lleva el campo `reproduce` con la orden exacta, por ejemplo `python -m terra.platform.export 2026-12-19 2 --mode published`.
2. Desde la raíz de la candidata:

   ```powershell
   python -m terra.platform.export <fecha> <revisión> --mode published
   ```

   o `--mode observed`. Opciones: `--docs docs` (por defecto) y `--out DIR` (por defecto `exportacion`). Escribe `cobertura.csv`, `hg103.csv` y `manifiesto.json` en esa carpeta y no necesita red.
3. Modos: `published` toma la revisión pedida tal como se publicó; `observed` toma la última revisión que describe el mismo periodo observado, correcciones posteriores incluidas.
4. Comprueba: `cobertura.csv` y `hg103.csv` deben ser idénticos, byte a byte, a los descargados; `manifiesto.json` debe tener el mismo contenido y el mismo orden de claves (la prueba lo compara tras volver a serializarlo, no byte a byte), y la suma SHA-256 de cada archivo debe coincidir con la del manifiesto (`csv_sha256` y `files`). La comprobación interna del manifiesto es `evaluated + no_data + excluded = total` en cada fila.
5. Errores: si la fecha o la revisión no existen, la orden escribe `no revision <fecha> r<n>` en la salida de error y termina con código 2. Las revisiones disponibles hoy son 2026-12-18 r1 y 2026-12-19 r1 y r2 (`docs/ediciones/index.json`).

Acreditación: `tests/test_export.py` (todas las revisiones y los dos modos, contra el código de la página; **L**, sin archivo de resultados); `tests/e2e/analisis.mjs` A2 («published» y «observed»; **E (archivo)** `tests/e2e/resultado-analisis.json`). Límite: lo que se reproduce es la tabla a partir de las ediciones ya publicadas en `docs/ediciones`; no comprueba que las ediciones sean correctas.

---

## 5. Recuperación ante incidentes

### 5.1 Base restaurada a un punto anterior

| | |
|---|---|
| Síntoma | Hubo que restaurar una copia. Los dispositivos tienen cursores y revisiones de una historia que ya no existe |
| Qué hace el sistema | El servidor termina todas las sesiones y cambia la época. Cada cliente, al entrar y sincronizar, detecta la época nueva (`SyncClient._pull()`), aparta lo que conocía (`rebase()`), relee una instantánea, reencola lo que la base perdió (`recover()`) y lo envía en la misma sincronización |
| Qué hacer | 1. Restaurar como en 4.2 (laboratorio) o 4.3 (pila local de Supabase: no reabrir hasta código 0 y `restored`). 2. Avisar a cada persona de que debe entrar de nuevo. 3. Pedir que sincronice cada dispositivo que tuviera cambios. Nadie edita nada a mano |
| Qué no vuelve | Lo borrado o retirado (prevalece el diario). Lo de tipos que el dispositivo ya no tiene permitido sincronizar |
| Cómo comprobar | En cada dispositivo: cero pendientes tras sincronizar; en el estado de la cuenta, `restored` y `recovered` aumentan. En el servidor: 4.2 |
| Casos dudosos, sin prueba propia | Dos dispositivos que recuperan el mismo registro; un conflicto pendiente durante la reconciliación; un registro que el dispositivo conocía borrado y la copia tiene vivo |
| Acreditación | `tests/r2_cliente.test.js` (R2-I13) **E**; fin de semana «recuperación automática» **E (informe)**; servidor, 4.2 **E** |

### 5.2 Dispositivo sin cuota de almacenamiento

Hay tres almacenes y cada uno falla de forma distinta.

| Almacén | Qué ocurre | Qué hacer | Acreditación |
|---|---|---|---|
| Caché del trabajador de servicio | La página fresca se sirve igual; la copia no se guarda y el error de cuota se silencia (`docs/sw.js`, manejador `fetch`). Una instalación con la cuota llena fracasa entera y la versión anterior sigue intacta | Nada urgente: se pierde la lectura sin red de las páginas nuevas | `tests/sw.test.js`, casos 6 y 16 **E** |
| Descarga de una salida | `downloadAllowed()` la rechaza si el navegador no informa de la cuota o si no cabe dejando libre la mitad de la cuota del origen. Si falla al escribir, se borra esa descarga a medias. No se pierde nada más | En Mi mundo, quitar descargas que ya no hagan falta y repetir | `tests/platform.test.js` (reserva) **E** |
| IndexedDB o `localStorage` | `put()` falla; aparece un aviso permanente: «El último cambio no se ha podido guardar en este dispositivo. Exporta un paquete desde Mi mundo antes de cerrar esta página.» El cambio sigue en la memoria de esa pestaña | 1. No cerrar la pestaña. 2. Exportar el paquete. 3. Copiar a mano notas y series de Viriditas: el paquete no las lleva. 4. Liberar espacio. 5. Recargar | `tests/e2e/dos_pestanas.mjs` P9 y P11 **E (informe)**, con fallo inducido |

Cómo comprobar: tras recargar, `TerraAperta.backend` es `indexeddb`, `TerraAperta.writeError` es nulo y lo exportado está en Mi mundo. Si falta algo, importar el paquete: hay vista previa y se puede deshacer.

### 5.3 Conflicto de edición

| | |
|---|---|
| Síntoma | En Mi mundo, bajo la sincronización, una lista de conflictos con las dos versiones de cada registro |
| Causa | El mismo registro se cambió en dos dispositivos sin conexión, o se cambió aquí algo que allí se borró |
| Qué hace el sistema | Conserva ambas versiones (`st.conflicts`), saca el cambio de la cola y no pisa la versión local hasta que la persona decida |
| Qué hacer | Elegir en cada uno: conservar la mía (se reenvía sobre la revisión del servidor) o conservar la otra (se acepta tal cual) (`SyncClient.resolve()`) |
| Cómo comprobar | La lista de conflictos queda vacía; el registro pasa a «sincronizado»; el otro dispositivo muestra la misma versión tras sincronizar |
| Acreditación | `tests/test_lab.py`, `Sync.test_round_trip_retry_conflict_delete` **E**; `tests/r2_cliente.test.js` y `tests/sync_regresiones.test.js` **E**; prueba H **E (informe)** |

Un rechazo no es un conflicto: lo que el servidor rechaza por no cumplir el contrato aparece aparte, con su motivo, y no bloquea el resto. Se corrige el dato y se vuelve a guardar.

### 5.4 Pérdida de sesión

| Causa | Qué se ve | Qué hacer |
|---|---|---|
| Se cerró sesión o se cambió de cuenta en otra pestaña | La pestaña se recarga sola en la identidad vigente | Nada |
| Sesión revocada (`python -m lab revoke CUENTA`) o base restaurada | «Acceso revocado» en el panel de sincronización; la cuenta sigue mostrada | Pulsar «Cerrar sesión» y entrar de nuevo con la misma cuenta |
| Reinicio de los datos de ensayo | El código antiguo se rechaza | `python -m lab accounts` muestra los nuevos |
| Supabase: credencial de refresco caducada o revocada | La llamada falla en `SupabaseTransport.fresh()` | Entrar de nuevo (**P**) |
| Supabase: contraseña olvidada | «He olvidado la contraseña» (`SupabaseTransport.recover()`) pide un enlace por correo. La respuesta es la misma exista o no la cuenta. El enlace vuelve a «Mi mundo» y la página pide una contraseña nueva de 12 caracteres como mínimo (`setPassword()`); la antigua deja de valer y los datos de la cuenta siguen ahí | Pedir el enlace; si el correo no llega, ver 5.8. Ensayado en una pila **local** con la configuración gestionada (**E (archivo)** `tests/resultado-gestionado-local.json`); en el servicio gestionado, **P** |

Qué pasa con los datos: el almacén de la cuenta (`terra-aperta.field.v1@<cuenta>`) y su cola (`terra-aperta.sync.v1:<cuenta>`) quedan bajo sus claves, inaccesibles sin esa sesión. Sin sesión solo se ve y se exporta lo que nunca se ligó a una cuenta. Al volver a entrar con la misma cuenta reaparecen y lo pendiente se envía.

Cómo comprobar: el número de pendientes antes de perder la sesión es el mismo al volver a entrar, y baja a cero tras sincronizar.

Acreditación: `tests/sync_regresiones.test.js` (C1, C2) **E**; `tests/test_lab.py`, `Sync.test_authorization_on_server` **E**; prueba H, H9 y H10 **E (informe)**; hoy, una credencial tras cerrar sesión y otra tras restaurar devuelven 401 **E**. La revocación por sesión de Supabase solo está escrita (**L**).

### 5.5 Actualización del trabajador de servicio con datos sin enviar

| | |
|---|---|
| Qué ocurre | La versión nueva instala su conjunto completo, se activa, borra los conjuntos de otras versiones y toma el control de las pestañas abiertas (`docs/sw.js`, `install` y `activate`) |
| Qué no toca | IndexedDB (salidas, visitas, colas por cuenta, sesión), `localStorage` (sello y favoritos), la caché de páginas visitadas y las descargas |
| Consecuencia | Lo pendiente sigue pendiente y se envía en la siguiente sincronización. La pestaña abierta sigue con el programa que cargó hasta la siguiente navegación |
| Si la actualización se corta | No queda conjunto a medias: la instalación fracasa y la versión anterior sigue completa |
| Qué hacer | Nada. Si una página se ve incoherente, recargar una vez |
| Cómo comprobar | En Mi mundo, el mismo número de pendientes antes y después. En las herramientas del navegador: IndexedDB → `terra-aperta` → `kv` → clave `terra-aperta.sync.v1:<cuenta>`, campo `queue` |
| Acreditación | Cachés e instalación cortada: `tests/sw.test.js` **E**. Cola intacta tras reiniciar el navegador sin red: prueba H, H3–H4 **E (informe)**. Cola intacta tras una actualización: **L**, sin prueba específica |

Precaución para quien publique una versión que cambie el formato del almacén local: las dos migraciones existentes (`hydrate()` desde `localStorage`, `splitLegacyStore()`) escriben, confirman y releen antes de borrar el original. La base IndexedDB está en la versión 1 y no hay camino previsto para una versión 2 (**P**).

### 5.6 Revocación de consentimiento

Son tres permisos distintos y cada uno se retira por separado.

| Qué se retira | Cómo | Efecto | Acreditación |
|---|---|---|---|
| Consentimiento científico para una campaña | `consent()` con `grant: false` (`lab/gateway.py`) | El agregado y la exportación dejan de contar los envíos de esa persona en esa campaña desde la siguiente consulta. Un envío nuevo se rechaza (403) hasta una reactivación expresa (`reactivate: true`). Reenviar un envío antiguo devuelve el mismo recibo y no cambia nada. Se anota en el diario | `tests/test_r2.py`, `ConsentIsNotReactivatedByAResend` (tres pruebas) **E**; fin de semana «Ciencia» **E (informe)** |
| Autorización de publicar un envío | `set_publish()` con `publish: false` | Ese envío deja de contar en el agregado. No toca el consentimiento científico. Se anota en el diario | `tests/test_r2.py`, `PublicationRefusedIsNotCounted` **E** |
| Un envío concreto | `withdraw()` | Estado `withdrawn`; no se puede revisar ni contar. Se anota en el diario | `tests/test_lab.py`, `Gateway.test_full_cycle` **E** |
| Permiso de sincronizar un tipo de dato | Desmarcar la casilla en Mi mundo (`SyncClient.allow(kind, false)`) | Lo que esperaba de ese tipo se cancela y no sale. Lo que la cuenta ya tiene en el servidor **no** se borra: para eso hay que borrar cada elemento | `tests/r2_cliente.test.js` (R2-C5) **E** |

Qué hacer como operador: nada; el efecto es inmediato. Cómo comprobar: pedir el agregado antes y después; buscar la línea en `lab/data/retiradas.jsonl`; hacer copia, restaurar y comprobar que sigue retirado.

Límites que hay que decir a la persona: una exportación ya descargada por coordinación no se puede recuperar (el manifiesto lleva su fecha); las copias de seguridad anteriores conservan el dato hasta que caduquen.

En Supabase (`gw_consent()`, `gw_set_publish()`, `gw_withdraw()`): las mismas reglas, **L**. El conjunto pgTAP pasó entero en local (199 de 199); no consta qué pruebas cubren estas tres funciones. La carrera de dos reenvíos simultáneos del mismo envío (`gw_submit`) se reprodujo con dos transacciones reales (5 de 7) y quedó corregida con `pg_advisory_xact_lock` por identificador (7 de 7; `python -m supabase.concurrency_check <contenedor>`, **E (Supabase local)**).

### 5.7 Borrado de evidencias

| | |
|---|---|
| Qué hace la persona | Retira la evidencia desde el panel del laboratorio |
| Qué hace el sistema | `lab/evidence.py:withdraw()`: marca la fila `withdrawn`, borra el fichero y anota en el diario. `read()` deniega cualquier enlace a una evidencia que no esté guardada |
| Cómo comprobar | `GET /storage/v1/mine` muestra `withdrawn`; el fichero no existe en `lab/data/evidencias/`; el enlace anterior devuelve 401; tras `restore-files` desde una copia anterior, el fichero no vuelve |
| Subidas interrumpidas | `python -m lab clean` elimina las que llevan más de diez minutos sin completarse |
| Lo que el borrado no alcanza | Las copias de archivos anteriores a la retirada (4.4) y los ficheros huérfanos tras un reinicio (4.4) |
| Acreditación | Ensayo de hoy **E**; fin de semana «Operación» y almacenamiento **E (informe)** |

En Supabase: el propietario borra su objeto (política `evidencia_delete_own`, **L**). El contenedor `evidencia` no es público y una petición anónima se rechaza (**E (Supabase local)**). El borrado de un objeto entra en el diario `withdrawals` con el tipo `evidence`, por un disparador sobre `storage.objects` (**E (Supabase local)**; en un servicio gestionado, **P**). Restaurar una copia anterior al borrado trae de vuelta la fila y el archivo; `sync_after_restore` los señala en `evidence_to_remove` y la herramienta los retira (4.3; **E (Supabase local)**). No hay limpieza de subidas interrumpidas (**L**). La clave de servicio puede leer el contenedor (**L**).

**La carga directa de evidencias está cerrada en Supabase.** No hay política de inserción en `storage.objects` (`supabase/migrations/20261219000004_storage.sql`): Storage comprueba tamaño y tipo declarado, nunca los bytes, y se midió que antes un usuario autenticado subía a su carpeta un JPEG con Exif y recibía `HTTP 200`. Tampoco hay comprobación de Exif ni de otros segmentos en el servidor. **Requisito no cumplido en ese motor:** el laboratorio con Supabase no puede subir evidencias. Falta una decisión de arquitectura (qué componente inspecciona en el servidor y custodia la clave de servicio fuera del entorno del operador). Hasta entonces, no reabrir la carga.

### 5.8 Otros incidentes

| Incidente | Qué hace el sistema | Qué hacer | Acreditación |
|---|---|---|---|
| Cursor caducado tras compactar | El servidor responde 410; el cliente relee una instantánea sin tocar la cola | Nada | `tests/sync_regresiones.test.js` **E**; hoy, 410 tras `/__lab/compact` **E** |
| Servicio de sincronización caído | El cliente muestra el servicio caído; la cola se conserva; se reintenta al abrir, al volver la red o al pulsar | Arrancar el servicio. El sitio estático sigue funcionando | Fin de semana «Sábado» **E (informe)** |
| Respuesta perdida tras guardar | El reintento lleva el mismo `op_id` y el servidor responde `duplicate` | Nada | `tests/test_lab.py` **E**; hoy **E** |
| Identidad de ensayo perdida | Los códigos solo están en `cuentas-ensayo.json` | Restaurar ese fichero de una copia o reiniciar los datos | **L** |
| Proyecto Supabase pausado por inactividad | La sincronización falla; la cola se conserva | Reanudar el proyecto desde el panel del proveedor | **P** |
| El generador diario falla | `docs/` queda como estaba | Leer el registro de la ejecución; relanzar a mano | **L** |
| Versión pública defectuosa | — | Revertir la fusión (manual de despliegue, B.2, paso 9) | **P** |
| Copia local alterada, de otro formato o con conflictos | Se rechaza (esquema o suma de comprobación) o los conflictos se dejan sin sobrescribir, y se dice | Ver §4.5 | `tests/e2e/resultado-observar.json` O6 y `resultado-observar-aislamiento-copias.json` C1–C2 **E (archivo)** |
| `copy_stale` al restaurar una copia | No se añade nada; mensaje «Este almacén ha cambiado mientras mirabas la vista previa» | Cerrar otras pestañas y volver a abrir la copia (§4.5) | **E (archivo)** `resultado-observar-aislamiento-copias.json` C4 |
| Falla la escritura de notas y series de Viriditas al restaurar | Series y fotos ya añadidas; aviso «Copia añadida solo en parte: …» | Volver a abrir la copia y añadir: lo ya guardado no se duplica (§4.5) | **E (archivo)** `resultado-observar-integridad.json` |
| Una escritura de la copia ocurre sin IndexedDB ni `localStorage` | Aviso «Copia añadida solo en parte…» con lo exactamente guardado; nada falso de éxito | Cuando vuelva el almacenamiento, volver a abrir la copia y añadir: no se duplica (§4.5) | **E (archivo)** `resultado-observar-integridad.json` (§0.8 B); no probado en modo privado real |
| La serie de una copia se borra o se sustituye entre la vista previa y la aplicación | `copy_stale`; no se añade nada | Volver a abrir la copia (§4.5) | **E (archivo)** `resultado-observar-integridad.json` (§0.8 A) |
| Otra pestaña borra una serie mientras se añade una foto | «Esa serie ya no existe en este dispositivo. No se ha guardado la foto.»; ninguna foto huérfana | Nada (§4.5) | **E (archivo)** `resultado-observar-integridad.json` |
| Espacio agotado a mitad de restaurar una copia | Aviso de error; no se añade nada (probado, paso C3) | Liberar espacio y volver a abrir la copia (§4.5) | **E** |
| Existe `DO-NOT-REOPEN.json` en la carpeta de estado | `verify` sale con código 1 y dice `locked` | No reabrir. Leer el bloqueo, conciliar a mano y levantarlo como en 4.3 («Bloqueo de reapertura»); nunca borrar el archivo | **E (Supabase local)** (`recovery_check`); **simulado** (`tests/test_supabase_backup_restore.py`) |
| No llega el correo de invitación o de recuperación (servicio gestionado) | La persona no recibe el enlace; la página dice lo mismo exista o no la cuenta | Comprobar la carpeta de no deseados y esperar: el remitente integrado del proveedor tiene límites por hora bajos y está pensado para pruebas (cifras exactas: **por confirmar en destino**). Si se repite, la decisión sobre un SMTP propio es de Pablo (manual de instalación, B.3) | **P**; en local, el correo se capturó en el buzón de pruebas |
| Hay que apagar la sincronización del sitio | Ninguna petición sale hacia el proyecto | Poner `"engine": "none"` en `terra/platform/servicio.json` y regenerar con `python -X utf8 -m terra.platform` (manual de instalación, «Vuelta atrás»). Los datos locales siguen en cada dispositivo | **L** el efecto en el cliente (`serviceOf()` en `docs/plataforma.js`); el procedimiento completo, **no ensayado** |

---

## 6. Antes de dar por cerrado un incidente

1. La comprobación del apartado correspondiente da lo esperado.
2. `python -m unittest` y las pruebas de Node siguen en verde.
3. `GET /__lab/counts` es coherente con lo esperado y los envíos de la pasarela no han cambiado por sincronizar.
4. Queda anotado qué se perdió, si algo, y a quién se avisó.
5. Si el incidente destapó un caso sin prueba, se añade la prueba antes de cerrar.
