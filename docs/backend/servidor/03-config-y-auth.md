# Servidor · 03 · Configuración, secretos y autenticación

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 4. Configuración y secretos

```rust
pub struct Config {
    pub puerto: u16,                         // PORT (default 8080)
    pub database_url: SecretString,          // Neon con -pooler (app)
    pub database_url_directa: SecretString,  // Neon sin pooler (solo migraciones)
    pub google_client_ids: Vec<String>,      // GOOGLE_CLIENT_IDS="web-id.apps.googleusercontent.com"
    pub ia_proveedor: String,                // "deepseek" | "zai" | "falsa"
    pub ia_api_key: Option<SecretString>,    // obligatorio salvo con "falsa"
    pub ia_respaldo_api_key: Option<SecretString>,
    pub limite_interpretar: i32,             // 20 al día (ADR 0004)
    pub limite_categorizar: i32,             // 10 lotes al día
    pub limite_leer_saldo: i32,              // 5 al día
}
```

- Se lee con `std::env::var` dentro de `Config::desde_env()`. **No hace falta** el crate `config` (INFERIDO). Si falta una variable, falla al arrancar con un mensaje claro: mejor que fallar en la primera petición.
- `SecretString` (secrecy 0.10.3) evita que un `{:?}` imprima la clave. El valor se lee solo con `.expose_secret()` justo al armar la cabecera `Authorization`.
- **Local:** un `.env` (en `.gitignore`) que SQLx lee al compilar, y para ejecutar `set -a; . ./.env; set +a`. El crate `dotenvy` es opcional: su última versión es de 2023 (VERIFICADO), aunque funciona.
- **Producción:** las variables secretas van en Cloud Run / Koyeb (o en Secret Manager) y en GitHub Secrets solo lo que necesite el CI de despliegue. Nunca en la imagen ni en el código, como ya pide el README.

### 5. Autenticación

**Verificar el ID token de Google** con `jsonwebtoken = { version = "12.0.0", default-features = false, features = ["aws_lc_rs"] }`. Se elige `aws_lc_rs` porque reqwest 0.13 ya compila aws-lc: un solo backend criptográfico (INFERIDO).

```rust
// auth/google.rs (resumen)
pub struct VerificadorJwks { http: reqwest::Client, aud: Vec<String>, cache: RwLock<Option<(JwkSet, Instant)>> }

async fn verificar(&self, id_token: &str) -> Result<ClaimsGoogle, ApiError> {
    let kid = decode_header(id_token).map_err(|_| ApiError::NoAutorizado)?.kid.ok_or(ApiError::NoAutorizado)?;
    let jwk = self.clave(&kid).await?;               // caché; si el kid no está → recargar 1 vez
    let mut v = Validation::new(Algorithm::RS256);
    v.set_audience(&self.aud);                        // Web Client ID
    v.set_issuer(&["accounts.google.com", "https://accounts.google.com"]);
    v.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    let datos = decode::<ClaimsGoogle>(id_token, &DecodingKey::from_jwk(&jwk).map_err(|_| ApiError::NoAutorizado)?, &v)
        .map_err(|_| ApiError::NoAutorizado)?;
    Ok(datos.claims)                                   // usar `sub` como identidad, no el correo
}
```

- **Caché de JWKS:**
  - Se guarda hasta `ahora + max-age` (se lee `Cache-Control: max-age=N` con unas 5 líneas de código).
  - Si llega un `kid` desconocido, se recarga **una vez**, como máximo cada 60 s, para que nadie pueda forzar recargas.
  - No hace falta `moka` (INFERIDO).
- El `leeway` de 60 s por defecto cubre el desfase de reloj entre el celular y Google (VERIFICADO).
- **El nonce es opcional.** Si la app lo manda, el servidor tiene que comprobarlo (VERIFICADO), lo que exige guardar el nonce. Propongo no usarlo en la v2 y anotarlo en un ADR.

**Token propio de LukIA:**

```rust
// auth/token.rs
pub fn nuevo() -> Result<(String, [u8; 32]), getrandom::Error> {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b)?;                              // VERIFICADO (getrandom 0.4)
    let token = URL_SAFE_NO_PAD.encode(b);                  // se lo damos al celular una sola vez
    Ok((token, Sha256::digest(token.as_bytes()).into()))    // en la base solo se guarda el hash (bytea)
}
```

- Se busca con `WHERE token_hash = $1`. Como el token es aleatorio de 256 bits, comparar por hash no filtra nada por tiempos: no hace falta `subtle` (INFERIDO).
- **Sugerencia:** agregar `usado_en` y caducidad, por ejemplo 180 días renovables, a la tabla `sesiones` del mapa (INFERIDO). Agregar también `POST /auth/salir`, que borra la sesión.
- `DELETE /cuenta` hace `DELETE FROM usuarios WHERE id = $1`, con `ON DELETE CASCADE` en sesiones, movimientos, saldos y uso_ia. Un solo comando y una prueba que comprueba que no quedó nada.

**Extractor del Bearer:**

```rust
pub struct Usuario(pub Uuid);
impl FromRequestParts<AppState> for Usuario {            // axum 0.8: async fn nativo, sin #[async_trait]
    type Rejection = ApiError;
    async fn from_request_parts(p: &mut Parts, s: &AppState) -> Result<Self, ApiError> {
        let token = p.headers.get(AUTHORIZATION).and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer ")).ok_or(ApiError::NoAutorizado)?;
        let hash = Sha256::digest(token.as_bytes());
        repo::usuario_por_token(&s.db, &hash).await?.map(Usuario).ok_or(ApiError::NoAutorizado)
    }
}
```

Un handler protegido solo pide `usuario: Usuario` en sus argumentos. Así no se puede olvidar el chequeo.

