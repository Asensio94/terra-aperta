# 4 · Arquitectura y contrato de lectura

[Índice](README.md) · [Inteligencia artificial](05-ai.md)

## Decisión inicial

Mantener el generador de Python y las dos aplicaciones web instalables. Cada repositorio científico conserva su método, validación y frecuencia. Terra Aperta selecciona evidencia publicable, prepara una edición fechada y la sirve como archivos estáticos. El dispositivo selecciona lugares y conserva copias. Preservar el acceso al contenido básico sin ejecutar scripts.

| Capa | Situación actual | Cambio propuesto |
|---|---|---|
| Proyectos | Publican señales de las versiones 1 y 2 o solo páginas. | Conservar el [contrato actual](https://github.com/Asensio94/estado-iba/blob/main/CONTRATO.md) y sus consumidores. |
| Recogida | [Colector](../terra/collect.py) y [reglas de las cifras](../terra/projects.py). | Normalizar únicamente los campos permitidos de fuentes piloto. Mantener el estado de cada lectura y su procedencia. |
| Publicación | [Generador](../terra/build.py), portada y resumen en estado.json. | Añadir ediciones inmutables y un índice pequeño. Conservar direcciones, idiomas y formato anterior. |
| Dispositivo | [Favoritos](../docs/app.js) y [copia local](../docs/sw.js). | Separar favoritos, lugares y partes guardados. Validar que el conjunto descargado corresponde a la misma revisión. |
| Cuaderno | Registro y medios propios. | Ninguna dependencia nueva. Solo recibe texto público por decisión del usuario. |

El resumen actual pierde el detalle que permitiría filtrar por cuenca. Nunca repartir un agregado nacional entre municipios. El primer trabajo técnico será determinar si las señales de origen permiten una correspondencia geográfica defendible.

## Ficha mínima de evidencia pública

Especificación conceptual interna. No publicar una nueva versión de signals.json para el piloto.

| Información | Regla de aceptación |
|---|---|
| Identidad | Proyecto, identificador público de origen y revisión. Una relectura idéntica no duplica el acontecimiento. Si el identificador original es sensible, descartar la entrada. |
| Territorio | País, tipo, código oficial como texto, versión de delimitación y relación espacial documentada. Conservar ceros iniciales. |
| Naturaleza | Observación, pronóstico, simulación o trámite. Una inferencia editorial cita las evidencias de las que depende. |
| Tiempo | Separar periodo observado, emisión, validez, recogida y publicación. Guardar zona civil original y fecha local de la noche. Para instantes usar hora universal con desplazamiento explícito. |
| Magnitud | Valor, unidad, numerador y denominador cuando proceda, ámbito de la muestra y referencia histórica. Ausente no equivale a cero. |
| Calidad | Cobertura, provisionalidad, método, límites y causa de abstención. Caducidad independiente del éxito del robot. |
| Procedencia | Enlace público estable, versión o huella del insumo permitido, método y condiciones de reutilización. No copiar el contenido bruto de campos libres. |
| Corrección | Revisión previa, momento y razón. Proteger el historial público salvo que haya exposición indebida, que requiere retirar el material y evaluar las copias. |

El campo de generación de una fuente no sustituye al periodo observado. Si falta fecha de validez, usar una regla específica documentada o mostrar contexto sin vigencia. No inferir el final de una noche a partir del cambio de día universal. Distinguir territorios en zonas horarias diferentes y ensayar cambios de hora.

## Caso completo de ensayo

Ejemplo enteramente sintético. Una estación inventada registra el jueves una lectura provisional por debajo del umbral aplicable. La fuente la publica el viernes. La edición del viernes debe decir «lectura del jueves», identificar el criterio y enlazar la estación pública. No generalizar al río completo. Si el sábado se corrige el dato, conservar la edición original con aviso y enlazar la revisión. Si el sábado solo falla la descarga, mantener el viernes con su fecha, sin contabilizar recuperación.

1. Verificar que la señal contiene una estación inequívoca y la fecha pertinente. En Caudal Ecológico, los puntos que aparecen por haber estado bajo mínimos en una ventana no representan toda la red.
2. Vincular estación y cuenca por una relación comprobada independientemente. Si solo existe el municipio, ofrecer ese municipio o abstenerse. Una coincidencia de nombre nunca basta.
3. Construir un parte público bilingüe con las mismas magnitudes e identificadores. Entregar al teléfono un catálogo regional pequeño y elegir el lugar localmente. Advertir que solicitar un paquete regional revela esa región al alojamiento.
4. Vincular la cita a la revisión concreta. Una publicación posterior no altera lo leído. Comprobar el enlace desde un navegador sin favoritos.

## Política operativa

El mecanismo actual actualiza recursos por separado y retira versiones antiguas de la caché de aplicación al activarse. Las descargas explícitas del usuario necesitan un almacén independiente de la limpieza de `terra-aperta-shell-*`. Probar que una actualización interrumpida de la propia aplicación deja legible el parte elegido, además de interrumpir la descarga del parte.

- **Integridad.** Validar primero la edición completa en un área temporal. Comparar cifras con la fuente, comprobar enlaces, idiomas y campos permitidos. Publicar el índice al final. Descargar en el dispositivo a un espacio provisional y cambiar la versión activa solo tras comprobar el conjunto.
- **Fallo parcial.** Mostrar la última evidencia válida de la fuente afectada con fecha y aviso. Sin copia, explicar la indisponibilidad. Si la edición no supera las comprobaciones, conservar la anterior. Nunca presentar una copia antigua como vigente por haberse descargado hoy.
- **Retención.** Archivar textos, agregados permitidos y referencias de tamaño medido. No duplicar imágenes de satélite ni inventarios completos. Estimar crecimiento antes de prometer permanencia. Las copias locales seleccionadas tienen prioridad sobre la precarga.
- **Alertas.** Inicialmente, novedades al abrir por cambio de estado, deduplicadas por revisión. Si posteriormente se autorizan avisos remotos, exigir consentimiento por tema, horas de silencio, baja, vencimiento y límite de gasto. No retransmitir alertas oficiales como servicio de emergencias.
- **Evolución.** Si la descarga regional resulta excesiva, ensayar particiones más pequeñas. Solo tras medir tamaño, latencia y consultas fallidas comparar una base PostgreSQL con extensión geográfica PostGIS y un servicio de consulta. Si la captura o las tareas en segundo plano fallan en teléfonos reales, estudiar una aplicación nativa. Cada escalón tendrá una prueba de retirada.
