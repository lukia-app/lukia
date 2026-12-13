//! POST /ia/archivo: un estado de cuenta (PDF) o una captura (imagen) pasado a texto para el chat.

use std::{path::PathBuf, time::Duration};

use axum::{
    Json,
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::process::Command;

use crate::{
    Estado,
    auth::Sesion,
    chat::numeros,
    ia::{Ajustes, Cupo, Ia, contar_uso, dos},
    sync::corto,
};

/// Lo más que vuelve a la app y lo más que acepta `/ia/chat` en `archivo`.
pub const MAX_ARCHIVO: usize = 6000;
/// El cuerpo de esta ruta puede llegar a esto (el resto del servidor se queda en 2 MB).
pub const MAX_CUERPO: usize = 10 * 1024 * 1024;
const MAX_CLAVE: usize = 64;
const TIEMPO_PDF: Duration = Duration::from_secs(15);
/// La app espera 60 s: imagen (hasta 25 s) o PDF (hasta 15 s), más la pasada de movimientos (30 s).
const AJUSTES: Ajustes = Ajustes {
    proveedor: Duration::from_secs(20),
    cadena: Duration::from_secs(25),
    temperatura: 0.0,
    imagen: true,
    pago: false,
};
const AJUSTES_MOVIMIENTOS: Ajustes = Ajustes {
    proveedor: Duration::from_secs(25),
    cadena: Duration::from_secs(30),
    temperatura: 0.0,
    imagen: false,
    pago: false,
};
/// Un json de ~25 fichas por movimiento: unos 100 movimientos. Si no alcanzan, vuelve el texto crudo.
const FICHAS_MOVIMIENTOS: u32 = 2500;
const MAX_MOVIMIENTOS: usize = 200;
/// S/ 9 999 999.99: con 200 movimientos la suma no desborda (una cifra gigante armada a propósito sí lo hacía).
const MAX_CENTIMOS: i64 = 999_999_999;
/// La IA lo dice cuando no ve nada: el usuario recibe "ilegible".
const ILEGIBLE: &str = "ILEGIBLE";
/// Fijo, byte a byte, por la caché del prompt.
const SISTEMA_MOVIMIENTOS: &str = r#"Recibes el texto de un estado de cuenta o una captura de un banco o billetera peruana. Responde json {"v":[...]} con cada movimiento en el orden en que aparece: f fecha tal como sale, d detalle corto (comercio o persona, hasta 5 palabras), m monto tal como sale y sin signo, t g si salió plata (cargo, compra, pago, retiro) o i si entró (abono, depósito, yape recibido). No pongas saldos, totales, límites ni intereses por cobrar. Si no hay movimientos: {"v":[]}.
Ejemplo: "03/12 TAMBO SAN ISIDRO -12.50" -> {"v":[{"f":"03/12","d":"Tambo San Isidro","m":"12.50","t":"g"}]}"#;
const SISTEMA: &str = "Transcribe fielmente el estado de cuenta o la captura de pantalla: fechas, descripciones y montos, una línea por movimiento, tal como aparecen y sin inventar nada. Si no es un documento de plata, dilo en una frase. Si no se puede leer, responde solo ILEGIBLE. Responde solo la transcripción, en texto plano.";

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Tipo {
    Pdf,
    Imagen,
}

#[derive(Deserialize)]
pub struct Pedido {
    tipo: Tipo,
    /// base64 sin el prefijo "data:"
    datos: String,
    /// La del PDF (suele ser el DNI)
    clave: Option<String>,
}

#[derive(Serialize)]
pub struct Texto {
    texto: String,
}

/// Por qué no salió el texto. "clave" e "ilegible" van como 422 con `{"error": motivo}`.
pub enum Fallo {
    Clave,
    Ilegible,
    Estado(StatusCode),
}

impl IntoResponse for Fallo {
    fn into_response(self) -> Response {
        let motivo = match self {
            Fallo::Clave => "clave",
            Fallo::Ilegible => "ilegible",
            Fallo::Estado(e) => return e.into_response(),
        };
        (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({ "error": motivo })),
        )
            .into_response()
    }
}

/// Un archivo que se borra al soltarlo, aunque se corte el pedido o pase el tiempo.
struct Temporal(PathBuf);

impl Drop for Temporal {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// El texto del PDF con `pdftotext`.
async fn leer_pdf(pdf: &[u8], clave: Option<&str>) -> Result<String, Fallo> {
    let temporal = Temporal(std::env::temp_dir().join(format!(
        "lukia-{}.pdf",
        hex::encode(rand::random::<[u8; 16]>())
    )));
    tokio::fs::write(&temporal.0, pdf).await.map_err(|e| {
        eprintln!("archivo: no se pudo escribir el temporal: {e}");
        Fallo::Estado(StatusCode::INTERNAL_SERVER_ERROR)
    })?;
    let mut orden = Command::new("pdftotext");
    // solo las primeras páginas: del texto se usan 6000 letras como mucho
    orden.arg("-layout").arg("-l").arg("10");
    if let Some(c) = clave {
        // shortcut: pdftotext solo acepta la clave como argumento (se ve en `ps` del contenedor mientras corre); el contenedor no tiene otros procesos, y nunca se registra
        orden.arg("-upw").arg(c);
    }
    orden.arg(&temporal.0).arg("-").kill_on_drop(true);
    let salida = tokio::time::timeout(TIEMPO_PDF, orden.output())
        .await
        .map_err(|_| {
            eprintln!("archivo: pdftotext pasó los {} s", TIEMPO_PDF.as_secs());
            Fallo::Ilegible
        })?
        .map_err(|e| {
            eprintln!("archivo: no se pudo correr pdftotext: {e}");
            Fallo::Estado(StatusCode::SERVICE_UNAVAILABLE)
        })?;
    // sin clave o con una mala, pdftotext sale con 1 (como un PDF roto): solo el mensaje los distingue
    if String::from_utf8_lossy(&salida.stderr).contains("Incorrect password") {
        return Err(Fallo::Clave);
    }
    if !salida.status.success() {
        return Err(Fallo::Ilegible);
    }
    Ok(String::from_utf8_lossy(&salida.stdout).into_owned())
}

/// Sin líneas vacías ni espacios de relleno, y como mucho `MAX_ARCHIVO` letras (cortado entre letras).
fn limpiar(texto: &str) -> String {
    let mut limpio = String::new();
    // \x0c separa las páginas de pdftotext
    for linea in texto.split(['\n', '\x0c']).map(str::trim_end) {
        if linea.is_empty() {
            continue;
        }
        // -layout alinea las columnas con muchos espacios: dos bastan para separarlas
        let mut espacios = 0;
        // sin \0: /ia/chat lo rechaza y el texto vuelve ahí
        for c in linea.chars().filter(|c| *c != '\0') {
            espacios = if c == ' ' { espacios + 1 } else { 0 };
            if espacios <= 2 {
                limpio.push(c);
            }
        }
        limpio.push('\n');
    }
    limpio.trim().chars().take(MAX_ARCHIVO).collect()
}

impl Ia {
    /// Lo que dice la imagen, como texto. `None` si ningún proveedor que ve imágenes respondió.
    pub async fn transcribir(&self, mime: &str, base64: &str) -> Option<String> {
        // En pruebas: una imagen que termina en "falla" simula que nadie respondió, en "borroso" que no
        // se lee y en "gato" que no es un documento de plata
        #[cfg(test)]
        if let Ia::Falsa = self {
            let bytes = STANDARD.decode(base64).unwrap_or_default();
            return (!bytes.ends_with(b"falla")).then(|| {
                if bytes.ends_with(b"borroso") {
                    ILEGIBLE.into()
                } else if bytes.ends_with(b"gato") {
                    "Es la foto de un gato, no un documento de plata.".into()
                } else {
                    "03/12 TAMBO SAN ISIDRO -12.50".into()
                }
            });
        }
        let pedido = [
            json!({ "role": "system", "content": SISTEMA }),
            json!({ "role": "user", "content": [
                { "type": "text", "text": "Transcribe esta imagen." },
                { "type": "image_url", "image_url": { "url": format!("data:{mime};base64,{base64}") } },
            ]}),
        ];
        // unas 4000 fichas alcanzan para las 6000 letras que se guardan
        self.cadena(&pedido, 4000, &AJUSTES, |c| {
            Some(c.trim().to_owned()).filter(|t| !t.is_empty())
        })
        .await
    }

    /// Los movimientos del texto de un archivo, ya revisados. `None` si ningún proveedor respondió.
    async fn movimientos(&self, crudo: &str) -> Option<Vec<Movimiento>> {
        // En pruebas: siempre la misma respuesta de la IA, con un monto inventado (99.99) que se cae
        #[cfg(test)]
        if let Ia::Falsa = self {
            return validar_movimientos(
                crudo,
                r#"{"v":[{"f":"03/12","d":"Tambo San Isidro","m":"12.50","t":"g"},
                    {"f":"04/12","d":"Inventado","m":"99.99","t":"g"},
                    {"f":"05/12","d":"Uber","m":18.9,"t":"g"},
                    {"f":"10/12","d":"Yape de Juan","m":"+150.00","t":"i"}]}"#,
            );
        }
        self.cadena(
            &dos(SISTEMA_MOVIMIENTOS, crudo),
            FICHAS_MOVIMIENTOS,
            &AJUSTES_MOVIMIENTOS,
            |c| validar_movimientos(crudo, c),
        )
        .await
    }
}

/// POST /ia/archivo: cuenta en el cupo del chat, porque lo que sale va a una conversación.
pub async fn archivo(
    State(e): State<Estado>,
    s: Sesion,
    Json(p): Json<Pedido>,
) -> Result<Json<Texto>, Fallo> {
    let bytes = STANDARD
        .decode(&p.datos)
        .ok()
        .filter(|b| !b.is_empty())
        .ok_or(Fallo::Ilegible)?;
    let clave = p.clave.as_deref().map(str::trim).filter(|c| !c.is_empty());
    if clave.is_some_and(|c| !corto(c, MAX_CLAVE)) {
        return Err(Fallo::Clave);
    }
    let mime = match p.tipo {
        Tipo::Pdf => None,
        Tipo::Imagen if bytes.starts_with(b"\x89PNG") => Some("image/png"),
        Tipo::Imagen if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) => Some("image/jpeg"),
        Tipo::Imagen => return Err(Fallo::Ilegible),
    };
    contar_uso(&e, &s, Cupo::Chat)
        .await
        .map_err(Fallo::Estado)?;
    let texto = match mime {
        None => leer_pdf(&bytes, clave).await?,
        Some(mime) => {
            e.ia.transcribir(mime, &p.datos)
                .await
                .ok_or(Fallo::Estado(StatusCode::SERVICE_UNAVAILABLE))?
        }
    };
    let crudo = limpiar(&texto);
    // un PDF escaneado no trae texto
    if crudo.is_empty() || crudo == ILEGIBLE {
        return Err(Fallo::Ilegible);
    }
    Ok(Json(Texto {
        texto: para_el_chat(&e.ia, crudo).await,
    }))
}

/// Lo que va al chat: los movimientos con sus totales (sumados aquí: la IA del chat suma mal) o,
/// si la IA no saca movimientos (no es un estado de cuenta o no respondió), el texto tal cual.
pub(crate) async fn para_el_chat(ia: &Ia, crudo: String) -> String {
    match ia.movimientos(&crudo).await {
        Some(m) if !m.is_empty() => armar(&m),
        _ => crudo,
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SalidaMovimientos {
    v: Vec<MovimientoIa>,
}

#[derive(Deserialize)]
struct MovimientoIa {
    f: String,
    d: String,
    /// "12.50" o 12.5
    m: Value,
    t: Sentido,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Sentido {
    /// gasto
    G,
    /// ingreso
    I,
}

#[derive(Debug, PartialEq)]
struct Movimiento {
    fecha: String,
    detalle: String,
    centimos: i64,
    gasto: bool,
}

fn centimos(soles: f64) -> i64 {
    (soles * 100.0).round() as i64
}

/// En una sola línea y con tope de letras: lo que escribe la IA va tal cual al chat.
fn una_linea(texto: &str, max: usize) -> String {
    texto
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(max)
        .collect()
}

/// Los movimientos que sacó la IA. Antiinvento: cada monto tiene que estar escrito en `crudo`.
fn validar_movimientos(crudo: &str, contenido: &str) -> Option<Vec<Movimiento>> {
    let s: SalidaMovimientos = serde_json::from_str(contenido).ok()?;
    let escritos: std::collections::HashSet<i64> =
        numeros(crudo).iter().map(|n| centimos(n.valor)).collect();
    let pedidos = s.v.len().min(MAX_MOVIMIENTOS);
    let movimientos: Vec<Movimiento> =
        s.v.into_iter()
            .take(MAX_MOVIMIENTOS)
            .filter_map(|m| {
                // como número se lee entero: con numeros(), 1e308 era "1"
                let soles = match &m.m {
                    Value::Number(n) => n.as_f64()?.abs(),
                    v => numeros(v.as_str()?).first()?.valor,
                };
                let c = centimos(soles);
                ((1..=MAX_CENTIMOS).contains(&c) && escritos.contains(&c)).then(|| Movimiento {
                    fecha: una_linea(&m.f, 20),
                    detalle: una_linea(&m.d, 40),
                    centimos: c,
                    gasto: m.t == Sentido::G,
                })
            })
            .collect();
    if movimientos.len() < pedidos {
        eprintln!(
            "ia: archivo descartó {} movimiento(s) con montos que no están en el texto",
            pedidos - movimientos.len()
        );
    }
    Some(movimientos)
}

/// El texto para el chat: la lista y los totales, sumados aquí. Si no entra, se corta la lista.
fn armar(movimientos: &[Movimiento]) -> String {
    let soles = |c: i64| format!("S/ {}.{:02}", c / 100, c % 100);
    let total = |gasto: bool| -> i64 {
        movimientos
            .iter()
            .filter(|m| m.gasto == gasto)
            .map(|m| m.centimos)
            .sum()
    };
    let mut pie = format!(
        "Total que salió: {}\nTotal que entró: {}",
        soles(total(true)),
        soles(total(false))
    );
    if let Some(m) = movimientos
        .iter()
        .filter(|m| m.gasto)
        .max_by_key(|m| m.centimos)
    {
        pie += &format!(
            "\nEl gasto más grande: {} {} {}",
            m.fecha,
            m.detalle,
            soles(m.centimos)
        );
    }
    let mut texto = format!("Movimientos del archivo ({}):\n", movimientos.len());
    // lugar para el pie y el aviso de los que no entran
    // el aviso de los que no entran mide unas 70 letras con N de 3 cifras
    let cabe = MAX_ARCHIVO - pie.chars().count() - 100;
    let mut letras = texto.chars().count();
    let mut puestos = 0;
    for m in movimientos {
        let signo = if m.gasto { "-" } else { "+" };
        let linea = format!("{} {} {signo} {}\n", m.fecha, m.detalle, soles(m.centimos));
        letras += linea.chars().count();
        if letras > cabe {
            break;
        }
        texto += &linea;
        puestos += 1;
    }
    if puestos < movimientos.len() {
        texto += &format!(
            "(y {} movimientos más que no entran aquí; los totales los incluyen)\n",
            movimientos.len() - puestos
        );
    }
    texto + &pie
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limpia_y_corta_entre_letras() {
        assert_eq!(
            limpiar("  \n03/12   TAMBO        -12.50   \n\n\x0cSALDO  1,234.56\n"),
            "03/12  TAMBO  -12.50\nSALDO  1,234.56"
        );
        // letras de más de un byte: se corta por letras, no por bytes
        let largo = limpiar(&"ñ".repeat(MAX_ARCHIVO + 10));
        assert_eq!(largo.chars().count(), MAX_ARCHIVO);
    }

    const CRUDO: &str = "ESTADO DE CUENTA BCP\n03/12  TAMBO SAN ISIDRO  -12.50\n05/12  UBER TRIP  -18.90\n07/12  RAPPI  -1,045.00\n10/12  YAPE DE JUAN PEREZ  +150.00\nSALDO FINAL  1,234.56";

    #[test]
    fn valida_movimientos_contra_el_texto() {
        // un t que no es g ni i: la respuesta no vale (se pasa al siguiente proveedor)
        let raro = r#"{"v":[{"f":"11/12","d":"Raro","m":"12.50","t":"x"}]}"#;
        assert_eq!(validar_movimientos(CRUDO, raro), None);
        // el monto que no está en el texto (45.00) se cae
        let m = validar_movimientos(
            CRUDO,
            r#"{"v":[
                {"f":"03/12","d":"Tambo\n San   Isidro","m":"12.50","t":"g"},
                {"f":"07/12","d":"Rappi","m":"S/ 1,045.00","t":"g"},
                {"f":"08/12","d":"Inventado","m":"45.00","t":"g"},
                {"f":"10/12","d":"Yape","m":150,"t":"i"}
            ]}"#,
        )
        .unwrap();
        assert_eq!(
            m,
            vec![
                Movimiento {
                    fecha: "03/12".into(),
                    detalle: "Tambo San Isidro".into(),
                    centimos: 1250,
                    gasto: true
                },
                Movimiento {
                    fecha: "07/12".into(),
                    detalle: "Rappi".into(),
                    centimos: 104500,
                    gasto: true
                },
                Movimiento {
                    fecha: "10/12".into(),
                    detalle: "Yape".into(),
                    centimos: 15000,
                    gasto: false
                },
            ]
        );
        assert_eq!(
            armar(&m),
            "Movimientos del archivo (3):\n03/12 Tambo San Isidro - S/ 12.50\n07/12 Rappi - S/ 1045.00\n10/12 Yape + S/ 150.00\nTotal que salió: S/ 1057.50\nTotal que entró: S/ 150.00\nEl gasto más grande: 07/12 Rappi S/ 1045.00"
        );
        // sin movimientos (no es un estado de cuenta) o json malo
        assert_eq!(validar_movimientos(CRUDO, r#"{"v":[]}"#), Some(vec![]));
        assert_eq!(validar_movimientos(CRUDO, "no es json"), None);
    }

    #[test]
    fn montos_enormes_del_archivo_no_desbordan_los_totales() {
        // un PDF armado a propósito con cifras gigantes: antes la suma desbordaba (panic)
        let gigante = "9".repeat(400);
        let crudo = format!("01/12 A {gigante}\n02/12 B {gigante}\n03/12 C 99999999999.99");
        let respuesta = format!(
            r#"{{"v":[{{"f":"01/12","d":"A","m":"{gigante}","t":"g"}},
                {{"f":"02/12","d":"B","m":"{gigante}","t":"g"}},
                {{"f":"03/12","d":"C","m":"99999999999.99","t":"g"}},
                {{"f":"04/12","d":"D","m":1e308,"t":"g"}},
                {{"f":"05/12","d":"E","m":"NaN","t":"g"}},
                {{"f":"06/12","d":"F","m":"-0.00","t":"g"}}]}}"#
        );
        let m = validar_movimientos(&crudo, &respuesta).unwrap();
        assert!(m.is_empty(), "{m:?}");
    }

    #[test]
    fn con_muchos_movimientos_corta_la_lista_y_deja_los_totales() {
        let m: Vec<Movimiento> = (0..MAX_MOVIMIENTOS)
            .map(|_| Movimiento {
                fecha: "01/12".into(),
                detalle: "x".repeat(40),
                centimos: 100,
                gasto: true,
            })
            .collect();
        let t = armar(&m);
        assert!(t.chars().count() <= MAX_ARCHIVO);
        assert!(t.contains("movimientos más que no entran aquí"));
        assert!(t.ends_with("Total que salió: S/ 200.00\nTotal que entró: S/ 0.00\nEl gasto más grande: 01/12 xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx S/ 1.00"));
        // con cualquier largo de línea el texto entra en el tope del chat (antes se pasaba por unas letras)
        for largo in 1..80 {
            let m: Vec<Movimiento> = (0..MAX_MOVIMIENTOS)
                .map(|_| Movimiento {
                    fecha: "01/12".into(),
                    detalle: "x".repeat(largo),
                    centimos: 123_456,
                    gasto: true,
                })
                .collect();
            assert!(armar(&m).chars().count() <= MAX_ARCHIVO, "largo {largo}");
        }
    }

    /// Lee una captura con los modelos que ven imágenes:
    /// `set -a; . ./.env; set +a; cargo test archivo::tests::transcribe_real -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn transcribe_real() {
        let ia = Ia::desde_entorno();
        let foto = STANDARD.encode(include_bytes!("../pruebas/captura.jpg"));
        for _ in 0..3 {
            let inicio = std::time::Instant::now();
            let r = ia.transcribir("image/jpeg", &foto).await;
            println!("{r:?} en {} ms", inicio.elapsed().as_millis());
        }
    }
}
