# Flumina · Los ríos que podríamos recuperar

[Terra Aperta](../ESTRATEGIA.md) · Memorando de exploración 3 · 18 de diciembre de 2026

**¿Qué longitud de red fluvial quedaría conectada con el mar si cambiase la permeabilidad de uno o varios obstáculos del Pas?**

Ante una propuesta de restauración, un vecino debería poder seguir el agua en un mapa, activar una actuación y ver dónde se detiene el efecto. A menudo la respuesta está en otro azud, aguas abajo o en un afluente.

## El caso que debe explicar el simulador

Ejemplo hipotético con dos obstáculos infranqueables. Las flechas indican el sentido del agua.

```text
Cabecera ── B ── Confluencia ── A ── Mar
                     ↑
                  Afluente
```

| Escenario | Red conectada desde el mar |
|---|---|
| Situación inicial | Hasta A. |
| Se retira B | Sigue llegando hasta A. Mejora la continuidad interior, que este indicador no recoge. |
| Se retira A | Alcanza B y entra en el afluente hasta su primera barrera o cabecera. |
| Se retiran ambos | Añade el tramo por encima de B hasta la siguiente barrera o cabecera. |

El beneficio conjunto puede superar la suma de las ganancias calculadas por separado. Publicaríamos el recorrido de cada escenario para que cualquiera compruebe qué tramos explican la diferencia.

**Señal candidata para la portada** · Kilómetros de cauce conectados con el mar bajo un escenario explícito y fecha del inventario. La mejora simulada se mostraría aparte. Una propuesta de obra nunca modifica la situación observada.

## Material de partida

- El [inventario estatal de presiones hidromorfológicas](https://www.miteco.gob.es/es/agua/temas/delimitacion-y-restauracion-del-dominio-publico-hidraulico/estrategia-nacional-restauracion-rios/seguimiento-e-implantacion/inventario-de-presiones-hidromorfologicas.html) permite descargar obstáculos transversales. Comprobar vigencia, duplicados, pasos para peces y cobertura de afluentes.
- La [Confederación Hidrográfica del Cantábrico](https://www.chcantabrico.es/documents/d/guest/rio_pas_feb26_wsp#page=43) recoge una propuesta sobre el azud de Aés. Verificar en expediente y en campo el estado actual antes de modelarlo.
- [EU-Hydro](https://land.copernicus.eu/en/products/eu-hydro) ofrece una red paneuropea. Contrastar su detalle con cartografía de cuenca. El [atlas europeo de barreras](https://amber.international/european-barrier-atlas/) y [Dam Removal Europe](https://damremoval.eu/dam-removal-map-europe/) ayudan a localizar discrepancias. Pueden compartir fuentes con el inventario estatal.
- La [herramienta estadounidense de priorización de barreras](https://tool.aquaticbarriers.org/priority/) sirve como referencia de diseño. El [inventario francés](https://www.data.gouv.fr/datasets/obstacles-a-lecoulement-issus-du-roe-en-france-metropole) permitiría estudiar después otra cuenca atlántica.

## Fase 0 propuesta

1. Delimitar el Pas desde la desembocadura hasta un tramo que incluya una confluencia y obstáculos en serie. Documentar el límite mareal y hasta dónde llega el inventario. Etiquetar el piloto como parcial.
2. Orientar la red hacia el mar, partir los cauces en confluencias y obstáculos y medir cada tramo una sola vez en una proyección métrica local. Revisar a mano derivaciones, canales paralelos y barreras próximas a una confluencia. Conservar como dudosa cualquier asignación ambigua.
3. Recorrer la red desde el mar en sentido contrario al flujo hasta alcanzar una barrera cerrada en cada rama. Sumar las longitudes únicas alcanzadas. Restar el valor inicial al de cada escenario sobre la misma red.
4. Tratar las barreras de permeabilidad desconocida como abiertas y después como cerradas. Mostrar ambos resultados y las estructuras que explican la diferencia. Son escenarios extremos sobre el inventario disponible.
5. Comparar el trazado con un croquis independiente y una visita de campo. Comprobar que abrir una barrera nunca reduce el total accesible, que este nunca supera la longitud inventariada y que una retirada aguas arriba de una barrera cerrada no altera el acceso desde el mar en un cauce sin rutas alternativas.

**Seguir** si el cálculo se reconstruye tramo a tramo y las conclusiones resisten las incertidumbres cartográficas. **Priorizar la revisión del inventario** si una conexión dudosa invierte el orden de las actuaciones.

**Entrega para decidir** · Mapa antes y después, tabla de tramos, discrepancias pendientes y sensibilidad de cada escenario. Para recomendar una obra habría que estudiar además especies, caudales, sedimentos, hábitat, patrimonio, usos y seguridad. La longitud conectada por sí sola no determina la decisión.
