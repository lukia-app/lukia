# ADR 0004-cuota-ia-en-postgres · Cuota de IA en Postgres, por usuario, día y ruta

- **Estado:** Propuesto
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/05](../servidor/05-ia-cuota-y-respaldo.md), [ia/05](../ia/05-medicion-y-set-de-oro.md)

## Contexto
El hosting escala a cero y puede tener varias instancias. El límite es diario y hay que medir los tokens por ruta. Ver el choque C2 en [conciliación](../conciliacion.md).

## Decisión
Tabla `uso_ia(usuario_id, dia, ruta, llamadas, evitadas, tokens_entrada, tokens_cache, tokens_salida)`, con el día en `America/Lima`. Hay un límite por ruta: `interpretar` 20, `categorizar` 10 lotes y `leer-saldo` 5. Se reserva antes de llamar con un `INSERT … ON CONFLICT DO UPDATE … WHERE llamadas + costo <= limite RETURNING` (sin fila devuelta: 429), y se devuelve si falla el proveedor.

## Alternativas descartadas
- `tower_governor`: guarda el estado en la memoria de cada instancia.
- Un límite total con una fila por ruta: no se puede aplicar en una sola sentencia.

## Consecuencias
Cada llamada a la IA hace una consulta a la base (que despierta a Neon, aunque eso ya pasa por el sync). Los límites se ajustan con los datos de la prueba cerrada.
