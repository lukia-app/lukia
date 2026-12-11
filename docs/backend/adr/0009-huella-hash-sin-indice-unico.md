# ADR 0009 · Huella como hash, sin índice único en el servidor

- **Estado:** Aceptado por el usuario el 29-nov-2026, **revisable** (ver "Cuándo cambiarlo")
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/04](../servidor/04-sync.md), [revisión del constructor](../revision-del-constructor.md)

## Contexto
El mapa arma la huella con la app, el monto, el minuto y el texto normalizado del aviso. Si ese texto viajara tal cual, llevaría nombres de personas al servidor, y eso va contra la anti-meta del mapa. Además, un índice único `(usuario_id, huella)` sería una segunda regla única junto a la del `id`. Un choque con esa regla hace fallar todo el `INSERT … ON CONFLICT (id)` del lote.

## Decisión
- El celular calcula `huella = SHA-256(app | monto | minuto | texto normalizado)` y la manda en hexadecimal (64 caracteres).
- El servidor solo valida ese formato. Si no lo cumple, la fila va a `rechazados` con el motivo `huella_invalida`.
- No hay índice único sobre la huella. Los duplicados se evitan en el celular.
- Al reinstalar la app, el celular primero baja todo con `/sync`. Solo después relee la barra de notificaciones y descarta las huellas que ya conoce.

## Alternativas descartadas
- **Índice único en el servidor, que rechaza los duplicados como `duplicado`:** queda como plan B, abajo.

## Consecuencias
Un lote nunca falla por culpa de la huella. Si el celular tiene un error, puede subir duplicados; el servidor no los frena.

## Cuándo cambiarlo
Si en la prueba cerrada aparecen duplicados en el servidor (el diario de 7 días mide la tasa de duplicados), se pasa al plan B:

1. `CREATE UNIQUE INDEX … ON movimientos (usuario_id, huella) WHERE huella IS NOT NULL`.
2. Antes del UPSERT, Rust consulta las huellas que ya existen con otro `id` y manda esas filas a `rechazados` con el motivo `duplicado`.
3. Así el índice nunca salta dentro del `INSERT` y el lote no se cae.

El cambio va en un ADR nuevo que reemplaza a este.
