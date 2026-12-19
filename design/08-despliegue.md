# 8 · Plan de cierre y despliegue de Terra Aperta

**Corte del 19 de diciembre de 2026, por la mañana en Madrid. Estado del piloto territorial: pendiente de validación.**

## Encargo para Claude

> Lee este documento y [07-lugares.md](07-lugares.md) completo, incluida la resolución de las cuatro consultas en la revisión 1c368db. Revalida el estado remoto antes de trabajar. Ejecuta las tareas pendientes de los bloques A, B y C que no requieran publicar. Aprovecha las ramas abiertas, separa los cambios por repositorio y no repitas arreglos ya fusionados. Devuelve una tabla de evidencias, enlaces a las propuestas y una recomendación de fusión por repositorio. Pablo fusiona. No actives fusión automática, no publiques manualmente, no envíes correos y no contrates servicios. Después de cada fusión, comprueba los resultados públicos del bloque D. Si algo falla, conserva la última versión válida, documenta el fallo y continúa lo independiente. No amplíes el alcance para sortear un bloqueo.

**Resultado que se quiere desplegar.** Un lector bilingüe con cinco lugares, edición fechada y citable, comparación del Pas, Champigny con denominadores verificables, favoritos locales, ubicación puntual solo donde se pueda justificar y vuelta segura al Cuaderno. El atlas textual es una entrega válida mientras no se acrediten los derechos de la geometría. La vista completa con mapas y descargas queda para el bloque E.

La [propuesta 9](https://github.com/Asensio94/terra-aperta/pull/9) contiene las instrucciones. La [propuesta 11](https://github.com/Asensio94/terra-aperta/pull/11) contiene la aplicación. La primera puede revisarse por separado. **Fusionar la 11 activa la generación y publicación por los cambios en terra/**. No usar la fusión como ensayo. No fusionar en bloque las propuestas abiertas de la cuenta.

## A · Confirmar qué hay realmente publicado

Actualizar esta lista al empezar. Para cada repositorio registrar la revisión probada, la versión de main, la última ejecución que escribió datos, su resultado, la dirección servida y la fecha interna. Distinguir ejecución de prueba, generación, envío al repositorio y publicación web. No concluir que un proceso programado se ha perdido solo porque esté retrasado.

| Fuente | Verificado en el corte | Condición de cierre |
|---|---|---|
| Caudal Ecológico | [10 fusionada](https://github.com/Asensio94/caudal-ecologico/pull/10). [Conjunto evaluado](https://asensio94.github.io/caudal-ecologico/evaluated.json) devuelve 404. Última ejecución observada anterior al arreglo. | Respuesta correcta, fecha válida, referencias identificadas y cantabrico-1216 presente. Conciliar periodo, lectura y cobertura con [señales](https://asensio94.github.io/caudal-ecologico/signals.json) y con la serie fijada. |
| Acuíferos de Francia | [Conjunto evaluado](https://asensio94.github.io/acuiferos-francia/evaluated.json) disponible el 18 a las 17:08 en tiempo universal. | Contrastar [señales](https://asensio94.github.io/acuiferos-francia/signals.json), esquema, mes completo y clasificación. Para noviembre de 2026, HG103 tiene 22 puntos, 15 clasificados, 7 excluidos y 4 bajos o muy bajos entre los clasificados. Comprobar de nuevo si cambia el periodo. |
| Sub Nocte | [22 fusionada](https://github.com/Asensio94/sub-nocte/pull/22). [Fichero servido](https://asensio94.github.io/sub-nocte/signals.json) del 18 a las 11:24 en tiempo universal, con 19 registros anteriores al filtro. | Comprobar primera regeneración posterior al cambio. Fuera de temporada, ninguna señal clasificada y estado explícito en Terra Aperta. No adelantar otra noche ni asignar Santander al Pas. |
| Terra Aperta | [Índice público](https://asensio94.github.io/terra-aperta/ediciones/index.json) con la [revisión 1 del 18](https://asensio94.github.io/terra-aperta/ediciones/2026-12-18/r1/edicion.json). La estación tiene dato y la cobertura indica fallo de fuente. | Ensayar una nueva revisión con datos reales en copia aislada. Tras publicar, verificar el bloque D. No reescribir el 18 para introducir datos que faltaban. |

**Dependencias.** Acreditar la lectura y cobertura del Pas y la evidencia francesa antes de recomendar la fusión de la 11. Si Sub Nocte aún no se ha regenerado, verificar que el lector rechaza señales sin umbral o caducadas y no afirma migración. Una fuente auxiliar pendiente no bloquea la lectura del agua si queda explícitamente fuera de servicio. No ocultar la incidencia en el informe.

## B · Completar la propuesta 11

- [ ] Actualizar la descripción de la propuesta para citar la resolución vigente y sustituir las cuatro preguntas por resultados y pendientes. Comparar la rama con main actualizado y preservar cualquier edición nueva del robot.
- [ ] **Pas.** Resolver una revisión exacta de Caudal durante la generación. Incluir procedencia, huella y serie en la nueva evidencia. Curva de diez días y tabla de treinta, huecos sin interpolar. Probar datos parciales, duplicados, mínimos ausentes, desajuste entre fuentes y revisión corregida. Verificar el ejemplo de 07. No deducir lecturas constantes del mero recuento.
- [ ] **Francia.** Probar /fr/lieux/fr-hg103/ y /fr/lieux/fr-saint-germain/ y sus equivalentes en español. Distinguir municipio, alrededores y masa subterránea. Un dato mensual no se fecha como si se hubiese medido hoy. Conservar periodo observado y momento de generación por separado. Una descarga fallida no debe transformar una clasificación anterior en cero.
- [ ] **Estoy aquí.** Aplicar las fuentes y códigos de 07 para Luena y Saint-Germain-en-Laye. Registrar edición, licencia y atribución antes de incorporar geometrías. Probar aceptación, rechazo, incertidumbre, solapamiento y fuera de catálogo. No transmitir coordenadas. Para el Pas, selección manual mientras falte acreditación. Para HG103, selección manual o sugerencia confirmada. Nunca simular Luena en producción.
- [ ] **Atlas.** Mantener fichas y selector textual operativos en ambos idiomas. No mostrar zoom ni controles de capas inertes. Si se reciben metadatos completos, tratar la cartografía como cambio independiente tras verificar las condiciones de cada capa.
- [ ] **Presentación.** Contrastar las cinco pantallas con las diez referencias de 07. Verificar nombres, orden, lectura inicial, fechas, teclado y ausencia de desbordamientos a 320, 390, 800 y 1220 píxeles. Capturar la versión final de las dos lenguas. Mantener el directorio general, método, archivo, favoritos de proyectos y enlaces históricos.
- [ ] **Validación continua.** Ejecutar desde la raíz de la propuesta los dos comandos siguientes. Incorporar la prueba de estado de JavaScript a la comprobación previa automatizada si aún no se ejecuta. Los ensayos no deben activar publicación ni escribir en el archivo público.

```sh
python -m unittest -v
node tests/places_state.test.js
```

### Ensayo ya realizado y repetición exigida

En la revisión [f793241](https://github.com/Asensio94/terra-aperta/commit/f793241aed0a081cd35f0ec30bac19f7188c06dc) pasaron 59 pruebas de Python y la prueba de estado de JavaScript. En Chrome de escritorio, perfil temporal y servidor de bucle local, se sirvió primero la versión anterior y después la candidata bajo la misma ruta. Se observó el cambio del trabajador de servicio, la bienvenida, la elección del Pas, el cambio de idioma, Atrás y la recarga sin red de la ficha visitada. Una clave y una caché de control ajenas permanecieron intactas. Champigny abrió en francés sin JavaScript. [Captura del Pas a 800 píxeles, antes de la curva](referencias/ensayo-pas-800.png).

Esto prueba la actualización del trabajador en navegador. Quedan la instalación como aplicación, la convivencia con el Cuaderno y el teléfono real. Repetir el ensayo después de los cambios en B.

- [ ] En un origen de prueba aislado, instalar la versión anterior y un Cuaderno de pruebas bajo sus respectivas rutas. Crear solo un registro y un medio ficticios. Registrar su integridad antes de actualizar. No utilizar un perfil personal ni el contenido del Cuaderno real.
- [ ] En teléfono, actualizar sin reinstalar, elegir Vejorís, guardar Luena, dar a Hoy, abrir Francia y cambiar idioma. Cerrar y reabrir. Comprobar principal, regreso, copia de cita y enlaces directos. Anotar dispositivo, navegador y revisión.
- [ ] Visitar una ficha, desconectar la red, recargar y verificar fecha y aviso de copia. Probar otra ficha nunca visitada sin fingir que está guardada. Simular falta de espacio en el perfil de prueba. Volver a conectar y confirmar que el registro, el medio y las preferencias siguen intactos.
- [ ] Si no se dispone de teléfono o entorno aislado, dejar el control pendiente y entregar los pasos reproducibles a Pablo. No marcar como superado mediante emulación.

## C · Cerrar las demás entregas en paralelo

Las tareas siguientes no justifican retrasar una edición territorial correcta salvo que dañen la evidencia que esta consume. Cada cambio funcional va en su propio repositorio con pruebas de regresión y propuesta en español.

| Proyecto | Acción y prueba de salida |
|---|---|
| Caudal Ecológico | Tras la 10, corregir el fallo parcial de contexto. Si A responde y B falla, conservar el conjunto y la fecha válidos anteriores. Una respuesta válida sin acuíferos es distinta de una excepción. Probar fallo parcial, total y recuperación, sin detener la publicación del caudal. Mantener 28 días como plazo para intentar refrescar, nunca como prueba de vigencia legal. |
| Estado IBA | La [21](https://github.com/Asensio94/estado-iba/pull/21) ya se fusionó. Revisar la [20](https://github.com/Asensio94/estado-iba/pull/20) por separado. Corregir la supervisión de [España](https://asensio94.github.io/estado-iba/datos/hub.json) y [Francia](https://asensio94.github.io/estado-iba/fr/datos/hub.json) con avisos independientes. En el corte se servían el 17 de diciembre y el 22 de noviembre. Probar fecha ausente, inválida, antigua, fallo de red y recuperación. Verificar la publicación francesa aunque España se haya regenerado. |
| Mare Viride | La [2](https://github.com/Asensio94/mare-viride/pull/2) ya se fusionó. Validar extremos finitos y ordenados de cada banda por separado. Si falta uno, indicar «referencia insuficiente» solo en ese periodo. Conservar lectura y banda válida. Sin comparación entre épocas cuando una falte. Probar tabla, figura y texto. Verificar en main el archivo diario y la curva tras la siguiente ejecución de escritura. Sin fecha de floración. |
| Amphibia | [1](https://github.com/Asensio94/amphibia/pull/1) favorable para revisión de Pablo. Mantener fase 0. No desplegar alertas biológicas. |
| Flumina | Mantener el inventario de campo y los tres regímenes. Ninguna franqueabilidad verificada por defecto. Sin despliegue nuevo. |
| Sub Nocte y Acuíferos | Completar A. No duplicar las propuestas ya fusionadas. Abrir corrección solo si el fallo persiste con un producto regenerado y se reproduce. |
| Depuración y Baño, Riesgo de Tendidos | Revisar [8](https://github.com/Asensio94/depuracion-y-bano/pull/8) y [14](https://github.com/Asensio94/riesgo-tendidos-aves/pull/14) como mantenimiento independiente. Comprobar calendario activo y ejecución efectiva. |
| Aula Meteo | Conservar el generador local y su publicación independiente. No activar un segundo generador por fusionar una propuesta histórica. |

## D · Orden de despliegue y vuelta atrás

1. **Claude** deja las propuestas listas y aporta el estado real de A, B y C. Para cada fila indicar probado, pendiente o bloqueado, con fecha, revisión, enlace al resultado y limitación. Registrar el último commit estable y la revisión pública que se debe preservar. No publicar desde una rama de ensayo.
2. **Pablo** revisa y fusiona por separado los cambios de productores que afecten a los datos del piloto. Esperar su ejecución efectiva y verificar las direcciones de A. Si no se ejecutan, indicar el proceso concreto pendiente y si requiere una ejecución manual con escritura. No dispararla por defecto.
3. **Claude** vuelve a probar la propuesta 11 sobre la base actualizada y emite una recomendación explícita. Detener la publicación ante pérdida de datos, atribución territorial errónea, cita rota, controles esenciales inertes o prueba de convivencia pendiente. La falta de derechos cartográficos se resuelve con el modo textual acordado.
4. **Pablo** fusiona la 11 cuando se cumplan los controles. **Claude** verifica la [ejecución de generación](https://github.com/Asensio94/terra-aperta/actions/workflows/daily.yml), el commit del robot y el contenido servido por GitHub Pages. No confundir la fusión con la publicación.
5. Contrastar la [portada](https://asensio94.github.io/terra-aperta/), [lugares](https://asensio94.github.io/terra-aperta/lugares/), [Francia](https://asensio94.github.io/terra-aperta/fr/lieux/), [Pas](https://asensio94.github.io/terra-aperta/lugares/es-pas/), [Champigny](https://asensio94.github.io/terra-aperta/fr/lieux/fr-hg103/) e índice de ediciones. Verificar enlace de cita, equivalencia bilingüe, números y fechas frente al productor. Comparar la revisión histórica de control con la copia previa. Repetir tras la siguiente ejecución programada para detectar regresiones.
6. Si la publicación falla, distinguir proveedor caído de defecto de código. Mantener la última evidencia válida con fecha o estado de fallo. Ante defecto de la interfaz, preparar una propuesta de reversión sobre main actual que restaure la navegación general sin eliminar las nuevas revisiones citables ni modificar los almacenes del Cuaderno. Probar en aislado y dejar la fusión a Pablo. Nunca borrar todos los datos del sitio.

## E · Qué queda después del piloto

- Cartografía de cauces y delimitación del Pas. Pablo decide el envío del [borrador a la Confederación](07-lugares.md#borrador-para-la-confederación). Acreditar derechos, fechas y atribución para cada capa antes de redistribuir. Verificar la superficie de 619,3 km² sin la ría antes de habilitar ubicación en la cuenca.
- Monte y Vegetación. Nueva propuesta de evidencia versionada de Vigía y Centinela con los límites de 07. No confundir focos térmicos con incendios confirmados.
- Descarga explícita para la salida. Definir tope y reserva de espacio, comprobar cuota, fallo y recuperación en convivencia con el Cuaderno. La lectura de páginas visitadas no equivale a completar este hito.
- Mantener separados los compromisos de [estrategia](https://github.com/Asensio94/terra-aperta/pull/7), el contraste cívico y las ampliaciones de cobertura. Ninguno autoriza por sí solo nuevos servicios o gastos.

**Cierre.** Devolver dos estados independientes, «piloto territorial» y «resto de proyectos». Para cada uno enumerar qué se ve ya en producción, qué solo pasó en pruebas y qué decisión o evidencia concreta falta. No declarar el conjunto desplegado mientras quede una comprobación de producción pendiente.
