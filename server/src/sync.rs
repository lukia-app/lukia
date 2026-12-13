use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Datelike, Utc};
use serde::{Deserialize, Serialize};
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
        // shortcut: una consulta por fila; con lotes grandes, pasar a UNNEST
        for m in &p.cambios {
            // El WHERE impide pisar filas de otro usuario y cambios más nuevos
            let guardado = sqlx::query(
                "INSERT INTO movimientos (id, usuario_id, tipo, centimos, categoria, metodo, origen,
                                          comercio, nota, fecha, huella, actualizado_en, borrado)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                 ON CONFLICT (id) DO UPDATE SET
                    tipo = EXCLUDED.tipo, centimos = EXCLUDED.centimos, categoria = EXCLUDED.categoria,
                    metodo = EXCLUDED.metodo, origen = EXCLUDED.origen, comercio = EXCLUDED.comercio,
                    nota = EXCLUDED.nota, fecha = EXCLUDED.fecha, huella = EXCLUDED.huella,
                    actualizado_en = EXCLUDED.actualizado_en, borrado = EXCLUDED.borrado,
                    version = nextval('movimientos_version')
                 WHERE movimientos.usuario_id = EXCLUDED.usuario_id
                   AND EXCLUDED.actualizado_en > movimientos.actualizado_en",
            )
            .bind(m.id)
            .bind(s.usuario_id)
            .bind(&m.tipo)
            .bind(m.centimos)
            .bind(&m.categoria)
            .bind(&m.metodo)
            .bind(&m.origen)
            .bind(&m.comercio)
            .bind(&m.nota)
            .bind(m.fecha)
            .bind(&m.huella)
            .bind(m.actualizado_en)
            .bind(m.borrado)
            .execute(&mut *tx)
            .await
            .map_err(error_db)?
            .rows_affected();
            // Si perdió contra uno más nuevo, la ganadora vuelve a salir para que ese celular la reciba
            if guardado == 0 {
                sqlx::query(
                    "UPDATE movimientos SET version = nextval('movimientos_version')
                     WHERE id = $1 AND usuario_id = $2",
                )
                .bind(m.id)
                .bind(s.usuario_id)
                .execute(&mut *tx)
                .await
                .map_err(error_db)?;
            }
        }
        tx.commit().await.map_err(error_db)?;
    }

    // shortcut: si dos celulares del mismo usuario sincronizan a la vez, uno podría saltarse una fila
    // (las versiones se confirman fuera de orden); si pasa, leer solo hasta pg_snapshot_xmin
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
