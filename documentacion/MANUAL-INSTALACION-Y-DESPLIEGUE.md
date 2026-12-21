# Terra Aperta · Manual de instalación local y de despliegue

Fecha: 20-dic-2026. Dos partes de naturaleza distinta:

- **Parte A · Instalación local.** Reproducible desde cero en Windows. Ensayada.
- **Parte B · Despliegue.** Procedimiento **no ejecutado**. Nada de lo que describe se ha hecho: no se ha publicado, ni creado ninguna cuenta ni proyecto, ni activado facturación. Única excepción: el ensayo de Supabase **en local** (A.7), que no es un despliegue. El proyecto gestionado de la Unión Europea está **preparado, no creado** (B.3 bis).

Lo local no está «desplegado». Todo lo que este manual llama ensayado ocurrió en `127.0.0.1`.

## Marcas de cada paso

| Marca | Significado |
|---|---|
| **Ensayado en local** | Ejecutado en esta máquina. Si no se indica otra cosa, el 20-dic-2026 en una copia desechable de la candidata, con los servidores en los puertos 8775 y 8776 para no interferir con 8765 y 8766 |
| **Ensayado en local (informe)** | Ejecutado el 19-dic-2026 según `INFORME-TERRA-APERTA.md`; no repetido hoy porque usa el puerto 8766 |
| **Ensayado en local (Supabase, 20-dic-2026)** | Ejecutado en una copia desechable con la pila local de Supabase (A.7); medido por la sesión principal (`INFORME-TERRA-APERTA.md` §0.6) |
| **Ensayado en pila local (configuración gestionada)** | Ejecutado el 20-dic-2026 contra una pila local levantada con el árbol que escribe `supabase/managed/prepare.py`, con cuentas ficticias (`tests/gestionado_local.mjs`, 29 comprobaciones, `tests/resultado-gestionado-local.json`). **No es el servicio gestionado** |
| **Simulación** | Comprobado con llamadas externas sustituidas por código de prueba |
| **Verificado por lectura** | Comprobado leyendo el código o la documentación oficial; no ejecutado |
| **No ensayado** | Ni ejecutado ni comprobable hoy. Para el proyecto gestionado se escribe «no ensayado (servicio gestionado)» |
| **Requiere teléfono Android físico** | No se puede acreditar sin un teléfono real: hasta ahora, solo emulado |
| **Por confirmar en destino** | Solo un proyecto gestionado real puede resolverlo; hoy no existe ninguno |

## Siglas y términos

| Término | Significado |
|---|---|
| API | Interfaz de programación: direcciones a las que un programa pide o envía datos |
| CLI | Interfaz de línea de órdenes |
| CNAME | Registro del sistema de nombres de dominio (DNS) que apunta un nombre a otro |
| DNS | Sistema de nombres de dominio |
| HTTPS | Protocolo web cifrado |
| JWT | Testigo de sesión firmado que emite el servicio de identidad |
| pgTAP | Marco de pruebas unitarias para PostgreSQL |
| PostGIS | Extensión espacial de PostgreSQL |
| PR | Propuesta de cambios en GitHub (*pull request*) |
| RGPD | Reglamento General de Protección de Datos |
| RLS | Seguridad por fila de PostgreSQL |
| RPC | Llamada a una función de la base a través de la API |
| SMTP | Protocolo de envío de correo (*Simple Mail Transfer Protocol*) |
| Clave publicable | Clave del proyecto que el navegador necesita y cualquiera puede leer; no da más acceso que el que permiten las políticas por fila. Distinta de la clave secreta y de la de servicio, que nunca se publican |
| Unión Europea (región) | Zona del proveedor donde viven los datos del proyecto; no se puede cambiar sin migrar |
| SQL | Lenguaje de consulta de bases de datos |
| WSL | Subsistema de Windows para Linux, del que depende Docker Desktop |
| Origen | Esquema, nombre de máquina y puerto de una dirección web |
| Trabajador de servicio | *Service worker*: programa del navegador que sirve copias guardadas |

---

# Parte A · Instalación local en Windows

## A.1 Requisitos

| Requisito | Versión comprobada | Para qué | Nota |
|---|---|---|---|
| Windows 10 u 11 con PowerShell | Windows 11 Pro | Todo | — |
| Git | — | Obtener la candidata | — |
| Python | 3.12.6 | Generador, laboratorio y pruebas | Los flujos de GitHub usan 3.12 |
| Paquete `tzdata` de Python | 2024.1 | `terra/edition.py` usa la zona `Europe/Madrid`; Windows no trae base de zonas horarias | **Necesario** para `python -m terra` y para cuatro módulos de prueba. Sin él, `python -m terra.platform` y el laboratorio sí funcionan |
| Paquetes `shapely` y `pyproj` | 2.0.6 y 3.6.1 | Seis pruebas de `tests/test_boundaries.py` y la herramienta `terra/boundaries.py` | **Opcionales**: sin ellos esas seis pruebas se omiten |
| Node.js | 22.17.1 | Pruebas del cliente | Los flujos de GitHub usan 20. No hay `package.json`: no se instala ningún paquete |
| Microsoft Edge | Instalado en la ruta habitual | Solo las pruebas de navegador | Otra ruta: variable de entorno `EDGE` (`tests/e2e/cdp.mjs`) |
| Puertos 8765 y 8766 libres en `127.0.0.1` | — | Servidores locales | Cambiables con `--public` y `--lab`. Las pruebas de navegador y el fin de semana SQLite aceptan `PUBLIC_PORT` y `LAB_PORT` (A.5) |

No hacen falta para la instalación local del laboratorio con SQLite: Docker, la CLI de Supabase, `psql`, ni conexión a internet (salvo `python -m terra`, que lee los proyectos hermanos). Sí hacen falta Docker y la CLI para el motor Supabase (A.7).

Hallazgo de hoy (**ensayado en local** con un entorno virtual limpio, sin paquetes): el generador no es estrictamente «sin dependencias» en Windows. Sin `tzdata`, `import terra.build` falla con `ZoneInfoNotFoundError: 'No time zone found with key Europe/Madrid'` y `python -m unittest` ejecuta 96 pruebas con 4 errores de carga (`test_edition`, `test_places`, `test_series`, `test_terra`) y 6 omitidas. Instalar `tzdata` es una instalación de paquete: la decide el propietario.

## A.2 Instalación paso a paso

Todas las órdenes se ejecutan en PowerShell desde la raíz de la candidata.

| Nº | Paso | Orden | Resultado esperado | Marca |
|---|---|---|---|---|
| 1 | Obtener el código | `git clone <carpeta-o-dirección-del-repositorio> terra-aperta-candidata`, entrar en la carpeta y `git switch feat/terra-aperta-platform` | Rama `feat/terra-aperta-platform` | **Verificado por lectura** (la candidata ya existe; hoy se ensayó sobre una copia de ficheros, no sobre un clon). La rama solo existe en el clon local: no está en GitHub |
| 2 | Comprobar herramientas | `python --version` · `node --version` | 3.12 o posterior · 20 o posterior | **Ensayado en local** |
| 3 | Comprobar la zona horaria | `python -c "import zoneinfo; zoneinfo.ZoneInfo('Europe/Madrid')"` | Sin salida ni error | **Ensayado en local** (falla en un entorno sin `tzdata`) |
| 4 | Generar las páginas | `python -X utf8 -m terra.platform` | `<n> files; worker terra-aperta-release-<huella>` | **Ensayado en local**: 30 ficheros en 1,2 s; huella sin cambios. Esa medida es **anterior** a la capa beta del mapa, a la de Observar y a `plataforma/servicio.json`: el número actual no se ha vuelto a medir |
| 5 | Pruebas de Python | `python -m unittest` | `Ran <n> tests` · `OK` | **Ensayado en local** (con `tzdata`, `shapely` y `pyproj` presentes). El recuento actual está en `INFORME-TERRA-APERTA.md` §0.2; este manual no lo repite |
| 6 | Pruebas del cliente | Véase A.3 | `ok` en cada una | **Ensayado en local**; el recuento actual está en `INFORME-TERRA-APERTA.md` §0.2 |
| 7 | Compilar el laboratorio | `python -m lab build` | `lab build: …\lab\build` | **Ensayado en local** |
| 8 | Reiniciar los datos de ensayo | `python -m lab reset` | `lab reset; identities in lab/data/cuentas-ensayo.json: ensayo-ana, ensayo-bruno, participante-1, …` | **Ensayado en local** |
| 9 | Arrancar | `python -m lab serve` | Dos direcciones y «Nothing listens beyond 127.0.0.1» | **Ensayado en local** (con `--public 8775 --lab 8776`) |
| 10 | Abrir | Público: `http://127.0.0.1:8765/` · Laboratorio: `http://127.0.0.1:8766/` | El laboratorio muestra la banda permanente | **Ensayado en local (informe)** |
| 11 | Parar | `Ctrl+C` en la ventana del servidor | — | **Verificado por lectura** |

Notas:

- El generador (`python -X utf8 -m terra.platform`) escribe también la capa beta del mapa (`docs/beta-mapa.js` y `.css`, con la geometría de contexto incrustada en el script), la de Observar (`docs/beta-observar.js` y `.css`), el registro de fuentes `docs/beta-geo/` (`fuentes.json`, con licencias comprobadas el 20-dic-2026, y `contexto.geojson`) y `docs/plataforma/servicio.json` a partir de `terra/platform/servicio.json`, en español y en francés. Si `servicio.json` no es válido (clave secreta, región fuera de la Unión, `invite_only` falso, dirección que no es https, campo desconocido), **el generador se detiene en vez de publicarlo**. El trabajador de servicio instala los archivos `beta-mapa.js`, `beta-mapa.css`, `beta-observar.js`, `beta-observar.css` y `plataforma/servicio.json`; `docs/beta-geo/` **no** está en su lista de instalados ni en la de páginas guardadas al visitarlas (`docs/sw.js`): sin red, el enlace «fuentes» de la capa del mapa depende de que el navegador tenga ese archivo de otra visita, y no consta que lo tenga (por confirmar).
- El paso 4 no usa la red y no descarga ediciones. `python -m terra` sí lee los proyectos hermanos y escribe una edición nueva: no forma parte de la instalación local.
- El paso 7 borra y recrea `lab/build/`. El paso 8 borra `lab/data/*.sqlite*` y genera identidades nuevas; no borra `lab/data/retiradas.jsonl` ni `lab/data/evidencias/` (véase el manual de operación, apartado 4.4).
- `lab/build/` y `lab/data/` están en `.gitignore`. Las identidades de ensayo solo sirven en `127.0.0.1`.
- `python -m lab serve` arranca solo si existe `lab/build/`. Si falta `lab/data/cuentas-ensayo.json`, ejecuta un reinicio por su cuenta (`lab/server.py:serve()`).
- Opciones: `--public <puerto>`, `--lab <puerto>`, `--no-public`, `--no-lab`. Para un puerto alternativo del laboratorio sin el público, el orden importa: `python -m lab serve --lab 18766 --no-public`. El analizador agrupa los argumentos por parejas; con `--no-public` delante, `--lab` no se lee bien.

## A.3 Pruebas del cliente (Node)

Cada archivo `tests/*.test.js` se ejecuta con `node --test tests/<archivo>.test.js`. La lista de archivos y el recuento de pruebas están en `INFORME-TERRA-APERTA.md` §0.2 («Node»); este manual no los repite para que no se desfasen. Cada ejecución termina con código de salida 0. **Ensayado en local.** Ninguna abre puertos.

## A.4 Cómo comprobar que quedó bien

Con el servidor en marcha, en otra ventana de PowerShell (`curl.exe`, no el alias `curl`):

| Comprobación | Orden | Esperado | Marca |
|---|---|---|---|
| El público responde | `curl.exe -s -o NUL -w "%{http_code}" http://127.0.0.1:8765/` | `200` | **Ensayado en local** |
| El público no admite escritura | `curl.exe -s -o NUL -w "%{http_code}" -X POST http://127.0.0.1:8765/` | `405` | **Ensayado en local** |
| El público no lleva configuración de laboratorio | `curl.exe -s -o NUL -w "%{http_code}" http://127.0.0.1:8765/lab-config.json` | `404` | **Ensayado en local** |
| El público no lleva la muestra ficticia | `curl.exe -s -o NUL -w "%{http_code}" http://127.0.0.1:8765/muestra/` | `404` | **Ensayado en local** |
| El laboratorio sí | `curl.exe -s -o NUL -w "%{http_code}" http://127.0.0.1:8766/lab-config.json` | `200` | **Ensayado en local** |
| La sincronización exige sesión | `curl.exe -s -o NUL -w "%{http_code}" "http://127.0.0.1:8766/sync/v1/changes?since=0"` | `401` | **Ensayado en local** |
| Solo escucha en local | `netstat -ano \| findstr "8765 8766"` | Dos líneas `127.0.0.1:…  LISTENING` | **Ensayado en local** |
| Cabeceras | `curl.exe -s -I http://127.0.0.1:8765/` | `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Cache-Control: no-cache` | **Ensayado en local** |

Los valores se obtuvieron hoy contra los puertos 8775 y 8776 de la copia desechable; el código del servidor es el mismo.

## A.5 Pruebas que usan los puertos 8765 y 8766

Arrancan y paran el servidor por sí mismas y reinician los datos de ensayo. **Una a la vez**, con `python -m lab serve` parado. Todas las pruebas de navegador y el fin de semana SQLite aceptan `PUBLIC_PORT` y `LAB_PORT` (por omisión 8765 y 8766), para cuando otro proceso ocupa esos puertos; por ejemplo `$env:PUBLIC_PORT = "18765"; $env:LAB_PORT = "18766"`. El laboratorio se arranca entonces con `--lab <puerto> --no-public`, en ese orden.

```powershell
node tests/fin_de_semana.mjs sqlite
node tests/e2e/prueba_h.mjs
node tests/e2e/dos_pestanas.mjs
node tests/e2e/capturas.mjs
python tests/mutaciones_r2.py --e2e
node tests/e2e/observar_integridad.mjs
```

`observar_integridad.mjs` (restauración parcial, borrado concurrente, alta en serie borrada, comentario JPEG, y los casos B y A de `INFORME-TERRA-APERTA.md` §0.8, en español y francés) arranca también el laboratorio (8766 por omisión, o `LAB_PORT`). La lista completa de pruebas de navegador y sus resultados está en `INFORME-TERRA-APERTA.md` §0.2.

Resultados: los de `INFORME-TERRA-APERTA.md` §0.2 (repetidos el 20-dic-2026 tras las correcciones de §0.7 y §0.8). **Ensayado en local (informe)**; este manual no los ha repetido. El teléfono fue emulado (Edge sin ventana, 390 × 844).

## A.6 Teléfono real por cable

**No ensayado. Requiere teléfono Android físico.** Sin abrir puertos:

1. Activa la depuración USB en el teléfono Android.
2. En el ordenador abre `edge://inspect` y, en *Port forwarding*, reenvía `8766 → 127.0.0.1:8766`.
3. En el teléfono abre `http://127.0.0.1:8766/lugares/`.

Qué mirar, cuando haya teléfono (nada de esto está acreditado en un dispositivo real; las pruebas de navegador usan un teléfono **emulado**):

- Los accesos secundarios agrupados bajo el menú «Más» (en francés, «Plus»), que se abre y se cierra con el dedo y con la tecla Escape, y la barra Mapa/Observar en la parte inferior, que se oculta mientras se escribe en un campo.
- En Observar, el lugar visible arriba; al pulsar «Detectado», el foco pasa al recuento, que **no viene relleno** (no se presupone un cero); el borrador sobrevive a una ida al mapa; la tarjeta del mapa lleva a Observar solo con el identificador público del lugar (`?lugar=`), sin coordenadas y sin cambiar favoritos, y si no coincide con el plan explícito, la página pregunta.
- El mapa beta con el dedo: desplazar, ampliar y seleccionar. El modo de desplazamiento táctil solo se ha probado por **emulación**.
- Cámara y almacenamiento reales al guardar una foto, y la fecha de las visitas pasada la medianoche local (el día es el **local**, no el de UTC).
- Sin red, que las pantallas instaladas abran con aviso de copia.

## A.7 Motor Supabase en local

**Ensayado en local el 20-dic-2026, en una copia desechable** (`naturaleza/terra-aperta-ensayo-supabase-2026-12-20`, datos sintéticos, pila retirada al terminar; detalle en `INFORME-TERRA-APERTA.md` §0.6). Todo **medido**. **No acredita un Supabase gestionado.**

Entorno de la ejecución:

- Docker Desktop actualizado por Pablo: motor 29.10.2. (El bloqueo anterior, Docker Desktop 4.33.1 con WSL 2.7.12, queda resuelto.)
- CLI de Supabase 3.7.0, obtenida con `npx` (no se instala globalmente).
- PostgreSQL 15.20 con PostGIS 3.3.

Resultado:

| Comprobación | Resultado |
|---|---|
| `supabase db reset` | las cinco migraciones desde cero y la semilla |
| Permisos por fila (RLS) | activados en 13 de 13 tablas de `public` |
| Almacenamiento | bucket `evidencia` no público; petición anónima rechazada |
| `supabase test db` (pgTAP) | 199 de 199 (114 + 85) |
| `node tests/fin_de_semana.mjs supabase` | 50 ok, 0 fallos, 0 pendientes. La prueba para y arranca la pila de verdad (`supabase stop` / `supabase start`); la variable `SUPABASE_CLI` indica cómo llamar a la CLI (por omisión, `npx --yes supabase`) |
| `python -m supabase.concurrency_check <contenedor>` | 7 de 7 tras la corrección de la carrera de `gw_submit` (5 de 7 antes) |
| `python -m supabase.recovery_check <proyecto>` | (cifra del ensayo final: ver el acta). Copias dañadas y diarios defectuosos rechazados con el destino idéntico, fallo intermedio deshecho, restauración buena, diario guardado con su huella, mitades por separado con su bloqueo de reapertura, `clear-lock`, repetición y copia vacía (`INFORME-TERRA-APERTA.md` §0.9). El total anterior al endurecimiento no vale para la herramienta actual |
| `node tests/gestionado_local.mjs <árbol>` | 29 de 29, 0 fallos, **con la configuración gestionada** (B.3 bis) en una pila local: alta sin invitación rechazada, invitación, enlace de un solo uso, contraseña mínima de 12, recuperación, dirección de retorno ajena ignorada, aislamiento entre cuentas, borrado de cuenta en cascada y diagnóstico en línea. Cuentas ficticias. **No es el servicio gestionado** |

Cerrados en local: enlace firmado antes y después de caducar, copia y restauración por separado de base y archivos (incluida una copia anterior al borrado de una evidencia; con inventario y validación previa tras §0.9), y parada y arranque reales. **No cumplido en este motor:** la carga de evidencias por el usuario está cerrada (sin política de inserción en `storage.objects`) porque Storage no inspecciona los bytes; el laboratorio con Supabase no puede subir evidencias, y falta una decisión de arquitectura sobre qué componente inspecciona en el servidor (`INFORME-TERRA-APERTA.md` §0.6). Diferencias con un servicio gestionado: `LIMITACIONES.md` A1.

Tres ajustes que la ejecución exigió y que ya están en la candidata (ninguna migración cambió):

1. `supabase/config.toml`: la sección `[inbucket]` se llama `[local_smtp]` (la CLI 3.7.0 rechaza la antigua).
2. Puertos 55320 (base sombra), 55321 (API), 55322 (base de datos) y 55324 (correo de prueba), en `config.toml` y en `tests/fin_de_semana.mjs`: Windows reservaba los puertos 54252 a 54351 en esta máquina y los habituales (54320 a 54324) quedaban dentro.
3. `supabase/tests/atlas_and_rls.test.sql`: la consulta de secuencias va dentro de `case`.

**Tras trasladar esos ajustes no se ha vuelto a levantar la pila desde la candidata.** El archivo `tests/resultado-fin-de-semana-supabase.json` de la candidata sigue diciendo `estado: pendiente`; el resultado consta en la copia y en el informe.

Para repetirlo desde la raíz de la candidata (Docker en marcha; **por lectura**, con los puertos de arriba):

```powershell
npx supabase start
npx supabase db reset
npx supabase test db
npx supabase status -o env
```

Después, con `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno de esa ventana:

```powershell
node tests/fin_de_semana.mjs supabase
python -m supabase.concurrency_check <contenedor-de-la-base>
python -m supabase.recovery_check <proyecto>
```

El ensayo de recuperación (`recovery_check`) usa una copia desechable y las mismas variables de entorno.

La copia y la restauración por separado usan `supabase/backup_restore.py` (manual de operación, apartado 4.3; solo pila local). Órdenes de la herramienta:

| Orden | Para qué |
|---|---|
| `python -m supabase.backup_restore backup <carpeta>` | Copia en una carpeta vacía: `bd.sql`, `archivos/` e `inventario.json` (el último). Con el servicio cerrado al público |
| `python -m supabase.backup_restore journal <archivo>` | Exporta el diario de retiradas; guardarlo aparte de las copias |
| `python -m supabase.backup_restore verify [<carpeta> [<diario>]]` | Solo lee: dice si la copia y el diario se pueden restaurar, e informa del bloqueo de reapertura (sale con código 1 mientras exista). Sin carpeta, solo comprueba el bloqueo |
| `python -m supabase.backup_restore restore <carpeta> <diario> [--only db\|files]` | Restaura; el diario es obligatorio. Código 0 y `restored`: se puede reabrir. Código 2 `refused`: no se tocó nada (o se deshizo lo tocado). Código 1 `DO NOT REOPEN`: no reabrir, corregir y repetir con la misma copia y diario. Código 3: fallo inesperado, tratar como no reabrir. `--only` deja siempre bloqueo (ensayo, no recuperación) |
| `python -m supabase.backup_restore clear-lock --i-have-reconciled` | Retira el bloqueo de reapertura después de conciliar a mano; nunca se borra el archivo |

La herramienta no cierra ni reabre el servicio: lo hace el operador. Todas las órdenes aceptan `--state <carpeta>` (carpeta de bloqueo y registros). Detalle y procedimientos, local y gestionado, en el manual de operación, apartado 4.3. Tras el endurecimiento de esta revisión, sus pruebas unitarias son 24 (eran 11).

`supabase/run_local.ps1` encadena estos pasos y guarda los registros sin claves en `informe/supabase-ejecucion/`; no consta que se haya lanzado desde la candidata. Y, para el cliente del laboratorio sobre ese motor:

```powershell
$env:LAB_ENGINE = "supabase"
python -m lab build
```

`lab/build.py:build()` exige una dirección `http://127.0.0.1` o `http://localhost` y rechaza una clave de servicio. `npx supabase start` descarga la CLI y las imágenes de Docker la primera vez. La clave de servicio va solo al entorno de quien ejecuta la prueba; nunca al repositorio ni al cliente.

**Límites.** La CLI publica los puertos en todas las interfaces (0.0.0.0), no solo en 127.0.0.1: en una red compartida, la pila local queda alcanzable desde fuera de la máquina (por lectura de la medición; hay que cerrarla con el cortafuegos o parar la pila al terminar). SQLite no acredita PostGIS, permisos ni Storage; el ensayo local sí los acredita para PostgreSQL local, pero no para un servicio gestionado (allí `auth.sessions` pertenece a otro rol).

---

# Parte B · Despliegue (procedimiento no ejecutado)

## B.0 Condiciones previas

Ninguna está cumplida hoy. El despliegue sigue bloqueado.

| Nº | Condición | Estado |
|---|---|---|
| 1 | Revisión independiente favorable de las correcciones | Pendiente. El dictamen de Codex del 20-dic-2026 ya se recibió (admitir para revisión humana con datos ficticios; bloquear publicación y uso de campo) y su respuesta está en `INFORME-TERRA-APERTA.md` §0.7; queda revisar esas correcciones |
| 2 | Motor Supabase ejecutado en local con todas sus pruebas en verde (A.7) | Parcial: ejecutado en local el 20-dic-2026 (pgTAP 199 de 199; fin de semana 50 ok, 0 fallos, 0 pendientes). La carga de evidencias está cerrada a falta de decisión de arquitectura, y la pila no se ha levantado desde la candidata sino desde la copia desechable |
| 3 | Fuentes tipográficas alojadas en el propio sitio: `terra/web.py` carga Google Fonts en la portada, el método y las ediciones | Pendiente |
| 4 | Flujos de GitHub al día: `.github/workflows/checks.yml` y `daily.yml` ejecutan solo `places_state`, `sw` y `app_notice`; faltan las demás pruebas de Node (lista en `INFORME-TERRA-APERTA.md` §0.2) | Pendiente |
| 5 | Origen dedicado para la aplicación con cuentas (B.1, decisión 3) | Pendiente |
| 6 | Camino de configuración del cliente para Supabase fuera del laboratorio (B.3, paso 9) | **Resuelto en el código, sin proyecto real**: `terra/platform/servicio.json` → `docs/plataforma/servicio.json` (por omisión apagado; solo dirección, clave publicable y región de la Unión). Falta rellenarlo con un proyecto que no existe (B.3 bis) |
| 7 | Semilla de producción sin la campaña de ensayo (B.3, paso 7) | **Resuelto en el código**: `supabase/managed/prepare.py` escribe una semilla de referencia sin campaña de laboratorio (B.3 bis, paso 3). Ensayada en pila local |
| 8 | Herramienta de exportación del diario de retiradas y de la copia (manual de operación) | Existe `supabase/backup_restore.py` (con inventario, validación previa, diario obligatorio, bloqueo de reapertura y códigos de salida; ensayo `recovery_check`, cifra del ensayo final: ver el acta), pero solo para la pila local (usa `docker exec`); para un proyecto gestionado, **pendiente** (procedimiento manual, sin herramienta: manual de operación, 4.3) |
| 9 | Revisión humana de normativa, menores, licencia y conservación antes de abrir participación real | Pendiente |

Las condiciones 1, 3 y 4 afectan al sitio público (B.2). Todas afectan a las cuentas (B.3). **Mientras 2 (completa), 5 y 8 sigan abiertas y no exista el proyecto, B.3 y B.3 bis no se pueden ejecutar** aunque el propietario lo autorice. Las condiciones 6 y 7 tienen ya su camino en el código, pero no se han ejercido contra un servicio gestionado.

## B.1 Decisiones que solo puede tomar el propietario

| Nº | Decisión | Opciones | Consecuencia |
|---|---|---|---|
| 1 | Publicar o no la plataforma en el sitio actual | Fusionar la rama en `main` de `Asensio94/terra-aperta`, o esperar | Sustituye la portada actual; la vuelta atrás es revertir la fusión |
| 2 | Crear cuenta y organización en Supabase | Sí o no | Acepta las condiciones del proveedor. Sin método de pago, el plan gratuito no puede cobrar |
| 3 | Origen de la aplicación con cuentas | (a) dominio propio, (b) subdominio de un dominio que ya tenga, (c) otra cuenta u organización de GitHub, cuyo `<nombre>.github.io` es otro origen | Un sitio de proyecto comparte origen con todos los de la misma cuenta. (a) cuesta dinero cada año; (b) y (c) no |
| 4 | Región del proyecto | En la Unión Europea: Irlanda (`eu-west-1`), París (`eu-west-3`), Fráncfort (`eu-central-1`), Estocolmo (`eu-north-1`) o Milán (`eu-south-1`), las que acepta `terra/platform/service.py`. Londres y Zúrich se ofrecen fuera de la Unión y el generador las rechaza | No se cambia después sin migrar el proyecto. Qué regiones ofrece hoy el proveedor: por confirmar en destino |
| 5 | Quién puede crear cuenta | Registro abierto con confirmación por correo, o solo por invitación. **El código y la configuración preparada solo admiten invitación** (`invite_only` no puede ser falso) | Con registro abierto haría falta correo saliente fiable y cambiar el código |
| 6 | Correo saliente | El integrado del proveedor o un SMTP propio | El integrado tiene límites por hora bajos y es para pruebas; cifras exactas: por confirmar en destino. Un SMTP propio es decisión de Pablo |
| 7 | Quién custodia la contraseña de la base y la clave de servicio | El propietario, en su gestor de contraseñas | Quien las tiene lo ve todo: ninguna migración limita una conexión de propietario |
| 8 | Responsable del tratamiento y texto de privacidad | — | Requisito del RGPD antes de admitir a terceros |
| 9 | Política ante cuotas | Suspender altas y subidas antes de agotar | Nunca activar facturación sin decisión expresa |
| 10 | Conservar o retirar `gw_op_set_role` y `gw_op_counts` | Existen para el ensayo | Menos superficie para la clave de servicio |
| 11 | Alojar o no en GitHub Pages la parte con cuentas | Los límites publicados de GitHub Pages desaconsejan usarlo para transacciones sensibles, como el envío de contraseñas. El cliente entra con correo y contraseña (`SupabaseTransport.login()` en `docs/plataforma.js`), que viajan al proveedor de identidad, no a GitHub; el enlace de invitación o de recuperación trae la sesión en el fragmento de la dirección y la página la retira de la barra de direcciones al leerla | Leer la política antes de publicar; las alternativas son otro alojamiento estático o una entrada sin contraseña, que no existe en el código |

## B.2 GitHub Pages: sitio público

Situación de partida (**verificado por lectura**): la candidata es un clon local cuyo remoto `origin` es la carpeta `naturaleza/terra-aperta` y cuyo envío está desactivado (`DISABLED-no-push`). El sitio publicado sale de `docs/` en `main` de `Asensio94/terra-aperta`. `.github/workflows/daily.yml` ejecuta `python -m terra` cada día a las 07:40 UTC y al fusionar cambios en `terra/**`, y confirma `docs/`.

| Nº | Paso | Orden o acción | Verificación | Vuelta atrás | Marca |
|---|---|---|---|---|---|
| 1 | Congelar la candidata | Órdenes de A.2 (pasos 4 a 6) y A.5 | Todo en verde; `git status` sin cambios inesperados en `docs/` | — | **Ensayado en local**, salvo A.5 (**informe**) |
| 2 | Revisar el árbol público | `git diff --stat main -- docs` y la prueba `PublicBuild` de `tests/test_platform.py` | Ni `lab-config.json`, ni `laboratorio.js`, ni `muestra/`; ninguna cadena de laboratorio | Corregir antes de seguir | La prueba, **ensayado en local**; el `git diff`, **no ensayado** |
| 3 | Confirmar los cambios en la rama | `git add` y `git commit`, mensaje en inglés | `git log -1` | `git reset --soft HEAD~1` | **No ensayado** |
| 4 | Llevar la rama a GitHub | Decisión 1. Con la cuenta Asensio94, añadir el remoto de GitHub y `git push -u <remoto> feat/terra-aperta-platform` | La rama aparece en GitHub | Borrar la rama remota | **No ensayado** |
| 5 | Abrir la propuesta de cambios | `gh pr create`, en español | `checks.yml` se ejecuta y pasa | Cerrar la PR | **No ensayado** |
| 6 | Fusionar | La hace el propietario; nunca automática | `main` contiene la fusión | Paso 9 | **No ensayado** |
| 7 | Esperar la publicación | `daily.yml` se dispara por el cambio en `terra/**`; después publica Pages | En *Actions*, ejecución en verde; en *Settings → Pages*, despliegue correcto | Paso 9 | **No ensayado** |
| 8 | Verificar el sitio servido | Abrir la portada y un lugar; comprobar que la huella de `sw.js` servido es la esperada; probar sin red; probar en un dispositivo que tenía instalada la versión anterior | Hoy se abre en el lugar principal; el aviso de copia aparece sin red; nada pide `lab-config.json` | Paso 9 | **No ensayado**. En local, `tests/inicio.test.js` cubre la apertura en el lugar principal y `tests/sw.test.js` la actualización del trabajador de servicio (**ensayado en local**, con navegador simulado) |
| 9 | Vuelta atrás | Revertir la fusión con una PR nueva (`git revert -m 1 <fusión>`) y fusionarla | La portada anterior vuelve; `sw.js` cambia de huella y los navegadores instalan la versión revertida | — | **No ensayado** |

Riesgos de la vuelta atrás (**verificado por lectura**):

- La versión nueva traslada datos de `localStorage` a IndexedDB (`docs/plataforma.js:hydrate()`). Tras revertir, la versión antigua no lee IndexedDB: lo guardado con la versión nueva queda en el dispositivo, invisible hasta volver a publicarla. No se borra.
- Los favoritos siguen en `localStorage` con la misma clave y se conservan en ambos sentidos.
- Si una actualización se corta a medias, el conjunto anterior del trabajador de servicio sigue íntegro (`docs/sw.js`, instalación).
- `daily.yml` puede confirmar una edición entre la fusión y la reversión. Revertir la fusión no la quita, y no hace falta: las ediciones se escriben una vez y no cambian.

Sobre el dominio (decisión 3): con dominio propio se añade en *Settings → Pages → Custom domain* y se crea el registro CNAME en el proveedor de DNS; GitHub emite el certificado HTTPS. **No ensayado.** Cambiar de origen deja en el origen antiguo los datos locales de cada navegador: el traslado voluntario se hace con el paquete manual (exportar en el antiguo, importar en el nuevo), que solo lleva salidas, esfuerzos, temas y favoritos; hoy la importación no aplica los favoritos.

## B.3 Supabase: proyecto del plan gratuito

Esta tabla es la versión anterior del procedimiento. Los pasos 4 (configuración de Auth), 7 (semilla) y 9 (configuración del cliente) están **sustituidos** por el procedimiento de B.3 bis, que usa el árbol que escribe `prepare.py`; lo que sigue se conserva por sus verificaciones y su vuelta atrás.

Cada paso exige que el anterior esté verificado. Ninguno se ha ejecutado contra un proyecto gestionado; solo el paso 1 se ha ensayado, en local. La sintaxis de las órdenes de la CLI de Supabase está tomada de su documentación y no se ha probado: antes de usar cada una, confirmarla con `npx supabase <orden> --help` en la versión que se instale.

| Nº | Paso | Orden o acción | Verificación | Vuelta atrás | Marca |
|---|---|---|---|---|---|
| 1 | Ensayo completo en local | A.7 | pgTAP en verde; fin de semana `supabase` sin fallos ni pendientes | — | **Ensayado en local (Supabase, 20-dic-2026)**: pgTAP 199 de 199; fin de semana 50 ok, 0 fallos, 0 pendientes. Falta repetirlo desde la candidata y decidir la inspección de evidencias en servidor |
| 2 | Crear cuenta, organización y proyecto | Decisiones 2 y 4. Plan *Free*. **No añadir método de pago.** Contraseña de la base generada y guardada en el gestor de contraseñas | El proyecto aparece activo; el plan es *Free*; en facturación no hay tarjeta | Borrar el proyecto | **No ensayado** |
| 3 | Vincular la CLI | `npx supabase login` · `npx supabase link --project-ref <ref>` | `npx supabase projects list` muestra el proyecto vinculado | `npx supabase unlink` | **No ensayado** |
| 4 | Ajustar Auth en el panel | `supabase/config.toml` es solo local y su `site_url` apunta a `http://127.0.0.1:8767`: **no** enviarlo con `supabase config push`. En el panel: dirección del sitio = origen dedicado; redirecciones solo a ese origen; registro anónimo desactivado; confirmación por correo activada; rotación de credenciales de refresco activada; caducidad del JWT según decisión (600 s en el ensayo) | Releer cada ajuste en el panel | Restablecer cada ajuste | **No ensayado** |
| 5 | Copia previa | `npx supabase db dump --linked -f antes.sql` | El fichero existe y no está vacío | — | **No ensayado**. Según la documentación de la CLI, esta orden ejecuta `pg_dump` dentro de Docker: de ser así, ahora que Docker funciona en esta máquina ya podría ejecutarse, pero sigue sin ensayar (por verificar) |
| 6 | Aplicar las migraciones | `npx supabase db push --dry-run` y, si lista las cinco, `npx supabase db push` | `npx supabase migration list` muestra las cinco aplicadas. Consultas de B.4 | Paso 12 | **No ensayado**; SQL **verificado por lectura** |
| 7 | Cargar los datos de referencia | Las migraciones dejan vacías `atlas.places`, `atlas.protocols`, `sync_contract_fields` y `sync_vocab`. Sin ellas `sync_check()` responde «kind not allowed» a todo. `supabase/seed.sql` las rellena, pero también inserta la campaña de ensayo `lab-aves-2027` y dos relaciones no probadas | `select count(*)` de cada tabla; `select public.sync_check('plan', '<caso válido>')` devuelve lista vacía | `truncate` de esas tablas | **No ensayado. Pendiente de código:** hace falta una semilla de producción. Además, la semilla solo inserta: volver a cargarla tras cambiar el catálogo fallaría por clave duplicada |
| 8 | Pruebas en un proyecto de ensayo | Repetir los pasos 2 a 7 en el segundo proyecto gratuito y ejecutar ahí `npx supabase test db --linked` y `node tests/fin_de_semana.mjs supabase`. No ejecutar pruebas contra el proyecto de producción | Todo en verde | Borrar el proyecto de ensayo | **No ensayado** |
| 9 | Configurar el cliente | Ya hay camino fuera del laboratorio: `terra/platform/servicio.json` (B.3 bis, pasos 7 y 9). La compilación de laboratorio sigue usando `lab-config.json` y `lab/build.py` exige una dirección local | `python -m terra.platform.service` | Poner `"engine": "none"` | Camino en el código: **verificado por lectura**; con un proyecto real, **no ensayado (servicio gestionado)** |
| 10 | Custodia de claves | Clave anónima: en la configuración del cliente. Clave de servicio y contraseña de la base: solo en el entorno del operador | `python -m unittest tests.test_supabase_artifacts` (búsqueda de secretos en el repositorio) | Rotar las claves en el panel si se filtran | La prueba, **ensayado en local**; lo demás, **no ensayado** |
| 11 | Primera copia y primer diario | Manual de operación, apartado 4.3 | Copia (con su `inventario.json`) y diario guardados fuera del proyecto; `verify` responde `restorable` | — | **Ensayado en local** con `supabase/backup_restore.py` y `recovery_check`; en un proyecto gestionado, **no ensayado** |
| 12 | Vuelta atrás | No hay migraciones inversas en el repositorio. Opciones: (a) poner `"engine": "none"` en `servicio.json` y regenerar (B.3 bis, «Vuelta atrás»): la sincronización queda apagada y los datos locales siguen «guardados aquí»; (b) pausar el proyecto desde el panel; (c) crear un proyecto nuevo y cargar `antes.sql`; (d) borrar el proyecto | Tras (a): ninguna petición sale hacia el proyecto. Tras (c): `select public.sync_after_restore('<diario>')` con la clave de servicio, para que nada retirado vuelva y los clientes reconcilien | — | **No ensayado**; `sync_after_restore`, **verificado por lectura** |

Dudas declaradas sobre el SQL, redactadas **antes** de la ejecución local (pgTAP dio 199 de 199 tras la ejecución final, pero no consta qué dudas resuelve cada prueba; `delete from auth.sessions` depende del rol que posee `auth.sessions`, distinto en un Supabase gestionado, y solo un proyecto gestionado puede resolverlo): `delete from auth.sessions` dentro de `sync_after_restore`; funciones auxiliares en `pg_temp` tras cambiar de rol; el bloque `when sqlstate 'PGRST' then raise … when others` de `sync_push`; `revoke … from service_role` si otro rol concedió los permisos por defecto; el límite de 4096 bytes medido con `octet_length(data::text)`; `throws_like(..., '%"409"%')` en pgTAP.

## B.3 bis · Proyecto gestionado en la Unión Europea (preparado, no creado)

**Estado.** El código y la configuración están preparados; **el proyecto no existe**. Nada de esta sección se ha ejecutado contra un servicio gestionado. Lo que sí se ensayó es el mismo árbol de configuración levantado en una **pila local** con cuentas ficticias (`tests/gestionado_local.mjs`, resultado en `tests/resultado-gestionado-local.json`: 29 comprobaciones, todas correctas, 0 fallos). Esa pila local **no es el servicio gestionado**: no dice nada sobre los límites del proveedor, sus roles, su correo ni sus cuotas.

Etiquetas de cada paso (se repiten en la tabla):

| Etiqueta | Significa |
|---|---|
| **ensayado en pila local** | Ejecutado el 20-dic-2026 contra la pila local con la configuración gestionada, con cuentas ficticias (`@ensayo.invalid`) |
| **simulación** | Comprobado con llamadas sustituidas por código de prueba, sin pila |
| **no ensayado (servicio gestionado)** | Solo existe por lectura del código o de la documentación del proveedor; la sintaxis de la CLI hay que confirmarla con `npx supabase <orden> --help` en la versión instalada |
| **requiere teléfono Android físico** | No se puede acreditar sin un teléfono real (A.6) |

Condiciones previas, que decide Pablo: decisión 2 (cuenta y organización), 3 (origen del sitio, del que sale la dirección de retorno) y 4 (región). Sin la decisión 3 no se puede ejecutar el paso 3, porque `--site` es la dirección https del sitio ya publicado.

| Nº | Paso | Orden o acción | Verificación | Etiqueta |
|---|---|---|---|---|
| 1 | Crear el proyecto | En el panel del proveedor: región de la **Unión Europea**, plan *Free*, **facturación nunca activada** (no añadir método de pago). Contraseña de la base generada y guardada en el gestor de contraseñas | El proyecto aparece activo, el plan es *Free* y en facturación no hay tarjeta. La región es una de las que acepta `terra/platform/service.py`: `eu-west-1`, `eu-west-3`, `eu-central-1`, `eu-north-1`, `eu-south-1`. **Londres (`eu-west-2`) y Zúrich (`eu-central-2`) se rechazan**: están fuera de la Unión | **no ensayado (servicio gestionado)**. Qué regiones ofrece de verdad el proveedor: por confirmar en destino |
| 2 | Variables de entorno del operador, **por nombre** | En la ventana de PowerShell que ejecutará la CLI, definir `SUPABASE_ACCESS_TOKEN` (cuenta → *Access Tokens*), `SUPABASE_PROJECT_REF` (panel → *Settings → General → Reference ID*) y `SUPABASE_DB_PASSWORD` (la contraseña del paso 1). Los valores no se escriben en ningún archivo, ni en el repositorio, ni en un historial compartido, ni se pegan en una conversación | `python -m supabase.managed.preflight` nombra cada variable que falta y dónde se obtiene; **nunca imprime un valor** | Lectura de variables: **ensayado en pila local** (`preflight`). Las rutas de menú del panel: **no ensayado (servicio gestionado)** |
| 3 | Generar el árbol | `python -m supabase.managed.prepare --site <https://dirección-del-sitio/> --out <carpeta fuera del repositorio>` | Escribe `<carpeta>/supabase/` con `config.toml`, `migrations/` (las mismas que la pila local), `seed.sql` (semilla de **referencia**, sin campaña de laboratorio ni cuentas) y `.generated-by-prepare` (huellas de cada archivo). Se niega a escribir dentro del repositorio, a sustituir un árbol que no escribió esta herramienta y a aceptar un `--site` que no sea https | **ensayado en pila local** (con `--local-trial`, que solo añade puertos locales) |
| 4 | Vincular la CLI | Desde el árbol generado: `npx supabase link --project-ref <referencia> --workdir <carpeta>` (la CLI pide la contraseña de la base: la lee de `SUPABASE_DB_PASSWORD`) | `npx supabase projects list` muestra el proyecto vinculado | **no ensayado (servicio gestionado)** |
| 5 | Migraciones y semilla | `npx supabase db push --dry-run --workdir <carpeta>` y, si lista las cinco migraciones, `npx supabase db push --include-seed --workdir <carpeta>`. **Cargar la semilla una sola vez**: solo inserta, y repetirla sobre una base cargada puede fallar por clave duplicada (por verificar) | Consultas de B.4; `atlas.places` legible con la clave publicable y sin campañas | El árbol y su semilla: **ensayado en pila local** (cero campañas, cinco lugares legibles sin cuenta). El empuje remoto: **no ensayado (servicio gestionado)** |
| 6 | Configuración de Auth | `npx supabase config push --workdir <carpeta>`. Lleva: registro libre cerrado (`enable_signup = false` en `[auth]`), confirmación por correo, contraseña de 12 caracteres como mínimo, rotación de credenciales de refresco y las dos direcciones de retorno. **Hallazgo del ensayo:** en `[auth.email]`, `enable_signup` debe quedar en `true`; con `false` se desactiva también la **entrada** por correo («Email logins are disabled»). El registro libre se cierra en `[auth]`, no ahí | Releer los ajustes en el panel; `preflight --online` (paso 8) | La configuración: **ensayado en pila local**. Qué secciones aplica `config push` en un proyecto real y si el plan gratuito admite todos los ajustes: **no ensayado (servicio gestionado)**, por confirmar en destino |
| 7 | Configuración pública del sitio | Editar `terra/platform/servicio.json` con la dirección del proyecto, la **clave publicable** y la región: `{"v": 1, "engine": "supabase", "url": "<dirección del proyecto>", "publishable_key": "<clave publicable>", "region": "<región de la UE>"}`. Solo esos campos son públicos. **Nunca** una clave secreta ni la de servicio | `python -m terra.platform.service` dice qué falta y dónde ponerlo, sin imprimir valores. El generador **se niega** a publicar una clave secreta (`sb_secret_…` o rol `service_role`/`supabase_admin`), una región fuera de la Unión, `invite_only` distinto de `true`, una dirección que no sea https (salvo esta máquina, para ensayos) o un campo desconocido | Validación: **verificada por lectura** (`terra/platform/service.py`). Con un proyecto real: **no ensayado (servicio gestionado)** |
| 8 | Diagnóstico en línea | `python -m supabase.managed.preflight --online` (pregunta a los puntos públicos del proyecto, solo con la clave publicable). Comprueba: registro libre cerrado, correo confirmado, sin proveedores externos ni anónimos, catálogo público legible, sincronización cerrada sin sesión, ninguna fila privada legible sin sesión y que un alta sin invitación se rechaza | Código de salida 0 y «N de N listos» | **ensayado en pila local** (siete comprobaciones en línea, todas correctas). Contra el proyecto real: **no ensayado (servicio gestionado)** |
| 9 | Regenerar el sitio | `python -X utf8 -m terra.platform`. Copia `servicio.json` a `docs/plataforma/servicio.json` y vuelve a sellar el trabajador de servicio | `docs/plataforma/servicio.json` contiene solo `v`, `engine`, `url`, `publishable_key`, `invite_only` y `region`. Después, publicar como en B.2 (decisión 1) | Generación con `"engine": "none"`: **ensayado en local**. Con un proyecto: **no ensayado (servicio gestionado)** |
| 10 | Primera invitación | El operador invita una dirección desde el panel (*Authentication → Users → Invite*; la ruta exacta, por confirmar en destino). La persona abre el enlace, llega a «Mi mundo» con la sesión en el fragmento de la dirección y elige una contraseña de 12 caracteres como mínimo | Entra con su correo y su contraseña; el enlace no sirve una segunda vez | **ensayado en pila local** (invitar con la clave del operador de la pila local, enlace de un solo uso, contraseña de 11 caracteres rechazada). El panel y la vigencia real del enlace: **no ensayado (servicio gestionado)** |
| 11 | Probar en el teléfono | Entrar con una cuenta invitada, ver «qué se enviará», sincronizar, apagar la red, entrar en Observar con un lugar del mapa | Lo descrito en el apartado de A.6 | **requiere teléfono Android físico**; hasta ahora, solo emulado |

### Qué se sincroniza y qué no

La sincronización solo se enciende con esta configuración pública (por omisión, `{"v": 1, "engine": "none"}`: el sitio no habla con ningún servicio). Con ella, y con una cuenta, cubre **solo** favoritos de lugares, temas de interés, salidas planificadas y resumen de esfuerzo sin posición; cada tipo se puede desmarcar, y «Ver exactamente qué se enviará» enseña los datos antes de enviarlos. **Nunca** viajan notas libres, fotos, trayectos, posiciones ni localizaciones de especies (`docs/plataforma/contrato-sincronizacion.json`, campo `never`).

### Alta solo por invitación

El registro libre está cerrado en dos sitios: el servicio (`enable_signup = false`) y el cliente (`invite_only` solo puede ser `true`; la página dice «Las cuentas se crean por invitación»). El operador invita desde el panel. **Ensayado en pila local:** un alta sin invitación se rechaza (HTTP 422, `signup_disabled`); el enlace de invitación sirve una sola vez; una contraseña de 11 caracteres se rechaza. Sin ensayar en el servicio gestionado.

### Direcciones de retorno

El enlace del correo (invitación o recuperación) vuelve a `<sitio>/lugares/` o a `<sitio>/fr/lieux/` («Mi mundo»), las dos únicas direcciones permitidas (`additional_redirect_urls`). **Ensayado en pila local:** una dirección de retorno ajena se ignora y el enlace vuelve al sitio configurado. Si el sitio cambia de dirección, hay que volver a ejecutar `prepare.py` y `config push`; si no, los enlaces dejan de volver a la página.

### Recuperación de cuenta

«He olvidado la contraseña» pide un enlace por correo; la respuesta es idéntica exista o no la cuenta. El enlace lleva a «Mi mundo», que pide una contraseña nueva. **Ensayado en pila local:** la contraseña antigua deja de valer, la nueva entra y los datos de la cuenta siguen ahí. Sin ensayar en el servicio gestionado.

### Correo

El remitente integrado del proveedor tiene límites de envíos por hora bajos y está pensado para pruebas, no para uso continuado. Las cifras exactas (envíos por hora, destinatarios permitidos, plazos) están **por confirmar en destino**. Si los límites resultan insuficientes, usar un **SMTP** (*Simple Mail Transfer Protocol*, protocolo de envío de correo) propio es una **decisión de Pablo** (coste, remitente y política de privacidad): este manual no la toma. El correo de invitación y de recuperación en local se capturó en un buzón de pruebas; no se ha enviado ni recibido ningún correo real.

### Límites de consumo

Tope de coste fijado por el propietario: **10 € al mes en total y facturación nunca activada** (`PRESUPUESTO.md`). Las cuotas del plan gratuito (almacenamiento, ancho de banda, usuarios activos, envíos de correo, pausa por inactividad) están **por confirmar en destino**; B.5 recoge lo documentado hasta ahora. Si se acerca un límite, la decisión es limitar la participación (invitar menos, apagar la sincronización), nunca activar la facturación. El plan gratuito no tiene copias automáticas según lo documentado (por confirmar en destino): véase el manual de operación, apartado 4.3.

### Exportación y borrado de datos

- **Exportar.** La persona exporta lo suyo del dispositivo con el paquete manual de «Mi mundo» (salidas, esfuerzos, temas y favoritos) y con la copia local de Observar (fotos y notas, que nunca están en el servidor). Los datos que **sí** están en el servidor son solo los cuatro tipos de arriba; no hay en el repositorio una orden que los exporte por persona: el operador tendría que consultarlos por SQL (procedimiento **no escrito ni ensayado**).
- **Borrar.** El operador borra la cuenta desde el panel. **Ensayado en pila local:** sus filas privadas se van con ella (0 filas restantes) y la sesión que quedaba abierta deja de servir (HTTP 401). En el cliente no existe un botón de «borrar mi cuenta»: se pide al operador. Las copias de seguridad anteriores conservan lo que después se borró hasta que se caducan (manual de operación, 4.4).

### Vuelta atrás

1. Poner `terra/platform/servicio.json` en `{"v": 1, "engine": "none"}` y regenerar con `python -X utf8 -m terra.platform`. El sitio vuelve al funcionamiento **solo local**: ninguna petición sale hacia el proyecto y los datos locales **siguen en cada dispositivo** (favoritos, temas, salidas, esfuerzos, notas y fotos); la sincronización queda apagada y lo pendiente de enviar se queda en la cola de cada dispositivo. Publicar el cambio como en B.2. **Efecto en el cliente: verificado por lectura** (`serviceOf()` devuelve «apagado» con `engine: "none"`); el procedimiento completo, **no ensayado**.
2. Esto apaga el **cliente**, no el proyecto: el proyecto y sus datos siguen existiendo hasta que el operador los pause o los borre desde el panel.
3. La vuelta atrás de la **base de datos** (restaurar una copia anterior, reproducir el diario de retiradas, retirar evidencias) es el procedimiento manual del manual de operación, apartado 4.3, «En el servicio gestionado». No hay migraciones inversas en el repositorio. **No ensayado (servicio gestionado).**

### Qué requiere un teléfono Android físico

Todo lo que se ha probado en un teléfono lo fue **emulado** (Edge, 390 × 844, agente Android, táctil). Sin teléfono real no está acreditado: el menú «Más» y la barra Mapa/Observar con el teclado abierto, el desplazamiento con un dedo en el mapa, el rendimiento del mapa beta, la cámara, el almacenamiento real, la recepción del correo de invitación y que el enlace del correo abra el sitio en el navegador del teléfono.

## B.4 Verificaciones tras aplicar las migraciones

Para el editor SQL del panel o `psql`. **No ensayado tal cual**; redactado desde las migraciones. En local se midió lo equivalente a las consultas 2 y 5 (permisos por fila en 13 de 13 tablas de `public`; bucket `evidencia` no público).

```sql
-- 1. PostGIS disponible
select extname, extversion from pg_extension where extname = 'postgis';

-- 2. Seguridad por fila activa en todas las tablas propias (debe devolver 0 filas)
select schemaname, tablename from pg_tables
 where schemaname in ('public', 'atlas') and not rowsecurity
   and tablename not in ('spatial_ref_sys');

-- 3. service_role sin privilegios de tabla en public ni atlas (debe devolver 0 filas)
select table_schema, table_name, privilege_type from information_schema.role_table_grants
 where grantee = 'service_role' and table_schema in ('public', 'atlas');

-- 4. service_role solo ejecuta las cinco funciones de operación
select routine_name from information_schema.role_routine_grants
 where grantee = 'service_role' and routine_schema = 'public' order by 1;
-- esperado: gw_op_counts, gw_op_set_role, sync_after_restore, sync_compact, sync_journal_since

-- 5. Contenedor de evidencias privado, 307200 bytes, JPEG o PNG
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'evidencia';

-- 6. Época inicial
select value from public.sync_meta where key = 'epoch';
```

Y, con la clave anónima y sin sesión, una llamada a `rpc/sync_changes` debe ser denegada (401, o 404 si la API no expone la función a ese rol); nunca 200.

## B.5 Lo que el plan gratuito no da

Tarifas y límites en `PRESUPUESTO.md`. Para el despliegue importan cuatro:

1. **Pausa.** Un proyecto gratuito se pausa tras una semana de poca actividad. Mientras está pausado, la sincronización falla y el cliente muestra el servicio caído; la cola de cada cuenta se conserva en el dispositivo.
2. **Sin copias automáticas.** La copia es manual y, con ella, el diario de retiradas.
3. **Dos proyectos activos** como máximo: uno de producción y uno de ensayo los agotan.
4. **Sin garantía de continuidad.** La lectura pública y el uso sin cuenta no dependen de Supabase: el sitio estático funciona sin él.
