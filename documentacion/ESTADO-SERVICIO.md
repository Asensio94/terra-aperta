# Estado del servicio gestionado · documento único

Fecha de esta consolidación: 2026-12-21 (revisión 4, hallazgo M2). **Este documento manda** sobre lo que digan del
estado del servicio el acta (§11 a §14), `LIMITACIONES.md` y los manuales. Esos documentos remiten aquí. No da por
validado el servicio completo.

Autoridad de cada dato:
- **Medido**: Claude lo midió con una orden o una prueba cuya salida está en el acta.
- **Declarado por Pablo**: lo hizo Pablo en su navegador o su terminal y lo contó. Claude no tiene forma de comprobarlo
  sin una clave privilegiada, y no la pide.
- **Sin verificar**: nadie lo ha comprobado en destino.

| Aspecto | Estado | Autoridad | Fecha | Dónde consta |
|---|---|---|---|---|
| Proyecto «Terra Aperta», referencia `keeueirdoatfkklaojsb`, región `eu-west-1`, plan gratuito, facturación no activada | **Existe**. Ya no hay que crearlo: la decisión 1 de §11 del acta está cumplida | Creado y declarado por Pablo; la región y la referencia constan en `terra/platform/servicio.json` | 2026-12-20 | Acta §12 |
| Migraciones (5) y semilla de referencia | Aplicadas con `db push --include-seed --remote` | Medido (salida de la orden en la sesión de Pablo, que ejecutó `supabase link`) | 2026-12-20 | Acta §12 |
| Migración nueva `20261221000001_export_origins.sql` (revisión 4, I2: origen en la exportación) | **Aplicada en destino** con `db push --linked` (sin semilla); `migration list` la muestra en local y remoto | Medido (salida de la orden en la sesión de Pablo) | 2026-12-21 | Este documento; `ENCARGO-REVISION-CODEX-5.md` |
| Migración nueva `20261221000002_sync_contract_r4.sql` (revisión 5, N1: la lista de campos permitidos del proyecto alojado se quedó en la semilla del 20-dic; sin ella, toda visita cerrada con «origen» se rechaza) | **Aplicada en destino** con `db push --linked` (sin semilla); `migration list` la muestra en local y remoto. Probada antes en local sobre la lista del 20-dic: antes faltaban 2 campos y 3 valores; después, ninguno; aplicada dos veces, igual | Medido (salida de la orden en la sesión de Pablo); efecto sobre la lista, medido en local | 2026-12-21 | Este documento; acta §17 |
| Configuración: registro libre cerrado, contraseña mínima de 12, retornos de GitHub Pages, esquema `atlas` expuesto, 500 filas, archivos de 300 KiB | Aplicada con `config push`; `config diff` sin diferencias tras restaurar los retornos | Medido | 2026-12-20 | Acta §12 y §13 |
| Cliente público | Lleva solo dirección del proyecto y clave publicable (`terra/platform/servicio.json`, `invite_only: true`); `serviceOf` en `docs/plataforma.js` la reconoce como publicable | Medido (lectura y pruebas) | 2026-12-21 | Revisión 4, M2 |
| Alta por invitación con correo real, enlace que abre sesión | Hecha una vez | **Declarado por Pablo** | 2026-12-20 | Acta §13 |
| Recuperación de contraseña («he olvidado la contraseña», segundo correo, contraseña nueva) | Hecha una vez | **Declarado por Pablo** | 2026-12-20 | Acta §13 |
| Sincronización de datos, segundo dispositivo, revocación, restauración, Storage, cuotas, límites del correo | **Sin verificar en destino** (sí probado en la pila local de ensayo, que no acredita el servicio gestionado) | — | — | Acta §13 y §14 |
| Caducidad de sesiones | No disponible en el plan gratuito | Medido (configuración) | 2026-12-20 | Acta §12 |
| Participación real (envío a la pasarela de ciencia ciudadana) en la compilación pública | **Cerrada por diseño** en esta candidata: la página pública lo dice y no envía nada | Medido (prueba H11: cero entregas) | 2026-12-21 | `terra/platform/pages.py` (`data-public-closed`) |
| Decisión de abrir la participación real | **Pendiente de Pablo**. No hay ninguna decisión suya registrada sobre esto; una versión anterior de `LIMITACIONES.md` la atribuía por error a §11 del acta | — | — | Corregido en `LIMITACIONES.md` |
| Cargas directas de imágenes al servidor | **Cerradas**. No se abren hasta que el servidor rechace los metadatos de imagen (revisión 4, I9). El laboratorio SQLite sí los rechaza en servidor; Storage de Supabase solo comprueba tipo y tamaño | Medido (lectura y pruebas locales) | 2026-12-21 | `lab/static/laboratorio.js`; `LIMITACIONES.md` |

Lo que no hay que hacer siguiendo §11 del acta: **no crear otro proyecto**. Las decisiones de §11 que siguen abiertas
son 2 (correo), 3 (estilo común), 4 (rectificación por adición), 5 (Android físico) y 6 (confirmar y proponer). A ellas
se suma la de participación real, que antes faltaba.

Las dos migraciones de las revisiones 4 y 5 se aplicaron juntas el 2026-12-21 con un solo `db push --linked` **sin**
`--include-seed` (la semilla no se volvió a cargar), lanzado por Pablo desde el árbol gestionado tras una prueba en seco
que listó exactamente esas dos. `migration list` muestra las 7 migraciones en local y remoto. No se ha medido todavía
en destino una visita cerrada con «origen» de extremo a extremo.

La tanda de usabilidad de la revisión 5 (2026-12-21, tarde) no necesita migración: cambia textos de los protocolos
(etiquetas y una línea de ayuda), no sus identificadores, opciones ni versión, y la web los lee del catálogo estático.
La tabla `atlas.protocols` del proyecto alojado conserva los textos anteriores; ninguna función la usa. Las páginas
llevan ahora una política de contenido cuyo `connect-src` nombra `keeueirdoatfkklaojsb.supabase.co`: si cambia el
servicio, hay que regenerar las páginas.

Antes de que nada llegue al proyecto gestionado (por ejemplo, las migraciones de las revisiones 4 y 5), Claude dirá en
palabras llanas qué cambia y esperará el visto bueno de Pablo.
