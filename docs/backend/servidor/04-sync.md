# Servidor · 04 · Diseño de /sync

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 6. Diseño de `/sync`

**Contrato:**

```json
// pedido
{ "cursor": 0, "cambios": [ { "id": "uuid", "tipo": "gasto", "centimos": 800, "categoria": "comida",
  "metodo": "efectivo", "origen": "frase", "comercio": null, "nota": "menu", "fecha": "…Z",
  "huella": "…", "actualizado_en": "…Z", "borrado": false } ] }
// respuesta
{ "cambios": [ … ], "cursor": 1234, "hay_mas": false, "rechazados": [ { "id": "uuid", "motivo": "categoria" } ] }
```

**Reglas (INFERIDO, salvo donde se indica):**

1. **El cursor es una versión por usuario, no una hora.**
   - Con horas se pierden filas: dos transacciones pueden hacer commit en orden distinto a su `now()`, y además está el desfase de los celulares.
   - Se agrega `usuarios.version_sync bigint` y `movimientos.version bigint`, con el índice `(usuario_id, version)`.
2. **Una transacción por pedido.** Primero `SELECT version_sync FROM usuarios WHERE id=$1 FOR UPDATE`, que pone en fila los syncs del mismo usuario (por ejemplo, dos celulares), para que las versiones salgan en orden. Después se aplican los cambios con `version = base + ordinality`, se actualiza `version_sync` y se leen las filas con `version > cursor`.
3. **LWW en una sola sentencia y una sola ida a la base** (importante si el servidor y Neon están en regiones distintas: 500 viajes × 50 ms serían 25 s):

   ```sql
   INSERT INTO movimientos (id, usuario_id, tipo, centimos, …, actualizado_en, borrado, version)
   SELECT c.id, $1, c.tipo, c.centimos, …, LEAST(c.actualizado_en, now() + interval '5 minutes'), c.borrado, $2 + c.n
   FROM UNNEST($3::uuid[], $4::text[], $5::int[], …, $9::timestamptz[], $10::bool[]) WITH ORDINALITY AS c(id, tipo, centimos, …, n)
   ON CONFLICT (id) DO UPDATE SET tipo = EXCLUDED.tipo, …, version = EXCLUDED.version
   WHERE movimientos.usuario_id = EXCLUDED.usuario_id          -- nadie pisa filas ajenas adivinando un uuid
     AND movimientos.actualizado_en < EXCLUDED.actualizado_en  -- LWW; si son iguales gana el servidor
   ```
4. **Idempotencia:** si el mismo lote llega dos veces (por un reintento tras perder señal), el `<` estricto lo convierte en un no-op. No hace falta guardar una `Idempotency-Key`.
5. **Desfase de reloj:**
   - Se recorta lo que venga del futuro a `now() + 5 min`. Sin eso, un celular con la hora adelantada ganaría siempre.
   - También se rechaza `fecha` fuera de un rango sensato (por ejemplo, desde 2020 hasta mañana).
   - Opcional más adelante: el celular manda `ahora_cliente` y el servidor corrige `actualizado_en` con la diferencia.
6. **Límites:**
   - Hasta **500 cambios** por pedido (si hay más → 422) y `DefaultBodyLimit::max(512 KiB)` en esa ruta.
   - Se devuelven hasta 500 cambios, con `hay_mas` para que el celular repita.
   - Cálculo: 500 × ~300 B ≈ 150 KB (INFERIDO).
7. **Validación por elemento:**
   - Un registro inválido va a `rechazados` y no bloquea el resto. Si no, la bandeja de salida del celular quedaría trabada para siempre.
   - Se valida: `centimos` entre 1 y 10 000 000, que los enums y la categoría coincidan con el tipo, `nota` y `comercio` de hasta 120 caracteres, y que el uuid sea válido.
8. **Borrados:** son "lápidas" (`borrado = true`) que se sincronizan como cualquier cambio. Se pueden purgar a los 90 días en una tarea futura; no hace falta en la v2.
9. **Privacidad:** `/sync` jamás recibe nombres de personas. El DTO **no tiene** ese campo, y con `#[serde(deny_unknown_fields)]` un campo de más se rechaza en lugar de guardarse sin que nadie lo note.

