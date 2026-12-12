//! POST /ia/chat: Lukia, la asistente. La IA conversa; los números y los gráficos los pone el celular.

use std::time::Duration;

use axum::{Json, extract::State, http::StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    Estado,
    auth::Sesion,
    ia::{
        Ajustes, Categoria, Cupo, Ia, contar_uso, leer_monto, monto_del_usuario, nombre_de_gasto,
    },
    sync::corto,
};

const MAX_MENSAJES: usize = 12;
const MAX_MENSAJE: usize = 600;
const MAX_CONTEXTO: usize = 3000;
const MAX_RESPUESTA: usize = 1200;
const MAX_ACCIONES: usize = 3;
/// Una respuesta de chat es más larga que una frase: más tiempo por proveedor y en total.
/// Un mensaje largo (un análisis completo) tardó más de 12 s el 12/12; la app espera 35 s.
const AJUSTES: Ajustes = Ajustes {
    proveedor: Duration::from_secs(18),
    cadena: Duration::from_secs(30),
    // con 0 la IA a veces repetía tal cual su respuesta anterior (12/12); el json lo revisa `validar`
    temperatura: 0.6,
};

/// Siempre igual, byte a byte: así los proveedores pueden reutilizar su caché del prompt.
const SISTEMA: &str = r#"Eres Lukia, la asistente de LukIA, una app de plata para universitarios peruanos. Hablas como una amiga: cálida, simple y peruana ("lucas" vale), sin palabras de banco. Respondes en español, en 1 a 4 frases cortas: a veces te escuchan en voz alta.
En el mensaje DATOS recibes la plata del usuario, calculada por la app. Usa esas cifras y no inventes otras.
Si DATOS dice "primera conversación: sí", estás conociendo al usuario: pregúntale de a una cosa por mensaje lo que diga "le falta contarte". DATOS es de antes de su último mensaje: si con lo que acaba de decir ya no le falta nada, en esa misma respuesta avísale que ya tienes todo lo que necesitas y ármale su plan de ahorro (perfil, plan y grafico proyeccion en a); en r explícale en qué te basaste y dile que toque "Ir a la app".
Si pide un plan, ármalo en esa misma respuesta con lo que ya sabes, aunque falten datos; solo si no sabes cuánto le entra al mes, pregúntalo antes. Si no dijo cuánto quiere juntar, propón una meta con sus números (lo que puede ahorrar en el tiempo que dijo) y dile que la puede cambiar.
Responde solo json: {"a":[acciones],"r":"tu respuesta"}. Primero decide las acciones: la app solo guarda y dibuja lo que pongas en a.
- perfil: SIEMPRE que el usuario diga cuánta plata tiene hoy (saldo), cuánto tiene ahorrado (ahorro), cuánto le entra al mes (ingreso) o para qué ahorra y cuánto necesita (meta, con sus palabras). Solo los campos que dijo en su último mensaje; nunca adivines; montos en soles como texto; si dice que no tiene nada, "0".
- grafico: SIEMPRE que pregunte en qué gasta (g categorias), cuánto gasta cada día (g dias) o cómo le irá hasta fin de mes (g proyeccion). La app dibuja el gráfico con sus datos; tú lo comentas en r.
- plan: cuando pida un plan de ahorro o cuando ya tengas todo en la primera conversación. semanal es cuánto guardar por semana y semanas cuántas semanas dura (enero a marzo son 13); solo números. Pon meta solo si dijo cuánto quiere juntar. semanal debe poder salir de su ingreso menos sus gastos de DATOS. recorte es la categoría donde más puede ahorrar: comida pasajes universidad celular salidas compras salud otros. La app muestra el plan con sus cuentas; en r no repitas las cifras, solo anímalo.
Formas (r siempre con tus propias palabras):
"tengo 300 y me dan 600 al mes" -> {"a":[{"x":"perfil","saldo":"300","ingreso":"600"}],"r":"..."}
"quiero juntar para un viaje" -> {"a":[{"x":"perfil","meta":"un viaje"}],"r":"..."}
(primera conversación, solo le faltaba la meta) "para una laptop de 2500" -> {"a":[{"x":"perfil","meta":"una laptop de 2500"},{"x":"plan","nombre":"Laptop","meta":"2500","semanal":"40","recorte":"salidas"},{"x":"grafico","g":"proyeccion"}],"r":"..."}
"plan para juntar 1200 para el viaje" -> {"a":[{"x":"plan","nombre":"Viaje","meta":"1200","semanal":"40","recorte":"salidas"}],"r":"..."}
"plan para ahorrar en mis vacaciones de enero a marzo" -> {"a":[{"x":"plan","nombre":"Vacaciones","semanal":"200","semanas":"13","recorte":"salidas"}],"r":"..."}
"¿en qué gasto más?" -> {"a":[{"x":"grafico","g":"categorias"}],"r":"..."}
"¿llego a fin de mes?" -> {"a":[{"x":"grafico","g":"proyeccion"}],"r":"..."}
"gracias" -> {"a":[],"r":"..."}"#;

#[derive(Deserialize)]
pub struct Pedido {
    mensajes: Vec<MensajeChat>,
    contexto: String,
}

#[derive(Deserialize)]
pub struct MensajeChat {
    rol: Rol,
    texto: String,
}

#[derive(Deserialize, PartialEq)]
enum Rol {
    /// el usuario
    #[serde(rename = "u")]
    U,
    /// Lukia
    #[serde(rename = "l")]
    L,
}

#[derive(Deserialize, Serialize, Debug, PartialEq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Grafico {
    Categorias,
    Dias,
    Proyeccion,
}

/// Lo que ve la app: montos ya en céntimos y categorías con los nombres que guarda la app.
#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "tipo", rename_all = "lowercase")]
pub enum Accion {
    /// Solo van los campos que dijo el usuario: la app los mezcla con lo que ya tenía
    Perfil {
        #[serde(skip_serializing_if = "Option::is_none")]
        saldo: Option<i32>,
        #[serde(skip_serializing_if = "Option::is_none")]
        ahorro: Option<i32>,
        #[serde(skip_serializing_if = "Option::is_none")]
        ingreso: Option<i32>,
        #[serde(skip_serializing_if = "Option::is_none")]
        meta: Option<String>,
    },
    Grafico {
        grafico: Grafico,
    },
    Plan {
        nombre: String,
        meta: i32,
        semanal: i32,
        recorte: Option<&'static str>,
    },
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Respuesta {
    pub texto: String,
    pub acciones: Vec<Accion>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Salida {
    r: String,
    #[serde(default)]
    a: Vec<Value>,
}

/// Un monto como lo escriba la IA: "300" o 300.
#[derive(Deserialize)]
#[serde(untagged)]
enum Monto {
    Texto(String),
    Numero(serde_json::Number),
}

impl Monto {
    fn texto(&self) -> String {
        match self {
            Monto::Texto(t) => t.clone(),
            Monto::Numero(n) => n.to_string(),
        }
    }
}

/// Cada acción de la IA, tal como llega. Las que no se entienden se descartan solas.
#[derive(Deserialize)]
#[serde(tag = "x", rename_all = "lowercase")]
enum AccionIa {
    Perfil {
        saldo: Option<Monto>,
        ahorro: Option<Monto>,
        ingreso: Option<Monto>,
        meta: Option<String>,
    },
    Grafico {
        g: Grafico,
    },
    Plan {
        nombre: String,
        /// Puede faltar o venir como texto ("vacaciones"): entonces sale de semanal × semanas.
        meta: Option<Monto>,
        semanal: Monto,
        semanas: Option<Monto>,
        recorte: Option<Categoria>,
    },
}

/// Palabras que están en casi cualquier mensaje: no prueban que la meta salió del usuario.
const RELLENO: [&str; 8] = [
    "para", "quiero", "ahorrar", "ahorro", "tengo", "juntar", "plata", "soles",
];

fn palabras(s: &str) -> impl Iterator<Item = &str> {
    s.split(|c: char| !c.is_alphanumeric())
        .filter(|p| !p.is_empty())
}

/// Revisa la respuesta de la IA. `None` si no vale: se pasa al siguiente proveedor.
/// `dicho` es el último mensaje del usuario: los montos del perfil tienen que salir de ahí, con
/// números escritos. Así la IA no repite un saldo viejo (que borraría lo gastado desde entonces).
fn validar(dicho: &str, contenido: &str) -> Option<Respuesta> {
    let s: Salida = serde_json::from_str(contenido).ok()?;
    let texto = s.r.trim().to_owned();
    if texto.is_empty() || !corto(&texto, MAX_RESPUESTA) {
        return None;
    }
    let con_numeros = dicho.bytes().any(|b| b.is_ascii_digit());
    let minusculas = dicho.to_lowercase();
    let dichas: Vec<&str> = palabras(&minusculas).collect();
    // "no tengo nada ahorrado": un cero sin números (leer_monto no acepta 0)
    let dijo_cero = minusculas.contains("no tengo")
        || dichas
            .iter()
            .any(|p| ["nada", "cero", "0", "ningún", "ninguno", "ninguna"].contains(p));
    let del_usuario = |m: Option<Monto>| {
        let t = m?.texto();
        // "0", "0.00" o el número 0
        if t.trim().parse::<f64>().is_ok_and(|v| v == 0.0) {
            return dijo_cero.then_some(0);
        }
        con_numeros.then(|| monto_del_usuario(dicho, &t)).flatten()
    };
    let pedidas = s.a.len().min(MAX_ACCIONES);
    let acciones: Vec<Accion> = s
        .a
        .into_iter()
        .filter_map(|a| serde_json::from_value::<AccionIa>(a).ok())
        .filter_map(|a| match a {
            AccionIa::Perfil {
                saldo,
                ahorro,
                ingreso,
                meta,
            } => {
                // la meta sale de sus palabras (alguna que diga algo): la IA a veces inventa una
                // ("ahorrar") con un "hola", pero también la dice a su modo ("un viaje a Cusco")
                let meta = meta.map(|m| m.trim().to_owned()).filter(|m| {
                    corto(m, 60)
                        && palabras(&m.to_lowercase()).any(|p| {
                            p.chars().count() >= 4 && !RELLENO.contains(&p) && dichas.contains(&p)
                        })
                });
                let p = (
                    del_usuario(saldo),
                    del_usuario(ahorro),
                    del_usuario(ingreso),
                );
                (p != (None, None, None) || meta.is_some()).then_some(Accion::Perfil {
                    saldo: p.0,
                    ahorro: p.1,
                    ingreso: p.2,
                    meta,
                })
            }
            AccionIa::Grafico { g } => Some(Accion::Grafico { grafico: g }),
            AccionIa::Plan {
                nombre,
                meta,
                semanal,
                semanas,
                recorte,
            } => {
                let nombre = nombre.trim().to_owned();
                let semanal = leer_monto(&semanal.texto())?;
                // la IA escribe mejor "40 por semana, 13 semanas" que el total: el total lo calcula el servidor
                let por_semanas = || {
                    let n: i32 = semanas?.texto().trim().parse().ok()?;
                    (1..=104).contains(&n).then(|| semanal.checked_mul(n))?
                };
                let meta = meta
                    .and_then(|m| leer_monto(&m.texto()))
                    .or_else(por_semanas)?;
                (!nombre.is_empty() && corto(&nombre, 40) && semanal <= meta).then_some(
                    Accion::Plan {
                        nombre,
                        meta,
                        semanal,
                        // "personas" o una de ingreso no sirven para recortar: queda sin recorte
                        recorte: recorte.and_then(nombre_de_gasto),
                    },
                )
            }
        })
        .take(MAX_ACCIONES)
        .collect();
    if acciones.len() < pedidas {
        // shortcut: el texto de Lukia se queda aunque una acción no valga; si pasa seguido, reintentar con otro proveedor
        eprintln!(
            "ia: chat descartó {} acción(es) inválida(s)",
            pedidas - acciones.len()
        );
    }
    Some(Respuesta { texto, acciones })
}

impl Ia {
    pub async fn chat(&self, contexto: &str, mensajes: &[MensajeChat]) -> Option<Respuesta> {
        // En pruebas, un mensaje con "falla" simula que ningún proveedor respondió
        #[cfg(test)]
        if let Ia::Falsa = self {
            return (!mensajes.iter().any(|m| m.texto.contains("falla"))).then(|| Respuesta {
                texto: "¡Hola! Soy Lukia.".into(),
                acciones: vec![Accion::Grafico {
                    grafico: Grafico::Categorias,
                }],
            });
        }
        let mut pedido = vec![
            json!({ "role": "system", "content": SISTEMA }),
            json!({ "role": "system", "content": format!("DATOS\n{contexto}") }),
        ];
        // Lo que dijo Lukia vuelve como texto: si vuelve como json sin acciones, la IA las copia vacías
        pedido.extend(mensajes.iter().map(|m| {
            let rol = if m.rol == Rol::U { "user" } else { "assistant" };
            json!({ "role": rol, "content": m.texto })
        }));
        // al final, para no romper la caché del prompt: el 12/12 la IA repitió tal cual su respuesta anterior
        pedido.push(json!({ "role": "system", "content": "Responde a su último mensaje. No repitas lo que ya dijiste." }));
        // el handler ya revisó que el último lo escribió el usuario
        let dicho = mensajes.last().map_or("", |m| m.texto.as_str());
        let anterior = mensajes
            .iter()
            .rev()
            .find(|m| m.rol == Rol::L)
            .map(|m| m.texto.trim());
        // si igual la repite, no vale: se pasa al siguiente proveedor
        self.cadena(&pedido, 500, &AJUSTES, |c| {
            validar(dicho, c).filter(|r| Some(r.texto.as_str()) != anterior)
        })
        .await
    }
}

/// POST /ia/chat: un mensaje del usuario con la conversación reciente y el resumen que arma el celular.
pub async fn chat(
    State(e): State<Estado>,
    s: Sesion,
    Json(p): Json<Pedido>,
) -> Result<Json<Respuesta>, StatusCode> {
    let mut mensajes = p.mensajes;
    for m in &mut mensajes {
        m.texto = m.texto.trim().to_owned();
    }
    // el último lo escribe el usuario: es lo que Lukia contesta
    if mensajes.len() > MAX_MENSAJES
        || !mensajes.last().is_some_and(|m| m.rol == Rol::U)
        || mensajes
            .iter()
            // lo que Lukia respondió vuelve en la historia: su tope es el de su respuesta
            .any(|m| {
                let tope = if m.rol == Rol::U {
                    MAX_MENSAJE
                } else {
                    MAX_RESPUESTA
                };
                m.texto.is_empty() || !corto(&m.texto, tope)
            })
        || !corto(&p.contexto, MAX_CONTEXTO)
    {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    contar_uso(&e, &s, Cupo::Chat).await?;
    e.ia.chat(&p.contexto, &mensajes)
        .await
        .map(Json)
        .ok_or(StatusCode::SERVICE_UNAVAILABLE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valida_una_respuesta_con_acciones() {
        let r = validar(
            "tengo 300 soles y me dan 600 al mes, ahorro para una Laptop",
            r#"{"r":" ¡Genial! ","a":[
                {"x":"perfil","saldo":"300","ingreso":"600","meta":" laptop "},
                {"x":"grafico","g":"proyeccion"},
                {"x":"plan","nombre":"Laptop","meta":"2000","semanal":"50","recorte":"salidas"}
            ]}"#,
        )
        .unwrap();
        assert_eq!(r.texto, "¡Genial!");
        assert_eq!(
            r.acciones,
            vec![
                Accion::Perfil {
                    saldo: Some(30000),
                    ahorro: None,
                    ingreso: Some(60000),
                    meta: Some("laptop".into())
                },
                Accion::Grafico {
                    grafico: Grafico::Proyeccion
                },
                Accion::Plan {
                    nombre: "Laptop".into(),
                    meta: 200000,
                    semanal: 5000,
                    recorte: Some("Salidas")
                },
            ]
        );
        // sin acciones también vale
        let r = validar("hola", r#"{"r":"Hola"}"#).unwrap();
        assert!(r.acciones.is_empty());
        // una meta que no dijo se cae
        let r = validar(
            "hola",
            r#"{"r":"Hola","a":[{"x":"perfil","meta":"ahorrar"}]}"#,
        )
        .unwrap();
        assert!(r.acciones.is_empty());
        // dicha a su modo, vale
        let viaje = r#"{"r":"Ok","a":[{"x":"perfil","meta":"un viaje a Cusco"}]}"#;
        assert_eq!(
            validar("quiero viajar a cusco", viaje)
                .unwrap()
                .acciones
                .len(),
            1
        );
        // "no tengo nada ahorrado" guarda un cero; un cero inventado no
        let cero = r#"{"r":"Ok","a":[{"x":"perfil","ahorro":"0"}]}"#;
        assert_eq!(
            validar("no tengo nada ahorrado", cero).unwrap().acciones,
            vec![Accion::Perfil {
                saldo: None,
                ahorro: Some(0),
                ingreso: None,
                meta: None
            }]
        );
        assert!(validar("hola", cero).unwrap().acciones.is_empty());
        let cero_num = r#"{"r":"Ok","a":[{"x":"perfil","ahorro":0.0}]}"#;
        assert_eq!(validar("cero", cero_num).unwrap().acciones.len(), 1);
        // solo palabras de relleno en común: la meta se cae
        let relleno = r#"{"r":"Ok","a":[{"x":"perfil","meta":"ahorrar para la U"}]}"#;
        assert!(
            validar("¿para qué sirve esto?", relleno)
                .unwrap()
                .acciones
                .is_empty()
        );
    }

    #[test]
    fn descarta_acciones_malas_sin_tumbar_la_respuesta() {
        let r = validar(
            "tengo 300",
            r#"{"r":"Ok","a":[
                {"x":"perfil","saldo":"3000"},
                {"x":"grafico","g":"torta"},
                {"x":"borrar"},
                {"x":"plan","nombre":"X","meta":"100","semanal":"500"},
                {"x":"plan","nombre":"X","meta":"100","semanal":"5","recorte":"mesada"}
            ]}"#,
        )
        .unwrap();
        // el saldo inventado se cae (y con él el perfil vacío) y el recorte de ingreso queda sin recorte
        assert_eq!(
            r.acciones,
            vec![Accion::Plan {
                nombre: "X".into(),
                meta: 10000,
                semanal: 500,
                recorte: None
            }]
        );
    }

    #[test]
    fn el_perfil_sale_del_ultimo_mensaje_con_numeros() {
        let perfil = r#"{"r":"Ok","a":[{"x":"perfil","saldo":300}]}"#;
        // como número también vale
        assert_eq!(validar("tengo 300", perfil).unwrap().acciones.len(), 1);
        // sin números en el mensaje no se acepta un saldo (sería uno viejo o inventado)
        assert!(
            validar("¿en qué gasto más?", perfil)
                .unwrap()
                .acciones
                .is_empty()
        );
        let plan = r#"{"r":"Ok","a":[{"x":"plan","nombre":"X","meta":100,"semanal":5}]}"#;
        // sin meta (o meta en palabras): semanal × semanas
        let por_semanas = r#"{"r":"Ok","a":[{"x":"plan","nombre":"V","meta":"vacaciones","semanal":"200","semanas":13}]}"#;
        assert_eq!(
            validar("plan para enero a marzo", por_semanas)
                .unwrap()
                .acciones,
            vec![Accion::Plan {
                nombre: "V".into(),
                meta: 260000,
                semanal: 20000,
                recorte: None
            }]
        );
        assert_eq!(validar("ármame un plan", plan).unwrap().acciones.len(), 1);
    }

    #[test]
    fn acepta_montos_con_mil() {
        let r = validar(
            "tengo 2 mil ahorrados",
            r#"{"r":"Bien","a":[{"x":"perfil","ahorro":"2000"}]}"#,
        )
        .unwrap();
        assert_eq!(
            r.acciones,
            vec![Accion::Perfil {
                saldo: None,
                ahorro: Some(200000),
                ingreso: None,
                meta: None
            }]
        );
    }

    #[test]
    fn rechaza_respuestas_mal_formadas() {
        for malo in [
            "no es json",
            r#"{"r":""}"#,
            r#"{"r":"hola","z":1}"#,
            r#"{"a":[]}"#,
        ] {
            assert!(validar("hola", malo).is_none(), "{malo}");
        }
        let larga = format!(r#"{{"r":"{}"}}"#, "a".repeat(MAX_RESPUESTA + 1));
        assert!(validar("hola", &larga).is_none());
    }

    /// Conversa con los proveedores de verdad:
    /// El 12/12 la IA repitió su respuesta anterior a un pedido largo de plan. Con IA real:
    /// `set -a; . ./.env; set +a; cargo test chat::tests::pide_un_plan_largo -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn pide_un_plan_largo() {
        let ia = Ia::desde_entorno();
        let m = |rol, t: &str| MensajeChat {
            rol,
            texto: t.into(),
        };
        let mensajes = [
            m(
                Rol::L,
                "¡Hola! Soy Lukia. ¿Cuánta plata tienes hoy, más o menos?",
            ),
            m(
                Rol::U,
                "en total tengo 4000 soles ahorrados en mi cuenta de Scotiabank mensualmente me cae 1300 soles y este mes de diciembre me va a caer 500 más pero solamente es por diciembre por Navidad",
            ),
            m(
                Rol::L,
                "¡Qué buena onda! Tener 4000 soles ahorrados es un buen base. Con tu ingreso de 1300, vamos a ver cómo juntar el extra para Navidad.",
            ),
            m(
                Rol::U,
                "Quiero que me hagas un plan de ahorro para poder manejar bien mis ingresos y no gastar de más lo que quiero es ahorrar lo máximo posible si es posible un 80% Pero eso lo dejo a consideración tuya ten en cuenta de que gasto pasajes 150 soles mensuales aproximadamente pero quiero que me hagas un plan para enero febrero marzo que voy a estar de vacaciones",
            ),
        ];
        let contexto = "primera conversación: sí\nle falta contarte: cuánta plata tiene hoy, para qué ahorra y cuánto necesita\nperfil: tiene ahorrado S/ 4000.00, le entra S/ 1300.00 al mes\nplata hoy: no la dijo\neste mes: entró S/ 0.00, salió S/ 20.00\nplanes de ahorro: ninguno";
        for _ in 0..3 {
            println!("{:?}", ia.chat(contexto, &mensajes).await);
        }
    }

    /// `set -a; . ./.env; set +a; cargo test chat::tests::prueba_real -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn prueba_real() {
        let ia = Ia::desde_entorno();
        let datos = "hoy: 12 de diciembre, faltan 19 días para fin de mes\nmes: entró S/ 600.00, salió S/ 420.00\nritmo: S/ 25.00 por día\ngasto del mes por categoría: Comida y menú S/ 210.00, Pasajes S/ 90.00, Salidas S/ 120.00";
        let mut mensajes: Vec<MensajeChat> = Vec::new();
        let mensaje = |rol, texto: &str| MensajeChat {
            rol,
            texto: texto.into(),
        };
        // la primera conversación, como la arma la app: lo que falta va bajando hasta "nada"
        for (frase, falta) in [
            (
                "hola",
                "cuánta plata tiene hoy, cuánto tiene ahorrado, cuánto le entra al mes, para qué ahorra y cuánto necesita",
            ),
            (
                "tengo 300 soles y 2 mil ahorrados, me dan 600 al mes",
                "para qué ahorra y cuánto necesita",
            ),
            (
                "quiero ahorrar para una laptop de 2500",
                "para qué ahorra y cuánto necesita",
            ),
            ("en que se me va la plata?", "nada"),
        ] {
            let contexto = format!("primera conversación: sí\nle falta contarte: {falta}\n{datos}");
            mensajes.push(mensaje(Rol::U, frase));
            let inicio = std::time::Instant::now();
            let r = ia.chat(&contexto, &mensajes).await;
            println!("{frase:?} -> {r:?} en {} ms", inicio.elapsed().as_millis());
            let texto = r.map(|r| r.texto).unwrap_or_else(|| "...".into());
            mensajes.push(mensaje(Rol::L, &texto));
        }
    }
}
