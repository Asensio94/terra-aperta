# Acta única · Terra Aperta Beta (para revisión de Codex)

Fecha: 2026-12-20 · Autor: Claude (sesión de Pablo) · Encargo: `terra-aperta-beta-revision/CLAUDE-TERRA-APERTA.md`

**Nada se ha publicado, fusionado ni enviado (push) en GitHub, ni contratado. Pablo creó el 2026-12-20 un proyecto
gestionado (plan gratuito) y pidió conectarlo: su estado está en la sección 12, que corrige lo que las secciones 2, 7 y
8 dicen sobre «no existe». No se ha probado nada en un teléfono Android físico ni el alta real por invitación.
«Producción» no está verificada y esta acta no lo afirma.**

## 1. Revisión exacta

- Repositorio `terra-aperta-candidata`, rama `feat/terra-aperta-platform`, confirmación base `58c267e`.
- **Sin confirmar (commit)**: 32 archivos modificados y 73 entradas nuevas en el árbol de trabajo. Pablo no ha pedido confirmar.
- Huella del árbol (sha256 de los sha256 de los 366 archivos seguidos y nuevos, sin esta acta, la propuesta ni
  `informe/bateria-final-2026-12-20.txt`), primeros 16 caracteres: `07329f737cc2bdd1` (estado final, tras la sección 12).
- Trabajador de servicio generado: `terra-aperta-release-d46a6ab5da59`.
- Tras la batería completa se tocaron dos archivos de prueba (`tests/e2e/servicio.mjs`, ajustado y repetido;
  `tests/e2e/capturas_beta.mjs`, nuevo) y, **por decisión de Pablo, se quitaron las fuentes remotas** (`terra/web.py`,
  las cuatro páginas heredadas regeneradas sin red desde `docs/estado.json`, que queda idéntico, y la prueba
  `tests/test_platform.py` endurecida). Después se repitieron: Python (411, OK), los 14 archivos de Node (salida 0),
  `campo.mjs` (135 de 135) y `atlas.mjs` (98 de 98). **El resto de pruebas de navegador no se repitió** tras ese cambio;
  sus cifras son las de la batería anterior.
- Carpetas hermanas no tocadas: `terra-aperta` original, Cuaderno de Campo, alojamiento de Codex, `terra-aperta-beta*`,
  `terra-aperta-diseno`.

## 2. Qué se ha hecho, por punto del encargo

**1 · Integración.** `beta-mapa.js/.css`, `beta-geo/` (sin cambios de geometría) y `beta-observar.js/.css` están en las
fuentes, en el generador (`python -X utf8 -m terra.platform`), en el conjunto instalado del trabajador de servicio y en
la caché sin red, en español y francés. No se copiaron páginas de prueba.

**2 · Móvil y continuidad.** Enlaces secundarios bajo un menú accesible «Más»/«Plus»; barra inferior fija con Hoy,
Explorar, Observar, Participar y Mi mundo; el lugar permanece visible en Observar; al pulsar «Detectado» el foco va al
«+» del recuento, que queda vacío (nunca se presupone un cero); el borrador sobrevive al viaje al mapa; la ficha del
mapa pasa solo `?lugar=<identificador público validado>`, sin coordenadas ni cambio de favoritos; si el lugar choca con
la salida explícita, se pregunta y no se puede empezar hasta responder. Sin lugar no se guarda nada (se retiró el
valor por defecto `es-pas`).

**3 · Mapa.** Saint-Germain en español y Luena en francés abren su encuadre. La prueba A2 se sustituyó por unas 25
comprobaciones de encuadre elegido, vista regional, retorno y ausencia de selección. Hallazgos:
- *Aviso del trabajador de servicio*: no aparece en Edge; era un artefacto del navegador embebido del escritorio.
- *Desplazamiento táctil con zoom*: un dedo desplaza la página; el mapa se mueve solo con el modo «Mover el mapa».
- *Doble Sena*: es geometría real de la fuente (BD TOPO: 12 lazos cerrados alrededor de islas junto a Saint-Germain).
  No se ha tocado.
- *Licencias, verificadas el 2026-12-20* (anotado en `docs/beta-geo/fuentes.json`): BD TOPO y ADMIN EXPRESS figuran con
  Licence Ouverte 2.0 en data.gouv.fr; en España la tabla del Sistema Cartográfico Nacional fija el reconocimiento.
  **Se corrigieron las atribuciones españolas**, que no llevaban la fecha exigida: `BDLJE Continua CC-BY 4.0 ign.es` e
  `IGR_HIDROGRAFIA v1 2023 CC-BY 4.0 scne.es`.
- Pas y Luena, Saint-Germain y Champigny siguen separados; el Pas sigue sin geometría acreditada y así se dice.
- *Fecha local*: **fallo real corregido**: `today()` usaba el día UTC; ahora es el día local (probado en zona de París).

**4 · Sincronización.** El transporte Supabase se activa fuera del laboratorio solo con `terra/platform/servicio.json`
(por defecto `"engine": "none"`): dirección del proyecto, clave publicable y región de la Unión Europea; el validador
rechaza claves privilegiadas, regiones ajenas y registro libre. Se sincronizan únicamente favoritos, temas, planes y
esfuerzo estructurado, con casillas desmarcadas de inicio y un desplegable que enseña el contenido exacto a enviar.

**5 · Recuperación.** Los `assert` de `supabase/backup_restore.py` son ahora controles explícitos (válidos con
`python -O`); diario obligatorio; copia del diario aplicado; bloqueo de reapertura `DO-NOT-REOPEN.json` que solo se
retira con una restauración completa o `clear-lock --i-have-reconciled`; restauración de base y de archivos por
separado (`--only db|files`); procedimiento local y gestionado separados en el manual.

**6 · Proyecto gestionado (preparado, no creado).** `python -m supabase.managed.prepare` escribe un árbol reproducible
y `python -m supabase.managed.preflight [--online]` nombra qué falta y dónde configurarlo, sin imprimir valores.
**Hallazgo del ensayo**: cerrar el registro dentro del bloque de correo desactivaba también el inicio de sesión; el
registro libre se cierra en `[auth]` y el proveedor de correo queda activo. Corregido antes de cualquier despliegue.

## 3. Pruebas ejecutadas y resultados (todas medidas en esta sesión)

Batería final con el árbol inmóvil y los navegadores de uno en uno (`informe/bateria-final-2026-12-20.txt`):

| Batería | Entorno | Resultado |
|---|---|---|
| Python `unittest` | sin servicios | 411 pruebas, OK |
| Recuperación, unidad, con `python -O` | simulación | 24, OK |
| 14 archivos `tests/*.test.js` (Node) | sin servicios | 14 de 14 con salida 0 |
| Fin de semana, motor SQLite | laboratorio local | 49 ok, 0 fallos |
| Configuración gestionada (`tests/gestionado_local.mjs`) | **pila Supabase local** | 29 ok, 0 fallos |
| Mapa (`atlas.mjs`) | Edge sin cabeza | 98 de 98 |
| Campo en teléfono (`campo.mjs`) | Edge, **teléfono emulado** | 134 de 135 en la batería; **135 de 135** tras quitar las fuentes remotas |
| Observar | Edge | 26 de 26 |
| Observar, accesibilidad | Edge | 27 de 27 |
| Observar, integridad | Edge | 21 de 21 |
| Observar, aislamiento y copias | Edge | 20 de 20 |
| Dos pestañas | Edge | 21 de 21 |
| Prueba H (dos dispositivos) | Edge | 40 de 40 |
| Análisis | Edge | 23 de 23 |
| Auditoría de la curva del Pas | Edge | salida 0 |
| Servicio en la compilación pública (`servicio.mjs`) | Edge + **pila Supabase local** | 17 de 19 en la batería; **20 de 20 tras ajustar la prueba** (§4) |
| Capturas beta | Edge | 18 capturas, 0 desbordes |

Ensayo final de Supabase sobre copia desechable (`informe/supabase-ejecucion/20261220-final-claude/`), **pila local**:

| Paso | Resultado |
|---|---|
| Migraciones desde cero y semilla | aplicadas |
| Pruebas de base (pgTAP) | 199, PASS |
| Concurrencia | 7 de 7 |
| Recuperación real (base, archivos, parciales, bloqueo) | 29 de 29 |
| La misma con `python -O` | 29 de 29 |
| Fin de semana contra Supabase | 50 ok, 0 fallos |

Cubierto por esas pruebas: conflictos, reintentos, borrados, restauración con cursor antiguo, revocación, políticas por
fila, aislamiento entre usuarios, cargas directas cerradas, borrado de series y fotos, cuota e importación; inventario
inválido, copia vacía legítima, carpeta ausente, diario ilegible u omitido, fallo de retirada y destino idéntico tras
un rechazo previo; cierre de sesión en dos pestañas, pérdida de red, actualización instalada y recuperación tras fallo.

## 4. Ajustes de pruebas (dichos, no escondidos)

- `observar.mjs` y `observar_accesibilidad.mjs` fallaban por cambios **intencionados** (ningún lugar presupuesto; la
  pantalla nueva de Observar por tareas). Se adaptaron las pruebas: fijan el lugar y abren la vista correspondiente.
- `servicio.mjs`: dos fallos en la primera pasada. Uno era de la prueba (leía texto pintado de un desplegable
  cerrado). El otro destapó un **defecto menor real**: durante ~1,5 s tras cerrar sesión, un repintado del panel puede
  borrar el aviso de «he olvidado la contraseña». La prueba espera 1,5 s; el defecto **no está corregido**.

## 5. Regresiones y defectos

Corregidos en esta revisión:
1. **Grave**: en la copia sin red, el primer toque dejaba la página en blanco (`lugares.js` tomaba la etiqueta `<html
   data-copy="offline">` por un botón de «copiar la cita»). Selector restringido a `button[data-copy]`.
2. Día UTC en lugar de local cerca de medianoche.
3. Atribuciones españolas incompletas.
4. Configuración gestionada que impedía iniciar sesión.
5. El enlace «fuentes y licencias» del mapa no estaba en la copia instalada (`beta-geo/fuentes.json` añadido).

Abiertos:
1. *Cerrado tras la batería*: la portada `/` y las páginas de método cargaban Google Fonts (5 peticiones externas).
   Pablo decidió primero las tipografías del sistema y después **llevar portada y método al diseño claro de la
   plataforma** (fondo crema, tinta verde, títulos en Georgia; captura `informe/capturas-beta/heredada-metodo-1280.png`;
   `common.css` queda literal y `terra/web.py` solo sobrescribe sus variables). Repetido tras ese cambio: Python 411 OK,
   Node 14 de 14, `campo.mjs` 135 de 135. Las ediciones archivadas conservan el aspecto anterior. Resumen: ya no se pide nada fuera del sitio (0 recursos externos medidos) y
   los títulos usan Arial Narrow, el texto Georgia. **Cambia el aspecto respecto al estilo común de la familia**; los
   demás repositorios siguen con las fuentes remotas. Captura: `informe/capturas-beta/heredada-metodo-1280-sin-fuentes-remotas.png`.
   Las ediciones solo citan la dirección en un comentario de la hoja de estilo; nunca la cargaron.
2. **No existe rectificar, reabrir ni borrar una visita ya guardada.** Se comprobó, como pedía el encargo: guardado
   sí; rectificación y reapertura no. Existe para salidas (reprogramar, cerrar, borrar con lápida).
3. Repintado tras cerrar sesión (§4).
4. «Busqué y no detecté» guarda el recuento como cadena vacía, no como clave ausente. No es un cero, pero conviene
   decidir la forma canónica antes de analizar.
5. `favicon.ico` devuelve 404 (único error de consola).

## 6. Lo no entregado frente al encargo integral (reauditado hoy por lectura)

Parcial: capas de hábitat y presiones (sin datos con licencia); guías de paisaje con piezas sin verificar; Calendarium
sin fotos; Itinera sin trazados verificados ni acortar/sustituir; serie fotográfica Viriditas sin recorrido completo;
Hoy compara solo por fecha de edición; Mi mundo sin reordenar ni temas; Quaestiones sin rotación de zonas; Participar
público solo informativo; análisis sin selector de protocolo ni de dos periodos; texto interno aún visible («sha256»,
«robot», «compilación»); panel de estado sin versión ni órdenes de vuelta atrás; pruebas A–G con B y C sin recorrido de
navegador completo.
Falta: matriz de cartera; Mare Viride y Amphibia integrados; control de confidencialidad antes de exportar; rechazo de
metadatos Exif en servidor; prueba de foto nueva con almacenamiento agotado; referencia copiable del Cuaderno.
Entregado desde el inventario anterior: comparación entre visitas y años, fotos como evidencia local, registro de
protocolos extensible, los siete documentos, banda de laboratorio y exclusiones.
El archivo `INVENTARIO-CARENCIAS.md` es anterior y está desfasado; esta sección lo sustituye.

## 7. Qué se ha probado dónde

| Entorno | Qué acredita | Qué no |
|---|---|---|
| **Pila local** (Supabase en contenedores, 127.0.0.1, datos ficticios) | PostGIS, permisos, políticas por fila, Auth real con invitación y recuperación por correo capturado, Storage, recuperación | Cuotas, correo real, copias del proveedor, latencia |
| **Simulación** (SQLite, dobles de prueba) | Lógica del cliente y de la herramienta de recuperación, rechazos | PostGIS, permisos, Storage |
| **Navegador emulado** (Edge sin cabeza, 320/390 px, toque emulado) | Maquetación, foco, flujo, copia sin red | Teclado en pantalla, gestos reales, instalación en Android |
| **Servicio gestionado** | **Nada: no existe** | Todo |
| **Android físico** | **Nada** | Todo |

## 8. Despliegue y vuelta atrás

Pasos en `documentacion/MANUAL-INSTALACION-Y-DESPLIEGUE.md`, sección «Proyecto gestionado en la Unión Europea», cada
uno etiquetado con su grado de ensayo. Ensayado en pila local: árbol de `prepare`, migraciones y semilla sin campaña de
laboratorio, registro por invitación, contraseña mínima de 12, direcciones de retorno (una ajena no se respeta),
recuperación de cuenta, borrado de cuenta con sus filas, diagnóstico en línea (7 de 7).
Vuelta atrás ensayada en local: `servicio.json` con `"engine": "none"` y regenerar devuelve el sitio a funcionamiento
solo local, con los datos del dispositivo intactos; restauración de base y archivos según el manual de operación.
**No ensayado**: `supabase link`, `db push` y `config push` contra un proyecto real; límites del correo integrado;
cuotas del plan gratuito; restauración en el servicio gestionado.

## 9. Pre-mortem: si esto fallara en destino, ¿por qué?

1. El correo integrado del proveedor limita los envíos y las invitaciones no llegan.
2. `config push` no aplica algún ajuste en el plan gratuito y el registro queda abierto: por eso `preflight --online`
   lo comprueba desde fuera antes de abrir.
3. Android trata distinto la barra fija con el teclado abierto o la instalación de la aplicación web.
4. El rol del proveedor no permite los pasos de restauración que sí permite la pila local.

## 10. Entorno al terminar

Mis dos pilas de ensayo (`terra-aperta-gestionado-ensayo`, `terra-aperta-ensayo-final`) están detenidas y sin
volúmenes; ningún Edge con depuración ni servidor en 18842/19842. **Aviso**: la pila ajena `cuaderno-campo` estaba en
marcha a media sesión y al cierre no hay ningún contenedor; no ejecuté ninguna orden contra ella.
Carpetas desechables creadas fuera del repositorio: `terra-aperta-ensayo-gestionado-2026-12-20` y
`terra-aperta-ensayo-supabase-final-2026-12-20`.
Modelos: arquitectura, datos y código en la sesión principal; recuperación con Opus; pruebas de navegador,
documentación y reauditoría con Sonnet; lectura de licencias con Haiku.

## 11. Decisiones que solo puede tomar Pablo

1. **Crear el proyecto gestionado** en una región de la Unión Europea (plan gratuito, facturación nunca activada) y
   poner dirección, clave publicable y región en `servicio.json`.
2. **Correo**: aceptar el remitente integrado con sus límites o configurar uno propio.
3. **Estilo común de la familia**: Terra Aperta usa ya tipografías del sistema; queda decidir si los demás
   repositorios hacen lo mismo o si se alojan las fuentes en cada sitio.
4. **Rectificación de visitas guardadas**: si se quiere, propongo rectificación por adición (visita nueva que
   sustituye a la anterior, que se conserva).
5. **Ensayo en Android físico** con el ordenador apagado.
6. **Confirmar y proponer**: texto listo en `PROPUESTA-PR.md`; no se ha confirmado ni enviado nada.

## 12. Adenda: proyecto gestionado conectado (2026-12-20, a petición de Pablo)

Proyecto «Terra Aperta», referencia `keeueirdoatfkklaojsb`, región `eu-west-1` (Irlanda), plan gratuito, creado por
Pablo. Pablo hizo `supabase login` y `supabase link` en su terminal; ninguna contraseña ni clave privilegiada pasó por
el chat ni por el repositorio.

**Hecho en destino (servicio gestionado, medido):**
- `db push --dry-run` y después `db push --include-seed --remote`: 5 migraciones y la semilla de referencia aplicadas.
- `config push`: registro libre cerrado, contraseña mínima de 12, direcciones de retorno
  `https://asensio94.github.io/terra-aperta/lugares/` y `…/fr/lieux/`, esquema `atlas` expuesto, 500 filas por
  consulta, archivos de 300 KiB como máximo.
- `python -m supabase.managed.preflight --online`: 7 de 7 comprobaciones públicas en verde (registro cerrado, correo
  confirmado, sin proveedores externos, catálogo legible, sincronización y filas privadas cerradas sin sesión, alta sin
  invitación rechazada).
- `terra/platform/servicio.json` con dirección, clave publicable y región; sitio regenerado **en local**.

**Hallazgo en destino:** la caducidad de sesiones (`[auth.sessions]`) es de pago; declararla hacía fallar toda la
actualización de Auth (HTTP 402), **incluido el cierre del registro**. Se quitó del árbol gestionado
(`supabase/managed/prepare.py`); la pila local la conserva. En el servicio gestionado las sesiones no caducan por
inactividad: se cierran al salir o al revocarlas.

**Pruebas repetidas con el servicio encendido:** Python 411, OK (cuatro pruebas que exigían «apagado» ahora exigen
«apagado o configuración pública validada», y el rastreo de secretos admite la clave publicable solo en
`servicio.json` y sus copias generadas); Node 14 de 14; `campo.mjs` 135 de 135; en Edge, «Mi mundo» muestra el
formulario de correo y contraseña y carga con 0 peticiones externas. **No se repitió** el resto de pruebas de navegador.

**No hecho ni verificado en destino:** ninguna cuenta creada ni invitación enviada; correo real y sus límites;
inicio de sesión, sincronización, recuperación y restauración contra el servicio gestionado; Storage; cuotas.
El enlace de invitación aterriza en el sitio publicado, que hoy es la versión antigua sin formulario de contraseña:
**el alta completa no puede probarse hasta publicar la candidata**. Android físico, sin probar.

**Efecto a tener presente:** `servicio.json` deja la sincronización encendida en la compilación local; saldrá
publicada con el siguiente envío a GitHub. Vuelta atrás: `"engine": "none"` y regenerar.

## 13. Adenda: alta real por invitación (2026-12-20, hecha por Pablo en su navegador)

Para que el enlace del correo aterrizara en la candidata, se cambiaron **temporalmente** en el proyecto la dirección
del sitio y los retornos a `http://127.0.0.1:18842/`, con la candidata servida en local. **Restaurados al terminar** a
los de GitHub Pages (`config diff` sin diferencias; diagnóstico público 7 de 7); servidor local apagado.

- **Servicio gestionado, hecho por Pablo (declarado por él, no medido por mí):** invitación desde el panel, correo
  recibido, enlace que abre sesión en «Mi mundo»; después, cierre de sesión, «he olvidado la contraseña», segundo
  correo y contraseña nueva puesta. No tengo forma de ver las cuentas del proyecto sin una clave privilegiada.
- **Defecto encontrado en esa prueba y corregido:** el enlace abría sesión pero el formulario de contraseña quedaba al
  final de la página, fuera de la vista; además, una recarga perdía el «vengo de un enlace» y dejaba una cuenta sin
  contraseña. Ahora la página baja al formulario con el cursor dentro y la marca sobrevive a la recarga (solo el tipo
  de enlace, en `sessionStorage`). La prueba `servicio.mjs` comprobaba existencia y no visibilidad; ya comprueba las
  dos, **pero no se ha vuelto a ejecutar** (requiere arrancar la pila local de ensayo). Python 411 OK y Node 14 de 14 sí.
- **Sigue sin verificar en destino:** sincronización de datos, segundo dispositivo, revocación, restauración, Storage,
  cuotas y límites del correo. Android físico, sin probar.

## 14. Adenda: batería repetida con el servicio conectado (2026-12-20)

Repetida entera con `servicio.json` apuntando al proyecto gestionado y la corrección del formulario
(`informe/bateria-final-2026-12-20.txt`), navegadores de uno en uno:

| Batería | Entorno | Resultado |
|---|---|---|
| Python `unittest` | sin servicios | 411, OK |
| Node, 14 archivos | sin servicios | 14 de 14 |
| Configuración gestionada | pila Supabase local | 29 de 29 |
| Fin de semana, SQLite | laboratorio local | 49 de 49 |
| Mapa · Campo · Observar · Accesibilidad | Edge (teléfono emulado en campo) | 98/98 · 135/135 · 26/26 · 27/27 |
| Integridad · Aislamiento · Dos pestañas · Prueba H · Análisis | Edge | 21/21 · 20/20 · 21/21 · 40/40 · 23/23 |
| Auditoría de la curva del Pas | Edge | salida 0 |
| Servicio en la compilación pública | Edge + pila Supabase local | 21 de 22 y, tras corregir, **22 de 22** |

La prueba nueva de visibilidad destapó un **segundo defecto**: el formulario quedaba a la vista pero perdía el cursor,
porque el panel se repinta cuando responde la primera sincronización (y habría borrado lo que se estuviera tecleando).
Corregido: el repintado conserva el texto y el cursor. Tras esa última corrección se repitieron solo `servicio.mjs`
(22 de 22), Python, Node, `dos_pestanas.mjs` (21 de 21) y `campo.mjs` (135 de 135); **el resto de pruebas de
navegador es de la pasada inmediatamente anterior**. No se repitieron en esta ronda las pruebas de base (pgTAP),
concurrencia, recuperación real ni fin de semana contra Supabase: nada de lo que cubren ha cambiado desde la sección 3.
Pilas locales detenidas al terminar; ningún contenedor en marcha.

## 15. Adenda: finalización integral, parte de Claude (2026-12-20, noche)

Encargo: «Trabaja exclusivamente sobre terra-aperta-candidata» con reparto Claude/Gemini. Registro incremental en
`REGISTRO-CLAUDE-3.md`; relevo de Gemini en `RELEVO-GEMINI-3.md` (escribe solo `aportes-gemini/**`, `tests/gemini/**`
y su registro, desde una copia desechable con puertos 28842/29842). Nada confirmado, publicado ni desplegado.

**Entregado por Claude (sustituye las líneas correspondientes de §6):**

1. **Confidencialidad antes de exportar la copia local.** Antes de descargar, un panel dice qué lleva (fotos, series,
   notas, series Viriditas, textos que parecen coordenadas) y deja quitar cada parte; «sin posiciones» quita los textos
   que parecen coordenadas, nunca los edita. Núcleo `copyRisks`/`pickCopy` (`docs/seguimiento.js`).
2. **Viriditas fotográfico y continuidad.** Fotos con tipo (referencia, general, detalle) y marca de encuadre nuevo;
   miniaturas en la tabla de visitas; un intervalo por campaña (antes se calculaba uno sobre todos los años: **defecto
   real** encontrado por la prueba nueva); comparación entre años solo con intervalos completos; rama perdida con
   confirmación en dos pasos, sustituta enlazada y analizada aparte; árbol y rama fijos por serie.
3. **Análisis por protocolo y versión, y comparación de dos periodos** (`docs/analisis.js`): no compara periodos vacíos,
   con protocolos mezclados ni versiones distintas, y lo dice.
4. **Hoy compara valores compatibles** desde la edición vista (`compareEvidence`): unidad, umbral, periodo o base
   cambiados se dicen en vez de restarse. Las ediciones se identifican por «fecha/rN».
5. **Mi mundo**: reordenar lugares (botones de 44 px, foco que sigue al lugar), temas del vocabulario del contrato, y
   seguimiento (series abiertas, última visita con «Volver a»).
6. **Quaestiones**: una tarea por salida, descartable solo para hoy («Hoy no»); panel fijo por semana ISO independiente
   de las sugerencias; zona sugerida = la menos cubierta según las celdas publicadas de la campaña (celda suprimida <
   cualquier recuento publicado), y sin datos colectivos se dice que es la del panel. Las zonas siguen siendo etiquetas
   sin trazado.
7. **Defectos de §5 corregidos**: recuento vacío ya no se guarda como cadena (`canonicalRecord`); **borrar una visita
   guardada** con confirmación en dos pasos y lápida sincronizable (rectificar = borrar y registrar de nuevo; reabrir no
   existe a propósito); resultados con nombre legible en Mi mundo; aviso de recuperación que ya no borra un repintado
   tardío. `favicon.ico`: todas las páginas declaran icono en línea; no reproducido en fuente.

**No hecho y por qué:** participación real en la compilación pública (regla: no lleva pasarela; decisión de Pablo en
§11); geometría de zonas (no se inventa); integración del contenido de Gemini (ver más abajo).

**Batería completa repetida tras todos los cambios (medida en esta sesión, 20-dic-2026, noche):**

| Prueba | Entorno | Resultado |
|---|---|---|
| Python (`pytest`) | local | 411 de 411 |
| Node (`tests/*.test.js`, 14 archivos) | local | todos en verde (p. ej. seguimiento 18, análisis 6, atlas 7) |
| `campo.mjs` | Edge, compilación pública | 135 de 135 (tras actualizar C8, ver abajo) |
| `observar.mjs` / `observar_accesibilidad.mjs` / `observar_integridad.mjs` / `observar_aislamiento_copias.mjs` | Edge | 27/27 · 27/27 · 21/21 · 20/20 |
| `analisis.mjs` / `atlas.mjs` / `dos_pestanas.mjs` | Edge | 25/25 · 98/98 · 21/21 |
| `prueba_h.mjs` | Edge + laboratorio | 40 de 40 (tras actualizar H5, ver abajo) |
| `hoy_viriditas.mjs` (nueva) | Edge | 25 de 25 |
| `servicio.mjs` | Edge + pila Supabase local de ensayo (puertos 55330–55334, retirada al terminar: 0 contenedores, 0 volúmenes) | 23 de 23 |
| `gestionado_local.mjs` | misma pila | 29 de 29 |
| `fin_de_semana.mjs sqlite` | laboratorio | 49 ok, 0 fallos, 0 pendientes |

«SQLite no acredita PostGIS, permisos ni Storage», y la pila local no acredita el proyecto gestionado: no se tocó.
La pila `cuaderno-campo` (ajena) estaba en marcha; no se ejecutó ninguna orden contra ella.

**Ajustes de pruebas (dichos, no escondidos):**
- `campo.mjs` C8 comprobaba que **no existía** ninguna acción sobre una visita guardada (registraba el defecto). Ahora
  comprueba que la **única** acción es borrarla (ni corregir ni reabrir).
- `prueba_h.mjs` H5 esperaba el código interno `searched_not_detected 1` en pantalla; ahora exige el texto legible
  «Busqué y no detecté 1» **y** que el código interno no aparezca.
- `servicio.mjs`: se quitó la espera de 1,5 s que ocultaba el borrado del aviso de recuperación y se añadió la
  comprobación de que sobrevive al repintado.
- `observar.mjs` O6 y `observar_aislamiento_copias.mjs` confirman ahora el panel de confidencialidad antes de
  descargar (O6a nueva: nada se descarga antes de confirmar).

**Gemini:** al cerrar esta parte no había entregado nada (no existen `aportes-gemini/`, `tests/gemini/`, su registro ni
su copia desechable). Las líneas de §6 sobre cartografía, itinerarios, Calendarium, cartera, auditoría editorial y las
pruebas B y C siguen vigentes.

**§6 actualizado (sustituye a la lista de §6 para lo de Claude):** ya no falta el control de confidencialidad antes de
exportar; Viriditas fotográfico, Hoy por valores, Mi mundo con reordenar y temas, Quaestiones con rotación y análisis
por protocolo y dos periodos están entregados. Siguen: rechazo de Exif en servidor (la carga directa sigue cerrada),
prueba de foto con almacenamiento agotado (solo por lectura), referencia copiable del Cuaderno, y todo lo de Gemini.


## 16. Adenda: revisión 4 de Codex corregida (2026-12-21)

Dictamen: `revision-codex-4/DICTAMEN.md` (NO APTA, huella 2a43ccfa…), conservado intacto. Encargo de Pablo: corregir
C1–C4, I1–I9 y M1–M3, integrar el relevo 3 de Gemini (con B3 y F4_2) y volver a congelar. Matriz por fallo, pruebas de
antes y después, comandos, resultados y bloqueos: `ENCARGO-REVISION-CODEX-5.md`. Estado del servicio consolidado:
`documentacion/ESTADO-SERVICIO.md` (sustituye, para ese tema, lo dicho en §11–§14).

**Antes y después.** Las pruebas nuevas (`tests/revision4.test.js`, `tests/test_revision4.py`, `tests/e2e/revision4.mjs`,
`tests/e2e/revision4_recuperacion.mjs`) se ejecutaron también dentro de una copia extraída del árbol congelado
2a43ccfa (`terra-aperta-ensayo-claude-base4`): ahí fallan por la causa de cada hallazgo y en la candidata pasan.

**Cambios de pruebas existentes (dichos, no escondidos):**
- `tests/platform.test.js`: una zona sin dato de la campaña ya no «gana» como menos cubierta; se dice desconocida (I2).
- `tests/seguimiento.test.js`: `pickCopy` distingue copia privada y copia para compartir; la antigua opción «dejar
  fuera textos con posición» desaparece porque descartaba series y fotos enteras en silencio (C3).
- `tests/e2e/observar.mjs` O6a y `observar_aislamiento_copias.mjs`: antes de descargar se elige explícitamente la
  copia privada completa (C3).
- `tests/e2e/campo.mjs` C7: la salida se planifica con el protocolo de aves, cuyo formulario la prueba espera; una
  salida ya solo registra con su propio protocolo (C4).
- `tests/e2e/prueba_h.mjs` H3: cada toma de una salida nombra su parada (C4).
- `tests/gemini/recorrido_b.mjs` B2: la fecha esperada es la mostrada más siete días, no el 2026-12-27 fijo.
- `tests/e2e/hoy_viriditas.mjs` V7 y M6: esperan (máximo 5 s) al repintado, que ahora llega tras confirmar la
  escritura (C1); leían en el mismo instante del envío y fallaban de forma intermitente. Las aserciones no cambian.
- `tests/gemini/foto_sin_espacio.mjs` F3_2: un aborto sin error de cuota ya no se atribuye a falta de espacio (M1);
  F3_1, con `QuotaExceededError` inyectado, sigue esperando «sin espacio».

**Defectos propios encontrados al repetir la batería y corregidos antes de congelar:** una segunda ronda de
sincronización añadida para I4 volvía a enviar la copia antigua de un dispositivo encima de lo que traía otro, y
ocultaba los conflictos (lo detectó `prueba_h.mjs`); se retiró. El cierre de una salida sin ninguna toma dejó de
crear la visita «todo no buscado» que exige `campo.mjs` C8; se restauró esa conducta, sin esfuerzo inventado. El
descarte de avisos obsoletos de I8 descartaba también la recuperación pedida justo después de salir, porque la
identidad cambiaba al volver la respuesta del cierre de sesión (`e2e/servicio.mjs`, pila local): ahora cambia al
pulsar «Salir».

**Servicio local (127.0.0.1, datos sintéticos).** Árbol gestionado de ensayo en 55330–55334: `gestionado_local.mjs`
29 ok y `e2e/servicio.mjs` 23 ok. Copia desechable de `supabase/` en 55340–55344: seis migraciones aplicadas (también
`20261221000001`), pgTAP 202 de 202 (114 + 88). `fin_de_semana.mjs supabase` no se lanzó: lleva fijo el buzón de
prueba en 55324, que ahora ocupa la pila local del Cuaderno, ajena. Nada de esto acredita el proyecto gestionado.

## 17. Adenda: revisión 5 (Fable) corregida (2026-12-21)

Dictamen: `revision-fable-5/DICTAMEN.md` (APTA CON CONDICIONES), conservado intacto. Encargo de Pablo: «N1 a N7»
antes de fusionar el PR #12. Matriz por hallazgo: adenda de `documentacion/MATRIZ-REQUISITOS.md`.

**Antes y después.** Las pruebas nuevas (`tests/test_revision5.py`, `tests/revision5.test.js`,
`tests/e2e/revision5.mjs`) se ejecutaron también en una copia del árbol congelado 3376e694
(`terra-aperta-ensayo-claude-base5`): núcleo 1 de 2, navegador 4 de 15, Python falla en N1; cada fallo por la causa
del hallazgo (la visita de Ana acaba en el almacén anónimo; dos tomas y 20 minutos tras dos «Guardar»; borradores
perdidos; «A/helada» sin elegir; la salida se cierra al primer toque). En la candidata: 2/2, 19/19 y verde. Salidas
en `informe/revision5-antes/`.

**N1 sobre Postgres real** (copia desechable, 55340–55344): partiendo de la lista de campos tal como la dejó la
semilla del 20-dic, faltaban 2 campos y 3 valores; tras `20261221000002` no falta ni sobra nada, y aplicarla dos veces
no cambia nada. Una pila nueva (siete migraciones y luego la semilla, ahora con `on conflict`) arranca sin colisión.

**Cambios de pruebas existentes (dichos):**
- `tests/e2e/campo.mjs` C8, `prueba_h.mjs`, `dos_pestanas.mjs` y `revision4.mjs` C4: cerrar o borrar una salida pide
  ahora dos toques (N7); `campo.mjs` comprueba además que el primero solo pregunta (dos aserciones nuevas, 137).
- `tests/e2e/revision4.mjs` I9: elige el daño de la visita Viriditas, que ya no viene preseleccionado (N6).
- `tests/test_supabase_artifacts.py`: la semilla inserta vocabulario con `on conflict do nothing` (N1).
- `tests/test_atlas.py`: fija las ediciones del 2026-12-19 en lugar de «las dos últimas», porque el robot añadió la
  del 20 (ya corregido así en la rama del PR).

**Batería sobre el árbol quieto** (`informe/bateria-revision5-2026-12-21.txt`): pytest 419; 16 ficheros de núcleo;
fin de semana SQLite 49; navegador: revisión 5 19, revisión 4 30, recuperación 3, atlas 98, campo 137, observar 27,
accesibilidad 27, integridad 21, aislamiento 20, dos pestañas 21, prueba H 40, análisis 25, Hoy/Viriditas 25,
auditoría sin huecos; Gemini 7, 5, 4, 4; servicio local: gestionado 29, servicio 23; pgTAP 202 de 202. Primera
pasada de pgTAP fallida por un defecto propio: la lista del 20-dic estaba bajo `supabase/tests/`, que `supabase test
db` ejecuta entera; se trasladó a `tests/fixtures/`.

**Pendiente en destino:** `20261221000001` y `20261221000002`, juntas, con un `db push` sin `--include-seed` que
lanza Pablo. Mejoras de usabilidad del dictamen (cinco principales) y la portada pública: para un PR aparte.

## 18. Adenda: diseño, usabilidad y menores de la revisión 5 (2026-12-21, tarde)

Encargo de Pablo tras fusionar el PR #12: «dale caña. Acaba con todo». Alcance: los nueve puntos de «Diseño y
usabilidad» y los menores M-a…M-f del dictamen (`revision-fable-5/DICTAMEN.md`). Matriz por punto: adenda de la tarde
en `documentacion/MATRIZ-REQUISITOS.md`. Portada sin cambio, por decisión ya tomada por Pablo
(`correccion-inicio-terra-aperta.md`: «Sin principal válido, mostrar la bienvenida»).

**Antes y después.** Prueba nueva `tests/e2e/usabilidad5.mjs` (42 comprobaciones). En una copia del árbol fusionado
antes de esta tanda (`3fed466`, `terra-aperta-ensayo-claude-base6`): 8 de 41, cada fallo por la causa del punto
(`informe/usabilidad5-antes.txt`; la comprobación 42 se añadió después). En la candidata: 42 de 42.

**Lo que cambia para quien observa.**
- «Preparar una salida» abre Salidas con el lugar de Hoy; cada propuesta dice su lugar y trae elegido el protocolo
  de la parada en temporada (en diciembre, la foto del agua en el Pas; en abril, las aves). Viriditas nunca por
  defecto en Saint-Germain.
- Origen, condiciones y las dos «completa» llevan una línea de ayuda; «Completitud» pasa a «Observación» y «Lista» a
  «Lista de aves». Dentro de una salida, la toma siguiente trae origen y condiciones de la anterior y lo dice; nada
  más se arrastra.
- Hoy ya no habla de zonas mientras no hay campaña; el enlace dice con qué protocolo se responde; la primera visita
  dice «aún no hay con qué comparar».
- Mi mundo empieza por «Tus próximas salidas»; cada salida se lee en líneas (cuándo, dónde, protocolo) y la vigencia
  es una fecha.
- Viriditas fuera de salida manda a la serie; el cierre por rama perdida va plegado.
- Con una salida activa, las tareas de otro protocolo se ven atenuadas y explican cómo observar sin la salida.
- Sin canal de fauna verificado no se ofrece la tarea «Hallazgo» (la sección y el 112 siguen).
- Francés de la beta siempre con tuteo; «Saltar al contenido»; casillas de 22 px; recuentos sin plural forzado.
- Menores: la parada es obligatoria a la vista y se señala al primer intento (M-a); el choque de protocolo se dice
  como tal (M-b); tomas antiguas sin parada no inflan las paradas hechas (M-c); política de contenido en las páginas
  de la plataforma, sin manejadores en línea (M-e). M-d queda como riesgo aceptado (`LIMITACIONES.md`).
- M-f destapó un defecto real: borrar una salida no era duradero (si el dispositivo no confirmaba la escritura, la
  salida desaparecía en pantalla y volvía al recargar). Ahora se escribe como el cierre y, si falla, se dice.

**Cambios de pruebas existentes (dichos):**
- `tests/e2e/hoy_viriditas.mjs` Q1: Hoy ya no muestra la línea de zonas (diseño 3); Participar la sigue mostrando (Q3).
- `tests/e2e/prueba_h.mjs` H2: la vigencia se comprueba como «Recorrido válido hasta el 30 de junio de 2027»; y la
  primera visita como «aún no hay con qué comparar».
- `tests/e2e/servicio.mjs`, `tests/e2e/revision4_recuperacion.mjs` y `lab/build.py`: al apuntar su copia a un
  servicio local reescriben el `connect-src` de la política, que en la compilación pública solo nombra el proyecto
  alojado (la prueba de exclusiones prohíbe 127.0.0.1 en lo público).

**Proyecto alojado:** sin migraciones. Los textos de `atlas.protocols` siguen siendo los anteriores; nada los lee.

**Revisión independiente del diff** (subagente Sonnet, solo lectura): nada bloqueante en pérdida de datos, política
de contenido, formularios ni escapado. Cuatro menores, corregidos: dos «Choisissez» sin tutear; salidas vencidas que
tapaban la próxima en «Tus próximas salidas» (U4.5 nueva); ruta sin protocolo por parada, que dejaba al navegador
elegir el primero de la lista (ahora nunca Viriditas en Saint-Germain). No corregido, sin consecuencia en datos: si
la última parada de la salida fue omitida no hay de dónde copiar origen y condiciones.

**Batería sobre el árbol final** (`informe/bateria-usabilidad5-2026-12-21.txt`): pytest 419; 16 ficheros de núcleo;
fin de semana SQLite 49; navegador: usabilidad 42, revisión 5 19, revisión 4 30, recuperación 3, atlas 98, campo 137,
observar 27, accesibilidad 27, integridad 21, aislamiento 20, dos pestañas 21, prueba H 40, análisis 25,
Hoy/Viriditas 25, auditoría sin huecos; Gemini 7, 5, 4, 4. En la primera pasada, `hoy_viriditas` V6 falló una vez y
pasó tres seguidas en solitario: la prueba leía la página sin esperar a la escritura duradera del cierre. Ahora
espera al redibujado; la aserción no cambia.

**Servicio local (127.0.0.1:55330–55334, datos sintéticos), con la política de contenido activa:**
`gestionado_local.mjs` 29 ok y `e2e/servicio.mjs` 23 ok; pila parada sin copia al terminar. pgTAP no se repitió: esta
tanda no toca migraciones ni funciones. Nada de esto acredita el proyecto alojado.

## 19. Adenda: rediseño por recorrido, primer paso (2026-12-21, tarde)

Encargo de Pablo: rehacer la app en torno a su objetivo y entregar portal web y app Android. Criterio escrito en
`documentacion/DISENO-RECORRIDO.md`. En este paso:

- **«Hoy» de cada lugar** (`terra/territory_web.py`, `terra/platform/minimap.py`, `terra/lugares.css`): el lugar es el
  título; mapa generado al compilar con el fondo oficial de Explorar (sin guion ni petición); «Observar aquí» y
  «Preparar una salida» a la vista; la próxima salida planeada en ese lugar; la pregunta editorial baja a «Lo que se
  sabe hoy». Pas y Pisueña, sin contorno acreditado, no se dibujan y se dice.
- **Pruebas:** `tests/test_hoy_recorrido.py` (5, nuevas). Cambio declarado en `tests/test_platform.py`: el titular
  editorial se busca ahora en `<h2 class="q">`. Batería completa sobre el árbol rediseñado en verde
  (`informe/bateria-usabilidad5-2026-12-21.txt`): pytest 419 antes de las cinco nuevas, 15 pruebas de navegador,
  4 recorridos.
- **App Android** (`android/`, `.github/workflows/android.yml`): actividad única con el visor web del sistema que
  sirve `docs/` desde los archivos de la app. Compilada en GitHub Actions y firmada con clave estable (huella SHA-256
  del certificado `80f6d5…cfb87`, igual a la de la clave generada). **No probada en un teléfono.**

## 20. Adenda: volver al Atlas (2026-12-21, noche)

Encargo de Pablo «Terra Aperta · volver al Atlas». La referencia vinculante (`Atlas.html`, `ATLAS-ARQUITECTURA.md`,
los encargos) manda sobre las adendas: **§19 queda corregido en lo que la contradecía** (el lugar como título, la
pregunta y la ilustración bajo un menú, la barra «Hoy · Salidas · Observar · Mi mundo · Mapa»). Se conserva de §19 el
mapa generado al compilar, «Observar aquí», la próxima salida y la aplicación de Android. El detalle, vuelta a vuelta,
está en `REGISTRO-BUCLE-ATLAS.md`; aquí, lo que cambia el estado del proyecto.

- **Partida.** Huella del árbol `1bb69795…` (no es la `c3d40803` que probó Codex). Copia recuperable completa en
  `../terra-aperta-candidata-respaldo-2026-12-21-partida`. Nada confirmado en Git, nada enviado.
- **Fallos de Codex**, reproducidos aquí antes de corregir (7 de 18): nota «guardada» que no llegaba al disco; recuento
  empezado en el Pas guardado en Saint-Germain; lo mismo al cambiar de día; traslado de invitado que vaciaba el original
  con un fallo parcial. Corregidos con confirmación duradera, contexto de captura y una sola transacción.
- **Hoy, Explorar, Observar, Participar y Mi mundo** rehechos sobre la referencia (cinco vueltas).
- **Pruebas redeclaradas** (codificaban §19): `tests/test_platform.py`, `tests/test_series.py`,
  `tests/test_hoy_recorrido.py`. Ninguna se ha rebajado: protegen lo mismo con la referencia como criterio.
- **Prueba nueva** `tests/e2e/atlas_vuelta.mjs`: 69 comprobaciones en diez secciones (K1 a K4, H1, E1, O1, P1, M1, R1).
- **Batería** (`informe/bateria-atlas-2026-12-21.txt`): 427 pruebas de Python, 44 de núcleo, 28 de 28 mutaciones
  detectadas, 16 pruebas de navegador y la galería (`informe/comparativa.html`), todo en verde tras dos correcciones
  que la propia batería y la galería destaparon (desbordamiento de «Mi mundo» y un botón ilegible).

Qué es cada cosa, sin mezclar:

| Afirmación | Cómo se sabe |
|---|---|
| Recorridos en teléfono a 320 y 390 px | **Emulación** (Edge por protocolo de depuración, métricas y agente de Android) |
| Recorridos en ordenador a 1220 px | Navegador real sin interfaz (Edge), en esta máquina |
| Aplicación de Android: qué versión abre y cómo se actualiza | **Lectura** de `android/` y de su flujo de compilación; nada compilado ni instalado en esta sesión |
| Aviso «esta copia» dentro de la aplicación | **Simulación**: solo se inyecta el puente `TerraApertaAndroid` en la página |
| Método `version()` añadido a `MainActivity.java` | **Lectura**: escrito y repasado, **sin compilar** |
| Sincronización, cuota, restauración, dos pestañas | Servicios locales propios (laboratorio SQLite), datos ficticios |
| Servicio gestionado (`tests/e2e/servicio.mjs`, `tests/gestionado_local.mjs`) | **No ejecutado**: requiere la pila local de Supabase |
| Dispositivo físico, lector de pantalla con una persona | **No hecho** |

Lo que la lectura de Android deja claro: la aplicación lleva dentro una copia de `docs/` del día en que se compiló y
el flujo no se lanza con la edición diaria, así que **abre siempre esa edición hasta que se instale otra**; su almacén
es propio (origen fijo de la aplicación) y no es el del navegador. Ahora «Mi mundo» lo dice y «Hoy» avisa pasada una
semana. Decidir si la aplicación debe recompilarse cada día, o leer la edición del sitio cuando haya red, queda para
Pablo.

No hecho en esta tanda: acortar o sustituir paradas de una propuesta; rediseño de la comparación paralela y de la
programación de repeticiones en ordenador; segundo plano del submenú (Ediciones, Directorio, Método, Fuentes…) más
allá de la barra secundaria que ya tenía. **Esto no es una versión de producción ni una aprobación.**

