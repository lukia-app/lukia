mod archivo;
mod auth;
mod chat;
mod ia;
mod sync;

use std::sync::Arc;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::StatusCode,
    routing::{delete, get, post},
};
use sqlx::PgPool;

#[derive(Clone)]
pub struct Estado {
    pub db: PgPool,
    pub google: Arc<auth::Google>,
    pub ia: Arc<ia::Ia>,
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
        .route("/sync", post(sync::sync))
        .route("/ia/interpretar", post(ia::interpretar))
        .route("/ia/categorizar", post(ia::categorizar))
        .route("/ia/chat", post(chat::chat))
        .route(
            "/ia/archivo",
            post(archivo::archivo).layer(DefaultBodyLimit::max(archivo::MAX_CUERPO)),
        )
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
        ia: Arc::new(ia::Ia::desde_entorno()),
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
            ia: Arc::new(ia::Ia::Falsa),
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
        let vacio = json!({ "cambios": [], "cursor": 0 });
        assert_eq!(
            pedir(&app, "POST", "/sync", None, Some(vacio)).await.0,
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

    const ID: &str = "7b0c1f3e-4a5d-4e6f-8a9b-0c1d2e3f4a5b";

    fn gasto(categoria: &str, actualizado_en: &str) -> Value {
        json!({
            "id": ID, "tipo": "gasto", "centimos": 850, "categoria": categoria,
            "metodo": "efectivo", "origen": "manual", "comercio": null, "nota": "menú",
            "fecha": "2026-12-01T17:00:00.000Z", "huella": null,
            "actualizado_en": actualizado_en, "borrado": false
        })
    }

    async fn sync(app: &Router, token: &str, cambios: Value, cursor: i64) -> (StatusCode, Value) {
        let cuerpo = json!({ "cambios": cambios, "cursor": cursor });
        pedir(app, "POST", "/sync", Some(token), Some(cuerpo)).await
    }

    /// Sube un solo gasto con esa categoría y fecha de edición.
    async fn subir(
        app: &Router,
        token: &str,
        categoria: &str,
        actualizado_en: &str,
    ) -> (StatusCode, Value) {
        sync(app, token, json!([gasto(categoria, actualizado_en)]), 0).await
    }

    #[sqlx::test]
    async fn sync_sube_y_otro_celular_lo_baja(db: PgPool) {
        let app = probar(db);
        let cel1 = entrar(&app, "ana").await;
        let cel2 = entrar(&app, "ana").await;
        let (s, r) = subir(&app, &cel1, "Salidas", "2026-12-01T17:00:00.000Z").await;
        assert_eq!(s, StatusCode::OK);
        let cursor = r["cursor"].as_i64().unwrap();
        assert!(cursor > 0);
        assert!(r["usuario"].is_string());

        let (_, r) = sync(&app, &cel2, json!([]), 0).await;
        assert_eq!(r["cambios"][0]["categoria"], "Salidas");
        assert_eq!(r["cambios"][0]["nota"], "menú");
        assert!(r["cambios"][0].get("version").is_none());
        // desde el cursor ya no llega nada repetido
        let (_, r) = sync(&app, &cel2, json!([]), cursor).await;
        assert_eq!(r["cambios"], json!([]));
        assert_eq!(r["cursor"], cursor);
    }

    #[sqlx::test]
    async fn sync_gana_el_cambio_mas_reciente(db: PgPool) {
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let (_, r) = subir(&app, &t, "Salidas", "2026-12-01T18:00:00Z").await;
        let cursor = r["cursor"].as_i64().unwrap();
        // un cambio más viejo que llega tarde no pisa al nuevo, y ese celular recibe la ganadora
        let viejo = json!([gasto("Compras", "2026-12-01T17:00:00Z")]);
        let (_, r) = sync(&app, &t, viejo, cursor).await;
        assert_eq!(r["cambios"][0]["categoria"], "Salidas");
        let (_, r) = subir(&app, &t, "Compras", "2026-12-01T19:00:00Z").await;
        assert_eq!(r["cambios"][0]["categoria"], "Compras");
        assert_eq!(r["cambios"].as_array().unwrap().len(), 1);
    }

    #[sqlx::test]
    async fn sync_no_muestra_ni_pisa_lo_de_otro(db: PgPool) {
        let app = probar(db);
        let ana = entrar(&app, "ana").await;
        let beto = entrar(&app, "beto").await;
        subir(&app, &ana, "Salidas", "2026-12-01T17:00:00Z").await;

        let (s, r) = subir(&app, &beto, "Compras", "2030-01-01T00:00:00Z").await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(r["cambios"], json!([]));
        let (_, r) = sync(&app, &ana, json!([]), 0).await;
        assert_eq!(r["cambios"][0]["categoria"], "Salidas");
    }

    #[sqlx::test]
    async fn sync_rechaza_datos_invalidos(db: PgPool) {
        let app = probar(db.clone());
        let t = entrar(&app, "ana").await;
        let malos = [
            ("tipo", json!("regalo")),
            ("metodo", json!("bitcoin")),
            ("centimos", json!(0)),
            ("centimos", json!(-5)),
            ("categoria", json!("")),
            ("nota", json!("x".repeat(501))),
            ("fecha", json!("ayer")),
        ];
        for (campo, valor) in malos {
            let mut m = gasto("Salidas", "2026-12-01T17:00:00Z");
            m[campo] = valor;
            assert_eq!(
                sync(&app, &t, json!([m]), 0).await.0,
                StatusCode::UNPROCESSABLE_ENTITY,
                "{campo}"
            );
        }
        let muchos: Vec<Value> = (0..501)
            .map(|_| gasto("Salidas", "2026-12-01T17:00:00Z"))
            .collect();
        assert_eq!(
            sync(&app, &t, json!(muchos), 0).await.0,
            StatusCode::UNPROCESSABLE_ENTITY
        );
        assert_eq!(contar(&db, "movimientos").await, 0);
    }

    #[sqlx::test]
    async fn borrar_cuenta_borra_sus_movimientos(db: PgPool) {
        let app = probar(db.clone());
        let t = entrar(&app, "ana").await;
        subir(&app, &t, "Salidas", "2026-12-01T17:00:00Z").await;
        assert_eq!(contar(&db, "movimientos").await, 1);
        pedir(&app, "DELETE", "/cuenta", Some(&t), None).await;
        assert_eq!(contar(&db, "movimientos").await, 0);
    }

    async fn interpretar(app: &Router, token: Option<&str>, texto: &str) -> (StatusCode, Value) {
        let cuerpo = json!({ "texto": texto });
        pedir(app, "POST", "/ia/interpretar", token, Some(cuerpo)).await
    }

    #[sqlx::test]
    async fn interpretar_devuelve_el_contrato(db: PgPool) {
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let (s, r) = interpretar(&app, Some(&t), "menu 8 lucas efectivo").await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(
            r,
            json!({ "tipo": "gasto", "centimos": 800, "categoria": "Comida y menú",
                    "metodo": "efectivo", "nota": null })
        );
        assert_eq!(
            interpretar(&app, None, "menu 8").await.0,
            StatusCode::UNAUTHORIZED
        );
        for malo in ["x".repeat(201), "   ".into()] {
            assert_eq!(
                interpretar(&app, Some(&t), &malo).await.0,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        // 200 letras sí entran
        assert_eq!(
            interpretar(&app, Some(&t), &"x".repeat(200)).await.0,
            StatusCode::OK
        );
    }

    #[sqlx::test]
    async fn interpretar_tiene_tope_diario_y_las_fallas_cuentan(db: PgPool) {
        let app = probar(db);
        let ana = entrar(&app, "ana").await;
        assert_eq!(
            interpretar(&app, Some(&ana), "esto falla").await.0,
            StatusCode::SERVICE_UNAVAILABLE
        );
        for _ in 0..19 {
            assert_eq!(
                interpretar(&app, Some(&ana), "menu 8").await.0,
                StatusCode::OK
            );
        }
        assert_eq!(
            interpretar(&app, Some(&ana), "menu 8").await.0,
            StatusCode::TOO_MANY_REQUESTS
        );
        // el tope es por usuario
        let beto = entrar(&app, "beto").await;
        assert_eq!(
            interpretar(&app, Some(&beto), "menu 8").await.0,
            StatusCode::OK
        );
    }

    async fn categorizar(app: &Router, token: &str, comercios: Value) -> (StatusCode, Value) {
        let cuerpo = json!({ "comercios": comercios });
        pedir(app, "POST", "/ia/categorizar", Some(token), Some(cuerpo)).await
    }

    #[sqlx::test]
    async fn categorizar_usa_la_cache_y_pregunta_solo_lo_que_falta(db: PgPool) {
        let app = probar(db.clone());
        let t = entrar(&app, "ana").await;
        sqlx::query("INSERT INTO comercio_categoria VALUES ('UBER TRIP', 'Pasajes')")
            .execute(&db)
            .await
            .unwrap();
        let (s, r) = categorizar(&app, &t, json!(["uber trip", " Tambo ", "TAMBO"])).await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(
            r,
            json!({ "categorias": ["Pasajes", "Comida y menú", "Comida y menú"] })
        );
        // lo nuevo quedó en la caché y lo de la caché no gasta cupo
        assert_eq!(contar(&db, "comercio_categoria").await, 2);
        let llamadas =
            || sqlx::query_scalar::<_, i32>("SELECT llamadas FROM uso_ia").fetch_one(&db);
        assert_eq!(llamadas().await.unwrap(), 1);
        categorizar(&app, &t, json!(["TAMBO"])).await;
        assert_eq!(llamadas().await.unwrap(), 1);
    }

    #[sqlx::test]
    async fn categorizar_sin_ia_devuelve_null_y_valida(db: PgPool) {
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let (s, r) = categorizar(&app, &t, json!(["FALLA SAC"])).await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(r, json!({ "categorias": [null] }));
        let veintiuno: Vec<String> = (0..21).map(|i| format!("C{i}")).collect();
        for malo in [
            json!([]),
            json!(["  "]),
            json!(["x".repeat(61)]),
            json!(veintiuno),
        ] {
            assert_eq!(
                categorizar(&app, &t, malo).await.0,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
    }

    async fn chat(app: &Router, token: &str, mensajes: Value) -> (StatusCode, Value) {
        let cuerpo = json!({ "mensajes": mensajes, "contexto": "perfil: vacío" });
        pedir(app, "POST", "/ia/chat", Some(token), Some(cuerpo)).await
    }

    #[sqlx::test]
    async fn chat_devuelve_el_contrato_y_valida(db: PgPool) {
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let (s, r) = chat(&app, &t, json!([{ "rol": "u", "texto": "hola" }])).await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(
            r,
            json!({ "texto": "¡Hola! Soy Lukia.",
                    "acciones": [{ "tipo": "grafico", "grafico": "categorias" }] })
        );
        let trece: Vec<Value> = (0..13)
            .map(|_| json!({ "rol": "u", "texto": "hola" }))
            .collect();
        for malo in [
            json!([]),
            json!([{ "rol": "l", "texto": "hola" }]),
            json!([{ "rol": "x", "texto": "hola" }]),
            json!([{ "rol": "u", "texto": "  " }]),
            json!([{ "rol": "u", "texto": "x".repeat(601) }]),
            json!(trece),
            json!([{ "rol": "l", "texto": "x".repeat(1281) }, { "rol": "u", "texto": "hola" }]),
        ] {
            assert_eq!(
                chat(&app, &t, malo).await.0,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        // una respuesta larga de Lukia, con sus marcas de gráficos, vuelve en la historia sin romper el chat
        let larga =
            json!([{ "rol": "l", "texto": "x".repeat(1280) }, { "rol": "u", "texto": "hola" }]);
        assert_eq!(chat(&app, &t, larga).await.0, StatusCode::OK);
        let cuerpo =
            json!({ "mensajes": [{ "rol": "u", "texto": "hola" }], "contexto": "x".repeat(3001) });
        assert_eq!(
            pedir(&app, "POST", "/ia/chat", Some(&t), Some(cuerpo))
                .await
                .0,
            StatusCode::UNPROCESSABLE_ENTITY
        );
        // el texto de un archivo subido: hasta 6000 letras
        let hola = json!([{ "rol": "u", "texto": "¿qué dice mi estado de cuenta?" }]);
        for (archivo, estado) in [
            ("ñ".repeat(6000), StatusCode::OK),
            ("ñ".repeat(6001), StatusCode::UNPROCESSABLE_ENTITY),
        ] {
            let cuerpo = json!({ "mensajes": hola, "contexto": "", "archivo": archivo });
            assert_eq!(
                pedir(&app, "POST", "/ia/chat", Some(&t), Some(cuerpo))
                    .await
                    .0,
                estado
            );
        }
        assert_eq!(
            chat(&app, &t, json!([{ "rol": "u", "texto": "esto falla" }]))
                .await
                .0,
            StatusCode::SERVICE_UNAVAILABLE
        );
    }

    #[sqlx::test]
    async fn chat_tiene_su_propio_tope(db: PgPool) {
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let hola = json!([{ "rol": "u", "texto": "hola" }]);
        for _ in 0..40 {
            assert_eq!(chat(&app, &t, hola.clone()).await.0, StatusCode::OK);
        }
        assert_eq!(chat(&app, &t, hola).await.0, StatusCode::TOO_MANY_REQUESTS);
        // anotar efectivo sigue con su cupo
        assert_eq!(
            interpretar(&app, Some(&t), "menu 8").await.0,
            StatusCode::OK
        );
    }

    async fn subir_archivo(app: &Router, token: &str, cuerpo: Value) -> (StatusCode, Value) {
        pedir(app, "POST", "/ia/archivo", Some(token), Some(cuerpo)).await
    }

    fn base64(bytes: &[u8]) -> String {
        use base64::Engine;
        base64::engine::general_purpose::STANDARD.encode(bytes)
    }

    #[sqlx::test]
    async fn archivo_lee_pdfs_con_y_sin_clave(db: PgPool) {
        if std::process::Command::new("pdftotext")
            .arg("-v")
            .output()
            .is_err()
        {
            eprintln!("falta pdftotext (poppler-utils): no se prueban los PDF");
            return;
        }
        let app = probar(db);
        let t = entrar(&app, "ana").await;
        let pdf = |bytes: &[u8], clave: Option<&str>| json!({ "tipo": "pdf", "datos": base64(bytes), "clave": clave });
        let plano = include_bytes!("../pruebas/plano.pdf");
        let (s, r) = subir_archivo(&app, &t, pdf(plano, None)).await;
        assert_eq!(s, StatusCode::OK);
        // la IA falsa saca 3 movimientos que sí están en el PDF (y uno inventado que se cae)
        assert_eq!(
            r["texto"],
            "Movimientos del archivo (3):\n03/12 Tambo San Isidro - S/ 12.50\n05/12 Uber - S/ 18.90\n10/12 Yape de Juan + S/ 150.00\nTotal que salió: S/ 31.40\nTotal que entró: S/ 150.00\nEl gasto más grande: 05/12 Uber S/ 18.90"
        );
        // con clave (12345678): sin ella o mala pide la clave
        let clave = include_bytes!("../pruebas/clave.pdf");
        for mala in [None, Some("999")] {
            assert_eq!(
                subir_archivo(&app, &t, pdf(clave, mala)).await,
                (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    json!({ "error": "clave" })
                )
            );
        }
        let (s, r) = subir_archivo(&app, &t, pdf(clave, Some("12345678"))).await;
        assert_eq!(s, StatusCode::OK);
        assert!(
            r["texto"]
                .as_str()
                .unwrap()
                .contains("Total que salió: S/ 31.40")
        );
        // escaneado (sin texto) o que no es un PDF
        let vacio = include_bytes!("../pruebas/vacio.pdf");
        for malo in [&vacio[..], b"no soy un pdf"] {
            assert_eq!(
                subir_archivo(&app, &t, pdf(malo, None)).await,
                (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    json!({ "error": "ilegible" })
                )
            );
        }
        // no deja archivos temporales
        let quedan = std::fs::read_dir(std::env::temp_dir())
            .unwrap()
            .filter(|f| {
                let nombre = f.as_ref().unwrap().file_name();
                let nombre = nombre.to_string_lossy();
                nombre.starts_with("lukia-") && nombre.ends_with(".pdf")
            })
            .count();
        assert_eq!(quedan, 0);
    }

    #[sqlx::test]
    async fn archivo_transcribe_imagenes_y_cuenta_en_el_chat(db: PgPool) {
        let app = probar(db.clone());
        let t = entrar(&app, "ana").await;
        let imagen = |bytes: &[u8]| json!({ "tipo": "imagen", "datos": base64(bytes) });
        let (s, r) = subir_archivo(&app, &t, imagen(b"\xFF\xD8\xFFfoto")).await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(
            r["texto"],
            "Movimientos del archivo (1):\n03/12 Tambo San Isidro - S/ 12.50\nTotal que salió: S/ 12.50\nTotal que entró: S/ 0.00\nEl gasto más grande: 03/12 Tambo San Isidro S/ 12.50"
        );
        // sin movimientos (no es un estado de cuenta): vuelve el texto tal cual
        let (s, r) = subir_archivo(&app, &t, imagen(b"\xFF\xD8\xFFgato")).await;
        assert_eq!(s, StatusCode::OK);
        assert_eq!(
            r,
            json!({ "texto": "Es la foto de un gato, no un documento de plata." })
        );
        // png también; más de 2 MB entra (el tope de esta ruta es 10 MB)
        let mut grande = b"\x89PNG".to_vec();
        grande.resize(3 * 1024 * 1024, b'x');
        assert_eq!(
            subir_archivo(&app, &t, imagen(&grande)).await.0,
            StatusCode::OK
        );
        let mut enorme = b"\x89PNG".to_vec();
        enorme.resize(8 * 1024 * 1024, b'x');
        assert_eq!(
            subir_archivo(&app, &t, imagen(&enorme)).await.0,
            StatusCode::PAYLOAD_TOO_LARGE
        );
        let ilegible = (
            StatusCode::UNPROCESSABLE_ENTITY,
            json!({ "error": "ilegible" }),
        );
        assert_eq!(
            subir_archivo(&app, &t, imagen(b"\xFF\xD8\xFFborroso")).await,
            ilegible
        );
        // otro formato, vacío o base64 malo: ni llega a la IA
        assert_eq!(subir_archivo(&app, &t, imagen(b"GIF89a")).await, ilegible);
        assert_eq!(subir_archivo(&app, &t, imagen(b"")).await, ilegible);
        let malo = json!({ "tipo": "imagen", "datos": "%%%" });
        assert_eq!(subir_archivo(&app, &t, malo).await, ilegible);
        assert_eq!(
            subir_archivo(&app, &t, imagen(b"\xFF\xD8\xFFfalla"))
                .await
                .0,
            StatusCode::SERVICE_UNAVAILABLE
        );
        // gasta del cupo del chat: 5 de arriba llegaron a la IA (las malas no cuentan)
        let chat_usado = sqlx::query_scalar::<_, i32>("SELECT chat FROM uso_ia")
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(chat_usado, 5);
        assert_eq!(
            pedir(
                &app,
                "POST",
                "/ia/archivo",
                None,
                Some(imagen(b"\xFF\xD8\xFF"))
            )
            .await
            .0,
            StatusCode::UNAUTHORIZED
        );
    }
}
