//! El candado del modelo de pago: solo quien tiene el código (`CODIGO_IA`) usa DeepSeek.

use axum::{Json, extract::State, http::StatusCode};
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::{Estado, auth::Sesion, error_db};

/// Intentos por usuario y día, acierte o no.
const INTENTOS_POR_DIA: i32 = 5;
/// Intentos entre todos por día: crear muchas cuentas no sirve para probar códigos al azar.
const INTENTOS_DE_TODOS: i64 = 100;
/// Uno más corto se puede adivinar: el servidor no lo acepta.
const MIN_CODIGO: usize = 12;
const MAX_CODIGO: usize = 64;

/// Sin distinguir mayúsculas ni espacios en los bordes: así se escribe fácil en el celular.
pub(crate) fn hash(codigo: &str) -> Vec<u8> {
    Sha256::digest(codigo.trim().to_uppercase().as_bytes()).to_vec()
}

/// El hash del código del entorno, si hay uno que sirva. Sin él, el modelo de pago queda cerrado.
pub fn desde_entorno() -> Option<Vec<u8>> {
    let codigo = std::env::var("CODIGO_IA").unwrap_or_default();
    if codigo.trim().chars().count() < MIN_CODIGO {
        eprintln!(
            "candado: CODIGO_IA falta o tiene menos de {MIN_CODIGO} letras; el modelo de pago queda cerrado"
        );
        return None;
    }
    Some(hash(&codigo))
}

/// Si el usuario abrió el candado con el código de ahora. Al cambiar el código, todos vuelven a quedar fuera.
pub async fn abierto(e: &Estado, s: &Sesion) -> Result<bool, StatusCode> {
    let Some(correcto) = &e.codigo_ia else {
        return Ok(false);
    };
    let suyo: Option<Vec<u8>> = sqlx::query_scalar("SELECT codigo_ia FROM usuarios WHERE id = $1")
        .bind(s.usuario_id)
        .fetch_one(&e.db)
        .await
        .map_err(error_db)?;
    Ok(suyo.as_ref() == Some(correcto))
}

#[derive(Deserialize)]
pub struct Pedido {
    codigo: String,
}

/// POST /ia/desbloquear: abre el modelo de pago si el código es el correcto.
/// 403 si no lo es; 429 si ya probó mucho hoy (él o todos juntos); 503 si el servidor no tiene código.
pub async fn desbloquear(
    State(e): State<Estado>,
    s: Sesion,
    Json(p): Json<Pedido>,
) -> Result<StatusCode, StatusCode> {
    let Some(correcto) = &e.codigo_ia else {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    };
    if p.codigo.chars().count() > MAX_CODIGO {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let de_todos: i64 = sqlx::query_scalar(
        "SELECT coalesce(sum(intentos_codigo), 0)::bigint FROM uso_ia
         WHERE dia = (now() AT TIME ZONE 'America/Lima')::date",
    )
    .fetch_one(&e.db)
    .await
    .map_err(error_db)?;
    if de_todos >= INTENTOS_DE_TODOS {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    // se cuenta antes de comparar, como en `contar_uso`: dos pedidos a la vez no pasan el tope
    sqlx::query_scalar::<_, i32>(
        "INSERT INTO uso_ia (usuario_id, dia, intentos_codigo)
         VALUES ($1, (now() AT TIME ZONE 'America/Lima')::date, 1)
         ON CONFLICT (usuario_id, dia) DO UPDATE SET intentos_codigo = uso_ia.intentos_codigo + 1
         WHERE uso_ia.intentos_codigo < $2
         RETURNING 1",
    )
    .bind(s.usuario_id)
    .bind(INTENTOS_POR_DIA)
    .fetch_optional(&e.db)
    .await
    .map_err(error_db)?
    .ok_or(StatusCode::TOO_MANY_REQUESTS)?;
    let h = hash(&p.codigo);
    // se comparan hashes: lo que tarde la comparación no da pistas del código
    if &h != correcto {
        return Err(StatusCode::FORBIDDEN);
    }
    sqlx::query("UPDATE usuarios SET codigo_ia = $1 WHERE id = $2")
        .bind(&h)
        .bind(s.usuario_id)
        .execute(&e.db)
        .await
        .map_err(error_db)?;
    Ok(StatusCode::NO_CONTENT)
}
