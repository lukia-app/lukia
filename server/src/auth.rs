use axum::{
    Json,
    extract::{FromRequestParts, State},
    http::{StatusCode, header::AUTHORIZATION, request::Parts},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{Estado, error_db};

/// Quién verifica los tokens de Google. En las pruebas se usa uno falso para no depender de internet.
pub enum Google {
    Real {
        /// ID del cliente Web: es el `aud` que deben traer los tokens
        client_id: String,
        http: reqwest::Client,
    },
    #[cfg(test)]
    Falso,
}

pub struct CuentaGoogle {
    pub sub: String,
    pub correo: String,
}

#[derive(Deserialize)]
struct TokenInfo {
    iss: String,
    aud: String,
    sub: String,
    email: String,
    email_verified: String,
}

impl Google {
    async fn verificar(&self, id_token: &str) -> Result<CuentaGoogle, StatusCode> {
        match self {
            // shortcut: tokeninfo llama a Google en cada login; con muchos usuarios, verificar la firma localmente con sus claves públicas
            Google::Real { client_id, http } => {
                let r = http
                    .get("https://oauth2.googleapis.com/tokeninfo")
                    .query(&[("id_token", id_token)])
                    .send()
                    .await
                    .map_err(|e| {
                        eprintln!("google: {e}");
                        StatusCode::BAD_GATEWAY
                    })?;
                // Google responde 400 si el token es falso o venció; un 5xx o 429 es problema de Google, no del token
                if r.status().is_client_error() && r.status() != StatusCode::TOO_MANY_REQUESTS {
                    return Err(StatusCode::UNAUTHORIZED);
                }
                if !r.status().is_success() {
                    eprintln!("google: tokeninfo respondió {}", r.status());
                    return Err(StatusCode::BAD_GATEWAY);
                }
                let t: TokenInfo = r.json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
                revisar(t, client_id).ok_or(StatusCode::UNAUTHORIZED)
            }
            // En pruebas, "valido:<sub>" es un token bueno y cualquier otro es falso
            #[cfg(test)]
            Google::Falso => id_token
                .strip_prefix("valido:")
                .map(|sub| CuentaGoogle {
                    sub: sub.into(),
                    correo: format!("{sub}@gmail.com"),
                })
                .ok_or(StatusCode::UNAUTHORIZED),
        }
    }
}

/// Google ya revisó la firma y la fecha; aquí se revisa que el token sea para LukIA.
fn revisar(t: TokenInfo, client_id: &str) -> Option<CuentaGoogle> {
    let iss_ok = matches!(
        t.iss.as_str(),
        "accounts.google.com" | "https://accounts.google.com"
    );
    (iss_ok && t.aud == client_id && t.email_verified == "true").then_some(CuentaGoogle {
        sub: t.sub,
        correo: t.email,
    })
}

fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

/// La sesión de quien hace el pedido, sacada de `Authorization: Bearer <token>`.
// shortcut: las sesiones no vencen; antes de publicar (sesión 8) rechazar las de más de N días
pub struct Sesion {
    pub usuario_id: Uuid,
    token_hash: Vec<u8>,
}

impl FromRequestParts<Estado> for Sesion {
    type Rejection = StatusCode;

    async fn from_request_parts(parts: &mut Parts, e: &Estado) -> Result<Self, StatusCode> {
        let token = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or(StatusCode::UNAUTHORIZED)?;
        let token_hash = hash(token);
        let usuario_id: Uuid =
            sqlx::query_scalar("SELECT usuario_id FROM sesiones WHERE token_hash = $1")
                .bind(&token_hash)
                .fetch_optional(&e.db)
                .await
                .map_err(error_db)?
                .ok_or(StatusCode::UNAUTHORIZED)?;
        Ok(Sesion {
            usuario_id,
            token_hash,
        })
    }
}

#[derive(Deserialize)]
pub struct Login {
    id_token: String,
}

/// POST /auth/google: verifica el token de Google, crea o encuentra al usuario y le da un token de LukIA.
pub async fn login(
    State(e): State<Estado>,
    Json(l): Json<Login>,
) -> Result<Json<Value>, StatusCode> {
    let g = e.google.verificar(&l.id_token).await?;
    let usuario_id: Uuid = sqlx::query_scalar(
        "INSERT INTO usuarios (google_sub, correo) VALUES ($1, $2)
         ON CONFLICT (google_sub) DO UPDATE SET correo = EXCLUDED.correo
         RETURNING id",
    )
    .bind(&g.sub)
    .bind(&g.correo)
    .fetch_one(&e.db)
    .await
    .map_err(error_db)?;

    let token = hex::encode(rand::random::<[u8; 32]>());
    sqlx::query("INSERT INTO sesiones (token_hash, usuario_id) VALUES ($1, $2)")
        .bind(hash(&token))
        .bind(usuario_id)
        .execute(&e.db)
        .await
        .map_err(error_db)?;
    // El celular guarda el usuario para saber de quién son sus datos
    Ok(Json(json!({ "token": token, "usuario": usuario_id })))
}

/// DELETE /sesion: cierra solo esta sesión.
pub async fn cerrar_sesion(State(e): State<Estado>, s: Sesion) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM sesiones WHERE token_hash = $1")
        .bind(&s.token_hash)
        .execute(&e.db)
        .await
        .map_err(error_db)?;
    Ok(StatusCode::NO_CONTENT)
}

/// DELETE /cuenta: borra al usuario; sus sesiones y datos se van en cascada (lo exige Play).
pub async fn borrar_cuenta(State(e): State<Estado>, s: Sesion) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM usuarios WHERE id = $1")
        .bind(s.usuario_id)
        .execute(&e.db)
        .await
        .map_err(error_db)?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn token(iss: &str, aud: &str, verificado: &str) -> TokenInfo {
        TokenInfo {
            iss: iss.into(),
            aud: aud.into(),
            sub: "123".into(),
            email: "ana@gmail.com".into(),
            email_verified: verificado.into(),
        }
    }

    #[test]
    fn acepta_solo_tokens_de_google_para_lukia() {
        let web = "web.apps.googleusercontent.com";
        assert!(revisar(token("https://accounts.google.com", web, "true"), web).is_some());
        assert!(revisar(token("accounts.google.com", web, "true"), web).is_some());
        // token de otra app, emisor falso o correo sin verificar
        assert!(revisar(token("accounts.google.com", "otra-app", "true"), web).is_none());
        assert!(revisar(token("https://evil.com", web, "true"), web).is_none());
        assert!(revisar(token("accounts.google.com", web, "false"), web).is_none());
    }
}
