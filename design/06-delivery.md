# 6 · Plan de entrega para Claude

[Índice](README.md) · [Datos](04-data.md) · [Convivencia](03-fieldbook.md)

## Primer encargo, listo para copiar

> Lee design/README.md y los seis documentos enlazados. Empieza por el hito 0. Entrega un dictamen de viabilidad y un prototipo en papel con datos públicos o sintéticos, sin modificar aplicaciones ni repositorios hermanos. Comprueba qué puede afirmarse para la cuenca del Pas y para un territorio francés con las señales disponibles. Identifica el dato que falta antes de proponer infraestructura. Si no puedes justificar una cuenca, presenta el ámbito más preciso que sí puedas defender. Deja por escrito coste, riesgos, alternativa sencilla y condición de abandono. Espera la decisión sobre el piloto.

## Hitos y límites de cada entrega

| Hito | Resultado a revisar | Condición para avanzar |
|---|---|---|
| 0 · Viabilidad | Contrastar versiones y títulos de uso de las fuentes. Mostrar una ficha del Pas, una francesa y otra sin datos. Comparar un parte con la fuente original. Revisar espacio compartido y coste. | Se conoce el alcance de cada afirmación. Sin correspondencia territorial sólida, reducir el ámbito del piloto. |
| 1 · Edición citable | En Terra Aperta, preparar una edición versionada para una fuente de agua y una previsión de aves. Mantener el resumen y las direcciones anteriores. | Reproducir la edición en ambos idiomas, una corrección y un fallo de fuente. |
| 2 · Preparar una salida | Lugar elegido, descarga explícita y cita copiable. Ensayar antes, durante y después de perder conexión. Sin cambios en el Cuaderno. | Completar el recorrido en un teléfono real con datos de prueba y restaurar el estado anterior sin pérdida. |
| 3 · Contraste cívico | Probar una edición con un lector independiente y otra región. Preparar instrucciones de cita, atribución y corrección. | El lector reconstruye la afirmación desde el enlace. Documentar fallos antes de ampliar. |
| 4 · Investigación opcional | Evaluar el revisor semántico con material permitido. | Incorporarlo al trabajo editorial solo si supera la comparación de [inteligencia artificial](05-ai.md). |
| 5 · Distribución futura | Identificar una limitación reproducible de la web. Comparar mejorarla, empaquetarla o construir un cliente nativo. | Hay una necesidad demostrada, financiación compatible y vía de salida. |

Cada hito de desarrollo futuro tendrá su propia rama y propuesta de cambios en español, pruebas y reversión. No fusionar automáticamente. Los cambios del Cuaderno, si se justifican más adelante, requieren revisión en su repositorio. Los proyectos científicos conservan su propia decisión de fase 0.

## Límite económico

**Máximo de diseño acordado de 10 € en cualquier mes, impuestos incluidos, sumando operación e inteligencia artificial.** Es un techo, no un objetivo de gasto. No compensar un cargo anual con el promedio de otros meses. No contratar nada en esta fase.

| Partida | Piloto mensual propuesto | Procedencia y condición |
|---|---:|---|
| Alojamiento y compilación | 0 € | Estimación incremental para repositorio público, [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) y [ejecutores estándar de GitHub Actions](https://docs.github.com/en/actions/concepts/billing-and-usage), dentro de sus [límites](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). |
| Base de datos, dominio nuevo y avisos remotos | 0 € | Supuesto de diseño. Se prescinde de estos servicios. |
| Inferencia de pago | 0 € | Sin llamadas facturables en el piloto. |
| Tiendas y licencias nuevas | 0 € | Distribución web y fuentes con condiciones compatibles verificadas antes de usar. |
| **Total incremental estimado** | **0 €** | Suma de las partidas. No equivale al coste total existente ni a una factura auditada. |

Comprobar el total real antes de cualquier contratación. Restar del límite los compromisos de operación ya imputables al proyecto, almacenamiento, transferencias, impuestos y cualquier servicio de modelos. El saldo disponible nunca se presume. Registrar tiempo de mantenimiento y consumo de recursos por separado. Sin tarifa comprobada y corte efectivo previo al gasto, el servicio variable queda desactivado. Una alerta de facturación por sí sola no limita el gasto.

**Tiendas.** Como referencia, [Apple](https://developer.apple.com/programs/enroll/) indica 99 dólares estadounidenses anuales, sujetos a condiciones locales, y [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435) indica 25 dólares estadounidenses de registro único. Son tarifas de referencia en moneda de origen, excluidas del piloto. No asumir [exención de Apple](https://developer.apple.com/help/account/membership/fee-waivers) por tratarse de una iniciativa cívica. Antes de plantear publicación, verificar el cargo local del mes, derechos sobre mapas y modelos, política de privacidad, identidad del editor, prueba en dispositivos, soporte y retirada. No asumir que una tienda aceptará un envoltorio web.

**Vía profesional.** Mantener separado el inventario de permisos de código, datos, modelos, mapas, textos y servicios. El Cuaderno documenta restricciones no comerciales. No reutilizar sus componentes en una oferta de pago por defecto. Revisar también el alojamiento antes de cualquier actividad comercial. La sostenibilidad inicial descansa en alcance reducido y automatización. Valorar después colaboraciones de investigación o mantenimiento financiado con independencia editorial.

## Pruebas que deben acompañar la entrega futura

| Caso | Acción | Resultado esperado |
|---|---|---|
| Noche equivocada | La única previsión válida empieza mañana. | No se presenta como vigente hoy. |
| Medianoche | Abrir de madrugada durante una noche que cruza un cambio horario. | La ventana se evalúa en el territorio y conserva la fecha de inicio. |
| Falso cero | Combinar ausencia de umbral, fuente caída y medición válida sin incidencias. | Solo la medición puede dar cero. |
| Geografía | Estación cercana, pero fuera de la cuenca. | No aparece en la ficha de cuenca. |
| Denominador | Una fuente envía solo casos seleccionados. | El lector distingue selección y cobertura total. |
| Corte de red | Interrumpir una descarga a mitad y reiniciar. | Sigue disponible la última edición completa, sin mezclar revisiones. |
| Actualización | Cambiar una cifra tras emitir una cita. | Original recuperable, corrección enlazada, ambos idiomas coherentes. |
| Privacidad | Copiar una cita y abrir el Cuaderno con un registro ficticio. | El enlace público no revela preferencias ni contenido del registro. |
| Cuota agotada | Fallar al guardar una edición. | Verificar integridad del Cuaderno y ofrecer limpiar solo copias propias. |
| Sin modelo | Deshabilitar completamente la inteligencia artificial. | El parte y la cita siguen disponibles. |

## Si el proyecto falla al cabo de una temporada

- **La aplicación perjudicó al Cuaderno.** Suspender las descargas nuevas, preservar los almacenes y seguir el procedimiento de prueba en perfil aislado. No pedir un borrado global.
- **Un titular confundió al público.** Retirar el titular de la portada, enlazar una corrección fechada y añadir el contraejemplo a las pruebas. Avisar de que las copias sin red pueden seguir mostrando una revisión antigua.
- **El archivo creció demasiado o exige atención continua.** Detener ampliaciones, medir coste por edición, conservar las citas y volver a la portada básica con enlace al archivo. Desactivar antes las funciones opcionales.
- **Se expuso información sensible.** Interrumpir publicación y distribución del contenido, revisar copias, cachés e historial y documentar el alcance sin reproducir el dato. La reversión de código por sí sola no retira copias ya descargadas.

Cerrar cada entrega con evidencias, límites pendientes, coste observado y un procedimiento ensayado para recuperar la portada anterior sin tocar el registro privado.
