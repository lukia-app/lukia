# ADR 0002-repos-sin-trait · Repositorios sin trait, probados contra Postgres real

- **Estado:** Propuesto
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/02](../servidor/02-estado-y-errores.md), [servidor/07](../servidor/07-pruebas.md)

## Contexto
Hay que probar el SQL de verdad: ON CONFLICT, CASCADE y zonas horarias. Un falso en memoria nunca se comporta igual que Postgres.

## Decisión
Los repositorios son funciones `async` que reciben `impl PgExecutor`. Se prueban con `#[sqlx::test]`, que crea una base nueva por prueba. Las consultas usan `query!` y se revisan al compilar, con `.sqlx/` guardado en git.

## Alternativas descartadas
- Un trait por repositorio con falsos en memoria: duplica las firmas y da una falsa seguridad.

## Consecuencias
El CI necesita un servicio Postgres 18. Hay que correr `cargo sqlx prepare` antes de cada push.
