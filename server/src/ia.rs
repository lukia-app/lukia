use std::time::Duration;

use axum::{Json, extract::State, http::StatusCode};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{Estado, auth::Sesion, error_db, sync::corto};

const LIMITE_DIARIO: i32 = 20;
const MAX_TEXTO: usize = 200;
const POR_PROVEEDOR: Duration = Duration::from_secs(6);
const TOPE_CADENA: Duration = Duration::from_secs(13);

/// Siempre igual, byte a byte: así los proveedores pueden reutilizar su caché del prompt.
const SISTEMA: &str = r#"Convierte la frase de un universitario peruano sobre plata a json con las claves t s k m n.
luca=mango=sol; "8 con 50"=8.50; "luca y media"=1.50.
t: g gasto | i ingreso. s: monto en soles como texto ("8.50") o null. k: categoría. m: efectivo|yape|plin|tarjeta|otro (efectivo si no dice). n: nota de 1 a 3 palabras o null.
k si t=g: comida pasajes universidad celular salidas compras salud personas otros
k si t=i: mesada cachuelo devolucion otros
Ejemplo: menu 8 lucas -> {"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}"#;

/// Un servicio de IA compatible con OpenAI (chat/completions).
pub struct Proveedor {
    pub nombre: &'static str,
    /// Endpoint chat/completions completo
    pub url: String,
    pub clave: String,
    pub modelo: String,
    /// Se mezcla en el cuerpo: cada proveedor apaga el "pensar" a su manera
    pub extra: Value,
}

/// Quién interpreta las frases. En las pruebas se usa una falsa para no depender de internet.
pub enum Ia {
    /// Se prueban en orden hasta que uno dé una respuesta válida
    Real {
        proveedores: Vec<Proveedor>,
        http: reqwest::Client,
    },
    #[cfg(test)]
    Falsa,
}

#[derive(Deserialize, Serialize, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Metodo {
    Efectivo,
    Yape,
    Plin,
    Tarjeta,
    Otro,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Tipo {
    G,
    I,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Categoria {
    Comida,
    Pasajes,
    Universidad,
    Celular,
    Salidas,
    Compras,
    Salud,
    Personas,
    Otros,
    Mesada,
    Cachuelo,
    Devolucion,
}

/// Lo que devuelve la IA, con claves de una letra para gastar menos tokens.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Salida {
    t: Tipo,
    s: Option<String>,
    k: Categoria,
    m: Metodo,
    n: Option<String>,
}

/// Lo que ve la app: `categoria` ya con los nombres que guarda la app.
#[derive(Serialize, Debug, PartialEq)]
pub struct Interpretacion {
    pub tipo: &'static str,
    pub centimos: Option<i32>,
    pub categoria: &'static str,
    pub metodo: Metodo,
    pub nota: Option<String>,
}

/// Céntimos con la misma regla que `leerMonto` de la app: `^\d{1,6}([.,]\d{1,2})?$` y mayor que 0.
fn leer_monto(texto: &str) -> Option<i32> {
    let t = texto.trim();
    let (entero, decimal) = match t.split_once(['.', ',']) {
        Some(partes) => partes,
        None => (t, "0"),
    };
    let digitos =
        |x: &str, max: usize| (1..=max).contains(&x.len()) && x.bytes().all(|b| b.is_ascii_digit());
    if !digitos(entero, 6) || !digitos(decimal, 2) {
        return None;
    }
    let centimos =
        entero.parse::<i32>().ok()? * 100 + format!("{decimal:0<2}").parse::<i32>().ok()?;
    (centimos > 0).then_some(centimos)
}

/// Los montos que el usuario escribió con dígitos: "8.50", "8,50" y "8 con 50".
fn montos_de(frase: &str) -> Vec<i32> {
    let numeros: Vec<i32> = frase
        .split(|c: char| !(c.is_ascii_digit() || c == '.' || c == ','))
        .map(|t| t.trim_matches(['.', ',']))
        // "1,200" no es un monto con decimales: se lee como 1200
        .filter_map(|t| leer_monto(t).or_else(|| leer_monto(&t.replace(['.', ','], ""))))
        .collect();
    let mut montos = numeros.clone();
    // "8 con 50", "8 lucas con 50": dos enteros seguidos pueden ser soles y céntimos
    for w in numeros.windows(2) {
        if w[0] % 100 == 0 && w[1] % 100 == 0 && w[1] < 10_000 {
            montos.push(w[0] + w[1] / 100);
        }
    }
    // "8 y medio", "8 lucas y media"
    if frase.to_lowercase().contains("medi") {
        montos.extend(numeros.iter().filter(|n| *n % 100 == 0).map(|n| n + 50));
    }
    montos
}

/// Revisa la respuesta de la IA. `None` si no vale: se pasa al siguiente proveedor.
fn validar(frase: &str, contenido: &str) -> Option<Interpretacion> {
    let s: Salida = serde_json::from_str(contenido).ok()?;
    let centimos = match &s.s {
        Some(m) => Some(leer_monto(m)?),
        None => None,
    };
    // Antiinvento: si el usuario escribió números, el monto tiene que ser uno de ellos
    if let Some(c) = centimos
        && frase.bytes().any(|b| b.is_ascii_digit())
        && !montos_de(frase).contains(&c)
    {
        return None;
    }
    if s.n.as_deref().is_some_and(|n| !corto(n, 40)) {
        return None;
    }
    use Categoria::*;
    let (tipo, categoria) = match (s.t, s.k) {
        (Tipo::G, Comida) => ("gasto", "Comida y menú"),
        (Tipo::G, Pasajes) => ("gasto", "Pasajes"),
        (Tipo::G, Universidad) => ("gasto", "Universidad"),
        (Tipo::G, Celular) => ("gasto", "Celular e internet"),
        (Tipo::G, Salidas) => ("gasto", "Salidas"),
        (Tipo::G, Compras) => ("gasto", "Compras"),
        (Tipo::G, Salud) => ("gasto", "Salud"),
        (Tipo::G, Personas) => ("gasto", "Yape a personas"),
        (Tipo::G, Otros) => ("gasto", "Otros"),
        (Tipo::I, Mesada) => ("ingreso", "Mesada o propina"),
        (Tipo::I, Cachuelo) => ("ingreso", "Cachuelo o trabajo"),
        (Tipo::I, Devolucion) => ("ingreso", "Me devolvieron"),
        (Tipo::I, Otros) => ("ingreso", "Otros ingresos"),
        _ => return None,
    };
    Some(Interpretacion {
        tipo,
        centimos,
        categoria,
        metodo: s.m,
        nota: s.n.filter(|n| !n.trim().is_empty()),
    })
}

#[derive(Deserialize)]
struct Chat {
    choices: Vec<Opcion>,
}

#[derive(Deserialize)]
struct Opcion {
    finish_reason: Option<String>,
    message: Mensaje,
}

#[derive(Deserialize)]
struct Mensaje {
    content: Option<String>,
}

impl Proveedor {
    /// El error es el motivo para el log: nunca lleva la clave ni el texto del usuario.
    async fn pedir(&self, http: &reqwest::Client, texto: &str) -> Result<Interpretacion, String> {
        let mut cuerpo = json!({
            "model": self.modelo,
            "messages": [
                { "role": "system", "content": SISTEMA },
                { "role": "user", "content": texto },
            ],
            "temperature": 0,
            "max_tokens": 60,
            "stream": false,
            "response_format": { "type": "json_object" },
        });
        if let (Some(c), Some(extra)) = (cuerpo.as_object_mut(), self.extra.as_object()) {
            c.extend(extra.clone());
        }
        let r = http
            .post(&self.url)
            .bearer_auth(&self.clave)
            .json(&cuerpo)
            .send()
            .await
            .map_err(|e| {
                if e.is_timeout() {
                    "tiempo agotado".into()
                } else {
                    e.without_url().to_string()
                }
            })?;
        if !r.status().is_success() {
            return Err(format!("respondió {}", r.status()));
        }
        let chat: Chat = r
            .json()
            .await
            .map_err(|e| format!("respuesta rara: {}", e.without_url()))?;
        let opcion = chat.choices.into_iter().next().ok_or("sin choices")?;
        if opcion.finish_reason.as_deref() != Some("stop") {
            return Err(format!("finish_reason {:?}", opcion.finish_reason));
        }
        let contenido = opcion.message.content.unwrap_or_default();
        if contenido.trim().is_empty() {
            return Err("contenido vacío".into());
        }
        validar(texto, &contenido).ok_or_else(|| "json que no pasa la validación".into())
    }
}

impl Ia {
    /// Arma los proveedores con las claves que haya en el entorno, en orden de preferencia.
    pub fn desde_entorno() -> Ia {
        let var = |n: &str| std::env::var(n).ok().filter(|v| !v.trim().is_empty());
        let mut proveedores = Vec::new();
        if let Some(clave) = var("ZAI_API_KEY") {
            proveedores.push(Proveedor {
                nombre: "zai",
                url: "https://api.z.ai/api/paas/v4/chat/completions".into(),
                clave,
                modelo: "glm-4.7-flash".into(),
                extra: json!({ "thinking": { "type": "disabled" } }),
            });
        }
        if let (Some(cuenta), Some(clave)) =
            (var("CLOUDFLARE_ACCOUNT_ID"), var("CLOUDFLARE_API_TOKEN"))
        {
            proveedores.push(Proveedor {
                nombre: "cloudflare",
                url: format!(
                    "https://api.cloudflare.com/client/v4/accounts/{cuenta}/ai/v1/chat/completions"
                ),
                clave,
                modelo: "@cf/zai-org/glm-4.7-flash".into(),
                // Sin esto el modelo "piensa" y tarda más de 60 s
                extra: json!({ "chat_template_kwargs": { "enable_thinking": false } }),
            });
        }
        if let Some(clave) = var("DEEPSEEK_API_KEY") {
            proveedores.push(Proveedor {
                nombre: "deepseek",
                url: "https://api.deepseek.com/chat/completions".into(),
                clave,
                modelo: "deepseek-flash".into(),
                extra: json!({ "thinking": { "type": "disabled" } }),
            });
        }
        if proveedores.is_empty() {
            eprintln!("ia: no hay claves de IA; /ia/interpretar responderá 503");
        }
        Ia::Real {
            proveedores,
            http: reqwest::Client::builder()
                .timeout(POR_PROVEEDOR)
                .build()
                .unwrap(),
        }
    }

    /// `None` si ningún proveedor dio una respuesta válida a tiempo.
    pub async fn interpretar(&self, texto: &str) -> Option<Interpretacion> {
        match self {
            Ia::Real { proveedores, http } => {
                let cadena = async {
                    for p in proveedores {
                        match p.pedir(http, texto).await {
                            Ok(r) => return Some(r),
                            Err(motivo) => eprintln!("ia: {} falló: {motivo}", p.nombre),
                        }
                    }
                    None
                };
                tokio::time::timeout(TOPE_CADENA, cadena)
                    .await
                    .unwrap_or_else(|_| {
                        eprintln!("ia: la cadena pasó los {} s", TOPE_CADENA.as_secs());
                        None
                    })
            }
            // En pruebas, una frase con "falla" simula que ningún proveedor respondió
            #[cfg(test)]
            Ia::Falsa => (!texto.contains("falla")).then_some(Interpretacion {
                tipo: "gasto",
                centimos: Some(800),
                categoria: "Comida y menú",
                metodo: Metodo::Efectivo,
                nota: None,
            }),
        }
    }
}

#[derive(Deserialize)]
pub struct Pedido {
    texto: String,
}

/// POST /ia/interpretar: convierte una frase en un movimiento. Cada usuario tiene un tope diario.
pub async fn interpretar(
    State(e): State<Estado>,
    s: Sesion,
    Json(p): Json<Pedido>,
) -> Result<Json<Interpretacion>, StatusCode> {
    let texto = p.texto.trim();
    if texto.is_empty() || !corto(texto, MAX_TEXTO) {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    // Se reserva la llamada antes de ir a la IA: así dos pedidos a la vez no pasan el tope
    let dia: NaiveDate = sqlx::query_scalar(
        "INSERT INTO uso_ia (usuario_id, dia, llamadas)
         VALUES ($1, (now() AT TIME ZONE 'America/Lima')::date, 1)
         ON CONFLICT (usuario_id, dia) DO UPDATE SET llamadas = uso_ia.llamadas + 1
         WHERE uso_ia.llamadas < $2
         RETURNING dia",
    )
    .bind(s.usuario_id)
    .bind(LIMITE_DIARIO)
    .fetch_optional(&e.db)
    .await
    .map_err(error_db)?
    .ok_or(StatusCode::TOO_MANY_REQUESTS)?;

    if let Some(r) = e.ia.interpretar(texto).await {
        return Ok(Json(r));
    }
    // Si la IA no respondió, esa llamada no cuenta
    sqlx::query("UPDATE uso_ia SET llamadas = llamadas - 1 WHERE usuario_id = $1 AND dia = $2")
        .bind(s.usuario_id)
        .bind(dia)
        .execute(&e.db)
        .await
        .map_err(error_db)?;
    Err(StatusCode::SERVICE_UNAVAILABLE)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, routing::post};

    fn bueno(k: &str) -> String {
        format!(r#"{{"t":"g","s":"8","k":"{k}","m":"efectivo","n":"menú"}}"#)
    }

    #[test]
    fn lee_montos_como_la_app() {
        assert_eq!(leer_monto("8"), Some(800));
        assert_eq!(leer_monto("8.5"), Some(850));
        assert_eq!(leer_monto("8,50"), Some(850));
        assert_eq!(leer_monto("999999.99"), Some(99999999));
        for malo in [
            "0", "0.00", "8.", ".5", "8.505", "1234567", "-8", "8 soles", "",
        ] {
            assert_eq!(leer_monto(malo), None, "{malo}");
        }
    }

    #[test]
    fn valida_respuestas_buenas() {
        let r = validar("menu 8 lucas efectivo", &bueno("comida")).unwrap();
        assert_eq!(
            r,
            Interpretacion {
                tipo: "gasto",
                centimos: Some(800),
                categoria: "Comida y menú",
                metodo: Metodo::Efectivo,
                nota: Some("menú".into()),
            }
        );
        let r = validar(
            "me yapearon 20",
            r#"{"t":"i","s":"20.00","k":"otros","m":"yape","n":null}"#,
        )
        .unwrap();
        assert_eq!(
            (r.tipo, r.categoria, r.centimos),
            ("ingreso", "Otros ingresos", Some(2000))
        );
        // sin dígitos en la frase no hay con qué comparar
        let r = validar(
            "luca y media de caramelos",
            r#"{"t":"g","s":"1.50","k":"comida","m":"efectivo","n":null}"#,
        )
        .unwrap();
        assert_eq!(r.centimos, Some(150));
    }

    #[test]
    fn monto_null_vale() {
        let r = validar(
            "algo de comida",
            r#"{"t":"g","s":null,"k":"comida","m":"efectivo","n":null}"#,
        )
        .unwrap();
        assert_eq!(r.centimos, None);
    }

    #[test]
    fn rechaza_montos_inventados() {
        let ochenta = r#"{"t":"g","s":"80","k":"comida","m":"efectivo","n":null}"#;
        assert!(validar("menu 8", ochenta).is_none());
        let ocho_cincuenta = r#"{"t":"g","s":"8.50","k":"comida","m":"efectivo","n":null}"#;
        assert!(validar("menu 8 con 50", ocho_cincuenta).is_some());
        assert!(validar("menu 8,50", ocho_cincuenta).is_some());
        assert!(validar("pague 8 lucas con 50 al cuate", ocho_cincuenta).is_some());
        assert!(validar("8 y medio de pan", ocho_cincuenta).is_some());
        assert!(validar("menu 8", ocho_cincuenta).is_none());
    }

    #[test]
    fn rechaza_salidas_mal_formadas() {
        // categoría de ingreso en un gasto
        assert!(validar("menu 8", &bueno("mesada")).is_none());
        assert!(validar("menu 8", &bueno("inventada")).is_none());
        let extra = r#"{"t":"g","s":"8","k":"comida","m":"efectivo","n":null,"x":1}"#;
        assert!(validar("menu 8", extra).is_none());
        let nota_larga = format!(
            r#"{{"t":"g","s":"8","k":"comida","m":"efectivo","n":"{}"}}"#,
            "a".repeat(41)
        );
        assert!(validar("menu 8", &nota_larga).is_none());
        assert!(validar("menu 8", "no es json").is_none());
    }

    fn completion(contenido: &str) -> Value {
        json!({ "choices": [{ "finish_reason": "stop", "message": { "content": contenido } }] })
    }

    fn proveedor(nombre: &'static str, url: String) -> Proveedor {
        Proveedor {
            nombre,
            url,
            clave: "x".into(),
            modelo: "m".into(),
            extra: json!({ "extra_ok": true }),
        }
    }

    #[tokio::test]
    async fn la_cadena_pasa_al_siguiente_proveedor() {
        let falso = Router::new()
            .route("/lleno", post(|| async { StatusCode::TOO_MANY_REQUESTS }))
            .route("/malo", post(|| async { Json(completion("no es json")) }))
            .route(
                "/bueno",
                post(|Json(b): Json<Value>| async move {
                    // el extra del proveedor llega mezclado en el cuerpo
                    assert_eq!(b["extra_ok"], true);
                    assert_eq!(b["model"], "m");
                    Json(completion(&bueno("salidas")))
                }),
            );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(listener, falso).await.unwrap() });

        let ia = Ia::Real {
            proveedores: vec![
                proveedor("lleno", format!("{base}/lleno")),
                proveedor("malo", format!("{base}/malo")),
                proveedor("bueno", format!("{base}/bueno")),
            ],
            http: reqwest::Client::new(),
        };
        let r = ia.interpretar("salida 8").await.unwrap();
        assert_eq!(r.categoria, "Salidas");

        let solo_malos = Ia::Real {
            proveedores: vec![
                proveedor("lleno", format!("{base}/lleno")),
                proveedor("malo", format!("{base}/malo")),
            ],
            http: reqwest::Client::new(),
        };
        assert!(solo_malos.interpretar("salida 8").await.is_none());
    }

    /// Llama a los proveedores de verdad con las claves del entorno:
    /// `set -a; . ./.env; set +a; cargo test -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn prueba_real() {
        let ia = Ia::desde_entorno();
        let Ia::Real { proveedores, .. } = &ia else {
            unreachable!()
        };
        let nombres: Vec<_> = proveedores.iter().map(|p| p.nombre).collect();
        println!("proveedores: {nombres:?}");
        for frase in [
            "menu 8 lucas efectivo",
            "almuerzo con los patas 12 soles",
            "me yapearon 20 por un cachuelo",
            "luca y media de caramelos",
            "pague la matricula 350 con tarjeta",
        ] {
            let inicio = std::time::Instant::now();
            let r = ia.interpretar(frase).await;
            println!("{frase:?} -> {r:?} en {} ms", inicio.elapsed().as_millis());
        }
    }
}
