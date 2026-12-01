# ADR 0003-sync-cursor-por-version · Cursor de /sync por versión y gana el cambio más reciente (LWW)

- **Estado:** Propuesto
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/04](../servidor/04-sync.md)

## Contexto
La app funciona sin internet y sincroniza después. Las horas de los celulares no son confiables, y dos transacciones pueden confirmarse en un orden distinto al de su `now()`.

## Decisión
El contador vive en `usuarios.version_sync` y se incrementa bajo `FOR UPDATE`; cada fila de `movimientos` guarda en `version` el valor con que se escribió, y ese es el cursor. Gana el `actualizado_en` más reciente, en un solo `INSERT … UNNEST … ON CONFLICT … WHERE` que además revisa que la fila sea del mismo usuario. Las horas del futuro se recortan a `now()+5 min`. El máximo es 500 cambios por pedido, y los registros inválidos se devuelven en `rechazados`.

## Alternativas descartadas
- Cursor por hora: se pierden filas.
- Clave de idempotencia guardada: con el `<` estricto no hace falta.

## Consecuencias
Reenviar el mismo lote no cambia nada. Con un celular atrasado, sus ediciones pierden; es aceptable con un celular por usuario.
