# Servidor · 07 · Pruebas y CI

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 9. Pruebas

| Nivel | Dónde | Herramienta | Ejemplo |
|---|---|---|---|
| Unitaria | `#[cfg(test)] mod tests` en el mismo archivo | `#[test]` | `resumen/calculo.rs`: ritmo con 0, 3 y 14 días; `ia/validar.rs`: JSON raro; `dominio/tipos.rs`: `Centimos` negativo |
| Base de datos | `repo.rs` o `tests/` | `#[sqlx::test]` (Postgres real y una base nueva por prueba) | LWW: un cambio viejo no pisa uno nuevo; CASCADE al borrar la cuenta |
| HTTP de punta a punta | `tests/*.rs` | `tower::ServiceExt::oneshot` + `http-body-util` | `/sync` sin token → 401; sexto `leer-saldo` del día (límite 5) → 429 |
| Cliente IA real | `ia/cliente_openai.rs` | `wiremock` 0.6.5 | El proveedor tarda 15 s → `ErrorIa::Timeout`; manda 500 → reintento |

```rust
// tests/sync.rs
const ID_1: &str = "0193a5e0-0000-7000-8000-000000000001"; // /sync exige uuid

#[sqlx::test]
async fn cambio_viejo_no_pisa_al_nuevo(pool: PgPool) {
    let app = comun::app_de_prueba(pool.clone());          // AppState con IaFalsa y GoogleFalso
    let token = comun::login(&app, "sub-1").await;
    comun::sync(&app, &token, cambio(ID_1, 900, "2026-11-29T10:00:00Z")).await;
    comun::sync(&app, &token, cambio(ID_1, 500, "2026-11-29T09:00:00Z")).await;
    let fila = sqlx::query!("SELECT centimos FROM movimientos").fetch_one(&pool).await.unwrap();
    assert_eq!(fila.centimos, 900);
}
// comun: app.clone().oneshot(Request::post("/sync").header(AUTHORIZATION, …).body(Body::from(json))).await
```

- `IaFalsa` vive en `src/ia/falsa.rs`, que se compila siempre: es chica y también sirve con `IA_PROVEEDOR=falsa` para desarrollar sin clave, como dice el mapa. Las pruebas de `tests/` no ven lo que está bajo `#[cfg(test)]`, y por eso no va ahí.
- `oneshot` (de `tower` con la *feature* `util`, en dev-dependencies) basta. `axum-test` 21.1 es más cómodo, pero suma reqwest y más compilación (INFERIDO).
- **CI** (cambio a `ci-server.yml`; sketch):

  ```yaml
  services:
    postgres:
      image: postgres:18
      env: { POSTGRES_PASSWORD: postgres }
      ports: ["5432:5432"]
      options: >-
        --health-cmd pg_isready --health-interval 5s --health-timeout 5s --health-retries 10
  env:
    DATABASE_URL: postgres://postgres:postgres@localhost:5432/lukia
    SQLX_OFFLINE: "true"      # compila con .sqlx; #[sqlx::test] usa DATABASE_URL al ejecutarse
  steps:
    # … fmt, clippy -D warnings (con --all-targets), cargo test
    - run: cargo install sqlx-cli --version 0.9.1 --no-default-features --features rustls,postgres
    - run: sqlx database create && sqlx migrate run && cargo sqlx prepare --check -- --all-targets
  ```

  `postgres:18` coincide con la versión por defecto de Neon (VERIFICADO). Si aparecen `PoolTimedOut`: `cargo test -- --test-threads 4` (VERIFICADO en la documentación de `sqlx::test`).
- **Local con Podman** (`docker` es podman, sin root, con `--rm --init` y límites, según las reglas de la máquina):

  ```bash
  docker run --rm --init -d --name lukia-pg \
    --cpuset-cpus 0-1 --memory 512m \
    -e POSTGRES_PASSWORD=lukia -e POSTGRES_DB=lukia \
    -p 127.0.0.1:5432:5432 postgres:18
  export DATABASE_URL=postgres://postgres:lukia@127.0.0.1:5432/lukia
  sqlx migrate run && cargo test
  docker stop lukia-pg   # --rm lo borra; los datos de desarrollo se regeneran con las migraciones
  ```

