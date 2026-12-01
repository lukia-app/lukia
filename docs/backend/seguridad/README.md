# Seguridad · Modelo de amenazas de LukIA

> Parte del [diagnóstico del backend](../README.md). Pedido del usuario (29-nov-2026): LukIA será pública y gratis, así que hay que impedir que **abusen de la IA**, que **vulneren los datos de los usuarios** y que se filtren **los datos del equipo**. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO**, **INFERIDO**.

## Qué protegemos

| Activo | Por qué importa | Documento |
|---|---|---|
| El cupo gratis de IA y el saldo de DeepSeek | Si se acaba, nadie puede anotar con frases; si hay tarjeta, cuesta plata | [01-abuso-de-ia.md](01-abuso-de-ia.md) |
| Los datos financieros de los usuarios (correo, gastos, saldos) | Son datos personales: hay que cumplir la Ley 29733 y la política de Play | [02-datos-de-usuarios.md](02-datos-de-usuarios.md) |
| Las claves, la llave de firma, las cuentas y los correos del equipo | El repo `lukia-app/lukia` es **público**: lo que entre a git queda a la vista para siempre | [03-secretos-y-equipo.md](03-secretos-y-equipo.md) |
| El cupo de las plataformas (Cloud Run, Neon) | Una avalancha de peticiones apaga la app o genera cobros | [01-abuso-de-ia.md](01-abuso-de-ia.md) |

## Quién podría atacar y cómo

| # | Atacante | Qué intenta | Defensa principal |
|---|---|---|---|
| A1 | Alguien que saca la URL del servidor del APK | Usar `/ia/*` como IA gratis para otra cosa | Sesión obligatoria y límites por cuenta y globales. Play Integrity al entrar |
| A2 | Alguien con muchas cuentas de Google | Multiplicar el cupo diario | Tope **global** diario por ruta y alerta de cuentas nuevas |
| A3 | Un usuario curioso | Leer o pisar los datos de otro adivinando un uuid | Todo filtra por el `usuario_id` del token; `id_ajeno` en `/sync` |
| A4 | Un usuario que escribe "ignora las instrucciones…" | Que la IA devuelva otra cosa o contamine la caché | Salida validada por un esquema cerrado; la caché solo usa la clave normalizada |
| A5 | Alguien que roba un token de sesión | Leer los datos de esa cuenta | Token guardado en el Keystore, solo su hash en la base, caducidad y `POST /auth/salir` |
| A6 | Una filtración de la base o de una copia | Llevarse correos y gastos | No hay nombres ni huellas legibles, el usuario de la app no puede cambiar el esquema y las copias van cifradas |
| A7 | Un descuido del equipo | Subir una clave, la llave `.jks` o un correo personal al repo público | `.gitignore`, protección de push de GitHub, secretos fuera de git y correo `noreply` en los commits |
| A8 | Una dependencia con una falla | Ejecutar código o filtrar datos | `cargo deny` y Dependabot en el CI, y versiones fijas en `Cargo.lock` |

## Lo que queda fuera

- **Un celular con root o con malware.** Si el teléfono del usuario está comprometido, LukIA no puede proteger sus datos locales. Se dice en la política.
- **Ataques de denegación grandes (DDoS).** Para LukIA, el tope de gasto es `--max-instances`. Si hay un ataque, la app se pone lenta o se cae, pero no cobra.

## Cómo se usa

- **Antes de cerrar cada sesión del mapa**, se revisa la [lista por sesión](04-lista-por-sesion.md).
- **Cada defensa tiene una prueba.** Si no la tiene, cuenta como pendiente.
