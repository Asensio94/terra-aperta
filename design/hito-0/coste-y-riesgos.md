# Coste, riesgos, alternativa y abandono

[Dictamen](README.md) · [Prototipo en papel](prototipo.md)

## Coste frente al techo de 10 € al mes

Procedencia de cada cifra: **medido** (lo he observado hoy), **estimado** (calculado a partir de algo medido), **supuesto** (condición documental o de diseño que no he podido observar). No hay cifras simuladas.

| Partida | Mensual | Base | Procedencia |
|---|---:|---|---|
| Ejecución del robot (GitHub Actions) | 0 € | Unos 25 s por ejecución diaria más unos 30 s de despliegue de Pages: unos 30 min al mes. El repositorio es público y usa ejecutores estándar. | Duraciones **medidas**; gratuidad para repositorio público **supuesta** según la [documentación de facturación de GitHub](https://docs.github.com/en/actions/concepts/billing-and-usage) |
| Alojamiento (GitHub Pages) | 0 € | Caparazón actual: 158.957 bytes. Dos catálogos regionales al día, Cantabria y Île-de-France: 66.296 bytes con los datos de hoy. Al año, unos 24 MB sin comprimir, un 2,4 % del límite de 1 GB del sitio. | Tamaños **medidos**; crecimiento **estimado** (en verano habrá más incendios); límite **supuesto** según los [límites de Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |
| Transferencia | 0 € | Con un parte de 45 kB, el límite blando de 100 GB al mes equivale a unos 2,2 millones de descargas. No hay analítica para medir el uso real, y es una decisión de diseño. | **Estimado** por aritmética; límite **supuesto** |
| Fuentes (SAIH, CHC, Hub'Eau, ADES) | 0 € | Acceso público sin clave | **Medido** (todas las peticiones de hoy, sin credenciales) |
| Base de datos, dominio, avisos remotos | 0 € | No se usan | **Supuesto** de diseño |
| Inteligencia artificial | 0 € | Sin llamadas facturables | **Supuesto** de diseño |
| **Total incremental** | **0 €** | Suma de las partidas | **Estimado** |
| Compromisos ya imputables | **No verificable desde aquí** | El repositorio no usa secretos de pago (`daily.yml` solo lleva `GITHUB_TOKEN`) y no tiene dominio propio. La facturación de la cuenta Asensio94 solo la ves tú. | Configuración **medida**; factura **pendiente** |
| Tiempo de mantenimiento | 1–2 h al mes | Leer el aviso de salud de los hermanos y corregir una fuente caída de vez en cuando | **Estimado** sin base medida: anótalo durante el piloto |

**Acción para Pablo:** comprobar que el apartado de facturación de la cuenta Asensio94 en GitHub marca 0 € este mes. Sin esa comprobación, el saldo bajo el techo no se presume.

## Pre-mortem

*Imagina que en marzo de 2027 el piloto del Pas ha fallado. ¿Por qué?*

1. **El cero falso volvió por la puerta de atrás.** Con las lluvias de primavera, Carandía pasó a 0 días bajo el mínimo y desapareció de `signals.json`. La ficha mostró «sin lectura», o peor, «0». *Causa:* falta el conjunto evaluado. *Prevención:* no abrir el hito 1 sin resolverlo.
2. **La edición de la mañana llegó por la tarde.** El naturalista salió a las 9 con el parte de ayer, que la portada seguía presentando como «de hoy». *Causa:* una mediana de 8,6 h de retraso del cron de GitHub (medida). *Prevención:* mostrar siempre la hora de emisión y la fecha del dato. Y decidir entre aceptar que la edición es «la del día», sin hora, o disparar el robot desde fuera. Un disparo externo añade un tercero y no se propone en este hito.
3. **Dos mapas, dos cuencas.** Una asociación usó la red Pfafstetter del MITECO (662 km²), donde un incendio a menos de 5 km de la divisoria cae dentro, y acusó a la ficha de ocultarlo. *Prevención:* declarar la delimitación en la ficha y listar aparte lo que está «en el borde».
4. **Una etiqueta municipal arrastró un hecho ajeno.** El cambio de cubierta «de Luena» que cae fuera de la cuenca acabó contado dentro porque alguien filtró por municipio. *Prevención:* filtrar por punto o por atributo y nunca por nombre. Es la prueba «Geografía» de 06-delivery.
5. **El Cuaderno se quedó sin espacio.** Con la persistencia concedida al origen, cuarenta partes guardados y nunca borrados ocuparon la cuota justo antes de una salida con audio. *Prevención:* tope de descargas, `estimate()` antes de guardar y prueba de convivencia con la cuota agotada.
6. **Un titular falso.** «Incendie à Paris, 22,7 ha» llegó a la portada francesa. *Prevención:* ningún incendio detectado solo por focos encabeza una ficha sin confirmación. Avisar a Vigía es una tarea aparte; este hito no la toca.
7. **Una licencia sin declarar.** Al archivar ediciones con cifras de Caudal Ecológico, que no declara licencia para sus datos, alguien preguntó con qué derecho se republicaban. *Prevención:* declarar la licencia en los cinco README antes del hito 1, si Pablo lo aprueba.
8. **El mantenimiento se comió el gusto.** Tres fuentes caídas en un mes y nadie con tiempo para mirarlas. *Prevención:* la condición de abandono (e) de más abajo.

## Alternativa sencilla

**Lo que el diseño pide ya existe a medias, y sin infraestructura nueva:**

- **Edición citable.** Cada commit diario del robot congela `docs/` en GitHub. El enlace `github.com/Asensio94/terra-aperta/tree/<commit>/docs` ya es una edición inmutable, recuperable y citable, con fecha y autor. Falta el detalle por lugar, porque `estado.json` resume.
- **Bloque del Pas.** El generador actual (`terra/build.py`) añadiría una sección fija «Cuenca del Pas». Leería las tres señales defendibles y comprobaría el punto contra un polígono simplificado guardado en el repositorio, de pocos kilobytes. La sección entraría en la caché del caparazón como una página más.
- **Sin conexión.** La misma caché que hoy guarda la portada, sin almacén nuevo ni descargas explícitas.
- **Cita.** Texto fijo con el commit del día.

Coste: 0 €. Tiene dos límites. El único lugar es el Pas, sin «Lugares». Y no hay «Archivo» navegable, solo el historial de GitHub. Si el piloto A falla, se vuelve aquí.

## Condición de abandono

Propuesta. Cualquiera de estas condiciones detiene el piloto y devuelve la portada general, con la alternativa sencilla como red:

- **(a) Antes del hito 1:** si el conjunto evaluado de Caudal Ecológico no se puede obtener sin leer ficheros internos del proyecto, la ficha del Pas se reduce a «Estación de Carandía» y deja de llamarse cuenca.
- **(b) Uso real:** si en las primeras cinco salidas reales con el parte guardado ninguna cambia la elección del lugar ni lo que se mira, no se sigue ampliando. Es la métrica de [01-product](../01-product.md#cómo-saber-si-ha-merecido-la-pena).
- **(c) Contraste cívico:** dos lectores ajenos seguidos que no logran reconstruir la afirmación desde la cita.
- **(d) Coste:** cualquier cargo distinto de 0 € que no se haya decidido antes.
- **(e) Tiempo:** más de 2 h de mantenimiento al mes durante dos meses seguidos.
- **(f) Cuaderno:** cualquier pérdida o exposición en la prueba de convivencia detiene la entrega de inmediato, como dice 03-fieldbook.
