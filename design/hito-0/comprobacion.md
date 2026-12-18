# Comprobación previa

[Dictamen](README.md) · [Señales y territorio](senales.md)

Referencias del [README del diseño](../README.md#base-de-trabajo) contrastadas con las ramas vigentes el 18 de diciembre de 2026, hacia las 16:00 UTC (tiempo universal coordinado). Todo procede de la interfaz de programación de GitHub y de las webs publicadas (medido).

| Referencia del diseño | Estado vigente | Qué ha cambiado y qué implica |
|---|---|---|
| terra-aperta `2960d91` | `main` apunta a `2960d91`: es la actualización automática de las 15:05 UTC, justo después de fusionar la PR 8 (almanaque bilingüe instalable). La rama `docs/platform-design` (PR 9) le suma dos commits que solo tocan `design/`. | Nada todavía. Pero `main` avanza cada día con un commit del robot: mañana la referencia ya no será la punta. Conviene citar el código (`terra/`, `docs/sw.js`, `docs/app.js`), que no lo toca el robot. |
| [PR 7](https://github.com/Asensio94/terra-aperta/pull/7) (estrategia) | Abierta, sin fusionar. Un solo commit, `7ecba40`, con `ESTRATEGIA.md` y `estrategia/` (Amphibia, cartera, Flumina, Mare Viride). | La estrategia no está en `main`. El diseño la cita como «se revisa aparte», y eso sigue siendo cierto. |
| cuaderno-campo `06dbd27` | Idéntica: la rama por defecto se llama `principal`, no `main`, y la comparación da 0 commits por delante y 0 por detrás. Último envío, 17-12-2026. El repositorio es público. | Sin cambios. Dos precisiones para el diseño. GitHub no detecta ningún fichero de licencia, pero el README declara «uso personal y no comercial» con restricciones heredadas. Y su trabajador de servicio (el `sw.js` de vite-plugin-pwa, con ámbito `/cuaderno-campo/`) y su paquete publicado usan el sistema de archivos privado del origen y llaman a `navigator.storage.persist()` ([consecuencias](prototipo.md#espacio-compartido)). |
| [estado-iba/CONTRATO.md](https://github.com/Asensio94/estado-iba/blob/main/CONTRATO.md) | Último cambio: `6a6aa93`, del 22-10-2026, que añadió `groundwater_level`. Trece tipos de señal; versiones 1 y 2. | Sin cambios desde que se escribió el diseño. Ni estado-iba ni riesgo-tendidos-aves publican `signals.json` (404): el panel los lee por adaptadores, y Terra Aperta marca el fallo en riesgo-tendidos-aves. |

## Otras referencias que el diseño cita de pasada

| Referencia | Estado vigente | Implicación |
|---|---|---|
| Sub Nocte (caso de frontera) | Rama `master`, último envío a las 15:09 UTC. Hoy hay 19 señales, una por ciudad, todas `no threshold` para la noche del 18-12-2026. | El caso «una noche sin umbral queda sin clasificación» está vigente. La ficha de Terra Aperta que muestra «0 de 19» tiene una tarea aparte; este hito no la toca. |
| Flumina (fase 0) | `FASE0.md`, commit `3ea913b`. Cuenca del Pas con el Pisueña: código Pfafstetter 1003732, 662 km². | Delimitación distinta de la de la CHC (619 km²). Ver [riesgo 3](coste-y-riesgos.md#pre-mortem). |
| Mare Viride (fase 0) | Curva descriptiva de la plataforma frente a Santander, sin fecha de inicio congelada. | Es mar, no cuenca. No entra en la ficha del Pas. |
| Amphibia (fase 0) | Parámetros congelados antes de abrir las temporadas reservadas para la prueba final. | Sigue en investigación. No entra. |
| Robot de Terra Aperta (`daily.yml`) | Programado a las 07:40 UTC. Arranque real: mediana de 8,6 h de retraso, máximo de 21,3 h (58 ejecuciones). | El diseño da por hecha una «edición de la mañana» que hoy no existe. |
