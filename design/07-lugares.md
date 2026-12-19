# 7 · Terra Aperta por lugares

**Encargo de implementación para Claude · 19 de diciembre de 2026 · Hito 2, primera entrega**

**Actualización vinculante.** Antes de continuar, leer la [resolución de las cuatro consultas de la propuesta 11](#resolución-de-las-cuatro-consultas-de-la-propuesta-11--19-de-diciembre-de-2026).

> Implementa en Asensio94/terra-aperta únicamente lo definido aquí. Trabaja desde main actualizado, en feat/territory-reader. Lee este documento completo, las referencias visuales y los contratos enlazados. Presenta una propuesta de cambios en español con capturas y pruebas. No fusiones ni publiques. Si una decisión de producto no está definida, registra el punto, su impacto y la pregunta concreta. Continúa lo independiente y deja sin implementar solo la parte afectada. No elijas por tu cuenta otra experiencia, otra fuente ni otro alcance.

## Qué manda y qué se entrega

1. Este documento fija el comportamiento y las excepciones. Las capturas fijan la composición, el color y la jerarquía. Las cifras de las capturas son ejemplos fechados, nunca valores predeterminados.
2. Mantener la [frontera con el Cuaderno](03-fieldbook.md), los [contratos de datos](04-data.md), la [decisión del hito 0](hito-0/README.md) y el [plan de entrega](06-delivery.md). Este documento actualiza el [primer boceto](02-experience.md) para la elección de lugar. No repetir el hito 0.
3. Partir del hito 1 ya fusionado en [2cef862](https://github.com/Asensio94/terra-aperta/commit/2cef862). Antes de tocar código, verificar la versión de main y los formatos de edición e índice. Conservar direcciones, archivo, revisiones, idioma, instalación, favoritos de proyectos y lectura sin conexión existentes.
4. Entregar un recorrido real en la aplicación estática, en español y francés. Generar desde Python y recursos propios con el proceso existente. No editar a mano las páginas generadas. Sin cambios en repositorios hermanos, estilo común, pie compartido, facturación, dominio o despliegue. Sin cuentas, rastreadores, servicios de búsqueda, mapas externos ni generación de textos por inteligencia artificial.

**Objetivo de la primera pantalla.** Saber dónde estoy mirando, de cuándo es el dato, qué cambió y dónde contrastarlo. La pregunta de campo y el enlace al Cuaderno vienen después. Mantener el directorio general disponible aunque no haya favoritos ni cobertura local.

## Referencia visual vinculante

| Pantalla | Teléfono · 390 px | Escritorio · 1220 px |
|---|---|---|
| Bienvenida | [Móvil](referencias/inicio390.png) | [Escritorio](referencias/inicio1220.png) |
| Mis lugares | [Móvil](referencias/lugares390.png) | [Escritorio](referencias/lugares1220.png) |
| Hoy | [Móvil](referencias/hoy390.png) | [Escritorio](referencias/hoy1220.png) |
| Atlas | [Móvil](referencias/atlas390.png) | [Escritorio](referencias/atlas1220.png) |
| Excursión | [Móvil](referencias/salida390.png) | [Escritorio](referencias/salida1220.png) |

![Composición de referencia de la edición territorial](referencias/hoy1220.png)

- Fondo marfil #faf9f2, tinta #163d34, acento teja #ac4723, separadores #cbd6cc. Cartografía #10392f a #24594b, cauce elegido #ffd18d, resto #a9ddd7. Sin imágenes de relleno, sombras, nuevas familias de iconos ni paneles de indicadores. Mantener el petirrojo como icono de la aplicación.
- Georgia con alternativa serif para marca, títulos y lectura. Segoe UI con alternativa de sistema para controles y metadatos. «Terra» en negrita y «Aperta» en cursiva teja. Medidas de diseño en píxeles. Marca 29/24, título territorial hasta 66/38, titular hasta 47/33, cuerpo 18/17, controles 14, etiquetas superiores 11 con espaciado de 0,14 em.
- Escritorio hasta 1220 de ancho, márgenes interiores de 40. Hoy en columnas 1,55 a 1 con hueco de 40. Atlas 1,68 a 1 con hueco de 36. A 800 o menos, una columna con márgenes de 19, cabecera en dos filas. En Hoy, titular, cifra y curva antes del mapa. En Atlas, selector y mapa antes del detalle. En excursión, ficha antes del mapa. Nunca ocultar el selector de lugar.
- Enlaces y controles reales, foco visible, teclado y áreas táctiles de al menos 44 × 44. Las leyendas no dependen solo del color. Cada gráfico tiene equivalente textual o tabla. El francés se ajusta sin recortar. Verificar a 320, 390, 800 y 1220 de ancho.

## Navegación y estado

Mantener la edición general en la raíz y su equivalente francés, con acceso visible a «Mis lugares». Sin elección previa, la primera entrada muestra la bienvenida y «Ver edición general». Cuando se entra directamente por un enlace de archivo, idioma o lugar, respetar ese enlace sin redirigir al principal. No cambiar una edición histórica al abrirla.

| Control | Acción exacta |
|---|---|
| Hoy | Abre la última edición disponible del principal. Sin principal, abre la bienvenida. Muestra fecha de observación y emisión real incluso si son de días distintos. |
| Mis lugares | Lista guardados en orden de alta, marca «Principal», muestra su resumen y permite buscar o añadir otro. En vacío, muestra «Aún no has guardado ningún lugar». |
| Buscar | Filtrar el catálogo local por nombre, alias, país o región, ignorando mayúsculas, tildes, espacios repetidos y guiones. Mostrar tipo y ámbito antes de elegir. En vacío mostrar todo. Sin resultados, «Lugar fuera del piloto» y acceso a la edición general. Nunca elegir el vecino más cercano. |
| Primera elección en bienvenida | Guarda el identificador público como favorito y principal, abre Hoy. Indicarlo antes de elegir. La visita directa, una búsqueda y «Estoy aquí» por sí solas nunca guardan nada. |
| Abrir otro lugar | Cambia la vista actual. No modifica principal ni favoritos. «Guardar lugar» añade una vez. «Hacer principal» guarda si falta y sustituye el principal. |
| Quitar | Quita solo ese favorito. Si era principal, pasa al primero restante en orden de alta o vuelve a la bienvenida si no queda ninguno. Mostrar el resultado. No borrar partes ni favoritos de proyectos. |
| Atlas | Abre la red del Pas. Desde Francia rotular «Atlas del Pas» y exigir pulsación expresa. No mostrar el mapa cántabro dentro de una ficha francesa. |
| Estoy aquí | Abre el modo excursión temporal descrito abajo. Ofrecer siempre «Volver a [principal]» o «Mis lugares» si está vacío. |
| Ediciones · Guardados · Método | Accesos secundarios al archivo, guardados y metodología existentes bajo la navegación principal. No suprimir funciones porque falten en una captura. |
| Cuaderno ↗ | Abrir [Cuaderno de Campo](https://asensio94.github.io/cuaderno-campo/) en otra pestaña sin parámetros, referencia de procedencia, coordenadas ni escritura automática. |
| Copiar cita | Copiar solo ámbito público, fecha, periodo, revisión y enlace inmutable de la evidencia. Si no hay portapapeles, ofrecer texto seleccionable. Si no hay revisión válida, mostrar «Sin edición citable» sin botón de copia. |

Guardar solo versión, lista ordenada de identificadores públicos y principal en `terra-aperta.places.v1`. No reaprovechar `terra-aperta.saved`. Validar esquema, eliminar duplicados y descartar identificadores desconocidos en memoria. Si el almacenamiento falla, permitir operar durante la sesión y advertir «Solo durante esta visita». Nunca enumerar o limpiar datos de otras aplicaciones. Sin coordenadas, historial de búsquedas, cuenta ni sincronización. No importar el estado de la maqueta.

## Catálogo cerrado de la entrega

Los cinco identificadores siguientes son internos de la interfaz. Vincular cada evidencia con el código del productor, su ámbito, periodo, unidad y revisión. Una coincidencia de nombre sirve para buscar, nunca para atribuir un dato.

| Identificador | Destino y alias | Contenido autorizado |
|---|---|---|
| `es-pas` | Valle del Pas · Cantabria · Vejorís, Santiurde de Toranzo, Pas-Pisueña | Cuenca vertiente hasta Pas IV según el plan 2022–2027 de la Confederación Hidrográfica del Cantábrico, sin la ría de Mogro. Mostrar estación Carandía, identificador cantabrico-1216, masa ES018MSPFES092MAR000230. La estación recoge 562 de los 619 km² redondeados del plan. No llamar al dato «caudal de Vejorís». |
| `es-luena` | Luena · municipio de Cantabria · 39039 | Separar municipio del río de Luena o de la Magdalena. El episodio de Vigía se atribuye al municipio cuando la fuente lo acredita. Nunca representar el área quemada como área del cauce. |
| `es-pisuena` | Río Pisueña · Cantabria | Afluente y confluencia. Sin lectura propia en la muestra. Nunca trasladar el caudal de Carandía al afluente. |
| `fr-saint-germain` | Saint-Germain-en-Laye · Yvelines · Île-de-France | Ficha municipal. Sin medida municipal identificada en la muestra. Bois-d’Arcy y Beynes aparecen solo en «Alrededores», con municipio, masa y estado propios. Sin atribuir a Saint-Germain la masa de Champigny ni una estación vecina. |
| `fr-hg103` | Acuífero de Champigny · Nappe du Champigny · HG103 | Masa de agua subterránea completa según la asignación del productor. Mes frente a otros meses homólogos. Separar observados, clasificados, bajos o muy bajos y sin clasificación. No reducir el denominador a Île-de-France. |

Francia forma parte de esta entrega. País y lengua son decisiones distintas. El cambio de idioma mantiene el lugar y, en archivo, la misma revisión. En Francia no pintar caudales, cartografía de cuenca o previsión de aves sin correspondencia demostrada. Mantener los enlaces a fuentes francesas existentes por su ámbito. No abrir una línea de captación de datos franceses nueva en esta entrega.

## Datos y redacción

- Leer `docs/ediciones/index.json` y la revisión correspondiente bajo `docs/ediciones/<fecha>/r<n>/edicion.json`. Respetar sustituciones, motivos y evidencia arrastrada. No modificar revisiones ya publicadas. Una actualización visual no cambia la fecha del dato.
- Para agua francesa contrastar [conjunto evaluado](https://asensio94.github.io/acuiferos-francia/evaluated.json) y [señales](https://asensio94.github.io/acuiferos-francia/signals.json). Validar esquema, código, mes y fecha. Cruzar por identificador estable. Confirmar que el fichero está publicado, es reutilizable y corresponde al periodo antes de incorporar evidencia a una nueva revisión. Si no lo está, ficha accesible con estado explícito y enlace a [la fuente](https://asensio94.github.io/acuiferos-francia/fr/). Nunca fabricar un parte con la captura o con datos de una rama sin publicar.
- El numerador se calcula sobre clasificados. Comprobar que clasificados y excluidos suman el total. La ausencia en una selección de señales no acredita cero. Distinguir cero observado, sin dato, sin cobertura, serie corta, fuente fallida, dato provisional y último dato válido con fecha. Un fallo de fuente no degrada silenciosamente un dato previo a cero.
- En Hoy, curva de las diez últimas medias diarias y tabla de treinta días solo con serie trazable para esa revisión. Marcar los huecos sin interpolar. Trazar el mínimo reglamentario separado del margen del proyecto. Si falta serie, mostrar el último dato válido y su fecha, sin dibujar curva ni inventar tendencia. Contar descensos solo entre días consecutivos completos. No afirmar incumplimiento legal.
- Orden de bloques tras la noticia principal: Para la salida, El monte, Vegetación. Solo con evidencia y derechos verificados. Una pregunta de campo es una invitación a observar. No atribuir causas ni dar consejos de seguridad. Para el piloto usar los textos de las capturas solo si las premisas están respaldadas. En otro caso, «¿Qué ha cambiado desde tu última visita?» y enlace al Cuaderno. Omitir los bloques secundarios sin evidencia. No presentar Santander como previsión del Pas.
- La cartografía debe proceder de la red de cauces 1:25 000 de la Confederación, con procedencia, fecha y licencia verificadas. No reutilizar la imagen como mapa operativo. No confundir la red ilustrada con la delimitación de la cuenca. Selección por pestaña o cauce, mismo resultado. Orden Pas, Pisueña, Luena. Iniciar a escala 1, ampliar y reducir de 0,5 en 0,5 hasta 3 sobre el cauce activo. Restaurar a 1. «Red secundaria» comienza activada y conserva la elección durante la visita. Si faltan derechos o geometría, entregar selector textual y declarar pendiente la parte cartográfica. No sustituir por otra capa.

## Excursión y convivencia

El prototipo simulaba Luena. **Nunca simular la ubicación en la aplicación real.** Solicitar posición una sola vez tras pulsar «Estoy aquí», explicar el uso antes del permiso y resolverla en el dispositivo contra delimitaciones públicas verificadas. No enviar coordenadas, persistirlas ni incorporarlas a direcciones, registros o citas. No vigilar en segundo plano. Si la incertidumbre toca varias áreas, ofrecer elegir. Si no hay geometría, permiso, precisión suficiente o cobertura, abrir la búsqueda manual con el motivo. No adivinar por proximidad. La ficha temporal solo se guarda por acción expresa.

Sin scripts, la edición, el catálogo, las fichas y la navegación entre ellas deben seguir disponibles mediante enlaces reales y apartados desplegables nativos. No mostrar botones inertes de geolocalización, persistencia, zoom o copia. Ofrecer selección manual y cita seleccionable. No depender exclusivamente de cambios en el fragmento de la dirección. Con scripts, comprobar también Atrás, recarga, acceso directo y actualización desde una versión instalada.

Mantener los límites de [convivencia](03-fieldbook.md). Esta entrega no añade paquetes descargables, precarga masiva ni caché de mapas. La descarga explícita del resto del hito 2 requiere definir y probar aparte cuota, reserva para el Cuaderno y cancelación sin pérdida. No tocar el trabajador de servicio del Cuaderno ni borrar datos del origen. El hito 2 completo no se da por cerrado con esta entrega.

## Textos fijos

| Español | Français |
|---|---|
| ¿Qué lugar quieres conocer mejor? | Quel lieu souhaitez-vous mieux connaître ? |
| Tu primera elección será tu lugar principal. Podrás cambiarlo cuando quieras. | Votre premier choix sera votre lieu principal. Vous pourrez le modifier à tout moment. |
| Hoy · Mis lugares · Atlas · Estoy aquí · Cuaderno ↗ | Aujourd’hui · Mes lieux · Atlas · Je suis ici · Carnet de terrain ↗ |
| Buscar un lugar · Añadir lugar · Cambiar lugar | Rechercher un lieu · Ajouter un lieu · Changer de lieu |
| Guardar lugar · Hacer principal · Quitar | Enregistrer ce lieu · Définir comme lieu principal · Retirer |
| Aún no has guardado ningún lugar · Solo durante esta visita | Aucun lieu enregistré · Pour cette visite uniquement |
| Ver edición general · Lugar fuera del piloto | Voir l’édition générale · Lieu hors de la zone pilote |
| Seguir el agua · Red secundaria · Atlas del Pas | Au fil de l’eau · Réseau secondaire · Atlas du Pas |
| Alrededores · ¿Qué cubren estos datos? | Alentours · Que couvrent ces données ? |
| Sin dato · Sin cobertura · Serie insuficiente | Donnée manquante · Hors couverture · Série insuffisante |
| Dato provisional · Último dato válido · Fuente no disponible | Donnée provisoire · Dernière donnée valide · Source indisponible |
| Ediciones · Guardados · Método · Copiar cita | Éditions · Favoris · Méthode · Copier la référence |
| Sin edición citable · Volver a [lugar] | Aucune édition à citer · Retour à [lieu] |
| Para la salida · El monte · Vegetación | Sur le terrain · Milieux naturels · Végétation |
| ¿Qué ha cambiado desde tu última visita? | Qu’est-ce qui a changé depuis votre dernière visite ? |

## Casos que Claude debe demostrar

Ejemplos de control del 18 de diciembre de 2026, no cifras actuales. Usar copias de prueba aisladas y conservar su procedencia en los tests.

| Caso | Resultado exigido |
|---|---|
| Primera visita → buscar «vejoris» → abrir → recargar | Valle del Pas principal, una sola entrada. Acceso general y archivo siguen disponibles. |
| Abrir Luena → guardar dos veces → Hoy | Luena no sustituye al Pas. La operación de alta es idempotente. Quitar es otra acción explícita. |
| Buscar «saint germain» → hacer principal → recargar → alternar idioma | Se mantiene el municipio francés. Sin dato municipal en la muestra, sin caudal español y sin redirección al Pas. Bois-d’Arcy BSS000MWFU, masa HG102, y Beynes BSS000MVYP, masa HG218, con historial insuficiente en noviembre. |
| Abrir Champigny en ambos idiomas | En noviembre de 2026, 22 puntos = 15 clasificados + 7 excluidos. Entre los 15, 2 bajos + 2 muy bajos = 4. No mostrar 4 de 22 ni imputar los 7 a la normalidad. |
| Abrir la [revisión 1 del Pas](https://asensio94.github.io/terra-aperta/ediciones/2026-12-18/r1/) | Respetar emisión del archivo, 19:20 en tiempo universal, aunque el boceto anterior muestre otra hora. El 17 de diciembre, 6,65 m³/s frente a 2,65. En treinta días, 8 bajo el mínimo y 7 aplicando el margen del 5 %. Señalar como sospechosas las 288 lecturas idénticas del 18 de noviembre cuando se disponga del contraste. |
| Atlas → seleccionar cada río → cambiar escala → ocultar secundarios | Coincidencia de nombre, cauce y ficha, también por teclado. El Pisueña no hereda Carandía. |
| Excursión con posición de prueba en Luena, permiso denegado, límite y fuera de catálogo | Solo el primer caso inequívoco abre Luena automáticamente. Los demás permiten elegir manualmente. Cero coordenadas transmitidas. |
| Datos ausentes, cero verificado, fuente caída, edición anterior, revisión corregida | Estados diferentes, fecha y procedencia visibles. El enlace anterior conserva su contenido y enlaza la corrección. |
| Sin scripts, sin almacenamiento, sin red tras guardar una edición, actualización instalada | Navegación básica operativa donde haya contenido, avisos honestos en los demás casos. Prueba en perfil aislado con datos ficticios. El Cuaderno permanece intacto. |

Procedencia de las cifras de control: [contraste de Carandía](hito-0/comprobacion.md), [inventario de masas francesas](hito-0/datos/idf_masas.csv), [fichas del dictamen](hito-0/prototipo.md), [edición archivada](https://github.com/Asensio94/terra-aperta/blob/095efbb/docs/ediciones/2026-12-18/r1/edicion.json) y comprobación del conjunto evaluado de Acuíferos de Francia generado el 18 de diciembre a las 16:39 en tiempo universal. Las medidas de pantalla y opciones de interacción son decisiones de diseño.

## Entrega y criterio de parada

Adjuntar a la propuesta capturas comparables, pruebas automáticas ejecutadas, recorrido en navegador con y sin scripts, resultado en teléfono real separado de la emulación y lista de diferencias respecto a las capturas. Documentar cómo volver a la edición general sin borrar favoritos. Declarar pendientes de datos, permisos o dispositivo. No dar por probado lo que no se ha ejecutado.

Si falla el piloto, los riesgos prioritarios son un control que parece activo pero no responde, una cifra de otro territorio presentada como local o pérdida de datos del Cuaderno. Cualquiera de los tres bloquea la publicación. Reproducir el fallo, aislarlo y mantener operativa la edición general. No resolverlo ampliando el alcance.

## Resolución de las cuatro consultas de la propuesta 11 · 19 de diciembre de 2026

Estas decisiones prevalecen sobre cualquier ambigüedad anterior. Continuar en la [propuesta 11](https://github.com/Asensio94/terra-aperta/pull/11) sin tocar otros repositorios. No bloquear la serie del Pas ni las fichas municipales por las capas pendientes. No fusionar ni desplegar.

### 1 · Atlas

Preparar el [borrador para la Confederación](#borrador-para-la-confederación) y dejar el envío a Pablo. El 19 de diciembre, [Cauces 25000](https://nodoide.chcantabrico.es/server/rest/services/Internet/Hidrografia/MapServer/7) y [Cuencas vertientes a masa Occidental](https://nodoide.chcantabrico.es/server/rest/services/Internet/PH3_Masas_de_Agua/MapServer/9) devolvían vacíos los campos de descripción y derechos, y ambos enlaces de metadatos de capa devolvían 404. El [aviso general](https://www.chcantabrico.es/nota-legal) y una fecha en una captura del [manual antiguo](https://www.chcantabrico.es/documents/20143/63314/20200407_ayuda_visor_sig_chc.pdf/10511f5c-682d-342b-804f-7ab8da2eb8ad) no documentan por sí solos la edición concreta del servidor cartográfico.

Hasta verificar la ficha o recibir respuesta suficiente, conservar el atlas textual con los tres ríos y sus relaciones. No distribuir geometría ni sustituirla por la ilustración, otra red o una delimitación aproximada. No confundir fecha de descarga con actualización de la capa. Tratar cada capa por separado al recibir respuesta.

### 2 · Delimitaciones de «Estoy aquí»

| Destino | Fuente y selección | Comportamiento |
|---|---|---|
| Luena | [Centro Nacional de Información Geográfica, recintos municipales](https://centrodedescargas.cnig.es/CentroDescargas/limites-municipales-provinciales-autonomicos). Municipio 39039 de Cantabria. Licencia de uso del productor compatible con Creative Commons Atribución 4.0. | Incluir el recinto municipal completo, no la subcuenca del río de Luena. |
| Saint-Germain-en-Laye | [Instituto Geográfico Nacional francés, ADMIN EXPRESS COG](https://www.data.gouv.fr/datasets/admin-express-admin-express-cog-admin-express-cog-carto-admin-express-cog-carto-pe-admin-express-cog-carto-plus-pe). Capa COMMUNE, edición anual sin generalizar, [código 78551](https://www.insee.fr/fr/statistiques/8643952?geo=COM-78551). Licence Ouverte 2.0. | Usar la comuna vigente completa. No usar el cantón ni la comuna delegada. |
| Pas hasta Pas IV | Confederación Hidrográfica del Cantábrico, plan 2022–2027, capa 9 indicada arriba. Autorizar la fuente técnica y condicionar el uso público de la geometría a la respuesta sobre reutilización. | Unir exclusivamente los ocho códigos de PAS_RIVER del [script del hito 0](hito-0/medir.py) por LocCodPH3. Exigir ocho códigos distintos, geometría válida y comprobación de superficie según el mismo método. Usar la geometría river, 619,3 km² redondeados. Excluir ES092MAT000140. La geometría basin, 651,2 km², incluye Mogro. Mientras falte la ficha, selección manual del Pas. |
| Champigny | [Sandre, masas de agua subterránea de Francia metropolitana, État des lieux 2019](https://www.data.gouv.fr/datasets/masses-deau-souterraines-metropole-version-etat-des-lieux-2019), Licence Ouverte. Esquema fr-sandre-mesout-edl2019, código HG103. Documentar la equivalencia con FRHG103 si la descarga lleva el prefijo nacional. | Selección manual o sugerencia «Masa subterránea bajo esta zona» que exige confirmación. Nunca destino automático ni asignación de piezómetros por proximidad. La proyección superficial admite masas superpuestas. Mantener la asignación del productor. |

En cada caso fijar edición, fecha de descarga, enlace original, condiciones, atribución, sistema de coordenadas y huella del archivo. Resolver en el dispositivo usando polígonos completos. Usar una copia simplificada solo para dibujar. Si el círculo de precisión ampliado por la incertidumbre documentada del límite toca una frontera, hay solapamiento o faltan garantías, ofrecer elección manual. Si Luena y el Pas son candidatos, mostrar ambos. No usar geocodificación externa ni guardar la posición. Probar interior, frontera, exterior, solapamiento, permiso denegado y falta de geometría.

### 3 · Serie del Pas en esta entrega

**Elegida la lectura del repositorio de Caudal Ecológico fijada a una revisión.** No abrir otra propuesta en el productor para esta entrega. Solo durante la generación, resolver una vez el identificador completo del commit de main y leer data/flows/cantabrico-1216.csv de ese commit. No consultar main desde el navegador. Conservar atribución a Caudal Ecológico y a la red del Cantábrico, la [licencia de los datos derivados](https://github.com/Asensio94/caudal-ecologico/blob/635ddd8/README.md), enlace permanente, identificador y huella de los bytes. Incluir la ventana normalizada en la evidencia de la nueva revisión. Un cambio ajeno a la serie en el repositorio de origen no debe generar por sí solo otra revisión.

- Anclar treinta fechas naturales inclusivas al último día de la evidencia de Carandía. Comparar estación, periodo, media final, unidad, lecturas y regla con el parte del productor. Rechazar fechas duplicadas y valores no finitos. Conservar huecos, distinguir días parciales y no interpolar. Curva de diez días y tabla de treinta. Para cada día usar el mínimo vigente que pueda acreditarse. Sin mínimos diarios verificados, omitir recuentos que los requieran.
- Si falta correspondencia, conservar la ficha textual, identificar la serie no disponible y no mezclar revisiones. Nunca reescribir la revisión 1 ni reconstruir con datos posteriores lo que se sabía entonces. Una corrección material produce nueva revisión enlazada con motivo.
- [Control reproducible del 18 de diciembre](https://github.com/Asensio94/caudal-ecologico/blob/a7c339ce44123ca4eaae0c0ed6f24c8ebb271924/data/flows/cantabrico-1216.csv). Del 18 de noviembre al 17 de diciembre hay 30 filas completas. Media final 6,6462 m³/s. Ocho medias inferiores a 2,65 y siete inferiores al 95 % de 2,65. Comparar antes de redondear. Este commit es una prueba histórica, no la fuente fija de todas las ediciones.
- **Corrección a la consulta.** El número de lecturas recibidas no demuestra que fuesen idénticas. El aviso del 18 de noviembre solo puede reproducirse con el [contraste de máximos y mínimos de cinco minutos](hito-0/datos/carandia_contraste.csv) asociado a esa fecha y versión. No deducirlo de la media diaria ni generalizarlo.

### 4 · Monte y vegetación

**Otra entrega.** En la 11 omitir ambos bloques y el episodio de Luena si no existe evidencia versionada. Conservar la pregunta de campo genérica y el enlace independiente al Cuaderno. No dejar tarjetas vacías ni convertir silencio en cero. En una propuesta posterior exigir identificador y revisión del evento, fuente, derechos, periodo, estado provisional o definitivo, ámbito espacial comprobado y control de duplicados. Vigía exige distinguir foco térmico de incendio confirmado. Centinela exige recortar la afirmación al ámbito Natura 2000 efectivamente vigilado.

Antes de cerrar la 11, añadir la captura a 800 px y probar Atrás, actualización instalada, visita de una ficha sin red y convivencia con el Cuaderno en perfil aislado. Distinguir emulación de prueba en teléfono. No declarar superadas las pruebas pendientes.

### Borrador para la Confederación

**Asunto** — Metadatos y reutilización de dos capas de la red hidrográfica del Cantábrico

Buenos días,

Estoy preparando un atlas divulgativo de acceso gratuito sobre la cuenca del Pas. ¿Podrían facilitarme las fichas de metadatos vigentes de las capas «Cauces 25000» (Hidrografia/MapServer/7) y «Cuencas vertientes a masa Occidental» (PH3_Masas_de_Agua/MapServer/9) de su servidor nodoide?

Me gustaría confirmar, para cada capa, la fecha de actualización de los datos, su titularidad, la licencia o condiciones de reutilización y la fórmula de atribución. En concreto, quisiera saber si puedo recortar las geometrías al ámbito del Pas, simplificarlas para su representación y redistribuir el extracto en una aplicación web gratuita con consulta sin conexión y en su repositorio público, identificando las transformaciones y la fuente.

Muchas gracias por su ayuda.

Un saludo,

Pablo
