# ADR 0011 · Los saldos viajan en `/sync` junto con los movimientos

- **Estado:** Aceptado por el usuario el 29-nov-2026
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/04](../servidor/04-sync.md), [ADR 0003](0003-sync-cursor-por-version.md), [seguridad/02](../seguridad/02-datos-de-usuarios.md)

## Contexto
"¿Me alcanza?" necesita el último saldo. Con el OCR en el celular ([ADR 0006](0006-ia-solo-cuando-las-reglas-dudan.md)), el saldo ya no pasa por `/ia/leer-saldo`. La tabla `saldos` del mapa no tenía ni id ni versión, así que no se podía sincronizar.

## Decisión
- **La tabla:** `saldos(id uuid PK, usuario_id → usuarios ON DELETE CASCADE, centimos int, fecha timestamptz, origen 'captura'|'manual', actualizado_en, borrado bool, version bigint)`, con el índice `(usuario_id, version)`. Va en la migración 0003.
- **El contrato de `/sync`:**
  - Pedido: `{ "cursor", "movimientos": [...], "saldos": [...] }`.
  - Respuesta: `{ "cursor", "movimientos", "saldos", "hay_mas", "rechazados": [{ "tabla", "id", "motivo" }] }`.
- **Las reglas:** el mismo contador `usuarios.version_sync` y el mismo cursor para las dos tablas. Las mismas reglas de LWW, de deduplicación por id, de `id_ajeno` y de eco ([revisión C15](../revision-del-constructor.md)). Todo va en la misma transacción.
- **Los topes:** 500 elementos en total, contando las dos listas, y 512 KiB de cuerpo.
- **La validación:**
  - `centimos` entre 0 y 10 000 000. Un saldo de 0 es válido.
  - `fecha` entre 2020 y mañana.
  - `origen` dentro del enum, y `deny_unknown_fields`.
- **Solo viaja el número.** La imagen, el nombre del banco y el texto de la captura no salen del celular.
- **`/resumen`** usa el saldo no borrado con la `fecha` más reciente.

## Alternativas descartadas
- **Una ruta `POST /saldos` aparte:** es más código y despierta la base una vez más.
- **Saldos solo en el celular:** se pierden al cambiar de celular y `/resumen` ya no los puede calcular.

## Consecuencias
Un solo camino que programar, probar y proteger. Cambia el DTO de la sesión 4 y la migración 0003 de [servidor/01](../servidor/01-estructura.md).
