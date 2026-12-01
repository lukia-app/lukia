# ADR 0010 · Columna `por_revisar` en movimientos

- **Estado:** Aceptado por el usuario el 29-nov-2026
- **Fecha:** 29-nov-2026
- **Detalle:** [ia/03](../ia/03-evitar-llamadas.md), [ia/04](../ia/04-prompts-y-esquemas.md)

## Contexto
Algunos gastos no se pueden categorizar: el lector local duda, la IA falla o se acabó la cuota, o la confianza `c` es menor de 0.8. El esquema del mapa no tenía cómo guardar ese estado, y `/sync` exige una categoría válida.

## Decisión
- `movimientos.por_revisar boolean NOT NULL DEFAULT false` viaja en `/sync` como un campo más del DTO.
- Mientras está en `true`, la categoría guardada es `otros` (con `tipo` gasto o ingreso), así se cumple la validación.
- `/resumen` los cuenta dentro de "Otros".
- La app los muestra en "Por revisar" hasta que el usuario elige la categoría. Ese cambio sube como cualquier edición (gana el más reciente).

## Alternativas descartadas
- **No sincronizarlos hasta resolverlos:** se pierden si el usuario borra la app antes de revisarlos.

## Consecuencias
Va en la migración 0002, en el DTO con `deny_unknown_fields` y en el set de oro (los casos de duda deben terminar en `por_revisar=true`).
