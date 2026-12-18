# 2 · Recorrido y prototipo en papel

[Índice](README.md) · [Convivencia](03-fieldbook.md)

Prototipo textual para discutir antes de diseñar pantallas. Los ejemplos no son partes reales. Conservar el petirrojo, los estilos comunes y el lenguaje de cada proyecto. El paisaje identifica la edición, pero en un teléfono el primer dato útil debe quedar visible sin desplazar la pantalla.

## Arquitectura de información

| Destino | Primera acción | Límite |
|---|---|---|
| Hoy | Leer la edición general o cambiar al lugar guardado. | Mostrar la fecha incluso cuando sea la edición vigente. |
| Lugares | Buscar por nombre y país, comprobar alcance, guardar o quitar. | Elegir un área pública. No pedir posición automática. |
| Archivo | Recuperar una edición por fecha y ver correcciones. | Marcar huecos y fecha inicial del archivo. |
| Guardados | Volver a proyectos favoritos y partes descargados. | Quitar un favorito no borra un parte. |
| Cuaderno de Campo ↗ | Abrir la aplicación independiente. | Nunca crear una nota ni transferir datos al pulsar el enlace. |

En móvil usar navegación breve con texto y acceso al método en cada ficha. En escritorio, lectura y fuente pueden ir en columnas contiguas. Conservar enlaces profundos existentes. El mapa es una vista posterior y siempre tendrá alternativa de lista.

## Antes de salir

> **Viernes · Edición de la mañana**<br>
> **Cuenca del Pas** · Cambiar lugar<br>
> **El río**<br>
> La estación vuelve a informar tras un hueco. No podemos saber cuándo cambió el caudal.<br>
> Última lectura · jueves por la tarde · provisional<br>
> [Ver estación y serie] [Cómo se calcula]<br>
> **Esta noche**<br>
> Sin previsión clasificada para este lugar.<br>
> [Guardar parte para la salida] [Abrir Cuaderno]

Las etiquetas entre corchetes representan controles. Pulsar «Guardar» muestra primero el contenido y el tamaño de la descarga. Tras verificarla, indicar qué fecha se conserva y qué enlaces exigen red. Si falla, conservar el parte anterior con su fecha. El dispositivo debe poder abrir ese parte tras cerrar la aplicación.

**Primer uso.** Sin favoritos se abre la portada actual. Seleccionar «Lugares», escribir un nombre, distinguir país, tipo y ámbito antes de guardar. Un municipio y su cuenca pueden ofrecer resultados distintos. Si la fuente solo cubre la región, presentarla en «Alrededores» con esa etiqueta, nunca como medida municipal. En el piloto, omitir Alrededores si no hay correspondencia verificada.

## Sin cobertura

> **Sin conexión · Parte del viernes guardado**<br>
> La previsión ya ha caducado. Puedes leerla como histórico.<br>
> [Leer la edición] [Copiar referencia]<br>
> El mapa y las notas se consultan en el Cuaderno.

El Cuaderno necesita acceso exclusivo a sus ficheros. Antes de abrirlo, indicar «Si ya tienes el Cuaderno abierto, vuelve a esa ventana». Un enlace puede abrir otra pestaña o fallar sin red. Enseñar siempre una referencia breve legible y la alternativa de abrir el Cuaderno por su icono. Probar con un borrador activo. La navegación no debe interrumpirlo, forzar el cierre de la primera pestaña ni intentar tomar el control del almacén.

## A la vuelta

Abrir «Archivo», elegir la edición guardada y comparar con la última disponible. Presentar dos columnas en escritorio o dos bloques consecutivos en móvil.

| Lo que se sabía al salir | Lo que se sabe ahora |
|---|---|
| Predicción emitida y ventana para la que valía. | Lectura posterior con fuente y fecha, o «sin contraste disponible». |
| Método y cobertura publicados entonces. | Aviso si cambió el método, el territorio o la unidad. |
| Enlace para citar la versión. | Corrección documentada y enlace a la versión que sustituye. |

Una observación personal puede enriquecer la reflexión privada. No se convierte en verificación automática de una predicción regional.

## Uso cívico sin Cuaderno

Una asociación recibe un enlace a una edición. Desde un navegador limpio debe recuperar el texto original, periodo, ámbito, fuente, limitaciones y correcciones. «Copiar cita» genera título, territorio público, fecha de emisión, revisión y enlace estable. No incluir la lista de lugares guardados ni claves internas del dispositivo. «Señalar error» permite revisar el texto antes de abrir un canal público y advierte que se omitan datos sensibles.

## Estados que debe dibujar Claude

| Situación | Español | Français |
|---|---|---|
| Cero observado | Ninguna estación evaluada bajo el mínimo. | Aucune station évaluée sous le minimum. |
| Cobertura ausente | Esta fuente no cubre el lugar. | Cette source ne couvre pas ce territoire. |
| Sin observación | Sin lectura válida en este periodo. | Aucun relevé valide sur cette période. |
| Fallo | No se pudo consultar la fuente. | La source n’a pas pu être consultée. |
| Caducidad | Previsión caducada. Ver edición original. | Prévision expirée. Voir l’édition d’origine. |
| Revisión | Esta edición se ha corregido. | Cette édition a été corrigée. |

El estado debe entenderse en texto, sin depender de un color. Probar teclado, lector de pantalla, ampliación, luz exterior, pantalla estrecha y nombres franceses largos. Mantener el foco al cerrar detalles. Priorizar fecha, unidad y salvedades sobre animación o ilustración.
