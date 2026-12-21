# Datos de prueba de Viriditas

Todo lo que hay aquí es para las pruebas `tests/test_viriditas*.py`. **Nada es un dato de campo.**

## `plantillas/` · copia literal del paquete de diseño

Las ocho plantillas CSV vacías, copiadas sin cambios el 20-12-2026 desde
`terra-aperta-diseno/viriditas-2027/plantillas/` (carpeta hermana de la candidata, de solo lectura).
Las pruebas comparan estas cabeceras con el contrato del motor (`terra/viriditas/schema.py`) y, si la carpeta de
diseño está presente, comprueban que la copia sigue siendo idéntica byte a byte.

| Archivo | SHA-256 |
|---|---|
| fotos.csv | ad07c74af998245ef09ebc4981d3be17c3f0109dc37586609c7d8aed5be146ae |
| intervalos.csv | fb3dc46b4ff7714ff8398c5517e7859d93b3b5b34a4aaf94d537b29d2da9bc74 |
| predicciones.csv | 7585351fcbd5dcd053ba1cd32377d60f56aa5b1660f8933ee9db3ae8b3c9b2a2 |
| satelite_rodal.csv | 551a4ec7a5032143e2a75e15ea84d7dad5320a32ce4288b129cd3cf5f2158e42 |
| segunda_lectura.csv | f9c41d318b96a66c07dc8a9e39dcf24e872e21a4c9c81ccafaaff2ed41d5a1d9 |
| series.csv | f12b799f88885d231f9ffd2b492cd24dbb86e380efa1269dc9a9102104923a75 |
| turnos.csv | 47fad358b4dabe74092ee05048419c0f3d4b3d8d8236c630776d5a0143dfa70f |
| visitas.csv | cda8ae7b9e98dab1613fc3b2d0e4e4d470c5b99bebaa7ffbb467884ea5facac7 |

Las series sintéticas del paquete, su resultado esperado escrito a mano y los diez casos inválidos **no** se han
vuelto a copiar: ya estaban dentro de la candidata, en `terra/viriditas/casos/` (copia literal de
`terra-aperta-diseno/viriditas-2027/ejemplos-sinteticos/`, sin su `LEEME.md`), y las pruebas los leen de ahí.

## `SINTETICO_*` · datos inventados por el equipo Viriditas para las pruebas

No proceden del paquete de diseño ni de ninguna medida. Los valores (temperatura base, umbral, reflectancias) son
solo de ejemplo: no son parámetros del protocolo, que los deja sin fijar.

- `SINTETICO_meteo_diaria.csv`: cinco días ficticios (tres observados y dos de una previsión archivada) para la suma
  de grados-día. Formato propio del motor (`fecha,tmedia,tipo,disponible`); no es uno de los ocho intercambios.
- `SINTETICO_escena_rodal.json`: rejilla ficticia de 4 × 4 píxeles de 10 m (rojo e infrarrojo cercano, en números
  digitales) con clasificación de escena de 2 × 2 píxeles de 20 m y un polígono de rodal que deja fuera la última
  columna. Resultado calculado a mano en `tests/test_viriditas_analisis.py`: 12 píxeles de rodal, 5 útiles,
  mediana del índice 0,6 y fracción despejada 5/12.
