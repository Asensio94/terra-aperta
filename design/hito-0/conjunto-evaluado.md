# Propuesta · conjunto evaluado

[Dictamen](README.md) · [Señales y territorio](senales.md)

**Problema.** `signals.json` solo lleva los casos que cruzan un umbral. Con eso, una estación sin incidencias no se distingue de una estación que no se ha leído. Esta propuesta añade un fichero aparte para que un cero signifique siempre una medición.

**No cambia el contrato.** `signals.json` sigue igual: la misma versión y los mismos consumidores, estado-iba incluido. El fichero nuevo es opcional y lo lee quien lo necesite. Si funciona en dos proyectos, se puede proponer más adelante como anexo de `estado-iba/CONTRATO.md`.

## Fichero `docs/evaluated.json`

Va junto a `signals.json`: `https://asensio94.github.io/<proyecto>/evaluated.json`.

```json
{
  "source": "caudal-ecologico",
  "version": 1,
  "generated": "2026-12-18T13:56Z",
  "kind": "river_flow",
  "period": {"start": "2026-11-18", "end": "2026-12-17"},
  "rule": "Días con media diaria < 0,95 × caudal mínimo del plan",
  "units": [
    {"id": "cantabrico-1216", "country": "ES",
     "territory": {"scheme": "es-ph-2022-2027", "code": "ES018MSPFES092MAR000230"},
     "point": [-3.96993, 43.33343],
     "status": "evaluated", "value": 7, "of": 30, "unit": "días",
     "signal": "cantabrico-1216"}
  ]
}
```

| Campo | Regla |
|---|---|
| `period` | El intervalo que se ha evaluado, no el día en que se publica. |
| `rule` | La regla en una frase, con el margen si lo hay. |
| `units[].id` | El mismo identificador que la señal, cuando hay señal. |
| `units[].territory` | Código oficial como texto, con su esquema y versión. Conserva los ceros iniciales. |
| `units[].status` | `evaluated`: medido. `no_data`: sin observación válida en el periodo (lecturas insuficientes, menos de 15 años de referencia…). `excluded`: el proyecto la descarta, con `reason`. |
| `units[].value`, `of` | Numerador y denominador. Un `value` 0 con `status: evaluated` es un cero medido. |
| `units[].signal` | El `id` de la señal emitida, o `null` si no cruzó el umbral. |

**Cómo se lee.** Una unidad `evaluated` sin señal es un cero medido. Una unidad `no_data` es «sin observación». Una unidad que no está en el fichero queda fuera de cobertura. Si el fichero falta, o tiene un `generated` más antiguo que el límite del proyecto, es un fallo de fuente. Ninguno de estos estados se muestra como cero.

## Qué publicaría cada proyecto

| Proyecto | Unidades | Territorio | Ejemplo de hoy | Tamaño aproximado |
|---|---|---|---|---|
| Caudal Ecológico | Las estaciones comparadas (33 en el Cantábrico, 104 en total), incluidas las que no tienen ningún día bajo el mínimo y las que no tienen media válida | Código de masa de agua del plan (`es-ph-2022-2027`) | Carandía: 7 de 30 | Unos 20 kB (estimado) |
| Acuíferos de Francia | Todos los piezómetros con serie. Los que no tienen 15 años de referencia van como `no_data`. | Código de masa de agua subterránea (por ejemplo `HG103`) con el referencial y su versión | Champigny: 15 evaluados, 4 bajos o muy bajos, 7 `no_data` | Unos 300 kB por los 2.962 piezómetros; se puede añadir un resumen por masa (estimado) |

Dos cambios pequeños en los mismos repositorios, que no tocan el contrato:

- **Acuíferos:** añadir `details.water_body_code` a cada señal. `details` admite campos propios.
- **Caudal Ecológico:** declarar en el README la licencia de los datos derivados. Los otros hermanos usan CC BY 4.0.

## Pruebas que deben acompañar cada PR

1. Cada señal del día tiene su unidad `evaluated` con el mismo `id` y el mismo valor.
2. Una unidad con 0 días o en clase normal aparece con `signal: null`, y no falta en el fichero.
3. Una estación sin lecturas suficientes sale como `no_data`, nunca como 0.
4. Los totales por territorio cuadran: Champigny, 22 = 15 evaluados + 7 `no_data`.
5. `signals.json` publicado no cambia ni un byte por esta PR (lo comprueba `estado.cli validate`).
