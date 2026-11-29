# Servidor · 00 · Resumen, versiones y fuentes

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Resumen

1. **Estructura elegida:** módulos por funcionalidad (`auth/`, `sync/`, `ia/`, `resumen/`), cada uno con tres archivos finos: `handlers.rs`, `repo.rs` y, si hace falta, `modelo.rs` o lógica pura. `lib.rs` y `main.rs` van separados, como en zero2prod, para poder probar la app entera. Solo hay traits ("puertos" hexagonales) para lo externo: el proveedor de IA y el verificador de Google.
2. **Repositorios sin trait:** son funciones `async` que reciben `&PgPool` o una transacción. Se prueban contra un Postgres real con `#[sqlx::test]`, que crea una base nueva por prueba.
3. **Errores:** un enum `ApiError` hecho con `thiserror` 2.0.21 que implementa `IntoResponse` (códigos 401/404/422/429/503/500). `clippy::unwrap_used` y `expect_used` quedan en `deny` fuera de las pruebas.
4. **Auth:** se verifica el ID token de Google con `jsonwebtoken` 12.0.0 (backend `aws_lc_rs`) y las claves públicas (JWKS) se guardan en caché según `Cache-Control`. Hay que revisar `aud` (Web client ID), `iss` y `exp`. El token propio son 32 bytes aleatorios y en la base solo se guarda su SHA-256.
5. **/sync:** el cursor es un número de versión por usuario, nunca una hora. LWW (gana el cambio más reciente) en un solo `INSERT … ON CONFLICT … WHERE`, con `UNNEST` para hacer una sola ida a la base. Las horas del futuro se recortan, se aceptan como máximo 500 cambios por lote y reenviar el mismo lote no cambia nada.
6. **IA:** la cuota diaria es un contador atómico en Postgres (`uso_ia`), no `tower_governor`, porque Cloud Run reinicia y multiplica las instancias. reqwest 0.13.5 con timeouts. Se hace un solo reintento y después se pasa al proveedor de respaldo, con un "cortacircuito" casero de unas 30 líneas.
7. **SQLx 0.9.1** (versión mayor nueva, MSRV 1.94): consultas revisadas al compilar, `.sqlx/` en git, `SQLX_OFFLINE=true` y `cargo sqlx prepare --check` en el CI. En Neon, la app usa la URL con pooler y las migraciones usan la URL directa, porque SQLx toma un *advisory lock* de sesión.
8. **Pruebas:** unitarias en el mismo archivo, `#[sqlx::test]` con un servicio `postgres:18` en GitHub Actions, pruebas HTTP con `tower::ServiceExt::oneshot` y una IA falsa (`IaFalsa`) que sirve también para desarrollar sin clave.
9. **Despliegue:** Dockerfile con cargo-chef y `gcr.io/distroless/cc-debian13:nonroot`. Se lee `PORT`, se escucha en `0.0.0.0` y se apaga de forma ordenada con SIGTERM (Cloud Run da 10 s). `/health` no toca la base, para no despertar a Neon.
10. **Método:** TDD por endpoint (primero la prueba `oneshot` en rojo), un endpoint por PR (menos de unas 300 líneas de diff) y ADRs cortos en `docs/backend/adr/`. Son 8 ADRs iniciales.

---

## Hallazgos con fuentes

### Versiones actuales (crates.io API, consultada el 29-nov-2026) — VERIFICADO

Fuente: `https://crates.io/api/v1/crates/<nombre>` (campo `max_stable_version`).

| Crate | Versión | Nota |
|---|---|---|
| axum | 0.8.9 (14-abr-2026) | MSRV 1.80. Ya existe una sección "Unreleased" con cambios que rompen compatibilidad (será la 0.9): `tower-log` deja de ser *feature* por defecto y `serve` cambia su tipo de salida. [CHANGELOG](https://github.com/tokio-rs/axum/blob/main/axum/CHANGELOG.md) |
| tokio | 1.54.1 | ya está en el repo |
| sqlx / sqlx-cli | 0.9.1 (17-nov-2026) | 0.9.0 salió el 6-may-2026. MSRV **1.94.0**. El repo pasó a `transact-rs`. `cargo install --locked sqlx-cli` **ya no funciona** porque quitaron el `Cargo.lock`. [CHANGELOG](https://github.com/launchbadge/sqlx/blob/main/CHANGELOG.md) |
| tower | 0.5.3 | |
| tower-http | 0.7.1 (31-ago-2026) | Depende de `tower ^0.5` y `http ^1`, así que es compatible con axum 0.8.9. `TimeoutLayer::new` está **deprecado** (si el código lo usa, `clippy -D warnings` rompe el CI; hoy el código no lo usa): hay que usar `TimeoutLayer::with_status_code`. [código fuente](https://github.com/tower-rs/tower-http/blob/main/tower-http/src/timeout/service.rs) |
| reqwest | 0.13.5 | En 0.13 el TLS por defecto es **rustls con aws-lc** y `rustls-platform-verifier` (usa los certificados del sistema). `query` y `form` ahora son *features* aparte. **`json` no viene por defecto** (por defecto: `default-tls`, `charset`, `http2`, `system-proxy`): hay que declarar `features = ["json"]` o no existen `.json()` ni `.json::<T>()`. [CHANGELOG](https://github.com/seanmonstar/reqwest/blob/master/CHANGELOG.md) |
| jsonwebtoken | 12.0.0 (13-nov-2026) | Desde la v10 hay que elegir **un** backend: `aws_lc_rs` o `rust_crypto`. Trae `jwk::JwkSet::find(kid)` y `DecodingKey::from_jwk`. El `leeway` por defecto es de **60 s**. [README](https://github.com/Keats/jsonwebtoken), [validation.rs](https://github.com/Keats/jsonwebtoken/blob/master/src/validation.rs) |
| thiserror | 2.0.21 | |
| anyhow | 1.0.105 | solo en `main` y `config` |
| serde / serde_json | 1.0.229 / 1.0.154 | |
| tracing / tracing-subscriber | 0.1.44 / 0.3.23 | *features* `env-filter` y `json` |
| uuid | 1.29.3 | *features* `v4`, `v7` y `serde` |
| chrono | 0.4.45 | (alternativa: `time` 0.3.55; activa **solo una** de las dos en sqlx) |
| sha2 | 0.11.2 | `Sha256::digest(bytes)` |
| getrandom | 0.4.3 | `getrandom::fill(&mut buf)?` |
| base64 | 0.23.1 | |
| secrecy | 0.10.3 | `SecretString`: su `Debug` oculta el valor |
| async-trait | 0.1.92 | para `Arc<dyn ProveedorIa>` |
| tower_governor / governor | 0.8.0 / 0.10.4 | límite en memoria, por proceso |
| wiremock | 0.6.5 | servidor HTTP falso para probar el cliente de IA |
| http-body-util | 0.1.5 | leer cuerpos en las pruebas |
| axum-test | 21.1.0 | alternativa a `oneshot` (arrastra reqwest 0.13) |
| cargo-chef | 0.1.78 | |
| backon / failsafe | 1.6.0 / 1.3.0 | failsafe no se actualiza desde 2024; no los necesitamos |
| Rust estable | 1.100.1 (25-nov-2026) | [channel-rust-stable.toml](https://static.rust-lang.org/dist/channel-rust-stable.toml) |

### Google ID token — VERIFICADO

- **Comprobaciones obligatorias:** la firma (con las claves de Google); `aud` igual a uno de nuestros client IDs; `iss` igual a `accounts.google.com` **o** `https://accounts.google.com`; y `exp` sin vencer. Las claves en formato JWK están en `https://www.googleapis.com/oauth2/v3/certs`. Google las rota: hay que mirar `Cache-Control` para saber cuándo volver a pedirlas. Google es la autoridad del correo si este termina en `@gmail.com`, o si `email_verified` es true y existe `hd`. Fuente: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- **En Android (Credential Manager):** `setServerClientId(WEB_CLIENT_ID)` recibe el **Web Client ID**, no el ID del cliente Android. Por eso el `aud` que llega al servidor es el Web Client ID. El `nonce` es opcional; si se usa, el servidor debe comprobar que coincida. Fuente: https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation

### Neon — VERIFICADO

- **Pooler:** se activa poniendo `-pooler` en el host. Es PgBouncer en modo `transaction`, con hasta 10 000 clientes. Soporta *prepared statements* a nivel de protocolo (PgBouncer ≥ 1.22, `max_prepared_statements=1000`), que es lo que usa SQLx. **No soporta** `SET` de sesión, `LISTEN/NOTIFY` ni *advisory locks* de sesión. **Las migraciones deben ir por la conexión directa.** Fuente: https://neon.com/docs/connect/connection-pooling
- **Escala a cero:** se apaga tras 5 min sin actividad. En el plan Free no se puede desactivar. Despierta "en unos cientos de milisegundos". Fuente: https://neon.com/docs/introduction/scale-to-zero
- **Versiones de Postgres:** Neon soporta de la 14 a la 19, y **la 18 es la versión por defecto**. Postgres 19.0 salió el 19-nov-2026. Fuentes: https://neon.com/docs/reference/compatibility · https://www.postgresql.org/support/versioning/
- **Migraciones de SQLx:** usan `SELECT pg_advisory_lock($1)`, es decir, un lock de sesión, y eso choca con el pooler. Fuente: [sqlx-postgres/src/migrate.rs](https://github.com/launchbadge/sqlx/blob/main/sqlx-postgres/src/migrate.rs) — VERIFICADO.
- **Valores por defecto del pool de SQLx:** `max_connections 10`, `min 0`, `acquire_timeout 30 s`, `idle_timeout 10 min`, `max_lifetime 30 min`, `test_before_acquire true`. Fuente: [pool/options.rs](https://github.com/launchbadge/sqlx/blob/main/sqlx-core/src/pool/options.rs) — VERIFICADO.

### SQLx: pruebas y modo offline — VERIFICADO

- **`#[sqlx::test]`:** crea una base **nueva por prueba** a partir de `DATABASE_URL`, con un usuario superusuario. Aplica `./migrations` sola, admite *fixtures* `./fixtures/<nombre>.sql` y entrega un `PgPool` como argumento. Si salen errores `PoolTimedOut`, se baja `--test-threads` o se usa `max_connections(1)`. Fuente: https://docs.rs/sqlx/0.9.1/sqlx/attr.test.html
- **Modo offline:** `cargo sqlx prepare` guarda los metadatos en `.sqlx/` (se sube a git). `cargo sqlx prepare --check` falla si quedaron desactualizados y está pensado para el CI. `SQLX_OFFLINE=true` obliga a usar `.sqlx` aunque exista `DATABASE_URL`. Para incluir las consultas de las pruebas: `cargo sqlx prepare -- --all-targets`. Fuente: [sqlx-cli README](https://github.com/launchbadge/sqlx/blob/main/sqlx-cli/README.md)
- **Instalación de sqlx-cli** solo con Postgres y rustls: `cargo install sqlx-cli --no-default-features --features rustls,postgres` (misma fuente).
- **Cambio de la 0.9:** `query()` sin macro ahora pide `impl SqlSafeStr`. Las cadenas `&'static str` sirven tal cual; un `format!()` necesita `AssertSqlSafe(...)`. Es un freno a propósito contra la inyección SQL. Fuente: CHANGELOG de sqlx 0.9.0 — VERIFICADO.

### Axum y tower-http — VERIFICADO

- **Límite de cuerpo:** `DefaultBodyLimit` es de **2 MB** por defecto. Se cambia por ruta con `.layer(DefaultBodyLimit::max(n))` y aplica a `Bytes`, `String`, `Json` y `Form`. Fuente: https://docs.rs/axum/0.8.9/axum/extract/struct.DefaultBodyLimit.html
- **Capas disponibles en tower-http 0.7.1:** `request-id` (`MakeRequestUuid`), `SetSensitiveRequestHeadersLayer`, `trace`, `limit`, `timeout` y `catch-panic`. Fuente: [lista de features en crates.io](https://crates.io/crates/tower-http/0.7.1/features) y el código fuente.

### Cloud Run — VERIFICADO

- Inyecta `PORT` y exige escuchar en `0.0.0.0`, no en `127.0.0.1`.
- SIGTERM abre una ventana de **10 s** antes de SIGKILL.
- El disco vive en memoria y no persiste.
- Fuente: https://docs.cloud.google.com/run/docs/container-contract

### Imágenes base — VERIFICADO

- **distroless:** solo hay imágenes Debian 13 (`static-debian13`, `base-debian13`, `cc-debian13`), cada una con etiquetas `latest`, `nonroot`, `debug` y `debug-nonroot`. `cc` = `base` (glibc, libssl, ca-certificates, tzdata) + libgcc. Fuentes: https://github.com/GoogleContainerTools/distroless · [base/README](https://github.com/GoogleContainerTools/distroless/blob/main/base/README.md) · [cc/README](https://github.com/GoogleContainerTools/distroless/blob/main/cc/README.md)
- **cargo-chef:** su Dockerfile de referencia usa `lukemathwalker/cargo-chef:latest-rust-1` y `debian:trixie-slim`. Avisa: "You must use the same Rust version in all stages". Fuente: https://github.com/LukeMathWalker/cargo-chef

### Clippy — VERIFICADO

- `clippy.toml` admite `allow-unwrap-in-tests = true` y `allow-expect-in-tests = true`. Fuente: [lint_configuration.md](https://github.com/rust-lang/rust-clippy/blob/master/book/src/lint_configuration.md)

### Patrones de la comunidad

- **realworld-axum-sqlx** (launchbadge): `src/http/{users,profiles,articles/…}.rs` con el SQL dentro del handler, más `http/error.rs`, `http/extractor.rs` y `config.rs`. Sin traits. El último push fue el 30-dic-2023 (era axum 0.6). Fuente: https://github.com/launchbadge/realworld-axum-sqlx (API de GitHub) — VERIFICADO.
- **zero2prod** (L. Palmieri): actix-web, pero sus ideas sirven en cualquier framework. `lib.rs` y `main.rs` separados, `configuration`, `telemetry`, tipos de dominio que se validan al construirse y pruebas de API que levantan la app. Último push el 1-sep-2024. Fuente: https://github.com/LukeMathWalker/zero-to-production — VERIFICADO (el repo); las ideas, por lectura previa.
- **Hexagonal** ("Master hexagonal architecture in Rust", How To Code It): el dominio no conoce axum ni sqlx. Usa puertos (traits) para el repositorio y para los servicios externos, y adaptadores que los implementan. Solo encontré copias: https://l-lin.github.io/programming-languages/rust/master-hexagonal-architecture-in-Rust — NO VERIFICADO.

