# Servidor · 02 · Estado, inyección de dependencias y errores

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 2. Estado e inyección de dependencias

```rust
// estado.rs
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,                              // ya es Arc por dentro
    pub ia: Arc<dyn ProveedorIa>,                // DeepSeek / Z.ai / IaFalsa / Respaldo
    pub google: Arc<dyn VerificadorGoogle>,      // Jwks real o GoogleFalso en pruebas
    pub config: Arc<Config>,
}
```

- **Trait para la IA: sí.** Lo exige el mapa ("IA falsa en las pruebas") y el proveedor se puede reabrir.
  - Rust 2024 ya tiene `async fn` en traits, pero esos traits **no** se pueden usar como `dyn`. Para `Arc<dyn …>` hay que usar `#[async_trait]` (async-trait 0.1.92).
  - La otra opción es `AppState<P: ProveedorIa>`, que contagia el genérico a todo el router y confunde a quien recién empieza (INFERIDO).

  ```rust
  #[async_trait::async_trait]
  pub trait ProveedorIa: Send + Sync {
      async fn interpretar(&self, texto: &str) -> Result<FraseIa, ErrorIa>;
      async fn categorizar(&self, comercios: &[String]) -> Result<Vec<CategoriaIa>, ErrorIa>;
      async fn leer_saldo(&self, imagen_jpeg: &[u8]) -> Result<Option<i64>, ErrorIa>;
  }
  ```

  Alternativa más simple, si un día el trait molesta: `enum Ia { Real(ClienteOpenAi), Falsa(IaFalsa) }` con `match` (INFERIDO).
- **Trait para Google: sí.** Así las pruebas de `/auth/google` no salen a internet: `GoogleFalso` devuelve los *claims* que se le den.
- **Trait para los repositorios: no** (INFERIDO). Razones:
  1. `#[sqlx::test]` da un Postgres real y aislado por prueba, a bajo costo.
  2. Un trait por tabla duplica las firmas y obliga a escribir *fakes* que nunca se parecen a Postgres (ON CONFLICT, zonas horarias, CASCADE).
  3. Las consultas con `query!` ya se revisan al compilar.

  Firma recomendada, que acepta pool o transacción:

  ```rust
  pub async fn crear_sesion(db: impl PgExecutor<'_>, usuario: Uuid, hash: &[u8]) -> sqlx::Result<()>
  ```
- **Un solo `reqwest::Client`**, creado al arrancar y guardado dentro del cliente de IA y del verificador. Reutiliza conexiones TLS. Nunca se crea uno por petición.

### 3. Errores

```rust
// error.rs
#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error("no autorizado")]            NoAutorizado,                 // 401
    #[error("no encontrado")]            NoEncontrado,                 // 404
    #[error("datos inválidos: {0}")]     Validacion(String),           // 422 (mensaje sin datos del usuario)
    #[error("límite diario de IA")]      LimiteIa,                     // 429
    #[error("la IA respondió mal")]      IaRespuesta,                  // 502
    #[error("IA no disponible")]         IaNoDisponible,               // 503 + Retry-After
    #[error(transparent)]                Db(#[from] sqlx::Error),      // 500
    #[error(transparent)]                Interno(#[from] anyhow::Error) // 500
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (estado, codigo) = match &self { /* … */ };
        if estado.is_server_error() { tracing::error!(error = %self, "fallo interno"); }
        // Al cliente nunca se le manda el texto de sqlx/anyhow:
        (estado, Json(json!({ "error": codigo, "mensaje": mensaje_publico(&self) }))).into_response()
    }
}
```

- Todos los handlers devuelven `Result<Json<T>, ApiError>` y usan `?`.
- Para que un JSON mal formado también responda con el formato propio, se define un extractor `JsonValido<T>`. Necesita la *feature* `macros` de axum (INFERIDO; la 0.9 cambiará `via` para usar el rechazo del propio extractor, según el CHANGELOG — VERIFICADO).

  ```rust
  #[derive(FromRequest)] #[from_request(via(axum::Json), rejection(ApiError))]
  pub struct JsonValido<T>(pub T);
  impl From<JsonRejection> for ApiError { fn from(r: JsonRejection) -> Self { ApiError::Validacion(r.body_text()) } }
  ```
- **Sin pánicos:**
  - En `Cargo.toml`:

    ```toml
    [lints.clippy]
    unwrap_used = "deny"
    expect_used = "deny"
    too_many_lines = "warn"
    ```
  - `clippy.toml` con `allow-unwrap-in-tests = true` (VERIFICADO).
  - Como red de seguridad, `CatchPanicLayer` de tower-http: si algo entra en pánico, responde 500 en lugar de cortar la conexión.
  - `main` devuelve `anyhow::Result<()>`. Hoy `main.rs` usa `.unwrap()` en `bind` y `serve`: hay que pasarlo a `?`.

