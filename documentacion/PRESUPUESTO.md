# Terra Aperta · Presupuesto de operación mensual

Fecha de las medidas y de la consulta de tarifas: 20-dic-2026.

**Límite fijado por el propietario: 10 € al mes en total, y nunca activar facturación.**

**Resultado.** Con el diseño actual el coste mensual previsto es de **0 €**, o de **1 a 1,5 €** si el propietario decide comprar un dominio. El margen se consume entero en el momento en que haga falta un plan de pago: el primero disponible (Supabase Pro, 25 dólares al mes) ya supera el límite. Por eso este presupuesto no reparte dinero: delimita hasta dónde se llega gratis y qué hacer antes de llegar.

Nada de esto se ha desplegado. No existe ningún proyecto en Supabase ni se ha publicado la candidata: las cifras de uso son medidas en local o estimaciones, nunca consumo real.

## 1. Cómo leer este documento

Cada cifra va en una sola de tres columnas:

| Columna | Qué contiene | Exigencia |
|---|---|---|
| **MEDIDO** | Lo obtenido ejecutando una orden en esta máquina | Lleva la orden, entre paréntesis, con la referencia del apartado 8 |
| **ESTIMADO** | Lo calculado a partir de medidas y supuestos | Lleva la fórmula |
| **SUPUESTO** | Lo que se da por bueno sin medir | Se dice que es un supuesto; cambia el resultado si es falso |

Las tarifas y los límites de los proveedores no son ninguna de las tres cosas: son datos publicados. Van aparte, en el apartado 2, con su dirección oficial y la fecha de consulta. Lo que no se pudo comprobar figura como **por verificar**.

Unidades: 1 MB = 1 000 000 bytes y 1 GB = 1 000 MB. Los proveedores no precisan si usan potencias de diez o de dos; se toma la lectura más estricta. Siglas: B, byte; KiB, 1 024 bytes; MAU, usuarios activos mensuales (*monthly active users*); SMTP, protocolo de envío de correo; RPC, llamada a una función de la base; HTTP, protocolo web.

Los archivos de `docs/` se están modificando durante esta sesión: las medidas de tamaño llevan hora.

## 2. Tarifas y límites oficiales (consultados el 20-dic-2026)

### 2.1 Supabase, plan gratuito (*Free*)

Fuente: <https://supabase.com/pricing>, salvo que se indique otra.

| Concepto | Límite publicado |
|---|---|
| Precio | 0 dólares al mes |
| Proyectos activos | 2 |
| Base de datos | 500 MB por proyecto |
| Almacenamiento de archivos | 1 GB |
| Tamaño máximo de un archivo subido | 50 MB |
| Tráfico de salida | 5 GB al mes, más 5 GB de salida servida desde caché |
| Usuarios activos mensuales | 50 000 |
| Pausa | «Free projects are paused after 1 week of inactivity» |
| Copias de seguridad automáticas | No incluidas |
| Conservación de registros | 1 día |
| Regiones europeas | Irlanda, Londres, París, Fráncfort, Zúrich y Estocolmo; sin restricción declarada para el plan gratuito (<https://supabase.com/docs/guides/platform/regions>) |
| Proyectos pausados | No cuentan para el máximo de dos (<https://supabase.com/docs/guides/platform/billing-on-supabase>) |

Por verificar, porque las páginas consultadas no lo dicen o se contradicen:

| Duda | Por qué importa |
|---|---|
| Qué ocurre al superar una cuota del plan gratuito (aviso, bloqueo de escritura, pausa) | Define el margen real antes del corte |
| Si el alta exige método de pago | La regla es no añadirlo nunca |
| Plazo para reanudar un proyecto pausado: la guía vigente habla de un año y un aviso anterior de 90 días (<https://supabase.com/docs/guides/platform/free-project-pausing>) | Pasado el plazo, los datos se pierden |
| Si se puede descargar una copia de la base desde el panel en el plan gratuito | Condiciona el procedimiento de copia |
| Límite de correos del servicio de correo integrado de Auth | Con registro abierto, cada alta envía un correo de confirmación |
| Tamaño de la base de un proyecto recién creado | Resta de los 500 MB |
| Si el límite de base de datos incluye índices y los esquemas del propio servicio | Ídem |

### 2.2 Supabase, plan de pago más barato (*Pro*)

Fuente: <https://supabase.com/pricing>.

| Concepto | Valor publicado |
|---|---|
| Precio | Desde 25 dólares al mes |
| Incluye | 8 GB de disco, 100 GB de archivos, 250 GB de salida, 100 000 MAU, copias diarias conservadas 7 días |
| Exceso | 0,125 dólares por GB de disco; 0,0213 por GB de archivos; 0,09 por GB de salida; 0,00325 por MAU |
| Tope de gasto | Activado por defecto |

Por verificar: el cargo de cómputo por proyecto y el crédito que lo compensa.

### 2.3 GitHub Pages y GitHub Actions

| Concepto | Valor publicado | Fuente |
|---|---|---|
| GitHub Pages en el plan gratuito | Disponible en repositorios públicos | <https://docs.github.com/en/get-started/learning-about-github/githubs-plans> |
| Tamaño del sitio publicado | Máximo 1 GB | <https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits> |
| Tamaño del repositorio de origen | Recomendado, no más de 1 GB | Ídem |
| Ancho de banda | Límite blando de 100 GB al mes | Ídem |
| Duración de un despliegue | Máximo 10 minutos | Ídem |
| Construcciones | Límite blando de 10 por hora; no se aplica a un flujo propio de Actions | Ídem |
| Usos no admitidos | Alojar un negocio o servicio comercial; transacciones sensibles, como el envío de contraseñas o de números de tarjeta | Ídem |
| Dominio propio | Admitido | <https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages> |
| Actions en repositorios públicos | Gratis con los ejecutores estándar | <https://docs.github.com/en/billing/concepts/product-billing/github-actions> |
| Actions en repositorios privados, plan gratuito | Cupo mensual incluido; sin método de pago, el uso se bloquea al agotarlo | Ídem |

El repositorio `Asensio94/terra-aperta` es público: Pages y Actions cuestan 0 €.

## 3. Presupuesto mensual

| Concepto | MEDIDO | ESTIMADO | SUPUESTO |
|---|---|---|---|
| GitHub Pages | — | 0 €: tarifa publicada × repositorio público | El repositorio sigue siendo público |
| GitHub Actions (generación diaria y comprobaciones) | Duración de una ejecución: no medida | 0 €: tarifa publicada para repositorios públicos, sea cual sea la duración | Ídem |
| Supabase, proyecto de producción | — | 0 €: plan gratuito | El plan gratuito no exige método de pago (por verificar) |
| Supabase, proyecto de ensayo | — | 0 €: segundo de los dos proyectos gratuitos | — |
| Dominio propio (opcional) | — | 1 a 1,5 € al mes = 12 a 18 € al año ÷ 12 | Precio anual de un dominio corriente: 12 a 18 €. Por verificar con el registrador que elija el propietario |
| Correo saliente propio (opcional) | — | 0 € | Basta el correo integrado del proveedor (por verificar) |
| Equipo, electricidad y conexión del propietario | — | — | No se imputan: ya existen |
| **Total sin dominio** | — | **0 €** | — |
| **Total con dominio** | — | **1 a 1,5 €** | — |
| **Margen hasta 10 €** | — | 8,5 a 10 € = 10 − total | — |

Cuadre: 0 + 0 + 0 + 0 + (0 o 1 a 1,5) + 0 = 0 o 1 a 1,5 €. No hay más partidas: el generador y el laboratorio no usan servicios de pago, y no hay telemetría ni fuentes remotas contratadas.

El dominio se evita con la opción de origen sin coste (otra cuenta u organización de GitHub; manual de despliegue, B.1, decisión 3).

## 4. Consumo: lo medido

Todas las medidas son locales, del 20-dic-2026. Las órdenes están en el apartado 8.

| Magnitud | MEDIDO | ESTIMADO | SUPUESTO |
|---|---|---|---|
| Sitio público `docs/`, a las 09:02 | 65 ficheros, 1 961 375 B (M1) | — | — |
| Sitio público `docs/`, a las 08:45 | 64 ficheros, 1 735 020 B (M1) | — | — |
| Conjunto que instala el trabajador de servicio, a las 09:02 | 13 ficheros, 337 744 B (M2) | — | — |
| Una revisión de edición (tres ficheros) | 26 907 B, 30 395 B y 44 856 B (M3) | — | — |
| Historial Git de la candidata | 11,42 MiB empaquetados en 103 confirmaciones (M4) | 116 259 B por confirmación = 11,42 × 1 048 576 ÷ 103 | — |
| Semilla `supabase/seed.sql` | 328 188 B (M5) | — | — |
| Un registro sincronizado, en JSON | Salida: mediana 222 B, máximo 1 006 B. Esfuerzo: mediana 243 B (M6) | — | — |
| Una operación guardada en SQLite, con su fila de operación, su fila de cambio y sus índices | 720,9 B = (1 495 040 − 53 248) ÷ 2 000 (M7) | — | — |
| Envío de dos operaciones | Petición 666 B, respuesta 143 B, sin cabeceras (M8) | — | — |
| Respuesta de cambios con dos registros | 713 B, sin cabeceras (M8) | — | — |
| Tamaño máximo de una evidencia | 307 200 B: constante de `lab/evidence.py` y de la migración de almacenamiento | — | — |
| Tamaño real de una evidencia | No medido: las de las pruebas pesan 70 B y no son representativas | — | 150 000 B tras reducir a 800 px y comprimir |
| Datos del laboratorio tras los ensayos | 232 202 B en 16 ficheros (M1 sobre `lab/data`) | — | — |

Lo que no se ha podido medir: nada en PostgreSQL (el motor no arranca en esta máquina), el tamaño de un envío de la pasarela, las cabeceras HTTP reales, la compresión que aplique GitHub Pages y la duración de los flujos de Actions.

## 5. Consumo: estimaciones y distancia a cada límite

### 5.1 Supuestos de uso

Todos son supuestos del autor, sin dato que los respalde. Cambiarlos cambia los umbrales en proporción.

| Supuesto | Valor |
|---|---|
| Operaciones por persona activa | 26 al mes = 2 salidas por semana × 3 operaciones (salida, esfuerzo y una edición) × 52 ÷ 12 |
| Evidencias por persona activa | 8,67 al mes = 2 por semana × 52 ÷ 12 |
| Sincronizaciones por persona activa | 300 al mes = 10 al día × 30 |
| Lecturas de cada evidencia | 3: su autora y dos revisoras |
| Sobrecoste de PostgreSQL frente a SQLite por operación | Factor 2 |
| Base de un proyecto recién creado | 60 MB (por verificar) |
| Cabeceras HTTP por respuesta | 1 000 B |
| Peso de una primera visita al sitio, sin compresión | 1 MB |

### 5.2 Estimaciones

| Límite | MEDIDO | ESTIMADO | SUPUESTO |
|---|---|---|---|
| **Archivos: 1 GB** | Máximo por evidencia, 307 200 B | Caben 3 255 evidencias = 1 000 000 000 ÷ 307 200. Con 8,67 por persona y mes: **375 personas-mes** = 3 255 ÷ 8,67. Ejemplos: 31 personas durante un año; 100 personas durante 3,75 meses | Todas pesan el máximo. Con 150 000 B caben 6 666 y el umbral se dobla: 769 personas-mes |
| **Base de datos: 500 MB** | 720,9 B por operación en SQLite | 1 442 B por operación = 720,9 × 2. Disponibles 440 MB = 500 − 60. Caben 305 000 operaciones = 440 000 000 ÷ 1 442. Con 26 por persona y mes: **11 700 personas-mes**. Ejemplos: 100 personas, 9,8 años; 1 000 personas, 11,7 meses | Factor 2; base de 60 MB; no se recorta `sync_ops` |
| Base de datos: semilla | 328 188 B de SQL | Menos de 1 MB = 328 188 × 3 | Factor 3 por geometrías e índices |
| **Salida: 5 GB al mes** | 856 B de cuerpo por sincronización = 143 + 713 | Por persona y mes: 0,86 MB de sincronización = 300 × (856 + 2 × 1 000) B; 7,99 MB de evidencias = 8,67 × 3 × 307 200 B; total 8,85 MB. Umbral: **565 personas activas a la vez** = 5 000 ÷ 8,85. Con 100 personas: 0,89 GB, el 18 % | Supuestos de 5.1; evidencias al máximo |
| Usuarios activos: 50 000 | — | No es el límite que manda: los anteriores se alcanzan con menos de 600 personas | — |
| Proyectos: 2 | — | Producción y ensayo los agotan | — |
| **GitHub Pages, sitio: 1 GB** | 1 961 375 B hoy; 44 856 B la mayor revisión | 16,4 MB al año = 44 856 × 365. Años hasta el límite: 61 = (1 000 − 1,96) ÷ 16,4 | Una revisión al día. Con tres al día: 49 MB al año y 20 años |
| **GitHub Pages, repositorio: 1 GB recomendado** | 11,42 MiB; 116 259 B por confirmación | 42,4 MB al año = 116 259 × 365. Años hasta el límite: 23 = (1 000 − 12) ÷ 42,4 | Una confirmación al día con el peso medio actual, que incluye la carga inicial: cota alta |
| **GitHub Pages, ancho de banda: 100 GB al mes** | 337 744 B el conjunto instalado | 100 000 primeras visitas al mes = 100 000 MB ÷ 1 MB | 1 MB por primera visita; las siguientes usan la copia del navegador |
| GitHub Actions | — | 0 € sin límite de minutos | Repositorio público |

### 5.3 Qué límite se alcanza primero

1. **Archivos de evidencia (1 GB).** Es el límite que manda: unas 375 personas-mes en el peor caso.
2. **Correo de confirmación de altas.** Por verificar: si el correo integrado admite pocas altas por hora, limita el registro abierto antes que cualquier cuota de datos.
3. **Pausa por inactividad.** No es una cuota, pero corta el servicio: una semana sin actividad.
4. **Salida mensual (5 GB).** Unas 565 personas activas a la vez.
5. **Base de datos (500 MB).** Unas 11 700 personas-mes.
6. **GitHub Pages.** Décadas.

## 6. Umbral a partir del cual haría falta pagar

Habría que pagar si, después de aplicar todo el apartado 7, ocurre cualquiera de estas cosas:

| Umbral | Valor | Procedencia |
|---|---|---|
| Evidencias guardadas a la vez | Más de 3 255 al tamaño máximo | ESTIMADO (5.2) |
| Personas activas a la vez | Más de unas 565 | ESTIMADO (5.2) |
| Operaciones acumuladas sin recortar | Más de unas 305 000 | ESTIMADO (5.2) |
| Se exige que el servicio no se pause nunca | — | Límite publicado |
| Se exigen copias automáticas | — | Límite publicado |
| Hace falta un tercer proyecto | — | Límite publicado |

**Pagar rompe el presupuesto.** El plan de pago más barato cuesta 25 dólares al mes. Para que 25 dólares fueran 10 € o menos, un euro tendría que valer 2,5 dólares o más (25 ÷ 10). SUPUESTO: no los vale. Por tanto no existe una opción de pago dentro del límite: llegar a un umbral obliga a elegir entre limitar la participación o que el propietario suba el límite.

**Regla.** No se añade método de pago, no se cambia de plan y no se activa facturación sin una decisión expresa y por escrito del propietario. Ningún paso de los manuales lo hace.

## 7. Qué hacer antes de llegar

Por orden. Lo que no existe en el código va marcado como pendiente.

| Nº | Acción | Efecto | Estado |
|---|---|---|---|
| 1 | Mirar el uso cada mes en el panel del proveedor y anotar archivos, base y salida | Avisa con tiempo | Tarea del manual de operación |
| 2 | Fijar un aviso propio al 70 % de cada cuota | Deja margen para actuar | SUPUESTO de política; lo decide el propietario |
| 3 | Bajar el tamaño máximo de evidencia (`MAX` en `lab/evidence.py` y `file_size_limit` en la migración de almacenamiento) | A 150 KiB, el umbral de archivos se dobla | Cambio de código; no hecho |
| 4 | Borrar las evidencias de campañas cerradas una vez exportadas y archivadas por coordinación | Libera el almacén | **Pendiente**: no hay función; exige decidir la conservación |
| 5 | Suspender las subidas nuevas al llegar al aviso | Detiene el crecimiento | **Pendiente**: no hay interruptor. En el motor Supabase tampoco hay gestión de campañas |
| 6 | Compactar el registro de cambios (`sync_compact()`) | Libera base de datos | Existe; verificado por lectura |
| 7 | Recortar `sync_ops` | Libera base de datos | **Pendiente**: ninguna función la recorta |
| 8 | Cerrar el registro abierto y admitir solo por invitación | Limita personas activas y correos | Ajuste del panel; no ensayado |
| 9 | Archivar exportaciones y copias en un disco del propietario | 0 € | Manual de operación |
| 10 | Si aun así no basta: decisión del propietario entre limitar la participación o subir el límite de gasto | — | Solo el propietario |

No se propone repartir la carga entre varios proyectos o cuentas gratuitas para esquivar las cuotas.

## 8. Órdenes usadas en las medidas

Desde la raíz de la candidata, sin modificar nada.

**M1 · Tamaño de una carpeta**

```powershell
python -c "import os;print(sum(os.path.getsize(os.path.join(d,f)) for d,_,fs in os.walk('docs') for f in fs), sum(len(fs) for _,_,fs in os.walk('docs')))"
```

**M2 · Conjunto instalado por el trabajador de servicio.** Suma de `os.path.getsize()` de cada entrada de la lista `files` de `docs/sw.js`, leída con una expresión regular.

**M3 · Revisiones de edición.** `os.path.getsize()` de cada fichero bajo `docs/ediciones/<fecha>/<revisión>/`.

**M4 · Historial**

```powershell
git count-objects -vH
git rev-list --count HEAD
```

**M5 · Semilla**

```powershell
python -c "import os;print(os.path.getsize('supabase/seed.sql'))"
```

**M6 · Tamaño de los registros.** Longitud en UTF-8 de `json.dumps(caso["data"], ensure_ascii=False)` para cada caso válido de `terra/platform/contrato-casos.json`, por tipo.

**M7 · Bytes por operación en SQLite.** En una carpeta temporal: `lab.store.reset()`, tamaño de `sync.sqlite` tras `pragma wal_checkpoint(truncate)`; después 2 000 operaciones (1 000 salidas y 1 000 esfuerzos, con los casos «plan válido» y «esfuerzo válido») enviadas con `lab.sync.push()` en lotes de 200; nuevo tamaño. Resultado: 53 248 B vacía y 1 495 040 B llena.

**M8 · Cuerpos HTTP.** Contra un servidor de ensayo en el puerto 8776 de una copia desechable: longitud del cuerpo enviado a `/sync/v1/push` con dos operaciones y de las respuestas de `/sync/v1/push` y `/sync/v1/changes`.

Los guiones de M2, M3, M6, M7 y M8 se ejecutaron desde una carpeta temporal de la sesión y no forman parte del repositorio.

## 9. Si esto fallara, ¿por qué habría sido?

| Causa posible | Señal temprana | Prevención |
|---|---|---|
| Alguien añade una tarjeta «para verificar la cuenta» y un exceso se cobra | Aparece un método de pago en el panel | No añadirla nunca; si el alta la exige, parar y decidir |
| El proveedor cambia el plan gratuito: menos cuota, pausa más corta o fin del plan | Aviso por correo; cambio en la página de precios | Repetir la consulta del apartado 2 cada trimestre y anotar la fecha. El sitio estático no depende del proveedor |
| El almacén de archivos se llena en una campaña | Uso por encima del 70 % | Acciones 3 a 5 antes de abrir la campaña |
| El proyecto se pausa justo antes de un fin de semana de campo | Más de cinco días sin actividad | Abrir sesión y sincronizar la víspera; la cola de cada dispositivo aguanta la caída |
| El proyecto pausado supera el plazo de reanudación y se pierden los datos | Meses sin uso | Copia y diario de retiradas fuera del proyecto antes de dejarlo parado |
| El correo integrado no da abasto y las altas fallan | Altas sin correo de confirmación | Invitación en lugar de registro abierto; un SMTP de pago es decisión del propietario |
| Los supuestos de uso eran bajos | El uso mensual crece más deprisa que la tabla 5.2 | Sustituir los supuestos por el consumo real del primer mes |
| El factor 2 de PostgreSQL era optimista | Base mayor de lo previsto tras la primera carga | Medirlo en el motor local cuando arranque (manual de instalación, A.7) |
| GitHub considera que una aplicación que envía contraseñas no cabe en Pages | — | Leer la política antes de publicar la parte con cuentas; hoy el cliente entra con correo y contraseña (`SupabaseTransport.login()`). Decisión del propietario |
| El precio del dominio sube en la renovación | Factura anual | Elegir el origen sin coste |
