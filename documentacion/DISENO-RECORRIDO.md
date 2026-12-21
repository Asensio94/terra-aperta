# Terra Aperta · diseño por recorrido

21 de diciembre de 2026. Sustituye como criterio de diseño a las revisiones anteriores de pantalla por pantalla.

## Para qué sirve

Una sola frase manda sobre todo lo demás: **preparar una salida en el ordenador, abrirla en el teléfono sin cobertura,
observar, y revisar el resumen a la vuelta.** Lo que no ayuda a uno de esos cuatro pasos baja a «Más» o desaparece de
la primera pantalla.

## Las cuatro paradas del recorrido

| Paso | Dónde | Qué tiene que verse sin desplazarse |
|---|---|---|
| 1. Elegir y situarse | **Hoy** (la casa de tu lugar) | Lugar y fecha, la pregunta, la figura que la contesta, «Preparar una salida», «Observar aquí», tu salida en curso |
| 2. Preparar | **Salidas** (en Explorar) | Lugar ya elegido, propuestas con su protocolo, «Guardar» |
| 3. Observar | **Observar** | La salida abierta, la parada, el formulario del protocolo, «Guardar» |
| 4. Revisar | **Mi mundo** | Próximas salidas, visitas hechas, exportar, sincronizar |

## Reglas

1. **La pregunta del lugar es el título** (corregido el 21 de diciembre, noche: la regla anterior, «el lugar es el
   título», contradecía `ATLAS-ARQUITECTURA.md` §1 y `Atlas.html`, que mandan). Encima van el lugar y la fecha real;
   debajo, la figura que contesta la pregunta. El nombre del lugar no desaparece: es la primera línea.
2. **Un mapa de verdad o ninguno.** El mapa de «Hoy» se genera al compilar con el mismo fondo oficial que Explorar. Un
   lugar sin contorno acreditado no se dibuja y se dice con palabras. No se inventa geometría.
3. **Dos acciones primarias, siempre las mismas:** observar y preparar. Guardar el lugar o hacerlo principal son
   secundarias.
4. **Nunca abrir con lo que no se puede hacer.** Un protocolo desactivado en un lugar no encabeza su página.
5. **Sin red por diseño.** Nada de la primera pantalla depende de una petición.
6. **Mismo código en la web y en Android.** La app de Android lleva el portal dentro (carpeta `android/`): no hay dos
   interfaces que mantener.

## Estado

| Pieza | Estado |
|---|---|
| «Hoy» por lugar (título, mapa, acciones, próxima salida) | hecho en esta tanda |
| App Android (envoltorio nativo con el portal dentro, compilada en GitHub Actions) | proyecto escrito; primera compilación pendiente |
| Navegación: los cinco destinos de `Atlas.html` (Hoy · Explorar · Observar · Participar · Mi mundo), el resto en segundo plano | hecho (21-dic, noche) |
| Explorar con un solo estado para mapa, lista, calendario y salidas | hecho (21-dic, noche) |
| Mi mundo como resumen de vuelta (qué hice, qué falta por enviar) | pendiente |

## App Android: qué es y qué no

- Es una aplicación nativa mínima (una actividad con un visor web del sistema) que sirve el portal desde sus propios
  archivos bajo un origen fijo. Abre sin cobertura desde el primer arranque. Sus datos (IndexedDB) son de la app y
  sobreviven a las actualizaciones **si la firma no cambia**.
- Los datos de la app y los del portal en el navegador son almacenes distintos: se unen por la sincronización privada
  o por exportar e importar el paquete.
- No usa el trabajador de servicio del portal: no lo necesita, los archivos van dentro.
- No está en Google Play. Se instala desde el APK que deja la compilación.
- No tiene relación con el Cuaderno de Campo ni con su aplicación.
