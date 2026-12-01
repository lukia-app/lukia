mod auth;

use std::sync::Arc;

use axum::{
    Router,
    http::StatusCode,
    routing::{delete, get, post},
};
use sqlx::PgPool;

#[derive(Clone)]
pub struct Estado {
    pub db: PgPool,
    pub google: Arc<auth::Google>,
}

/// Errores de la base: se anotan en el log y el celular solo ve un 500.
pub fn error_db(e: sqlx::Error) -> StatusCode {
    eprintln!("db: {e}");
    StatusCode::INTERNAL_SERVER_ERROR
}

async fn health() -> &'static str {
    "ok"
}

fn app(estado: Estado) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/auth/google", post(auth::login))
        .route("/sesion", delete(auth::cerrar_sesion))
        .route("/cuenta", delete(auth::borrar_cuenta))
        .with_state(estado)
}

fn variable(nombre: &str) -> String {
    std::env::var(nombre).unwrap_or_else(|_| panic!("falta la variable {nombre}"))
}

#[tokio::main]
async fn main() {
    let db = PgPool::connect(&variable("DATABASE_URL"))
        .await
        .expect("no se pudo conectar a Postgres");
    sqlx::migrate!()
        .run(&db)
        .await
        .expect("fallaron las migraciones");
    let google = auth::Google::Real {
        client_id: variable("GOOGLE_CLIENT_ID"),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .unwrap(),
    };

    // Cloud Run y Koyeb pasan el puerto en PORT
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}"))
        .await
        .unwrap();
    let estado = Estado {
        db,
        google: Arc::new(google),
    };
    axum::serve(listener, app(estado)).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use http_body_util::BodyExt;
    use serde_json::{Value, json};
    use tower::ServiceExt;

    fn probar(db: PgPool) -> Router {
        app(Estado {
            db,
            google: Arc::new(auth::Google::Falso),
        })
    }

    async fn pedir(
        app: &Router,
        metodo: &str,
        ruta: &str,
        token: Option<&str>,
        cuerpo: Option<Value>,
    ) -> (StatusCode, Value) {
        let mut req = Request::builder().method(metodo).uri(ruta);
        if let Some(t) = token {
            req = req.header("authorization", format!("Bearer {t}"));
        }
        let body = match cuerpo {
            Some(c) => {
                req = req.header("content-type", "application/json");
                Body::from(c.to_string())
            }
            None => Body::empty(),
        };
        let res = app.clone().oneshot(req.body(body).unwrap()).await.unwrap();
        let status = res.status();
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    async fn entrar(app: &Router, sub: &str) -> String {
        let (s, r) = pedir(
            app,
            "POST",
            "/auth/google",
            None,
            Some(json!({ "id_token": format!("valido:{sub}") })),
        )
        .await;
        assert_eq!(s, StatusCode::OK);
        r["token"].as_str().unwrap().to_owned()
    }

    async fn contar(db: &PgPool, tabla: &str) -> i64 {
        sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT count(*) FROM {tabla}")))
            .fetch_one(db)
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn health_responde_ok() {
        assert_eq!(health().await, "ok");
    }

    #[sqlx::test]
    async fn login_crea_usuario_una_sola_vez(db: PgPool) {
        let app = probar(db.clone());
        let t1 = entrar(&app, "ana").await;
        let t2 = entrar(&app, "ana").await;
        assert_ne!(t1, t2);
        assert_eq!(contar(&db, "usuarios").await, 1);
        assert_eq!(contar(&db, "sesiones").await, 2);
    }

    #[sqlx::test]
    async fn token_de_google_falso_da_401(db: PgPool) {
        let app = probar(db.clone());
        let (s, _) = pedir(
            &app,
            "POST",
            "/auth/google",
            None,
            Some(json!({ "id_token": "inventado" })),
        )
        .await;
        assert_eq!(s, StatusCode::UNAUTHORIZED);
        assert_eq!(contar(&db, "usuarios").await, 0);
    }

    #[sqlx::test]
    async fn rutas_protegidas_piden_token_valido(db: PgPool) {
        let app = probar(db);
        assert_eq!(
            pedir(&app, "DELETE", "/cuenta", None, None).await.0,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            pedir(&app, "DELETE", "/cuenta", Some("otro"), None).await.0,
            StatusCode::UNAUTHORIZED
        );
    }

    #[sqlx::test]
    async fn cerrar_sesion_invalida_solo_ese_token(db: PgPool) {
        let app = probar(db);
        let t1 = entrar(&app, "ana").await;
        let t2 = entrar(&app, "ana").await;
        assert_eq!(
            pedir(&app, "DELETE", "/sesion", Some(&t1), None).await.0,
            StatusCode::NO_CONTENT
        );
        assert_eq!(
            pedir(&app, "DELETE", "/sesion", Some(&t1), None).await.0,
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            pedir(&app, "DELETE", "/sesion", Some(&t2), None).await.0,
            StatusCode::NO_CONTENT
        );
    }

    #[sqlx::test]
    async fn borrar_cuenta_borra_usuario_y_sesiones(db: PgPool) {
        let app = probar(db.clone());
        let t = entrar(&app, "ana").await;
        entrar(&app, "beto").await;
        assert_eq!(
            pedir(&app, "DELETE", "/cuenta", Some(&t), None).await.0,
            StatusCode::NO_CONTENT
        );
        assert_eq!(
            pedir(&app, "DELETE", "/cuenta", Some(&t), None).await.0,
            StatusCode::UNAUTHORIZED
        );
        // solo queda beto con su sesión
        assert_eq!(contar(&db, "usuarios").await, 1);
        assert_eq!(contar(&db, "sesiones").await, 1);
    }
}
