# Terra Aperta · Arquitectura de la candidata local

Fecha: 20-dic-2026. Ámbito: `naturaleza/terra-aperta-candidata`, rama `feat/terra-aperta-platform`. Este documento describe lo que el código hace, citando archivo y función. Lo que no está en el código figura como **pendiente**.

**Estado real.** Nada está publicado: todo corre en `127.0.0.1` con datos sintéticos. La capa de sincronización, identidad y consentimiento (llamada «R2» por la segunda revisión independiente que la cerró) está probada sobre SQLite. El motor Supabase (cinco migraciones, semilla y dos archivos de pruebas pgTAP) se ha **ejecutado en local el 20-dic-2026, en una copia desechable**, tras actualizar Pablo Docker Desktop (motor 29.10.2): CLI de Supabase 3.7.0 por `npx`, PostgreSQL 15.20 con PostGIS 3.3; migraciones desde cero y semilla, permisos por fila en 13 de 13 tablas de `public`, bucket `evidencia` no público, pgTAP 199 de 199 y fin de semana con ese motor 50 ok, 0 fallos, 0 pendientes (`INFORME-TERRA-APERTA.md` §0.6). **No acredita un Supabase gestionado** (lista de diferencias en `LIMITACIONES.md` A1). **Requisito no cumplido en ese motor: la carga de evidencias por el usuario está cerrada** (sin política de inserción en `storage.objects`), porque Storage no inspecciona los bytes y se midió que antes aceptaba un JPEG con Exif; el laboratorio con Supabase no puede subir evidencias, y falta una decisión de arquitectura sobre qué componente inspecciona en el servidor (§6, §7, §13). **SQLite no acredita PostGIS, permisos ni Storage.**

Los archivos de interfaz (`docs/plataforma.js`, `docs/atlas.js`, `docs/sw.js`, `terra/platform/pages.py` y las páginas generadas) se están modificando durante esta misma sesión. Por eso se citan funciones y no números de línea, y las medidas llevan hora.

Leyenda de comprobación, usada en todo el documento: **E** ejecutado en local · **L** verificado por lectura · **P** pendiente (no está en el código o no se ha ensayado).

## Siglas y términos

| Término | Significado |
|---|---|
| API | Interfaz de programación: las direcciones a las que un programa pide o envía datos |
| CLI | Interfaz de línea de órdenes |
| EXIF | Bloque de metadatos de una fotografía (cámara, fecha, a veces posición) |
| HMAC | Código de autenticación de mensajes calculado con una clave secreta |
| IndexedDB | Base de datos del navegador, por origen |
| JSON | Formato de texto para datos estructurados |
| JWT | Testigo de sesión firmado (*JSON Web Token*) que emite el servicio de identidad |
| pgTAP | Marco de pruebas unitarias para PostgreSQL |
| PostGIS | Extensión espacial de PostgreSQL |
| R2 | Segunda revisión independiente y, por extensión, la capa de sincronización, identidad y consentimiento que corrigió |
| RLS | Seguridad por fila (*row-level security*) de PostgreSQL |
| RPC | Llamada a una función de la base a través de la API |
| SHA-256 | Función resumen criptográfica; aquí identifica contenido |
| SQL | Lenguaje de consulta de bases de datos relacionales |
| Storage | Servicio de archivos de Supabase |
| WSL | Subsistema de Windows para Linux, del que depende Docker Desktop |
| SMTP | Protocolo de envío de correo (aquí, el servidor de correo de prueba local) |
| Origen | Esquema, nombre de máquina y puerto de una dirección web. El navegador separa por origen el almacenamiento, las cachés y los trabajadores de servicio |
| Trabajador de servicio | *Service worker*: programa del navegador que intercepta peticiones y sirve copias guardadas |
| Lápida | Registro borrado que se conserva vacío para que el borrado no se deshaga |
| Época | Generación de la base de sincronización; cambia en cada restauración |

---

## 1. Componentes y fronteras

Hay tres piezas ejecutables y una cuarta, ajena, que solo se enlaza. Se separan por **origen**, por **almacenamiento** y por **compilación**.

| | Compilación pública | Laboratorio sintético | Motor Supabase | Cuaderno de Campo real |
|---|---|---|---|---|
| Qué es | Sitio estático de lectura, instalable | Copia de la pública más banda, pasarela, sincronización y datos ficticios | Segundo motor del mismo contrato sobre PostgreSQL | Aplicación independiente |
| Compilación | `python -m terra` o `python -m terra.platform` → `docs/` | `python -m lab build` → `lab/build/` | `supabase/migrations/*.sql`, `seed.sql`, `config.toml` | Fuera de este repositorio |
| Origen en local | `http://127.0.0.1:8765` (`lab/server.py`, clase `Public`) | `http://127.0.0.1:8766` (`lab/server.py`, clase `Lab`) | API en 55321, base en 55322, base sombra en 55320, correo de prueba en 55324 (`supabase/config.toml`; Windows reservaba 54252 a 54351 en esta máquina). La CLI los publica en todas las interfaces (0.0.0.0), no solo en 127.0.0.1 | Ninguno |
| Almacenamiento del servidor | Ninguno: solo ficheros | `lab/data/sync.sqlite`, `gateway.sqlite`, `evidencias/`, `retiradas.jsonl`, `cuentas-ensayo.json` | PostgreSQL, Auth y Storage de la pila local | El suyo |
| Almacenamiento del navegador | IndexedDB, `localStorage` y cachés del origen 8765 | Los mismos nombres, en el origen 8766 | Los del origen que sirva el cliente | El suyo |
| Escritura por red | Ninguna: `Static.do_POST` responde 405 | `/sync/v1`, `/gateway/v1`, `/storage/v1`, `/__lab` | Funciones `sync_*` y `gw_*` por RPC | — |
| Datos | Públicos, con procedencia | Sintéticos; banda permanente | Semilla sin cuentas ni observaciones | Originales del usuario |
| Estado | **E** | **E** | **E** en local, copia desechable (sin pendientes en el fin de semana; carga de evidencias cerrada, sin cumplir); **L** el resto; no acredita un servicio gestionado | No se toca |

Fronteras que el código impone y la prueba que las vigila:

1. **La compilación pública no lleva laboratorio.** `lab/build.py:build()` copia `docs/` a `lab/build/` y solo ahí añade `laboratorio.js`, `lab-config.json`, la página `muestra/` y la marca `[LAB]` en el título. `docs/plataforma.js` pide `lab-config.json` únicamente si la página carga `laboratorio.js` (bloque de arranque, al final del archivo); sin esa configuración `sync` queda nulo y no existe ninguna ruta de envío. Fuera del laboratorio, `docs/plataforma.js` pide `plataforma/servicio.json` (§15.4): apagado por omisión (`{"v":1,"engine":"none"}`), o inválido, también deja `sync` nulo. Prueba: `tests/test_platform.py`, `PublicBuild.test_exclusions` (ni `lab-config.json` ni `laboratorio.js`, ni las cadenas `FICTICIO`, `/sync/v1`, `/gateway/v1`, `127.0.0.1`, `__lab`, ni identidades de ensayo). **E** hoy en una copia desechable: el servidor público devuelve 404 a `/lab-config.json` y a `/sync/v1/changes`, y 405 a un `POST`.
2. **Dos puertos son dos orígenes.** `lab/server.py:serve()` abre dos servidores ligados solo a `127.0.0.1`. El navegador separa su almacenamiento, sus cachés y sus trabajadores de servicio.
3. **Sincronizar no es aportar.** `lab/store.py` usa dos ficheros SQLite, uno por servicio, para que la frontera sea comprobable: `tests/test_lab.py`, `Sync.test_sync_never_writes_the_gateway`. Una cuenta de sincronización no es un participante (`lab/gateway.py`, cabecera).
4. **Ningún proceso público lee la base privada.** El generador (`terra/build.py`, `terra/platform/pages.py:write()`) solo lee proyectos hermanos públicos, el archivo de ediciones y el catálogo. No importa `lab` ni `supabase`.
5. **El Cuaderno real no se lee ni se escribe.** `terra/platform/pages.py:render_observe()` emite un enlace a su dirección fija con `rel="noopener noreferrer"` y el texto «Se abre su dirección fija, sin datos ni procedencia». La foto elegida en Observar solo se muestra (`docs/plataforma.js:wireObserve()`). No hay en el repositorio código que abra su base de datos. La convivencia se midió con un Cuaderno ficticio en el mismo origen (`tests/e2e/dos_pestanas.mjs`, comprobación P10). Con el Cuaderno real: sin medir, a propósito.
6. **Sin ubicación al arrancar.** La única llamada a `navigator.geolocation` está en `docs/aqui.js`, dentro del manejador de un botón: una petición, sin seguimiento ni posición guardada. `PublicBuild.test_no_remote_fonts_or_trackers_and_no_geolocation_at_start` comprueba que `plataforma.js`, `lugares.js` y `app.js` no la contienen.

Excepción conocida a la regla «nada de fuentes remotas»: las páginas heredadas de `terra/web.py` (líneas 19 y 423) cargan Google Fonts. Hoy afecta a `docs/index.html`, `docs/fr/index.html`, `docs/metodo.html`, `docs/fr/methode.html` y a las páginas de `docs/ediciones/`. La prueba citada las exceptúa por nombre. **P**: alojar las fuentes en el propio sitio antes de publicar.

### Origen en producción (pendiente)

En GitHub Pages un sitio de proyecto se sirve en `https://<cuenta>.github.io/<repositorio>/`. El origen es `https://<cuenta>.github.io` y lo comparten **todos** los sitios de esa cuenta: el alcance del trabajador de servicio se limita por ruta, pero IndexedDB, `localStorage` y las cachés son comunes. Por eso los nombres del cliente llevan el prefijo `terra-aperta` y `downloadAllowed()` reserva la mitad de la cuota del origen (`RESERVE = 0.5` en `docs/plataforma.js`). Antes de usar cuentas reales hace falta un origen dedicado. Hoy la separación es por puerto local. **P**, decisión del propietario (véase el manual de despliegue).

---

## 2. Interfaz

Cinco espacios, iguales en ordenador y teléfono: **Hoy**, **Explorar**, **Observar**, **Participar** y **Mi mundo**. Las páginas se generan en español y francés y funcionan sin JavaScript; `docs/plataforma.js` añade lo interactivo. La interfaz está cambiando en esta misma sesión y no se detalla aquí.

---

## 3. Modelo de datos local

### 3.1 Dónde se guarda

`docs/plataforma.js:hydrate()` abre la base IndexedDB `terra-aperta` (versión 1, almacén `kv`: clave → texto JSON), la lee entera a memoria una vez y escribe cada cambio a través de `put()`. Si IndexedDB falla usa `localStorage`; si tampoco hay, la memoria de esa visita. El respaldo en uso se consulta en `window.TerraAperta.backend`.

| Clave | Dónde | Contenido |
|---|---|---|
| `terra-aperta.field.v1` | IndexedDB | Almacén anónimo: `plans`, `visits`, `notes`, `series`, `commitments`, `seen`, `topics`, `prefs` (`emptyField()`) |
| `terra-aperta.field.v1@<cuenta>` | IndexedDB | El mismo almacén, uno por cuenta (`fieldKey()`) |
| `terra-aperta.sync.v1:session` | IndexedDB | Sesión vigente: cuenta, credencial y sello; con Supabase, además identificador de usuario, credencial de refresco y caducidad |
| `terra-aperta.sync.v1:<cuenta>` | IndexedDB | Estado de sincronización de esa cuenta: `queue`, `cursor`, `revs`, `records`, `conflicts`, `rejected`, `enabled`, `lastConfirmed`, `epoch` (`SyncClient.state()`) |
| `terra-aperta.downloads.v1` | IndexedDB | Índice de descargas de este dispositivo; nunca se sincroniza |
| `terra-aperta.undo-adopt.v1@<cuenta>`, `terra-aperta.undo-import.v1[@<cuenta>]` | IndexedDB | Copia para deshacer un traslado o una importación |
| `terra-aperta.field.v1.pre-identity`, `…split.v2` | IndexedDB | Original del almacén único anterior y marca del reparto |
| `terra-aperta.identity.v1` | `localStorage` | Sello de identidad `{sid, account}` |
| `terra-aperta.places.v1`, `…@<cuenta>` | `localStorage` | Favoritos y lugar principal (`docs/lugares.js`) |
| `terra-aperta-release-<huella>` | Caché | Conjunto instalado de una versión |
| `terra-aperta-shell-1` | Caché | Páginas visitadas y copias frescas |
| `terra-aperta-download-<id de salida>` | Caché | Una descarga explícita por salida |

La credencial de sesión se guarda en claro en IndexedDB, como en cualquier cliente web sin almacén seguro. Queda protegida por el origen, no por cifrado.

**Migración desde `localStorage`** (`hydrate()`): cada clave que coincide con `MOVED` se escribe, se espera a que la transacción confirme, se relee y se compara; solo entonces se borra el original. Si IndexedDB ya tenía esa clave con otro contenido, lo antiguo se guarda al lado como `<clave>.legacy-<n>`. Ante cualquier fallo los originales permanecen. Prueba: `tests/e2e/dos_pestanas.mjs`, P11 (**E**, según el informe).

**Fallo de escritura.** `put()` avisa por `warnWrite()`: evento `terra:write-error` y un párrafo con `role="alert"` que permanece hasta salir de la página.

### 3.2 Sello de identidad

Solo hay una identidad por navegador a la vez. El sello vive en `localStorage` porque es el único sitio que todas las pestañas leen de forma síncrona (`storageStamp()` y el objeto `stamp`).

- `SyncClient.login()` escribe un `sid` aleatorio nuevo; `logout()` escribe `out-<aleatorio>` y borra la sesión **antes** de avisar al servidor.
- `SyncClient.live(session, gen)` exige tres cosas para usar una respuesta: misma generación de sesión en esta pestaña, mismo objeto de sesión y sello igual al `sid` de esa sesión. `call()` solo guarda una credencial refrescada si `live()` se cumple; `current()` descarta la respuesta tardía con un error marcado `stale`.
- En la página, `mySid` es el sello con el que se construyó la vista. `commit()` y `fresh()` recargan la pestaña en vez de escribir si el sello cambió (`staleTab()`). El receptor de `storage` recarga cuando otra pestaña cambia de cuenta.
- Un canal `BroadcastChannel('terra-aperta')` avisa de cada escritura a las pestañas de la misma identidad, para que ninguna guarde encima con una copia vieja. Sin `BroadcastChannel` falta ese aviso inmediato; el sello sigue protegiendo.

Pruebas: `tests/r2_cliente.test.js` (R2-C2) **E** hoy; `tests/e2e/dos_pestanas.mjs` P1–P4 y `tests/e2e/prueba_h.mjs` H9 (**E**, según el informe).

### 3.3 Almacenes por cuenta

- `switchIdentity(acc)` guarda el almacén visible y carga el de la otra identidad. No adopta nada.
- `splitLegacyStore()` reparte una vez el almacén único de versiones anteriores con `splitByAccount()` y conserva el original en `.pre-identity`.
- `offerAdoption()` traslada lo anónimo a la cuenta solo si la persona lo pide. `mergeFields()` no pierde nada: lo idéntico se salta; lo distinto con el mismo identificador se conserva con otro identificador; las series con el mismo código se unen; la respuesta de la cuenta a un compromiso prevalece y la otra se lista. El traslado se puede deshacer hasta el siguiente traslado en ese dispositivo.
- `mineFor()` decide qué se ve y se exporta: sin sesión, solo lo que nunca se ligó a una cuenta.

### 3.4 Qué no tiene copia fuera del dispositivo

El paquete manual (`exportPackage()`) y la sincronización llevan solo los cuatro tipos del contrato. Las notas libres, las series de Viriditas (`field.series`), los compromisos y las preferencias viven únicamente en el dispositivo. **P**: no hay exportación completa del almacén local. Además, `mergeInto()` aplica salidas, esfuerzos y temas, pero no los favoritos de un paquete importado (**L**).

---

## 4. Contrato de sincronización incremental

Fuente única: `terra/platform/sync_contract.py`. El generador lo publica como `docs/plataforma/contrato-sincronizacion.json` (`contract()`); el cliente lo lee de ahí; `lab/sync.py` lo importa; `supabase/generate.py` lo vuelca a tablas.

### 4.1 Qué puede viajar

Lista blanca de cuatro tipos (`KINDS`) con campos tipados. No existe tipo de texto libre.

| Tipo | Campos |
|---|---|
| `place_fav` | `places` (lista de lugares), `principal` |
| `topic` | `topics` |
| `plan` | `place`, `date`, `route`, `stops`, `protocol`, `protocol_version`, `catalog_version`, `state` (`planned`, `done`, `cancelled`), `next_of` |
| `effort` | `plan`, `place`, `date`, `protocol`, `protocol_version`, `minutes`, `stops_done`, `stops_omitted`, `outcomes`, `complete`, `conditions` |

Límites (`LIMITS`): 50 elementos por lista, 20 claves por mapa, enteros de 0 a 100 000, 4096 bytes por registro, 200 operaciones por envío. Nunca viajan notas libres, fotos, trayectos, posiciones, localizaciones de especies ni originales del Cuaderno (`NEVER`): no tienen tipo. El título de una salida se reconstruye del catálogo en cada dispositivo.

Tres validadores responden lo mismo a 85 casos comunes (`terra/platform/contrato-casos.json`; 18 válidos y 67 inválidos):

| Validador | Función | Estado |
|---|---|---|
| Python | `sync_contract.check()` y `_ok()` | **E** hoy (`tests/test_r2.py`, `SharedContractCases`) |
| JavaScript | `typeOk()` y `filterForSync()` | **E** hoy (`tests/r2_cliente.test.js`) |
| SQL | `public.sync_check()` y `public.sync_type_ok()` | **E** en local, copia desechable (`supabase/tests/contract_cases.test.sql`; el conjunto pgTAP dio 199 de 199, `INFORME-TERRA-APERTA.md` §0.6) |

El cliente descarta los campos de más en la vista previa; el servidor los rechaza. **E** hoy: un `plan` con un campo `nota` vuelve `rejected` con «field 'nota' not allowed».

### 4.2 Operaciones

Cuatro puntos de acceso (`ENDPOINTS`): `login`, `logout`, `push` y `changes`. En el laboratorio cuelgan de `/sync/v1` y la autorización se comprueba en cada llamada (`lab/sync.py:account_of()`).

Una operación es `{op_id, id, kind, base_rev, deleted, data}`. `lab/sync.py:_apply()` decide:

| Situación | Resultado |
|---|---|
| Operación mal formada | `rejected`; el lote sigue |
| `op_id` ya visto con el mismo contenido | El mismo resultado; `applied` se devuelve como `duplicate` |
| `op_id` ya visto con otro contenido (huella distinta) | `rejected` |
| Tipo distinto al del registro existente | `rejected` |
| Borrado de algo ya borrado | `applied`, misma revisión |
| Borrado o cambio con `base_rev` distinta de la del servidor | `conflict`, con la versión del servidor |
| Cambio sobre una lápida | `conflict`: nunca se resucita en silencio |
| `base_rev` atrasada pero datos idénticos | `applied`, sin revisión nueva |
| Resto | Revisión + 1, número de secuencia nuevo; un borrado se anota además en el diario de retiradas |

El cambio y su resultado idempotente se guardan en la misma transacción (`push()`: `begin immediate` … `commit`; la tabla `ops` tiene por clave cuenta y `op_id`). Los rechazos no se guardan, de modo que una operación corregida puede reenviarse. **E** hoy: reenviar dos operaciones devuelve `duplicate`; cambiar un registro con `base_rev` atrasada devuelve `conflict`.

### 4.3 Cursor

Cada registro lleva el número de secuencia (`seq`) de su último cambio. `lab/sync.py:changes(since)` devuelve los registros de la cuenta con `seq > since`, en páginas de 500, con `cursor`, `more`, `epoch` y la hora. `compact()` olvida el registro de cambios y fija un suelo: un cursor incremental más viejo que el suelo recibe 410. La instantánea (`since=0`, y sus continuaciones con `snapshot=1`) se lee de los registros vigentes, que conservan las lápidas, y no caduca a medias. **E** hoy: tras compactar, `since=1` devuelve 410.

### 4.4 Cliente (`SyncClient`, en `docs/plataforma.js`)

- **Cola por cuenta.** `enqueue()` comprueba el permiso de ese tipo, filtra por el contrato y crea el `op_id` una sola vez. Volver al valor que la cuenta ya tiene cancela el cambio intermedio. El mismo cambio reencolado conserva su `op_id`. Solo espera el último cambio de cada registro.
- **Permiso por tipo.** `allowed()` se consulta al encolar y otra vez en `_push()` justo antes de enviar. `allow(kind, false)` y `cancelPending()` retiran lo que esperaba.
- **Envío.** `_push()` manda como máximo 200 operaciones. Una respuesta perdida deja la cola intacta. Tras la espera relee el estado, para no pisar lo encolado entretanto. Los rechazos se guardan con su motivo fuera de la cola.
- **Recepción.** `_pull()` pagina. `apply()` solo avanza: una respuesta con revisión menor que la conocida se descarta y el cursor es el máximo de ambos. El cursor se guarda en la misma escritura que los registros, nunca antes.
- **Un intercambio a la vez.** `serial()` encadena `push`, `pull` y `sync`.
- **Cuándo.** Al abrir la página con sesión, al recuperar la red (evento `online`) y al pulsar el botón (`runSync()`).
- **Estados visibles.** «guardado aquí», «pendiente», «sincronizado» y «aportado» (`itemState()`).

### 4.5 Conflictos

Un conflicto conserva las dos versiones en `st.conflicts[id]` (`mine` y `theirs`), venga de `_push()` (el servidor responde `conflict`) o de `apply()` (llega un cambio de un registro que tiene otro esperando con otra base). `resolve(id, 'mine')` reenvía la versión propia sobre la revisión del servidor; `resolve(id, 'theirs')` acepta la del servidor. Mientras no se resuelva, `applyPulled()` no pisa la versión local.

### 4.6 Recuperación tras una restauración

1. El servidor estrena época al restaurar (`lab/store.py:after_restore()`); todas las sesiones terminan.
2. Cada respuesta de `changes` trae la época. Si difiere de la guardada, `_pull()` llama a `rebase()`: aparta lo que este dispositivo sabía (`st.before`) y olvida cursor y revisiones.
3. Relee una instantánea completa.
4. `recover()` reencola, con `op_id` nuevos, lo que el dispositivo conocía y la base restaurada perdió o tiene más antiguo. No reencola lo que el servidor tiene borrado, lo que está en conflicto ni los tipos sin permiso.
5. `sync()` hace un segundo envío en la misma sincronización.

Esto es el lado del cliente. En el motor Supabase, antes de que el servidor estrene época, la herramienta de §6 valida la copia y el diario y se niega sin tocar nada si no cuadran (código 2); solo con código 0 se reabre el servicio.

Límite: solo se recupera lo que ese dispositivo conocía y tiene permitido sincronizar. Pruebas: `tests/r2_cliente.test.js` (R2-I13) **E** hoy; `tests/fin_de_semana.mjs sqlite`, «recuperación automática» (**E**, según el informe).

El cursor caducado (410) sigue otro camino más corto: `_pull()` pasa a instantánea sin tocar la cola.

### 4.7 Paquete manual

`exportPackage()` escribe `{schema: 'terra-aperta/paquete/1', contract, created, items, sha256}` con los mismos filtros. `readPackage()` comprueba esquema, versión del contrato y huella, y rechaza cualquier elemento con campos de más. La importación tiene vista previa sobre una copia, fusión a petición y deshacer ligado a una identidad y a una fusión. No requiere servidor.

### 4.8 Dos transportes, un contrato

| | `LabTransport` | `SupabaseTransport` |
|---|---|---|
| Identidad | `POST /sync/v1/login` con cuenta y código; credencial opaca | Auth: correo y contraseña; credencial con caducidad y refresco (`fresh()`, 30 s antes) |
| Envío | `POST /sync/v1/push` | RPC `sync_push` |
| Cambios | `GET /sync/v1/changes?since=…[&snapshot=1]` | RPC `sync_changes` |
| Clave del almacén local | Nombre de la cuenta | Identificador estable del usuario; el correo es solo etiqueta |
| Estado | **E** | Lado del cliente simulado (`tests/supabase_transport.test.js`); servidor **E** en local, copia desechable (fin de semana con ese motor: 50 ok, 0 fallos, 0 pendientes); no en un servicio gestionado |

El cliente solo conoce la clave anónima (publicable). `lab/build.py:build()` rechaza una clave de servicio en la configuración del navegador del laboratorio; fuera del laboratorio, el mismo transporte se enciende solo con `plataforma/servicio.json` (§15.4). Además de `login()`, `SupabaseTransport` tiene `recover()` (enlace por correo; la respuesta no dice si la cuenta existe), `adopt()` (toma la sesión que el enlace de invitación o de recuperación trae en el fragmento de la dirección) y `setPassword()` (contraseña nueva, 12 caracteres como mínimo); `drawSync()` los usa en el panel de sincronización de «Mi mundo».

---

## 5. Motor del laboratorio (SQLite)

| Módulo | Responsabilidad |
|---|---|
| `lab/store.py` | Esquemas, `reset()`, `backup()` y `restore()` con manifiesto SHA-256, diario `journal()`, `replay()`, `epoch()`, `after_restore()` |
| `lab/sync.py` | `login()`, `account_of()`, `logout()`, `revoke()`, `push()`, `changes()`, `compact()` |
| `lab/gateway.py` | Campañas, `consent()`, `submit()`, `set_publish()`, `withdraw()`, `review()`, `aggregate()`, `participation()`, `export()` |
| `lab/evidence.py` | `init()`, `put()`, `link()`, `read()`, `withdraw()`, `clean()` |
| `lab/server.py` | Los dos servidores, encaminamiento, inyección de fallos (`/__lab/fault`) y administración de ensayo (`/__lab/*`, con credencial de administración) |
| `lab/build.py`, `lab/sample.py` | Compilación del laboratorio y recorrido ficticio de primavera |

Los secretos se guardan como resumen SHA-256; los códigos de ensayo se escriben una vez, al reiniciar, en `lab/data/cuentas-ensayo.json`, fuera de Git.

**Diario de retiradas.** `journal()` añade una línea a `lab/data/retiradas.jsonl` por cada sesión cerrada o revocada, registro borrado, consentimiento retirado, autorización de publicar retirada, envío retirado y evidencia retirada. El diario queda fuera de las bases y de las copias. `restore()` reproduce el diario (`replay()`), termina todas las sesiones y cambia la época. El diario solo estrecha permisos, con una excepción deliberada: una reactivación expresa de consentimiento que la propia copia contiene se respeta (`granted <= at`). Las concesiones no se anotan: una restauración puede perder una concesión posterior, que se vuelve a pedir, y nunca una retirada.

**Consentimiento** (`lab/gateway.py`). Tres actos separados: primer consentimiento, retirada y reactivación expresa (`reactivate: true`). La autorización de publicar es otra (`set_publish()`). `submit()` reconoce un reenvío antes de leer ningún permiso. `aggregate()` cuenta solo envíos aceptados, con consentimiento vigente y publicación autorizada; las celdas de menos de tres se suprimen y no se da total. Esa política es de ensayo, no científica. Nadie revisa lo suyo; una discrepancia la resuelve coordinación.

---

## 6. Motor Supabase (ejecutado en local, copia desechable; no acredita un servicio gestionado)

| Artefacto | Contenido |
|---|---|
| `supabase/config.toml` | Solo desarrollo local. Credenciales de 600 s con rotación, confirmación por correo, registro anónimo desactivado, correo capturado en local, límite de archivo de 300 KiB. La configuración del proyecto **gestionado** es otra y la escribe `supabase/managed/prepare.py` (§15.5) |
| `…0001_atlas_public.sql` | PostGIS; `atlas.places` en EPSG:4326 (coordenadas geográficas WGS 84) con procedencia, vigencia e índice espacial; relaciones no probadas invisibles; lectura para los roles `anon` y `authenticated` |
| `…0002_private_sync.sql` | `sync_records`, `sync_ops`, `sync_changes`, `sync_meta`, `withdrawals` (solo añadir; tipos `record`, `consent`, `publish`, `submission` y `evidence`), `devices`. Lectura por fila solo del propietario con sesión viva (`session_owner()`); ninguna política de escritura. `sync_push()` valida, bloquea por cuenta y aísla cada operación; `sync_changes()` pagina y devuelve la época; `sync_compact()` solo para `service_role` |
| `…0003_gateway.sql` | Roles por campaña, `gw_consent()`, `gw_submit()`, `gw_withdraw()`, `gw_set_publish()`, `gw_queue()`, `gw_review()`, `gw_aggregate()`, `gw_participation()`, `gw_export()`. `gw_submit()` serializa por identificador de envío con `pg_advisory_xact_lock`: dos reenvíos simultáneos ya no chocan por clave duplicada (`python -m supabase.concurrency_check <contenedor>`: 5 de 7 antes, 7 de 7 después; **E** en local) |
| `…0004_storage.sql` | Contenedor privado `evidencia`, 307 200 bytes, JPEG o PNG, carpeta por usuario. Dos políticas: leer y borrar lo propio. **Ninguna de inserción** (carga directa cerrada, §7), ni de actualización, ni acceso anónimo. Un disparador sobre `storage.objects` anota cada borrado en `withdrawals` con el tipo `evidence` (nombre y carpeta del dueño) |
| `…0005_operation.sql` | Cinco funciones de operación para `service_role`: `sync_compact`, `sync_journal_since`, `sync_after_restore`, `gw_op_set_role`, `gw_op_counts`. `gw_op_counts` da más recuentos y la generación; `sync_after_restore` devuelve además `evidence_to_remove`: las evidencias borradas después de la copia que la copia ha traído de vuelta |
| `supabase/backup_restore.py` | Herramienta de operación, **solo pila local** (`docker exec`, `pg_dump`); para un servicio gestionado no hay herramienta (manual de operación, 4.3). `backup <dir>` (carpeta vacía; `bd.sql`, `archivos/` e `inventario.json`, escrito el último: huella de `bd.sql`, filas por tabla, objetos y huella de cada archivo; si un objeto tiene fila y no archivo, falla y no hay inventario), `journal <archivo>` (exporta el diario), `verify [<dir> [<diario>]]` (solo lee; informa del bloqueo de reapertura y sale con 1 mientras exista), `restore <dir> <diario> [--only db\|files]`, `clear-lock --i-have-reconciled`. El diario es **obligatorio**. `restore` **valida antes de tocar** (copia contra su inventario; cada entrada del diario con las reglas de la base) y abre un registro con el diario tal como se leyó, deja los archivos de la copia al lado de los que están en uso y los comprueba, intercambia las carpetas por renombrado y en **una** transacción carga las filas, compara recuentos con el inventario, reproduce el diario con `sync_after_restore` y falla si algo se omitió, una retirada no quedó en vigor o queda una sesión (si falla, se deshace el intercambio). Después retira por la API de Storage las evidencias de `evidence_to_remove` y compara filas, archivos y contenido con el inventario. **Códigos de salida:** 0 hecho (`restored`, `copied`, `restorable`…); 2 `refused` (destino intacto o deshecho); 1 `DO NOT REOPEN` (retiradas sin conciliar, restauración parcial o bloqueo encontrado por `verify`); 3 fallo inesperado. En los códigos 1 y 3 con el destino tocado se escribe `DO-NOT-REOPEN.json`; solo una restauración completa o `clear-lock` lo retira. Todas las comprobaciones son explícitas (valen igual con `python -O`). No cierra ni reabre el servicio. Lee `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` del entorno y nunca los imprime; se niega ante una dirección que no sea local |
| `supabase/recovery_check.py` | Ensayo de recuperación en la pila local: copias dañadas, diarios defectuosos, fallo intermedio, restauración buena, diario guardado con su huella, mitades por separado con su bloqueo, `clear-lock`, restauración completa que lo levanta, repetición y copia vacía. Mide el destino antes y después de cada intento. Total del ensayo final: (cifra del ensayo final: ver el acta) |
| `supabase/concurrency_check.py` | Dos transacciones reales que reenvían el mismo envío de `gw_submit` a la vez (7 comprobaciones) |
| `supabase/managed/prepare.py` | Escribe el árbol de un proyecto **gestionado** fuera del repositorio (§15.5). **No crea ningún proyecto** |
| `supabase/managed/preflight.py` | Diagnóstico: nombra lo que falta y dónde ponerlo, sin imprimir valores (§15.5) |
| `seed.sql` | Generado por `python -m supabase.generate`: lugares con geometría, relaciones no probadas, protocolos, lista blanca, vocabularios y una campaña de ensayo. Sin cuentas ni observaciones. La semilla del proyecto gestionado se genera sin la campaña de ensayo (`render(lab=False)`, §15.5) |
| `tests/atlas_and_rls.test.sql`, `tests/contract_cases.test.sql` | 114 y 85 comprobaciones pgTAP (`plan()` de cada archivo); 199 de 199 ejecutadas en local el 20-dic-2026 |

`tests/test_supabase_backup_restore.py` (24 pruebas, antes 11; sin Docker, con las llamadas externas **sustituidas**: simulado) comprueba que ante copia o diario malos no se hace ninguna llamada que altere el destino, que el diario es obligatorio, que el fallo intermedio deshace el intercambio, que una evidencia no retirada da código 1 y que el bloqueo de reapertura se escribe y se levanta; no sustituye al ensayo real. `tests/test_supabase_artifacts.py` compara texto y no demuestra que PostgreSQL acepte el SQL; eso lo demuestra la ejecución local del 20-dic-2026 (cinco migraciones desde cero, semilla, pgTAP, fin de semana con ese motor, que para y arranca la pila de verdad con `supabase stop` y `supabase start`; la variable `SUPABASE_CLI` indica cómo llamar a la CLI), **E** en copia desechable. Tres ajustes se trasladaron a la candidata sin tocar ninguna migración: `[local_smtp]` en vez de `[inbucket]` en `config.toml` (la CLI 3.7.0 rechaza la sección antigua), los puertos 553xx y la consulta de secuencias dentro de `case` en `atlas_and_rls.test.sql`. **La pila no se ha levantado desde la carpeta de la candidata, sino desde la copia desechable, con archivos de igual huella**, y `tests/resultado-fin-de-semana-supabase.json` de la candidata es anterior y sigue en `pendiente`.

Diferencias conocidas entre motores, leídas en el SQL (no se han contrastado una a una con la ejecución local):

| Asunto | Laboratorio | Supabase |
|---|---|---|
| Revocación | Por credencial (`logout()`) y por cuenta (`revoke()`) | Por sesión viva en `auth.sessions` |
| Roles de la pasarela | Globales por usuario | Por campaña (`gw_roles`) |
| Gestión de campañas | `create_campaign()`, `new_version()`, `close_campaign()` | No hay funciones: la campaña solo entra por la semilla (**P**) |
| Exportación | CSV con manifiesto y huella | Filas JSON y manifiesto sin huella |
| Validación de la evidencia | Número mágico, tamaño declarado y ausencia de EXIF en el servidor | Solo tipo declarado y tamaño del contenedor; Storage no inspecciona los bytes. **No hay comprobación de Exif en servidor y la carga directa está cerrada**: requisito no cumplido en este motor (§7) |
| Limpieza de subidas interrumpidas | `evidence.clean()` | No hay equivalente (**P**) |
| Diario de retiradas | Fichero fuera de la base | Tabla `withdrawals` dentro de la base: hay que exportarla con `sync_journal_since()`; ninguna herramienta del repositorio lo hace (**P**) |
| Retirada de evidencias | Entra en el diario | No entra: Storage borra el objeto |
| `base_rev` escrita `1.0` o de más de nueve cifras | Aceptada | Rechazada |
| Huella de operación | SHA-256 | MD5 (identifica, no protege) |
| Registro de dispositivo | No existe | `device_seen()` existe; el cliente no la llama (**P**) |

Límite que ninguna migración puede cerrar: la clave de servicio lee el contenedor de evidencias por la API de Storage, y una conexión de propietario a la base lo ve todo.

---

## 7. Evidencias privadas

Solo en el laboratorio y solo con copias sintéticas. La foto elegida en Observar en la compilación pública se muestra y no se guarda.

1. **Preparación en el navegador** (`lab/static/laboratorio.js`): la imagen se redibuja en un lienzo a 800 px de lado mayor como máximo y se recodifica en JPEG con calidad 0,8. Recodificar elimina los bloques de metadatos.
2. **Vista previa y autorización** expresa (casilla) antes de enviar.
3. **Subida en dos pasos** (`lab/evidence.py`): `init()` declara tipo y tamaño y deja la fila en `pending`; `put()` recibe los bytes.
4. **Validación en servidor** (`put()`): número mágico de JPEG o PNG, tamaño igual al declarado, máximo 307 200 bytes (`MAX`) y ausencia de la marca `Exif` en los primeros 65 536 bytes de un JPEG. No se examinan otros metadatos (por ejemplo, los de un PNG).
5. **Lectura por enlace firmado** (`link()`, `read()`): HMAC con una clave que nace con el proceso, caducidad de 60 s (`LAB_LINK_TTL`). Al reiniciar el servidor mueren todos los enlaces.
6. **Retirada** (`withdraw()`): borra el fichero, marca la fila y anota en el diario. Una restauración de archivos no lo devuelve.
7. **Limpieza** (`clean()`, `python -m lab clean`): elimina las subidas que llevan más de diez minutos en `pending`.

**E** hoy en copia desechable: subida, enlace de 60 s, lectura, denegación a otra cuenta (401), rechazo por tamaño (400) y, tras restaurar bases y archivos, la evidencia retirada sigue retirada y su fichero no vuelve.

**Con el motor Supabase (distinto).** Los pasos 1 a 7 describen el laboratorio. En Supabase, Storage comprueba tamaño y tipo declarado, nunca los bytes, y una política de fila no puede leer un archivo. Se **midió** que un usuario autenticado subía a su carpeta un JPEG con segmento Exif y recibía `HTTP 200`; también que ese JPEG entra con la clave de servicio. Por eso la migración `…0004_storage.sql` **no crea política de inserción** en `storage.objects`: la carga directa está cerrada (medido después: con Exif `HTTP 400 (403)`, imagen limpia `HTTP 400`, objetos `2 → 2`). La recodificación en el navegador (paso 1) **no cuenta como defensa**: un cliente puede saltársela. Inspeccionar en el servidor exige un componente nuevo que custodie la clave de servicio fuera del entorno del operador. **Es una decisión de arquitectura que no está tomada; sin ella, el laboratorio con Supabase no puede subir evidencias.** Lo que sí funciona: leer con enlace firmado (el mismo enlace da `HTTP 200` y, pasada su vida de 3 s en la prueba, `400`; uno nuevo abre otra vez), borrar lo propio y que el borrado quede en el diario con el tipo `evidence` (§6).

---

## 8. Trabajador de servicio y actualización

`docs/sw.js`, registrado por `docs/app.js` con alcance en la raíz del sitio. Solo atiende peticiones `GET` dentro de su alcance; nunca intercepta sitios hermanos.

**Tres clases de caché.**

| Caché | Qué guarda | Quién la escribe | Quién la borra |
|---|---|---|---|
| `terra-aperta-release-<huella>` | Los ficheros de la lista `files`: portadas, método, `app.js`, manifiesto, iconos, `estado.json`, `plataforma.js`, catálogo, contrato y, ahora, `plataforma/servicio.json`, `beta-mapa.js`, `beta-mapa.css`, `beta-observar.js` y `beta-observar.css`. Eran doce a las 08:45; durante la sesión se añadieron `atlas.js` y los demás. `docs/beta-geo/` no está en la lista ni en `visited` (la geometría de contexto va incrustada en `beta-mapa.js`) | La instalación, una vez | La activación de otra versión |
| `terra-aperta-shell-1` | Páginas visitadas y copias frescas | Cada respuesta válida | Nadie: el nombre se mantiene a propósito |
| `terra-aperta-download-<id>` | Ficheros de una salida descargada | La página (`downloadPlan()`) | La persona |

**Nombre de la versión.** `terra/worker.py:release_of()` calcula una huella del propio `sw.js` y de cada fichero instalado, con finales de línea normalizados; `stamp()` la escribe en `sw.js`. Cualquier cambio en esos ficheros produce un `sw.js` distinto y, por tanto, un trabajador nuevo con un conjunto nuevo. Entradas idénticas dan un `sw.js` idéntico, que el navegador no reinstala. **E** hoy, sobre una copia tomada a las 08:45: regenerar dos veces dio la misma huella. Más tarde la huella de la candidata cambió al entrar `atlas.js` en la lista, como corresponde.

**Instalación.** Cada fichero se pide sin caché y se comprueba (respuesta correcta, sin redirección, `text/html` para las páginas) antes de guardar nada. Si algo falla, incluida la falta de espacio, no queda conjunto a medias, la instalación fracasa y la versión anterior sigue íntegra.

**Activación.** Borra los conjuntos de otras versiones y la caché de preparación antigua, y toma el control de las pestañas abiertas (`skipWaiting()` y `clients.claim()`). No toca `terra-aperta-shell-1`, las descargas, IndexedDB ni `localStorage`: una actualización no altera salidas, colas ni datos sin enviar (**L**; no hay una prueba específica con cola pendiente).

**Peticiones.** Red primero. Si la red responde bien, guarda una copia sellada con fecha y versión. Si no hay respuesta o llega un error, sirve la copia y marca la página con `data-copy="offline"` o `data-copy="error"` y la fecha de la copia; `docs/app.js:copyNotice()` lo dice en pantalla. Un fichero del conjunto nunca se sirve de una copia que dejó otra versión (`copyOf()`).

Prueba: `tests/sw.test.js` (**E** hoy), que cubre falta de red, error del sitio, tipo erróneo, cuota llena, instalación cortada y dos pestañas.

**P**: `lugares.js`, `aqui.js` y las páginas de los cinco espacios no forman parte del conjunto instalado; se guardan solo al visitarlas (expresión `visited`). No hay aviso en página de que una versión nueva ha tomado el control.

---

## 9. Generación de datos públicos

| Orden | Qué hace | Red |
|---|---|---|
| `python -m terra` (`terra/build.py:main()`) | Lee los proyectos hermanos (`collect()`), escribe portada, método y `estado.json`, publica la edición citable (`edition.build()`, `archive.publish()`), escribe lugares y plataforma y sella el trabajador de servicio | Sí |
| `python -X utf8 -m terra.platform` (`terra/platform/__main__.py`) | Reescribe lugares y plataforma desde lo que `docs/` ya contiene, incluidas la capa beta del mapa y la de Observar (en español y en francés) y `docs/plataforma/servicio.json` (desde `terra/platform/servicio.json`, validado: si no vale, el generador se detiene), y sella el trabajador de servicio | No |
| `python -m supabase.generate` | Escribe `supabase/seed.sql` y `supabase/tests/contract_cases.test.sql` desde las mismas fuentes | No |

Reglas del generador:

- Si no se puede leer más de la mitad de los proyectos (`MAX_FAILED_SHARE`), el fallo es de la red: no se escribe nada y el proceso termina con error.
- La edición y las páginas de lugares y plataforma nunca bloquean la portada: sus errores se registran y lo anterior se conserva.
- El sellado del trabajador de servicio va al final y no se captura: si fallara, fallaría la compilación entera.
- Una revisión de edición se escribe una vez y no cambia; solo hay revisión nueva si cambia lo que la evidencia dice (`terra/archive.py`).
- `terra/platform/pages.py:write()` es determinista para entradas fijas. **E** (copia de las 08:45, **anterior** a la capa beta y a `servicio.json`; el número actual de ficheros no se ha vuelto a medir): 30 ficheros en 1,2 s; entre dos ejecuciones solo cambian las dos páginas de estado del servicio, que llevan la hora de lectura.
- Las cifras de las páginas salen de la edición, nunca del catálogo (`terra/platform/catalog.py`).

`.github/workflows/daily.yml` ejecuta `python -m terra` una vez al día y al fusionar cambios en `terra/**`, y confirma `docs/`. `.github/workflows/checks.yml` ejecuta pruebas antes de fusionar. Ninguno se ha lanzado desde esta candidata.

---

## 10. Registro de protocolos extensible

`terra/platform/protocols.py`: un protocolo es un dato. `PROTOCOLS` tiene cinco: `viriditas`, `birds-timed`, `flower-visits`, `water-photo` y `custody-casual`. Cada uno declara versión, campos con tipo, unidad y validación, instrucciones, esfuerzo (`COMMON_EFFORT`), exclusiones, evidencia, reglas de revisión, resultado y traducciones. `OUTCOMES` es el vocabulario común de resultados; ninguno de sus valores prueba ausencia biológica.

Cómo se propaga un protocolo nuevo sin tocar navegación ni almacenamiento:

1. `catalog.public_catalog()` lo publica en `docs/plataforma/catalogo.json`.
2. `docs/plataforma.js` dibuja el formulario (`protocolForm()`, `fieldHTML()`) y valida (`validateRecord()`) desde esa descripción.
3. `sync_contract.VOCAB["protocol"]` lo admite en el contrato.
4. `supabase/generate.py` lo lleva a `atlas.protocols` y a `sync_vocab`.

Prueba: `tests/test_platform.py`, `Catalogue.test_new_protocol_needs_no_navigation_change` (**E** hoy).

---

## 11. Decisiones y sus razones

| Decisión | Razón | Dónde |
|---|---|---|
| Sitio público estático, generado en Python sin dependencias | Coste nulo, sin servidor que atacar ni mantener; cualquiera puede reconstruirlo | `terra/build.py` |
| Laboratorio en otro origen y otra compilación | Los datos ficticios y las rutas de envío no pueden llegar a `docs/` ni compartir almacenamiento con lo público | `lab/build.py`, `lab/server.py` |
| Dos bases SQLite, una por servicio | La frontera entre sincronizar y aportar se puede comprobar contando filas | `lab/store.py` |
| Contrato único en un fichero, con casos comunes | Tres validadores en tres lenguajes divergen si no responden a los mismos casos | `sync_contract.py`, `contrato-casos.json` |
| Sin tipo de texto libre | Lo que no tiene tipo no puede salir del dispositivo | `KINDS`, `NEVER` |
| `op_id` estable y huella de contenido | Un reintento tras perder la respuesta no duplica; un `op_id` reutilizado con otro contenido no pasa por reintento | `SyncClient.enqueue()`, `_apply()` |
| Lápidas | Un borrado propagado no debe deshacerlo un dispositivo atrasado ni un paquete viejo | `_apply()`, `mergeInto()` |
| Conflicto que conserva ambas versiones | Dos ediciones sin conexión son las dos legítimas; decide la persona | `apply()`, `resolve()` |
| Época de la base | Tras restaurar, cursores y revisiones describen otra historia; el cliente debe saberlo sin intervención | `store.epoch()`, `rebase()`, `recover()` |
| Diario de retiradas fuera de las copias | Una restauración no puede devolver un uso retirado | `store.journal()`, `replay()` |
| Sello de identidad en `localStorage` | Es lo único síncrono y común a las pestañas | `storageStamp()` |
| Un almacén por identidad, sin adopción automática | Cerrar sesión no puede dejar visible lo privado ni entrar puede apropiarse de lo anónimo | `switchIdentity()`, `offerAdoption()` |
| Permiso por tipo, comprobado dos veces | Lo desmarcado después de encolar no debe salir | `allowed()`, `_push()` |
| Identidad por sesión viva y no por credencial | Una sesión revocada debe caer antes de que caduque su credencial | `session_uid()`, `session_owner()` |
| `service_role` sin tablas | Ese rol salta la seguridad por fila; sus permisos de tabla son la única barrera | Revocaciones de las cinco migraciones |
| Conjunto de caché por versión, escrito una vez | Una actualización cortada no deja mezclas; la versión anterior sigue entera | `sw.js`, `worker.py` |
| Descargas explícitas con reserva de cuota | El origen puede ser compartido; no se ocupa más de la mitad del espacio libre | `downloadAllowed()` |
| «Estoy aquí» calculado en el navegador | La posición no se envía a ningún servidor | `docs/aqui.js` |
| Supabase como candidato, sin dependencia | El contrato es JSON sobre HTTP con credencial; cualquier motor que lo cumpla sirve | `sync_contract.py`, cabecera |

---

## 12. Diagramas

### 12.1 Componentes y fronteras

```mermaid
flowchart TB
  subgraph FUENTES["Fuentes públicas"]
    H["Proyectos hermanos: signals.json, README"]
  end
  subgraph GEN["Generador Python (sin dependencias)"]
    T["python -m terra"]
    P["python -m terra.platform"]
    W["terra/worker.py: sella sw.js"]
  end
  subgraph PUB["Compilación pública · docs/ · origen 8765"]
    D["Páginas, catálogo, contrato, ediciones"]
    SW["sw.js"]
  end
  subgraph LAB["Laboratorio · lab/build · origen 8766"]
    LB["docs/ + banda + laboratorio.js + lab-config.json"]
    S1["/sync/v1 · lab/sync.py"]
    G1["/gateway/v1 · lab/gateway.py"]
    E1["/storage/v1 · lab/evidence.py"]
    DB1[("sync.sqlite")]
    DB2[("gateway.sqlite")]
    J["retiradas.jsonl"]
  end
  subgraph SB["Motor Supabase · ejecutado solo en local"]
    RPC["RPC sync_* y gw_*"]
    PG[("PostgreSQL + PostGIS + RLS")]
    ST["Storage: evidencia"]
  end
  CU["Cuaderno de Campo real"]

  H --> T --> D
  P --> D
  T --> W --> SW
  P --> W
  D -- "python -m lab build (copia)" --> LB
  LB --> S1 --> DB1
  LB --> G1 --> DB2
  LB --> E1 --> DB1
  S1 --> J
  G1 --> J
  E1 --> J
  LB -. "LAB_ENGINE=supabase, sin ensayar" .-> RPC --> PG
  LB -. "sin ensayar" .-> ST
  D -. "solo enlace y referencia copiable" .-> CU
  DB1 -. "nunca" .-x D
  PG -. "nunca" .-x D
```

### 12.2 Sincronización incremental

```mermaid
sequenceDiagram
  participant N as Navegador (SyncClient)
  participant I as IndexedDB
  participant S as Servicio de sincronización
  N->>I: enqueue(): op_id estable, base_rev, permiso del tipo
  N->>S: push(ops ≤ 200)
  alt respuesta perdida
    S--xN: (guardado, sin respuesta)
    N->>S: push(mismos op_id)
    S-->>N: duplicate
  else conflicto
    S-->>N: conflict + versión del servidor
    N->>I: conflicts[id] = {mine, theirs}
  else aplicado
    S-->>N: applied + rev
  end
  N->>I: guarda revisiones y vacía la cola confirmada
  N->>S: changes(since = cursor)
  alt cursor caducado
    S-->>N: 410
    N->>S: changes(since = 0, snapshot)
  else época distinta
    S-->>N: cambios + epoch nueva
    N->>I: rebase(): aparta lo conocido
    N->>S: changes(since = 0, snapshot)
    N->>I: recover(): reencola lo perdido
    N->>S: push(lo recuperado)
  else normal
    S-->>N: cambios, cursor, more
  end
  N->>I: apply(): registros y cursor en la misma escritura
```

### 12.3 Restauración sin devolver lo retirado

```mermaid
flowchart LR
  A["Copia de las bases"] --> R["restore(): verifica el manifiesto"]
  R --> RP["replay(): reproduce retiradas.jsonl"]
  J["Diario de retiradas, fuera de las copias"] --> RP
  RP --> EV["Supabase: retirar por la API de Storage las evidencias de evidence_to_remove"]
  RP --> AR["after_restore(): termina sesiones y cambia la época"]
  AR --> C["Clientes: detectan la época, reconcilian y reenvían"]
```

### 12.4 Evidencia privada

```mermaid
flowchart LR
  F["Copia sintética elegida"] --> K["Lienzo ≤ 800 px, JPEG 0,8: sin metadatos"]
  K --> V["Vista previa y autorización"]
  V --> IN["init(): tipo y tamaño"]
  IN --> PU["put(): número mágico, tamaño, sin EXIF, ≤ 300 KiB"]
  PU --> L["link(): enlace firmado de 60 s"]
  PU --> WD["withdraw(): borra el fichero y anota en el diario"]
  IN -. "sin terminar tras 10 min" .-> CL["clean()"]
```

---

## 13. Pendientes de arquitectura

1. Motor Supabase. Hecho en local el 20-dic-2026 (SQL, RLS, PostGIS, Storage, Auth, correo de prueba, enlace que caduca, copia y restauración por separado con inventario y validación previa, §0.9; parada y arranque reales; copia desechable). Pendiente: repetir la pila desde la candidata y todo lo que solo un servicio gestionado puede acreditar (`LIMITACIONES.md` A1).
   - **Decidir qué componente inspecciona las evidencias en el servidor** (Exif y otros segmentos) y custodia la clave de servicio fuera del entorno del operador. Sin esa decisión, la carga directa sigue cerrada y el requisito no se cumple en este motor.
2. Camino de configuración para una compilación con cuentas fuera del laboratorio: **resuelto en el código** (`terra/platform/servicio.json`, §15.4), apagado por omisión. Pendiente: un proyecto real que lo rellene (§15.5).
3. Origen dedicado para la aplicación con cuentas.
4. Herramienta de operación que exporte `withdrawals` con `sync_journal_since()` y llame a `sync_after_restore()`: existe como `supabase/backup_restore.py` para la pila local (**E**, endurecida y ensayada con `supabase/recovery_check.py`, cifra del ensayo final: ver el acta; no cierra ni reabre el servicio); para un proyecto gestionado, **P** (procedimiento manual en el manual de operación, 4.3).
5. Funciones de gestión de campañas y limpieza de subidas interrumpidas en el motor Supabase. La comprobación de Exif en servidor es el punto 1. El diario de borrados de objetos existe (tipo `evidence`, **E** en local; sin probar en un servicio gestionado).
6. Semilla de producción separada de la campaña de ensayo: **resuelta en el generador** (`supabase/managed/prepare.py`, §15.5); sin cargar en ningún proyecto real.
7. Retención de `sync_ops` (y de `ops` en el laboratorio): hoy crece sin límite; `compact()` solo recorta el registro de cambios.
8. Exportación completa del almacén local (notas, series, compromisos) y aplicación de los favoritos al importar un paquete.
9. Fuentes tipográficas alojadas en el propio sitio.
10. Teléfono real (Android); hasta ahora, emulado.
11. Crear el proyecto gestionado de la Unión Europea (preparado, no creado) y ensayar en él lo que solo un servicio real acredita (§15.5; `LIMITACIONES.md` A1).

---

## 14. Módulos de Explorar, Observar y Análisis

Añadido el 20-dic-2026. Describe tres módulos del cliente y sus generadores, que se escribieron después de las secciones 1 a 13. Marcas de esta sección: **E** solo si existe un archivo de resultados que lo acredite (se cita); **L** verificado por lectura; **P** pendiente. Las líneas de `docs/plataforma.js` son orientativas: ese archivo se editaba mientras se escribía esto; la función nombrada es la referencia.

### 14.1 Piezas

| Módulo del cliente | Pantalla | Generador en Python | Núcleo probado sin navegador |
|---|---|---|---|
| `docs/atlas.js` | Explorar: mapa SVG propio con zum y desplazamiento, capas, control de tiempo, lista equivalente y calendario natural | `terra/platform/atlas.py` (`map_figure`, `timeline`, `atlas_data`, `calendar_html`, `atlas_html`); ilustraciones en `terra/platform/illustrations.py` (`CARD_ART`) | `tests/atlas.test.js` (**L**) |
| `docs/seguimiento.js` | Observar: seguimiento fotográfico, comparación de visitas y de años, copia local | `terra/platform/monitoring.py` (`data`, `photos_html`, `compare_html`, `stages_html`, `data_html`) | `tests/seguimiento.test.js` (**L**) |
| `docs/analisis.js` | Análisis: cobertura de visitas propias por lugar y mes, «¿Dónde faltan visitas?» y exportación propia con manifiesto | `terra/platform/own_analysis.py`; la cobertura publicada sigue en `pages.py:analysis_data` y `render_analysis` | `tests/analisis.test.js` (**L**) |

Más `terra/platform/export.py`: orden de línea de comandos que reproduce la exportación de la **cobertura publicada** (no la exportación propia). `python -m terra.platform` (`pages.py:write()`) escribe las páginas y sella el trabajador de servicio.

**Cómo se enlazan.**

1. Cada página incrusta sus datos en un bloque `<script type="application/json">` con identificador propio: `#atlas-data`, `#seguimiento-data`, `#own-analysis-data`, y `#analysis-data` para la cobertura publicada. Los módulos leen ese JSON; **ninguno hace peticiones de red** (las pruebas `test_atlas.py` `Shell`, `test_monitoring.py` `Shell` y `test_export.py` `OwnAnalysis.test_module_asks_for_no_location_and_no_remote_resource` buscan `geolocation` y direcciones `http` en el código; **L**).
2. Cada módulo es una función autoejecutable con dos partes: un **núcleo puro** (se puede cargar con `require` en Node, sin DOM) y la parte de navegador, que se salta si no hay `document`. El núcleo importa de `plataforma.js` lo que comparte (`mineFor`, `viriditasInterval`, `sha256`, formatos de fecha y plural) a través de `globalThis.TerraApertaCore`, que `plataforma.js` define antes de pedir nada.
3. Cada módulo se carga solo en su página (`test_atlas.py:127` y `test_monitoring.py` comprueban dónde aparece cada `<script>`) y los tres están en la lista de archivos del trabajador de servicio: constante `files` y expresión `visited` de `docs/sw.js`. Las capas beta (§15.1 y §15.2) siguen el mismo esquema. El nombre de versión del conjunto instalado se calcula sobre esa lista (`terra/worker.py`; `tests/test_worker.py`, **L**).
4. Sin JavaScript, las páginas se leen: mapa, lista, calendario y textos son HTML generado; lo que necesita el módulo está escrito `hidden` o dice que necesita JavaScript (`own_analysis.py`, `data-own-nojs`).

### 14.2 Eventos del documento

Todos son `CustomEvent` lanzados con `document.dispatchEvent` y escuchados con `document.addEventListener`. Ninguno cruza pestañas (para eso están `BroadcastChannel` y el sello de identidad de §3.2).

| Evento | Lo lanza | Lo escuchan | Datos (`detail`) | Para qué |
|---|---|---|---|---|
| `terra:ready` | `plataforma.js`, justo después de asignar `window.TerraAperta` y **antes** de cablear la página (`wireExplore`, `wireObserve`, etc.) | `atlas.js`, `analisis.js` y `seguimiento.js` (una vez cada uno, si `window.TerraAperta` aún no existía al cargarse); `lab/static/laboratorio.js` | ninguno | Avisar de que el almacén local, la identidad y el catálogo están disponibles. Un módulo que reaccione aquí no debe suponer que la página ya está cableada |
| `terra:identity` | `plataforma.js`: `switchIdentity()` (entrar o salir de una cuenta) y `savePlaces()` (cambian los favoritos de esa identidad) | `lugares.js` (relee favoritos), `atlas.js` (redibuja el tiempo), `analisis.js` (reinicia la confirmación de exportar y redibuja), `seguimiento.js` (relee su almacén de esa identidad y redibuja) | ninguno | Cambió la identidad visible o sus favoritos. Efecto secundario conocido (**L**): guardar un lugar también reinicia la casilla «he revisado qué lleva la tabla» de Análisis |
| `terra:plan` | `plataforma.js`: `updateCalendar(date, place)`, al planificar en Explorar | `atlas.js` (mueve el calendario a esa semana) | `{date, place}` | Sincronizar el planificador con el calendario natural |
| `terra:field` | `plataforma.js`: al cerrar una visita (`wireObserve`) y al añadir una visita a una serie de Viriditas (`wireViriditas`) | `seguimiento.js` (redibuja la comparación de visitas) | ninguno | Cambió el almacén de campo (`TA.field`) |
| `terra:local-copy` | `seguimiento.js`, al terminar de añadir una copia local | `plataforma.js` (`wireViriditas` redibuja sus series, porque la copia puede traer series de Viriditas) | ninguno | Una copia restaurada ha cambiado notas o series de Viriditas |
| `terra:mine` | `plataforma.js`: `renderMine()` | `lab/static/laboratorio.js` (añade «aportar» en la compilación del laboratorio) | `{box}` (el contenedor de Mi mundo) | Punto de extensión de la compilación de laboratorio. La pública no lo escucha |
| `terra:participate` | `plataforma.js`: `wireParticipate()` | `lab/static/laboratorio.js` (añade el panel de la pasarela) | ninguno | Ídem |
| `terra:write-error` | `plataforma.js`: `warnWrite()` | `plataforma.js` (muestra un aviso `role="alert"` que queda hasta salir de la página) | ninguno | Una escritura no llegó al dispositivo (§3.1) |

**Qué acreditan las pruebas.** Comprueban el resultado visible, no el evento: `tests/e2e/observar.mjs` O7 (la comparación aparece tras cerrar dos visitas), `tests/e2e/atlas.mjs` A8 (el calendario se mueve a la semana planificada) y `tests/e2e/observar_aislamiento_copias.mjs` I1–I3 (el cambio de cuenta redibuja sin mezclar), todas con archivo de resultados (**E**). Que sea precisamente cada evento el que dispara el redibujado es **L**.

### 14.3 Qué guarda cada almacén local

| Módulo | Dónde | Qué guarda | Qué **nunca** guarda ni lleva |
|---|---|---|---|
| `atlas.js` | Memoria de la página (objeto `state`: modo, día, periodo, selección y calendario) | Nada persistente | No escribe nada en ningún almacén. Lee `TA.field.visits` y `TA.identity` para las capas del dispositivo (visitas y minutos **por lugar**, sin posición, sin visitas borradas ni de otra cuenta: `localLayer`) |
| `analisis.js` | Sin almacén propio | Nada. Lee `TA.field.visits` (mismas reglas) y la lista de lugares guardados (`localStorage`, `terra-aperta.places.v1[@cuenta]`, solo lectura). Escribe solo descargas (`mis-visitas.csv` y `mis-visitas-manifiesto.json`) | La tabla y el manifiesto no llevan posiciones, notas libres, fotos, cuenta ni los campos de cada registro |
| `seguimiento.js` | Base IndexedDB **propia** `terra-aperta-seguimiento`, versión 2 (distinta de `terra-aperta` y de la del Cuaderno) | Almacén `series` (`id`, `name`, `place`, `framing`, `created`, `account`) y almacén `photos` (`id`, `series`, `date`, `w`, `h`, `note`, `created`, `blob`, `thumb`, `account`, con índice por `series`). Clave primaria compuesta `pk = cuenta + carácter nulo + id` (`recordKey`), de modo que dos cuentas, o una cuenta y el invitado, pueden usar los mismos identificadores sin colisión. La migración de la versión 1 a la 2 reescribe las filas con la clave compuesta (`db()`) | Nunca se sincroniza ni entra en el paquete manual. Las fotos se recodifican (lienzo, JPEG, lado máximo 1600 px) y no conservan metadatos. Salen del dispositivo solo dentro de una copia que la persona descarga |
| `seguimiento.js` (copia local) | Escribe en `TA.field` (almacén `terra-aperta.field.v1[@cuenta]`, §3.1) lo que trae una copia restaurada | `notes` (notas libres) y `series` (series de Viriditas) | La copia **no nombra la cuenta** (`buildCopy` no la incluye): al restaurar, lo añadido pasa a la identidad vigente. No sustituye nunca lo que hay (§14.5) |

Los dos almacenes que escribe `seguimiento.js` (la base de fotos y `TA.field`) son independientes: no hay transacción entre ellos. La restauración escribe primero las series y fotos de forma atómica y después las notas y series de Viriditas. El éxito de notas y series se anuncia **solo cuando la escritura está en disco** (`commitDurable` en `docs/plataforma.js`); si falla, el aviso es «Copia añadida solo en parte: … Las notas y las series de Viriditas de la copia NO se han guardado. Vuelve a abrir la copia para añadirlas: lo ya guardado no se duplica.» (`copy_partial`) y un segundo intento no duplica (**E (archivo)** `tests/e2e/resultado-observar-integridad.json`). Dentro de la base de fotos, borrar una serie y sus fotos, y comprobar la serie y añadir una foto, van cada uno en **una sola transacción** sobre `series` y `photos`; si la serie ya no existe, el aviso es «Esa serie ya no existe en este dispositivo. No se ha guardado la foto.» (`series_gone`, **E (archivo)** mismo archivo). Ver `documentacion/LIMITACIONES.md` B1 sobre el estado de la prueba de agotamiento a mitad.

**Correcciones del 20-dic-2026 (`INFORME-TERRA-APERTA.md` §0.8).** (B) `commitDurable` **rechaza siempre** cuando no hay IndexedDB ni `localStorage`: una escritura solo en memoria nunca se da por duradera; el cambio se retira de memoria y el aviso dice lo guardado, sin borrar datos previos, y un segundo intento con almacenamiento no duplica. (A) `putAtomic` (`docs/seguimiento.js`) vuelve a leer, dentro de la misma transacción que añade las fotos, las series que la vista previa dio por presentes; si falta una o ya no es el mismo registro (también si otra serie ocupa el mismo identificador), aborta sin añadir nada y se muestra `copy_stale`. **E (archivo)** `observar_integridad.mjs`, 21 comprobaciones en español y francés con aserciones tras recargar (§0.2 y §0.8 del informe). **Límites:** B se probó con el bloqueo simulado de Codex, no con un navegador en modo privado real ni con el disco lleno de verdad; A compara el registro entero de la serie, y un cambio en las fotos ya existentes de esa serie no invalida la copia.

### 14.4 Semántica del tiempo y de los huecos (resumen)

- `revisionAt(revs, date, mode, pid)` (`atlas.js`): «publicado» es la última revisión emitida el día o antes; «observado» es la última revisión cuyo periodo, para ese lugar, contiene el día (una corrección posterior gana). Un lugar sin medida propia no hereda la cifra de otro.
- `revisionAt`: el día de emisión de una edición se calcula en la hora de los pilotos (Europe/Madrid), no en UTC.
- **El día de una visita, de una nota, de un plan y de la fecha del nombre de una copia es el día LOCAL de la persona** (`localDay()` en `docs/plataforma.js`; `today()` en `docs/seguimiento.js`, `docs/analisis.js` y `docs/atlas.js`). Se corrigió un fallo real de medianoche con UTC: una visita a las 00:30 en París caía en el día anterior. Las marcas de creación (`created`, `now`) siguen en UTC (ISO 8601). Lo que sigue usando UTC a propósito es la aritmética de calendario sobre fechas ya escritas (`addDays`, día de la semana).
- `localLayer`: «publicado» cuenta las visitas con fecha hasta el día; «observado», las del periodo. Ambas por la **fecha de la salida**, no por cuándo se anotó la visita (ese instante no se guarda y la pantalla lo dice). No es una reconstrucción de «lo que se sabía entonces».
- `gaps` (`analisis.js`): meses sin visita cerrada de esta identidad hasta el mes de hoy **incluido**; la pantalla dice «Meses del año, hasta el actual incluido». Un hueco es esfuerzo que falta, no ausencia. Detalle y matices en `documentacion/MEMORIA-CIENTIFICA.md` §4 y §5.

### 14.5 Copia local: formato y reglas

- Esquema `terra-aperta/copia-local/1`: `series`, `photos`, `notes`, `viriditas` y `sha256` (suma de esas cuatro listas). Se lee con `readCopy`, que comprueba el esquema, la suma y cada elemento por separado; lo que no cumple se **rechaza**, no se repara. Una foto exige JPEG que pase la lista blanca de segmentos en todo el archivo (`hasJpegMarkers`: cabecera JFIF, perfil de color `ICC_PROFILE` que añade Edge, tablas, cabecera de imagen y barridos; comentarios, Exif, IPTC, otros segmentos y bytes tras el final se rechazan), lado ≤ 1600 y su serie presente en la copia. Sin hacer: límites conjuntos de tamaño de la copia y recodificación al importar.
- `classifyCopy` compara con lo que hay: **añadir** (identificador nuevo), **igual** (mismo identificador y contenido idéntico) o **conflicto** (mismo identificador con otro contenido). En las series de Viriditas la hora del día entra en la comparación: dos series con las horas intercambiadas son conflicto. Un conflicto **nunca se sobrescribe**. Una foto de una serie en conflicto también es conflicto.
- La vista previa cuenta `+` añadir, `=` igual y `!` conflicto antes de escribir. Aplicar escribe series y fotos con `putAtomic` (`add`, no `put`): si un identificador ya existe porque el almacén cambió entre la vista previa y la aplicación, la transacción falla con `ConstraintError`, no se añade nada y la página dice `copy_stale`. Además, `putAtomic` relee dentro de esa misma transacción las series que la vista previa dio por presentes y aborta con `copy_stale` si faltan o cambiaron (§14.3). Cualquier otro fallo de escritura dice `no_space`. Si la identidad cambia a mitad, dice `identity_changed` y no escribe.
- Pruebas: `tests/seguimiento.test.js` (formato, suma, rechazos, conflictos; **L**); `tests/e2e/observar.mjs` O6, `observar_aislamiento_copias.mjs` I1–I3, C1, C2 y `observar_integridad.mjs` (restauración parcial, borrado concurrente, alta en serie borrada, comentario JPEG, casos B y A de §0.8) (**E**); C3 (agotamiento a mitad) y C4 (copia obsoleta) superados tras corregir la prueba y un defecto de `run` (**E**; ver `INFORME-TERRA-APERTA.md` §0.2).

### 14.6 Lo que sigue pendiente de esta sección

1. Hecho el 20-dic-2026: C3 inyecta el fallo en `add` y pasa. Queda sin prueba guardar una foto nueva con el almacenamiento agotado; Codex midió que con una cuota simulada de 1024 bytes la foto se guardó igualmente (el límite anunciado no produjo rechazo).
2. Un E2E que pase por los eventos de §14.2 con dos pestañas y una restauración a la vez (hoy solo se prueban por separado).
3. Una exportación completa del almacén local: sigue sin cubrir compromisos y preferencias (§13, punto 8). La copia local cubre fotos, series de fotos, notas y series de Viriditas.

---

## 15. Capa beta del mapa y de Observar, teléfono, servicio gestionado y herramienta de recuperación

Añadido el 20-dic-2026 en la revisión posterior a §14. Marcas: **E** ejecutado con archivo de resultados; **L** por lectura; **P** pendiente; «simulado» si las llamadas externas están sustituidas.

### 15.1 Capa beta del mapa

`docs/beta-mapa.js` y `docs/beta-mapa.css` se cargan tras `atlas.js` en la página de Explorar (`terra/platform/pages.py`, `scripts=("atlas.js", "beta-mapa.js")`). No sustituyen el motor del mapa: meten la región entera en el mismo marco, añaden geometría de contexto procedente de fuentes oficiales abiertas y ordenan la página en un espacio a la vez (mapa, lista, calendario, salidas). **No piden nada a la red al usarse**: la geometría es un bloque incrustado en `beta-mapa.js`, escrito por `informe/beta-geo/build.py`. Las fuentes y sus licencias constan en `docs/beta-geo/fuentes.json`, que no entra en el trabajador de servicio. Licencias comprobadas el 20-dic-2026 (`licence_check`): IGN (BD TOPO y ADMIN EXPRESS) con Licence Ouverte 2.0 y, en España, uso libre con reconocimiento (CC-BY 4.0 en los productos citados). **La «doble línea» del Sena es la geometría de la fuente**, no un defecto: la entidad «la Seine» de BD TOPO cierra 12 lazos alrededor de islas cerca de Saint-Germain-en-Laye y lleva 27 conectores cortos; no se añadió ni se quitó nada. La tarjeta del mapa pasa a Observar solo el identificador público validado del lugar (`?lugar=`): sin coordenadas y sin tocar los favoritos.

### 15.2 Capa beta de Observar y teléfono

`docs/beta-observar.js` y `docs/beta-observar.css` (con `seguimiento.js`, en la página de Observar). En el teléfono: los accesos secundarios van agrupados bajo un menú accesible «Más» (en francés, «Plus»; botón `data-more`, `aria-expanded`, cierre con Escape o al pulsar fuera; sin JavaScript siguen siendo una lista) y la barra principal Mapa/Observar queda abajo y se oculta mientras se escribe en un campo (`terra/territory_web.py::_shell`; `docs/plataforma.js`). El lugar sigue visible en Observar. Al pulsar «Detectado», el foco pasa al recuento (el botón «+»), **que nunca viene relleno**: no se presupone un cero. Los borradores se guardan por identidad en `localStorage` y sobreviven a una ida al mapa, a una recarga o a cerrar la pestaña. `observePlace` (`docs/plataforma.js`) toma el lugar de `?lugar=` solo si está en el catálogo público, lo guarda en `sessionStorage` de esa pestaña y, si discrepa de la salida planificada explícita, **pregunta** (`data-place-clash`) en vez de elegir. Todo esto está probado por emulación; **nada en un teléfono físico** (**P**).

### 15.3 Fechas

El día es el **local** (§14.4). Antes se usaba UTC y una visita cerca de la medianoche local caía en el día equivocado.

### 15.4 Servicio de sincronización fuera del laboratorio

`terra/platform/servicio.json` (en el repositorio, sin secretos) se valida (`terra/platform/service.py`) y se copia a `docs/plataforma/servicio.json`. Por omisión es `{"v":1,"engine":"none"}`: apagado, el sitio no habla con ningún servicio. Para un proyecto, solo se admiten la dirección, la clave publicable y la región; el generador **rechaza** una clave secreta o de servicio, una región fuera de la Unión (se aceptan `eu-west-1`, `eu-west-3`, `eu-central-1`, `eu-north-1` y `eu-south-1`; Londres y Zúrich se rechazan), `invite_only` falso, una dirección que no sea https (salvo esta máquina, para ensayos) y cualquier campo desconocido. En el navegador, `serviceOf()` repite las comprobaciones de dirección y de clave y apaga el servicio si fallan. La sincronización cubre **solo** favoritos de lugares, temas, salidas planificadas y resumen de esfuerzo sin posición, y **antes** enseña exactamente lo que se enviará (`drawSync()`); **nunca** notas, fotos, trayectos ni posiciones. Cliente: **L** y simulado (`tests/supabase_transport.test.js`); con un proyecto real, **P**.

### 15.5 Proyecto gestionado: preparado, no creado

`python -m supabase.managed.prepare --site <https://…/> --out <carpeta fuera del repositorio>` escribe un árbol reproducible `supabase/` (`config.toml`, `migrations/`, `seed.sql`, `.generated-by-prepare`): las mismas migraciones que la pila local, una semilla de referencia **sin campaña de laboratorio**, y una configuración con el registro libre cerrado (`enable_signup = false` en `[auth]`), confirmación por correo, contraseña mínima de 12 caracteres, rotación de credenciales de refresco y las direcciones de retorno `lugares/` y `fr/lieux/`. Hallazgo del ensayo: en `[auth.email]`, `enable_signup` debe seguir en `true`; si no, se desactiva también la entrada por correo. `python -m supabase.managed.preflight [--online]` nombra lo que falta y dónde ponerlo, sin imprimir valores (`--online` pregunta solo a los puntos públicos con la clave publicable). **El proyecto no existe.** El árbol se ensayó en una pila local con cuentas ficticias: `tests/gestionado_local.mjs`, 29 comprobaciones, todas correctas (`tests/resultado-gestionado-local.json`); eso **no** acredita el servicio gestionado. Procedimiento: `MANUAL-INSTALACION-Y-DESPLIEGUE.md`, B.3 bis.

### 15.6 Herramienta de recuperación

Endurecida (`supabase/backup_restore.py`, §6): comprobaciones explícitas en lugar de `assert`, diario obligatorio, bloqueo de reapertura, copia del diario aplicado en el registro de cada restauración, `--only db|files`, pruebas unitarias de 11 a 24. Sigue siendo solo para la pila local.
