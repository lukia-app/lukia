# Servidor · 06 · SQLx: migraciones, modo offline y pool

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 8. SQLx: migraciones, consultas revisadas al compilar, offline y pool en Neon

**`Cargo.toml` (núcleo):**

```toml
[package]
rust-version = "1.94"   # MSRV de sqlx 0.9

[dependencies]
sqlx = { version = "0.9.1", default-features = false, features = [
  "runtime-tokio", "tls-rustls-aws-lc-rs", "postgres", "macros", "migrate", "uuid", "chrono", "json" ] }
```

- **Migraciones:**
  - Las crea `sqlx migrate add -r <nombre>`, en archivos `.sql` dentro de `migrations/`. Desde la 0.9.1, un nombre de archivo con formato inválido da error (VERIFICADO).
  - `sqlx::migrate!()` mete las migraciones dentro del binario, así que la imagen no necesita la carpeta (INFERIDO).
  - Al arrancar, `main` abre **una** `PgConnection` a `DATABASE_URL_DIRECTA`, ejecuta `MIGRATOR.run(&mut conn)` y la cierra. El *advisory lock* hace que, si arrancan dos instancias a la vez, una espere a la otra.
  - El pool de la app usa la URL con `-pooler`.
- **Consultas:** `sqlx::query!` y `query_as!` en todos los `repo.rs`, revisadas contra el esquema real al compilar.
  - Para los enums: `#[derive(sqlx::Type)] #[sqlx(type_name = "text", rename_all = "lowercase")]` o columnas `text` con `CHECK`.
  - Nada de `format!` en SQL. sqlx 0.9 obliga a escribir `AssertSqlSafe`, y eso se nota en la revisión del PR.
- **Modo offline:**
  1. En local, con Postgres levantado: `cargo sqlx prepare -- --all-targets`.
  2. Subir `.sqlx/` a git.
  3. En el CI y en Docker: `SQLX_OFFLINE=true`.
  4. Job del CI: `sqlx migrate run && cargo sqlx prepare --check -- --all-targets`.

  Instalar el CLI **sin** `--locked` (ya no funciona, VERIFICADO): `cargo install sqlx-cli --version 0.9.1 --no-default-features --features rustls,postgres`. `Swatinem/rust-cache` guarda `~/.cargo/bin` (INFERIDO; si no, unos ~2–3 min de compilación).
- **Pool para Neon serverless (INFERIDO, sobre los valores VERIFICADOS de arriba):**

  ```rust
  PgPoolOptions::new()
      .max_connections(5)          // por instancia; el pooler de Neon absorbe el resto
      .min_connections(0)          // no retener conexiones: deja que Neon escale a cero (ahorra horas de cómputo)
      .acquire_timeout(Duration::from_secs(10))   // cubre que Neon despierte (cientos de ms) con margen
      .idle_timeout(Duration::from_secs(60))
      .connect_lazy_with(opciones) // arranque instantáneo; la primera consulta despierta a Neon
  ```

  - Carga del escenario "éxito": 2000 usuarios × 4 syncs ≈ 8000 syncs al día ≈ 0,1 por segundo de media. Aun con picos 20×, 5 conexiones sobran.
  - Con prepared statements y el pooler no hay problema, porque Neon los soporta a nivel de protocolo (VERIFICADO).
  - **No usar `SET` de sesión**: la zona horaria va en cada consulta (`AT TIME ZONE 'America/Lima'`).
  - **`/health` no consulta la base.** Si lo hiciera, cada sonda del hosting despertaría a Neon.

