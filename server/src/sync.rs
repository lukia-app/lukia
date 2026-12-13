use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Datelike, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use uuid::Uuid;

use crate::{Estado, auth::Sesion, error_db};

const MAX_CAMBIOS: usize = 500;
const PAGINA: i64 = 1000;

/// Un movimiento como viaja entre el celular y el servidor. No tiene nombres de personas.
#[derive(Deserialize, Serialize, sqlx::FromRow)]
pub struct Movimiento {
    id: Uuid,
    tipo: String,
    centimos: i32,
    categoria: String,
    metodo: String,
    origen: String,
    comercio: Option<String>,
    nota: Option<String>,
    fecha: DateTime<Utc>,
    huella: Option<String>,
    actualizado_en: DateTime<Utc>,
    borrado: bool,
    /// Solo del servidor: sirve para calcular el cursor
    #[serde(skip)]
    version: i64,
}

/// Hasta `max` letras y sin \0: Postgres no guarda \0 en un text (era un 500).
pub fn corto(texto: &str, max: usize) -> bool {
    texto.chars().count() <= max && !texto.contains('\0')
}

/// Lo que llega del celular no se cree: se revisa cada campo antes de guardarlo.
fn valido(m: &Movimiento) -> bool {
    matches!(m.tipo.as_str(), "gasto" | "ingreso")
        && matches!(
            m.metodo.as_str(),
            "yape" | "plin" | "tarjeta" | "efectivo" | "otro"
        )
        && matches!(
            m.origen.as_str(),
            "notificacion" | "frase" | "manual" | "captura"
        )
        && m.centimos > 0
        && !m.categoria.trim().is_empty()
        && corto(&m.categoria, 60)
        && m.comercio.as_deref().is_none_or(|t| corto(t, 120))
        && m.nota.as_deref().is_none_or(|t| corto(t, 500))
        && m.huella.as_deref().is_none_or(|t| corto(t, 200))
        // fuera del rango de Postgres era un 500
        && [m.fecha, m.actualizado_en]
            .iter()
            .all(|f| (1970..=9999).contains(&f.year()))
}

#[derive(Serialize)]
pub struct Respuesta {
    cambios: Vec<Movimiento>,
    cursor: i64,
    /// De quién son los datos: el celular lo guarda aunque venga de una sesión anterior a la marca
    usuario: Uuid,
}

#[derive(Deserialize)]
pub struct Pedido {
    cambios: Vec<Movimiento>,
    cursor: i64,
}

/// Guarda todos los cambios con dos consultas, sin importar cuántos sean: fila por fila, 500 cambios eran
/// 500 viajes a la base y la app deja de esperar a los 15 segundos.
async fn guardar(
    tx: &mut PgConnection,
    usuario_id: Uuid,
    cambios: &[Movimiento],
) -> Result<(), sqlx::Error> {
    fn columna<'a, T>(cambios: &'a [Movimiento], f: impl Fn(&'a Movimiento) -> T) -> Vec<T> {
        cambios.iter().map(f).collect()
    }
    let ids = columna(cambios, |m| m.id);
    // El WHERE impide pisar filas de otro usuario y cambios más nuevos. DISTINCT ON: si un id viene dos veces, va el más nuevo
    let guardados: Vec<Uuid> = sqlx::query_scalar(
        "INSERT INTO movimientos (id, usuario_id, tipo, centimos, categoria, metodo, origen,
                                  comercio, nota, fecha, huella, actualizado_en, borrado)
         SELECT DISTINCT ON (id) id, $1, tipo, centimos, categoria, metodo, origen,
                                  comercio, nota, fecha, huella, actualizado_en, borrado
         FROM UNNEST($2::uuid[], $3::text[], $4::int[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[],
                     $10::timestamptz[], $11::text[], $12::timestamptz[], $13::bool[])
           AS n (id, tipo, centimos, categoria, metodo, origen, comercio, nota, fecha, huella, actualizado_en, borrado)
         ORDER BY id, actualizado_en DESC
         ON CONFLICT (id) DO UPDATE SET
            tipo = EXCLUDED.tipo, centimos = EXCLUDED.centimos, categoria = EXCLUDED.categoria,
            metodo = EXCLUDED.metodo, origen = EXCLUDED.origen, comercio = EXCLUDED.comercio,
            nota = EXCLUDED.nota, fecha = EXCLUDED.fecha, huella = EXCLUDED.huella,
            actualizado_en = EXCLUDED.actualizado_en, borrado = EXCLUDED.borrado,
            version = nextval('movimientos_version')
         WHERE movimientos.usuario_id = EXCLUDED.usuario_id
           AND EXCLUDED.actualizado_en > movimientos.actualizado_en
         RETURNING id",
    )
    .bind(usuario_id)
    .bind(&ids)
    .bind(columna(cambios, |m| m.tipo.as_str()))
    .bind(columna(cambios, |m| m.centimos))
    .bind(columna(cambios, |m| m.categoria.as_str()))
    .bind(columna(cambios, |m| m.metodo.as_str()))
    .bind(columna(cambios, |m| m.origen.as_str()))
    .bind(columna(cambios, |m| m.comercio.as_deref()))
    .bind(columna(cambios, |m| m.nota.as_deref()))
    .bind(columna(cambios, |m| m.fecha))
    .bind(columna(cambios, |m| m.huella.as_deref()))
    .bind(columna(cambios, |m| m.actualizado_en))
    .bind(columna(cambios, |m| m.borrado))
    .fetch_all(&mut *tx)
    .await?;
    // Si una perdió contra otra más nueva, la ganadora vuelve a salir para que ese celular la reciba
    if guardados.len() < ids.len() {
        sqlx::query(
            "UPDATE movimientos SET version = nextval('movimientos_version')
             WHERE usuario_id = $1 AND id = ANY($2) AND id <> ALL($3)",
        )
        .bind(usuario_id)
        .bind(&ids)
        .bind(&guardados)
        .execute(&mut *tx)
        .await?;
    }
    Ok(())
}

/// POST /sync: guarda los cambios del celular (gana el `actualizado_en` más reciente)
/// y devuelve los que el celular aún no tiene, desde su cursor.
pub async fn sync(
    State(e): State<Estado>,
    s: Sesion,
    Json(p): Json<Pedido>,
) -> Result<Json<Respuesta>, StatusCode> {
    if p.cambios.len() > MAX_CAMBIOS || !p.cambios.iter().all(valido) {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }

    // lo más común es solo bajar: sin cambios no hace falta abrir una transacción
    if !p.cambios.is_empty() {
        let mut tx = e.db.begin().await.map_err(error_db)?;
        // Las subidas de un mismo usuario van de a una: si dos celulares suben a la vez, las versiones se
        // confirman en orden y ninguno se salta una fila al leer desde su cursor
        sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))")
            .bind(s.usuario_id)
            .execute(&mut *tx)
            .await
            .map_err(error_db)?;
        guardar(&mut tx, s.usuario_id, &p.cambios)
            .await
            .map_err(error_db)?;
        tx.commit().await.map_err(error_db)?;
    }

    let cambios: Vec<Movimiento> = sqlx::query_as(
        "SELECT id, tipo, centimos, categoria, metodo, origen, comercio, nota, fecha, huella,
                actualizado_en, borrado, version
         FROM movimientos WHERE usuario_id = $1 AND version > $2
         ORDER BY version LIMIT $3",
    )
    .bind(s.usuario_id)
    .bind(p.cursor)
    .bind(PAGINA)
    .fetch_all(&e.db)
    .await
    .map_err(error_db)?;
    let cursor = cambios.last().map_or(p.cursor, |m| m.version);
    Ok(Json(Respuesta {
        cambios,
        cursor,
        usuario: s.usuario_id,
    }))
}
