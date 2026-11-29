# Servidor · 10 · Metodología del equipo

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 12. Metodología para el equipo

- **TDD por endpoint** (ciclo rojo → verde → ordenar):
  1. Escribir en `tests/<modulo>.rs` la prueba `oneshot` del caso feliz. Falla con 404.
  2. Agregar la ruta y el handler mínimos. Pasa.
  3. Escribir la prueba del primer caso malo (401, 422, 429). Falla.
  4. Implementarlo. Pasa.
  5. Bajar la lógica a una función pura con su prueba unitaria si crece.
  6. `cargo clippy --all-targets -- -D warnings` y `cargo sqlx prepare -- --all-targets` antes del push.
- **PRs chicos:**
  - Un endpoint o una migración por PR, idealmente menos de ~300 líneas de diff sin contar `.sqlx/`.
  - Orden sugerido para la sesión 3: (a) config + error + telemetría, (b) migración 0001 + `auth/repo` con `#[sqlx::test]`, (c) `/auth/google` con GoogleFalso, (d) extractor + `DELETE /cuenta`, (e) Postgres en el CI.
  - Cada PR deja el CI en verde, que ya es la regla del README.
- **ADRs** (*Architecture Decision Records*: notas cortas que dicen qué se decidió y por qué):
  - Van en `docs/backend/adr/NNNN-titulo.md`, con 4 secciones: **Contexto · Decisión · Alternativas descartadas · Consecuencias**. Máximo una página. Se escriben en el mismo PR que aplica la decisión.
  - ADRs iniciales: ver [adr/README.md](../adr/README.md) (8 ya escritos). Los 5 primeros que propuso esta investigación:
    1. Módulos por funcionalidad y capas finas (este documento).
    2. Repositorios sin trait, probados con `#[sqlx::test]`.
    3. Cursor de `/sync` por versión por usuario, y LWW con recorte de horas futuras.
    4. Cuota de IA en Postgres, no en memoria.
    5. Proveedor de IA detrás de `ProveedorIa`, con respaldo y cortacircuito.
- **Definición de "terminado"** para cada PR del servidor: pruebas nuevas en rojo antes y en verde después, sin `unwrap` fuera de las pruebas, ningún log con texto del usuario, `.sqlx` al día y ningún archivo de más de ~120 líneas.

