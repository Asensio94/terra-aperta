# 3 · Dos aplicaciones, una salida

[Índice](README.md) · [Arquitectura](04-data.md)

**Decisión propuesta.** Dos iconos, dos ciclos de publicación y una única referencia pública que el naturalista puede llevar de una aplicación a la otra. El Cuaderno funciona sin Terra Aperta. Terra Aperta funciona sin Cuaderno.

| Responsabilidad | Terra Aperta | Cuaderno de Campo |
|---|---|---|
| Pregunta | ¿Qué se sabía de este territorio? | ¿Qué observé y con qué evidencia? |
| Fuente de verdad | Edición fechada de información pública. | Registro privado de sucesos que solo admite añadir. |
| Identificación | Ninguna determinación personal. | Hipótesis independientes y como máximo una determinación aceptada por observación. |
| Dispositivo | Favoritos, áreas elegidas y ediciones descargadas. | Registro, medios, mapas, modelos y copias propios. |
| Recuperación | Volver a descargar material público disponible. | Restaurar mediante las funciones propias del Cuaderno. |

Consultar el [modelo del Cuaderno](https://github.com/Asensio94/cuaderno-campo/blob/06dbd27/docs/adr/0001-modelo-de-datos-y-registro-de-sucesos.md) antes de proponer extensiones.

## Una precaución inmediata

Las rutas actuales comparten esquema, servidor y puerto en asensio94.github.io. En el mismo perfil y partición del navegador, separar rutas y limitar los trabajadores de servicio ayuda a organizar peticiones, pero no aísla el almacenamiento por el mero hecho de cambiar la ruta. El Cuaderno conserva material de campo en el sistema de archivos privado del origen. Borrar los datos del sitio puede eliminarlo. Véanse la [política de mismo origen](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy) y el [almacenamiento privado del origen](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system).

- No recomendar «borra todos los datos del sitio» para reparar Terra Aperta. No enumerar ni modificar archivos, bases de datos o claves del Cuaderno.
- Limitar la limpieza a recursos conocidos de Terra Aperta. Ante falta de espacio, cancelar la nueva descarga y ofrecer quitar exclusivamente partes propios. Proteger especialmente el espacio y la integridad del Cuaderno.
- Evitar scripts de terceros en el origen compartido. Tratar textos de las fuentes como contenido sin privilegios. No introducir analítica, credenciales ni modelos remotos con acceso a la página.
- Si se amplía la superficie pública, estudiar primero **mover Terra Aperta a otro origen**. Esto aísla esa aplicación del Cuaderno, pero los demás proyectos en el origen anterior seguirían compartiéndolo. Mantener el Cuaderno en su dirección durante esta fase. El aislamiento completo exige un plan aparte.
- Un cambio de origen de Terra Aperta requiere exportación voluntaria de preferencias, prueba de reinstalación, enlaces de transición y vuelta atrás. No asumir que favoritos y copias se trasladan solos.

## Intercambio propuesto

**Primera versión, sin cambios en el Cuaderno.** A petición del usuario, copiar texto breve de una edición pública para que pueda pegarlo en una nota. La referencia incluye proyecto, territorio público, intervalo, revisión y enlace público estable. También se puede transcribir a mano. Si todavía no hay archivo permanente, identificar la cita como provisional y advertir que la portada cambia.

> Ejemplo ficticio · Terra Aperta · Cuenca de ejemplo · Parte de la mañana del 14 de marzo · Revisión inicial · Referencia pública de la edición.

No leer el portapapeles. Abrir la dirección fija del Cuaderno sin parámetros ni información de procedencia. No hay intercambio automático en sentido inverso. La nota vive solo donde decida su autor. No crear un historial de visitas en el servidor.

Para el enlace fijo, especificar [noreferrer](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/noreferrer) y [noopener](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/noopener). Verificar en la petición que no aparece la cabecera de procedencia Referer. Probar también el caso de una ventana que ya mantiene abierto el Cuaderno.

**Posible segunda versión.** El Cuaderno podría importar una referencia pública elegida, mostrar el contenido y solicitar confirmación. Solo entonces podría añadir un suceso de contexto, separado de observaciones e identificaciones. Duplicados inocuos, edición inmutable y correcciones posteriores enlazadas. Esta ampliación exigiría una decisión de diseño propia del Cuaderno y probar copia, restauración y compatibilidad con versiones anteriores.

**Fuera del canal.** Posiciones de especies incluso degradadas, medios, notas, identificadores de observaciones, credenciales, nombres de terceros y copias privadas. Tampoco importar automáticamente el archivo de biodiversidad exportado por el Cuaderno. Una eventual participación científica requeriría su propio protocolo agregado y una revisión independiente del riesgo de reidentificación.

## Prueba de convivencia

Usar un perfil desechable y dos aplicaciones de prueba en el mismo origen. Crear un registro y medios ficticios en el Cuaderno, exportar una copia de prueba y comprobar su restauración en otro perfil de ensayo. Instalar y actualizar Terra Aperta, guardar y quitar ediciones, simular cuota agotada y volver a abrir ambas sin red. Verificar los mismos sucesos y huellas de medios desde el Cuaderno. Inspeccionar que ninguna petición de Terra Aperta contiene contenido privado. Repetir en orden inverso. Detener la entrega ante cualquier pérdida o exposición. Nunca probar con el cuaderno personal.
