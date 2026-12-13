# LukIA: mapa completo de la app

Guía para construir la app sesión por sesión. Aprobado por el usuario el 28/11/2026. Cada sesión lee este mapa primero, hace la siguiente sesión pendiente del "Avance" y lo actualiza al terminar.

**Referencia para las sesiones 3 a 8:** la investigación del backend en `docs/backend/README.md` (PR #4). El 01/12/2026 el usuario aceptó sus ADR 0005 (IA), 0006 (IA solo cuando el lector duda) y 0012 (Supabase), y la revisión C18 (dos clientes OAuth); ya están aplicados aquí. El resto de sus propuestas (por ejemplo C19) sigue pendiente de decidir.

## 1. Qué es y por qué
LukIA es una app Android de finanzas para universitarios peruanos: gente con ingresos variables (propinas, mesada, cachuelos) que paga casi todo con Yape. Se basa en el artículo del profesor Grados-Espinoza (2025) y construye su "trabajo futuro": IA, mejor diseño (su punto débil, con ~33% de aprobación) y análisis de tendencias. Al final se mide con su mismo cuestionario.

**La idea central (decidida por el usuario):** la app **lleva la cuenta sola**. El estudiante no debería tener que ingresar datos. Los movimientos digitales se capturan leyendo las notificaciones de pago. Solo lo que se paga en efectivo se anota, y en ese caso con una frase rápida.

## 2. Metas, no-metas y anti-metas
- **Metas:**
  - Capturar sola los pagos y cobros de Yape, Plin y las tarjetas de débito.
  - Responder "¿Me alcanza?" sin que el usuario haga nada.
  - Diseño atractivo.
  - Funcionar sin internet y sincronizar después.
  - Recuperar todo al entrar con Google en otro celular.
- **No-metas:**
  - iOS.
  - Leer SMS (prohibido por Play para esta app).
  - Conectarse a cuentas de banco (no existe esa vía en Perú).
  - Leer la pantalla de otras apps (servicio de accesibilidad, prohibido para este uso).
- **Anti-metas (sería un fracaso aunque funcione):**
  - Que los nombres de personas o los códigos de verificación salgan del celular. *(Excepción del 12/12, decidida por el usuario: lo que se escribe o dicta en el chat con Lukia va a la IA tal cual, nombres incluidos. Desde la sesión 14 también los archivos que el usuario sube al chat: estados de cuenta en PDF o fotos.)*
  - Que Google rechace la app por cómo usa el permiso de notificaciones.
  - Que el usuario tenga que llenar formularios para que la app sirva.

## 3. Límites
- **Fechas:**
  - **Cambio del 06/12 (decidido por el usuario): LukIA ya no sale por Play Store, ni en la prueba cerrada.** Los amigos la prueban con un APK firmado que se les pasa directo (la forma final de repartirla se decide después). Calendario: app lista el **mié 9/12**, amigos prueban el jue 10, arreglos el vie 11, presentación preparada el sáb–dom y presentada el **lun 14/12**. Lo de abajo sobre Play queda solo como historia.
  - La presentación es el **7 o el 14 de diciembre de 2026** (no está confirmado cuál).
  - La versión que se presenta (sesiones 0 a 8) debe estar en la prueba cerrada **antes del 6/12**.
  - Publicarla para todos antes de la presentación no es posible por los plazos de Google: 12 testers durante 14 días más hasta 7 días de revisión.
  - **No se consiguieron los 12 testers al 30/11 (dicho por el usuario el 01/12).** No habrá producción en diciembre; se sigue igual con el código y se presenta con la prueba cerrada.
  - En la presentación, la app se instala desde Play con el enlace de la prueba cerrada, y el profesor puede ser tester.
  - Los testers responden el cuestionario del profesor (Google Forms) en los últimos días de la prueba, alrededor del 10 al 13 de diciembre. Esto es una decisión mía, porque el usuario no lo sabía.
- **Alcance:** el pedido es todo, así que las sesiones siguen la prioridad. De la 9 en adelante son extras para después de la presentación.
- **Play:**
  - Paquete `com.lukiapp.finanzas`, firmado con la llave del amigo (`credentials.json` y el `.jks` fuera de git).
  - Cada versión sube con un versionCode mayor, que Expo incrementa en remoto.
  - Las actualizaciones van a "Prueba cerrada - Alpha" y no reinician los 14 días.
- **Costos:**
  - IA: 0 USD con Z.ai y Cloudflare; DeepSeek de respaldo con una recarga de 2 a 5 USD.
  - Servidor: 0 USD con Render Free (750 h al mes, sin tarjeta; si se pasan, se apaga sin cobrar).
  - Base de datos: Supabase Free (0 USD hasta unos 400 MB).
- **Privacidad:**
  - A la IA y al servidor solo van montos, comercios, categorías y fechas, más el texto que el usuario escribe para el efectivo.
  - Los nombres de personas y el texto crudo de las notificaciones nunca salen del celular.
  - *(12/12, decidido por el usuario)* En el chat con Lukia, lo que el usuario escribe o dicta va a la IA tal cual, aunque traiga nombres, junto con un resumen de cifras que arma el celular. Lo mismo con los archivos que sube al chat (PDF, con su clave si la tiene, o fotos): van al servidor y a la IA tal cual.
- **Código:** se siguen las reglas del repo (README): ramas desde `dev`, PR con CI verde, pruebas con Jest y `cargo test`, `/simplify` y `/code-review` antes de cerrar cada sesión.

## 4. Cómo se construye (decidido)
La propuesta ya fija el stack:
- **App:** React Native + Expo + TypeScript, Expo Router, NativeWind, react-native-gifted-charts, expo-notifications, expo-image-picker.
- **Servidor:** Rust + Axum, SQLx con Postgres, reqwest para llamar a la IA.

Lo que se agrega con las respuestas de hoy:

| Tema | Decisión | Quién lo decidió |
|---|---|---|
| Captura automática | Servicio de lectura de notificaciones de Android, escrito como módulo propio de Expo en Kotlin | Usuario: "que sea automático"; el método es mi decisión |
| Apps que se leen | Yape, Plin y **todos los bancos peruanos**: BCP, Interbank, BBVA, Scotiabank, BanBif, Banco de la Nación, cajas municipales y billeteras de bancos. Los nombres de paquete exactos se confirman en la sesión 6 | Usuario |
| Yape cuando el usuario paga | **Yape solo avisa cuando te pagan.** Cuando tú pagas avisa el banco (el usuario lo comprobó con BCP). Las salidas se capturan por la notificación del banco. **Corrección del 01/12:** Yape sí manda un **correo** cuando tú pagas (al parecer solo si es más de S/ 10). No se usa: leer los avisos de Gmail obligaría a mirar todos los correos y arriesga la revisión de Google | Usuario (prueba real) |
| Mismo pago avisado dos veces | Un pago puede avisarse en Yape y en el banco. Se juntan si coinciden el monto, la dirección y la hora (±3 minutos), aunque vengan de apps distintas | Mi decisión |
| Bancos con formato desconocido | Un lector genérico en el celular: busca "S/ 12.50" y palabras como "pagaste", "consumo", "recibiste" o "te yapeó". Lo que no entiende queda como "por revisar" y **no se manda a la IA**, porque puede traer nombres | Mi decisión |
| Yape solo con DNI (sin banco) | Sus pagos no generan aviso de banco y no se capturan solos. Se cubren con la frase rápida y la captura del saldo, y la app lo explica | Mi decisión |
| Si Google rechaza la lectura de notificaciones | La función va detrás de un interruptor: Play puede recibir la versión sin ella, y para la presentación se instala la versión completa directo en el celular | Mi decisión |
| Tres versiones (13/12) | Play Protect bloquea cualquier APK bajado de internet que lea notificaciones. **web** (APK de GitHub y del QR): sin lector; anota pagos con "Compartir con LukIA" (constancias), Gmail y efectivo. **demo**: con lector, solo por cable (adb) en el celular de demostración, nunca se publica. **play**: con lector, para Play Store. Se compila con `scripts/compilar.sh web\|demo\|play` (PR #31) | Usuario |
| Candado de DeepSeek (13/12) | En el chat se elige el modelo: **Gratis** (GLM 4.7 Flash por Z.ai o Cloudflare) por defecto, o **DeepSeek Flash**, que paga el equipo y se abre con un código de acceso (`CODIGO_IA` en el servidor, 12 letras o más). El servidor revisa el código: 5 intentos por cuenta al día, guarda solo el hash y al cambiar el código cierra a todos. DeepSeek ya no es respaldo de la cadena gratis | Usuario |
| Nombres al reinstalar | Se aceptan perdidos: los movimientos vuelven sin el nombre de la persona | Usuario |
| Sin internet | El celular guarda primero (SQLite) y sincroniza después; el servidor guarda la copia y recupera los datos en otro celular | Usuario |
| Privacidad | El texto se lee en el celular; los nombres de personas no salen | Usuario |
| Efectivo | Frase rápida con IA (voz del teclado o texto) más un recordatorio en la noche (21:00 por defecto, se cambia o apaga en Ajustes). **Un gasto por frase** (varios por frase, después de la presentación) *(02/12)* | Usuario |
| ¿Me alcanza? | Ritmo automático de entradas y salidas, más una captura opcional del saldo que lee la IA | Usuario |
| Cuenta | Entrar con Google; el servidor emite su propio token | Usuario |
| Categorías | La lista propuesta en la sección 6, a ajustar cuando haya encuesta | Usuario me lo delegó |
| Diseño | Lo propongo yo, partiendo de los colores del ícono (#0C0D22 y morado), y el usuario lo aprueba viendo las pantallas | Usuario |
| Servidor en internet (cambiado el 11/12) | **Render Free** en Virginia (junto a Supabase): 0 USD, sin tarjeta, 750 h al mes (alcanzan para todo el mes encendido); si se pasan, se apaga sin cobrar. Se duerme tras 15 min sin uso y tarda hasta 1 min en despertar (la app se rinde a los 15 s), así que un despertador gratis (cron-job.org) llama a `/health` cada 10 min. Render puede reiniciar los servidores gratis cuando quiera (cortes cortos, aceptado para la prueba). Descartados: Railway Free (la cuenta del usuario, con la prueba vencida, da "Free plan resource provision limit exceeded" con 0 proyectos), Koyeb (pide tarjeta con retención de 29 USD) y Cloud Run (pide tarjeta y no tiene tope que lo apague). Respaldo: Cloud Run con alerta de 1 USD | Usuario (11/12) |
| Proveedor de IA (cambiado el 01/12) | Una cadena detrás de un trait `ProveedorIa`, todos compatibles con OpenAI: 1) **Z.ai** `glm-4.7-flash` (texto, `json_object`) y `glm-4.6v-flash` (imágenes), gratis; 2) **Cloudflare Workers AI** `@cf/zai-org/glm-4.7-flash`, gratis; 3) **DeepSeek** `deepseek-flash` de respaldo con 2–5 USD. Thinking apagado y `temperature 0` (en Cloudflare se apaga con `chat_template_kwargs: {enable_thinking: false}`; `thinking` no le hace efecto, comprobado el 02/12). Se pasa al siguiente ante 429, 5xx, timeout o JSON inválido. Las pruebas usan una IA falsa. Detalle: ADR 0005 | Usuario (acepta ADR 0005) |
| Cuándo se llama a la IA (nuevo, 01/12) | Primero un lector de frases con reglas y un diccionario de unas 150 marcas en el celular; luego una caché compartida comercio → categoría en Postgres (sin `usuario_id`, escrita solo por la IA); la IA solo si eso duda, y en lote. El saldo se lee con **ML Kit en el celular**; `/ia/leer-saldo` queda de respaldo detrás de un interruptor. Detalle: ADR 0006 | Usuario (acepta ADR 0006) |
| Borrar cuenta y cerrar sesión (nuevo, 01/12) | **Borrar mi cuenta** borra el servidor y también todo lo del celular. **Cerrar sesión** primero intenta subir lo pendiente y luego limpia el celular (si queda algo sin subir, avisa y pide confirmar); al volver a entrar, todo baja del servidor. En los dos casos se borran también los gastos de la 1.0 guardados en kv-store (antes "nunca se borran"). Tema y apps leídas se conservan | Usuario |
| Lukia, asistente de chat (nuevo, 12/12) | Después de entrar, Lukia conversa para conocer la plata del usuario (saldo, ahorro, ingreso del mes y meta) y después sigue a mano desde Inicio para gráficos, proyección a fin de mes y planes de ahorro. Se le puede escribir o hablar (`expo-speech-recognition`, en el celular). La IA solo conversa: el celular manda un resumen de cifras y dibuja los gráficos con sus propios datos; la IA pide acciones (`perfil`, `grafico`, `plan`) que el servidor revisa. Perfil, planes y chat viven solo en el celular (kv-store), sin sincronizar. Tope aparte de 40 mensajes al día | Usuario (la idea y la privacidad); el método es mi decisión |
| Base de datos (cambiado el 01/12) | **Supabase Free** en `us-east-1` desde la prueba cerrada, en vez de Neon (que se cae cerca de los 60 usuarios al día). Pooler en modo sesión (puerto 5432), copia diaria propia con `pg_dump`. Detalle: ADR 0012 | Usuario (acepta ADR 0012) |

**Alternativas descartadas:**
- *Servidor como única fuente de los datos (propuesta original):* sin señal no se puede anotar, y las notificaciones llegan aunque no haya datos móviles.
- *Librería de terceros para leer notificaciones:* manda todas las notificaciones a JavaScript. Un módulo propio filtra por app en Kotlin antes de leer nada, que es más seguro para Google y más simple de explicar.

## 5. Arquitectura
```
Notificación de Yape/banco ──▶ [Kotlin: filtra por app, descarta códigos de verificación, encola]
                                        │
Frase de efectivo / captura ──▶ [App JS: lectores por app → SQLite local] ──sync──▶ [Rust Axum] ──▶ Postgres
                                        │                                              │
                                   pantallas                               IA: Z.ai → Cloudflare → DeepSeek (claves solo aquí)
```
1. **Kotlin (`LukiaNotificaciones`):**
   - Recibe cada notificación y mira solo el nombre de la app que la envió. Si no está en la lista, la ignora sin leer el texto.
   - Si está en la lista y no parece un código de verificación, guarda `{app, titulo, texto, hora}` en una cola local del celular.
   - Al reconectarse, revisa las notificaciones que siguen en la barra para no perder ninguna.
2. **JS:**
   - Al abrir la app y en una tarea de fondo periódica (expo-background-task), vacía la cola y pasa cada aviso por el lector de su app (funciones TypeScript con pruebas).
   - Saca tipo, monto, contraparte y comercio, y guarda el movimiento en SQLite. Nombre de persona → solo en el celular. Comercio → puede ir a la IA para categorizarlo.
   - Usa una huella para no duplicar: app + monto + minuto + texto normalizado.
3. **Sincronización:** una bandeja de salida con los cambios pendientes, que se envían en `POST /sync`. Los ids (uuid) se generan en el celular. Si dos cambios chocan, gana el más reciente según `actualizado_en`.
4. **Servidor:** cuentas, copia de los datos, IA (con límite diario por usuario) y los cálculos de "¿Me alcanza?" y de los reportes.

## 6. Datos
**Celular (SQLite, expo-sqlite):**
- `movimientos`: los mismos campos que en el servidor, más `pendiente_sync`.
- `contrapartes_locales(nombre, categoria_preferida)`: nombres de personas → categoría que el usuario eligió. **Nunca se sincroniza.**
- `avisos_procesados(huella)`.
- `ajustes`: apps activadas, hora del recordatorio, último saldo. El token de LukIA va aparte, cifrado, en `expo-secure-store` *(cambio del 01/12/2026)*.

**Servidor (Postgres):**
- `usuarios(id uuid, google_sub único, correo, creado_en)`
- `sesiones(token_hash, usuario_id, creado_en)`
- `movimientos(id uuid, usuario_id, tipo 'gasto'|'ingreso', centimos int, categoria, metodo 'yape'|'plin'|'tarjeta'|'efectivo'|'otro', origen 'notificacion'|'frase'|'manual'|'captura', comercio null, nota null, fecha timestamptz, huella, actualizado_en, borrado bool)`. **No guarda nombres de personas.**
- `saldos(usuario_id, centimos, fecha, origen 'captura'|'manual')`
- `uso_ia(usuario_id, dia, llamadas)`
- Extras: `amigos` y `deudas` ("Me debes"), `fechas_ciclo` (calendario).

**Categorías:**
- **Gastos:** Comida y menú · Pasajes · Universidad (copias, materiales) · Celular e internet · Salidas · Compras · Salud · Yape a personas · Otros.
- **Ingresos:** Mesada o propina · Cachuelo o trabajo · Me devolvieron · Otros ingresos.

Los montos siempre se guardan en céntimos enteros, como ya hace `app/gastos.ts`.

## 7. API (Axum)
| Ruta | Qué hace |
|---|---|
| `GET /health` | Ya existe |
| `POST /auth/google {id_token}` | Verifica el token de Google y crea o encuentra el usuario. Devuelve el token de LukIA |
| `DELETE /cuenta` | Borra el usuario y todos sus datos (lo exige Play) |
| `DELETE /sesion` | Cierra solo la sesión de ese token (botón "Cerrar sesión") |
| `POST /sync {cambios, cursor}` | Aplica los cambios del celular y devuelve los nuevos desde el cursor |
| `POST /ia/interpretar {texto}` | "menu 8 lucas efectivo" → `{tipo, centimos, categoria, metodo, nota}` |
| `POST /ia/categorizar {comercios[]}` | Nombres de comercio → categoría (en lote, para gastar menos) |
| `POST /ia/leer-saldo {imagen}` | Respaldo detrás de un interruptor: el saldo se lee primero en el celular con ML Kit. Captura de Yape o del banco → `{centimos}` |
| `POST /ia/chat {mensajes, contexto}` | Lukia: hasta 40 mensajes (`rol` u/l) y el resumen del celular → `{texto, acciones}`; tope de 40 por día aparte del de las frases (columna `uso_ia.chat`) |
| `POST /ia/archivo {tipo, datos, clave?}` | *(Sesión 14)* Un PDF o una foto que el usuario sube al chat → `{texto}` con sus movimientos y totales sumados por el servidor; 422 `clave` si el PDF pide clave, 422 `ilegible` si no se puede leer. Cuenta en el tope del chat |
| `GET /resumen?mes=AAAA-MM` | Entradas, salidas, gasto por categoría y por día, proyección de "¿Me alcanza?" |

Reglas comunes:
- Todo va con el token de LukIA (salvo `/health` y `/auth`).
- La IA tiene un límite de llamadas por día y por usuario; si se pasa, responde 429.
- La IA siempre responde en JSON y el servidor revisa cada campo antes de aceptarlo.

## 8. "¿Me alcanza?" (cuenta en el celular, sin IA)
*(Cambio del 09/12, decidido por el usuario: la cuenta y los reportes se hacen en el celular con SQLite, no hay `/resumen`; el saldo se escribe a mano, sin captura ni ML Kit, y se guarda solo en el celular en `kv-store` (clave `saldo`), sin sincronizar. Gráficos con `react-native-svg` y `View`, sin gifted-charts.)*
- **Ritmo:** gasto promedio por día en los últimos 14 días, o los que haya.
- **Con saldo capturado:** saldo de hoy = último saldo + entradas − salidas desde esa fecha. Día sin plata = hoy + saldo ÷ ritmo.
- **Sin saldo:** sobrante del mes = entradas del mes − salidas del mes − ritmo × días que faltan.
- **Mensaje:** se arma con plantillas simples ("A este ritmo te quedas sin plata el día 22" o "Vas bien: te sobrarían S/ 40"). Que la IA lo redacte queda para el coach (sesión 13).
- Funciona sin internet mostrando el último resultado guardado.

## 9. Pantallas
1. **Bienvenida:** entrar con Google.
2. **Activar lectura automática:** explica en simple qué lee, qué no lee y que los nombres no salen del celular (Google exige este aviso). Después lleva a los ajustes de Android. Si el celular es Xiaomi, Samsung u otro que apaga la lectura para ahorrar batería, guía al usuario para quitar esa restricción.
3. **Inicio / ¿Me alcanza?:**
   - El mensaje grande, cuánto entró y salió este mes y el ritmo diario.
   - Un botón opcional "Ajustar con mi saldo" (captura).
   - Un aviso si la lectura automática dejó de funcionar (por ejemplo, "No leo avisos desde hace 2 días").
4. **Movimientos:**
   - Lista por día con categoría, método y origen.
   - Al tocar uno se puede cambiar la categoría. Si es una persona, se recuerda en el celular.
5. **Anotar efectivo:** una caja de texto (el micrófono del teclado sirve para dictar). La IA lo ordena, el usuario ve la vista previa y confirma. Sin internet: si el lector del celular entiende el monto, se guarda (con "Por revisar" si no sabe la categoría); si no, pide escribir el monto con números. No hay cola de frases pendientes *(cambio del 02/12, decidido por el usuario)*.
6. **Reportes:** torta por categoría y barras por día (gifted-charts).
7. **Ajustes:**
   - Qué apps se leen y la hora del recordatorio de efectivo.
   - Cerrar sesión, borrar mi cuenta y "Acerca de" (cita al artículo del profesor).
8. **Extras:** Me debes, Wrapped, calendario, coach.

### Diseño aprobado (sesión 1, 28/11/2026)
El prototipo navegable es `docs/diseno.html`. Se abre en el celular con `python3 -m http.server 8765` dentro de `docs/` y `adb reverse tcp:8765 tcp:8765`. Es la referencia visual de cada pantalla.

**Colores** (el tema es Claro por defecto, cambiado por el usuario el 11/12; antes seguía al sistema. En Ajustes → Apariencia se elige Oscuro, Claro o Sistema):

| Uso | Oscuro | Claro |
|---|---|---|
| Fondo | #0C0D22 | #F6F5FB |
| Tarjeta | #15172E | #FFFFFF |
| Tarjeta alta (chips, íconos) | #1D2040 | #EFEDF8 |
| Borde | #2A2D4D | #E4E1F0 |
| Texto | #F4F2FF | #14152B |
| Texto suave | #A6A3C4 | #5B5878 |
| Principal (botones; texto encima #FFFFFF) | #7C3AED | #6D28D9 |
| Texto morado / activo | #C4B5FD | #6D28D9 |
| Entra plata | #34D399 | #047857 |
| Sale plata | #FB7185 | #BE123C |
| Aviso (texto / fondo / borde) | #FBBF24 / ámbar 12% / ámbar 40% | #92400E / #FEF3C7 / #FCD34D |
| Barra de abajo | #11122A | #FFFFFF |
| Torta por categoría | #A78BFA #38BDF8 #F472B6 #FBBF24 #FB923C #818CF8 #64748B | #7C3AED #0284C7 #DB2777 #D97706 #EA580C #4F46E5 #64748B |

Todos los textos pasan el contraste 4.5:1. Las entradas y salidas llevan siempre + / − y una flecha, no solo color.

**Letra:** Plus Jakarta Sans (`@expo-google-fonts/plus-jakarta-sans`), con pesos 400, 600, 700 y 800. Montos con números de ancho fijo (`fontVariant: ['tabular-nums']`). Tamaños: monto grande 40/800, título 26/700, subtítulo 18/700, texto 16/400, detalle 13, mínimo 12.

**Medidas:**
- Espacios: 4, 8, 12, 16, 24 y 32.
- Bordes redondeados: campos 12, tarjetas 16, hoja inferior 24, chips y botones redondos.
- Toques de 48 como mínimo.
- Íconos de trazo 2 en 16, 20 y 24 (estilo Lucide: `lucide-react-native`).

**Componentes base:** Botón (principal, secundario y Google), Tarjeta, FilaMovimiento, Chip (filtro y categoría), Campo de texto, Aviso, Interruptor, Selector de tema, Hoja inferior y Barra de abajo con 5 botones (Inicio, Movimientos, + Anotar, Reportes y Ajustes). La barra se oculta en Bienvenida, Activar y Anotar efectivo.

## 10. Sesiones (en orden)
| # | Sesión | Termina cuando |
|---|---|---|
| 0 | Guardar lo pendiente (paquete, llave local, ficha, este mapa y `CLAUDE.md`), PR a `dev` | El PR tiene el CI en verde |
| 1 | Diseño: propuesta visual de las pantallas 1 a 7 en el navegador, el usuario la aprueba; colores, tipografía y componentes base | El diseño está aprobado |
| 2 | Base de la app: Expo Router, NativeWind, SQLite con migraciones, versión de prueba para instalar en el celular, pantallas vacías navegables | Se instala en el celular y navega |
| 3 | Servidor base: Postgres local (Docker), migraciones SQLx, `/auth/google` (el `aud` es el **Web Client ID**, en `GOOGLE_CLIENT_ID`), sesiones, `DELETE /cuenta`, Postgres en el CI | `cargo test` pasa, con pruebas que usan Postgres |
| 4 | Movimientos y sincronización: `/sync` en el servidor; en la app, la bandeja de salida, la lista de movimientos y la edición de categoría | Un gasto creado sin internet aparece en el servidor al volver la señal |
| 5 | IA: lector de frases con reglas y diccionario de marcas en el celular; cuentas de Z.ai, Cloudflare y DeepSeek (confirmar con clave real los modelos, el modo JSON y los límites); la cadena de proveedores, `/ia/interpretar`, límite diario, IA falsa en las pruebas; pantalla "Anotar efectivo" y recordatorio de la noche | "menu 8 lucas efectivo" queda bien guardado |
| 6 | Lectura automática: módulo Kotlin, cola, `/ia/categorizar` con la caché comercio → categoría (movidos desde la sesión 5 el 02/12, decidido por el usuario), revisión al reconectar, lectores de Yape, Plin y bancos **con las capturas reales**, huella anti-duplicados, pantalla de activación y avisos de batería. *(06/12: como se instala por APK, en Android 13+ el acceso a notificaciones está bloqueado hasta que el usuario toca Info de la app → ⋮ → Permitir ajustes restringidos; la pantalla de activación debe mostrar esos pasos. Solo lectores de las apps con capturas reales.)* | Un pago real de Yape aparece solo en la lista |
| 7 | ¿Me alcanza? y reportes: `/resumen`, cálculo, lectura del saldo con ML Kit en el celular (`/ia/leer-saldo` solo de respaldo), gráficos, pantalla de inicio | La proyección es correcta en las pruebas con datos inventados |
| 8 | *(Recortada el 06/12: sin ficha de Play, sin "Seguridad de los datos", sin revisión de Play ni cliente OAuth de la llave de firma de Play. Queda: servidor en internet, Supabase `lukia-prod` con copia diaria, variables secretas, quitar `usesCleartextTraffic`, agregar los correos de los amigos en "Usuarios de prueba" de Google y APK firmado con la llave de subida. Hecho = el APK final entra con el correo de un amigo contra el servidor real.)* Antes: Publicar la v2: elegir el servidor (comparar precios actuales; la investigación recomienda Cloud Run, ver `docs/backend/hosting/`), Supabase Free (`lukia-prod` y `lukia-prueba`) con copia diaria y prueba de restauración, variables secretas; actualizar `docs/privacidad.html` y una página web para pedir el borrado de la cuenta; formulario "Seguridad de los datos"; revisar lo que exige Play para el acceso a notificaciones; ficha completa; build y subida a la prueba cerrada | Google aprueba la versión |
| 9 | Extra: foto de boleta → gasto (IA con imágenes) | |
| 10 | Extra: Me debes (amigos por código o QR, recordatorios amables) | |
| 11 | Extra: resumen Wrapped del mes para compartir | |
| 12 | Extra: calendario universitario (matrícula, exámenes, fin de ciclo) | |
| 13 | Extra: coach con IA en lenguaje simple | |

**Notas para todas las sesiones:**
- Las sesiones 0 a 8 son las de las 2 semanas. Si el tiempo se acaba, la 7 se reduce al cálculo básico y la 8 nunca se salta.
- Cada sesión empieza leyendo este mapa y termina con pruebas, `/simplify`, `/code-review` y un PR a `dev`.

**Calendario nuevo (06/12):** lun 7/12 sesión 6 · mar 8/12 sesión 7 (puede avanzar en paralelo con la 6) · mié 9/12 sesión 8 recortada.

**Calendario anterior:** sesiones 0 a 4 entre el 29/11 y el 2/12 · sesiones 5 a 7 entre el 3/12 y el 5/12 · sesión 8 el 5–6/12, para que esté en la prueba antes del 7/12.

## 11. Lo que necesito del usuario y cuándo
- **Testers:** no se llegó a 12 al 30/11, así que no hay producción en diciembre. Igual conviene sumar los que se pueda a la prueba cerrada (y al profesor) para la presentación y el cuestionario.
- **Antes de la sesión 6:**
  - Capturas reales de notificaciones de Yape (recibir), Plin y de **todos los bancos** que se consigan entre los compañeros (BCP, Interbank, BBVA, Scotiabank, BanBif, Banco de la Nación, cajas), tanto pagando como recibiendo.
  - 3 o 4 capturas por app. Se pueden tapar nombres y números.
- **Sesión 3:** crear en el mismo proyecto de Google un cliente OAuth **Web**, cuyo ID usa el servidor, y **tres** clientes **Android** (paquete `com.lukiapp.finanzas`). Cada cliente Android admite una sola huella SHA-1, así que hay uno por llave: la de pruebas (`android/app/debug.keystore`, la que firma el APK local), la de subida y la de firma de Play (Play Console → Integridad de la app). *(Cambio del 01/12/2026: antes decía un cliente Android con dos huellas.)*
- **Sesión 5:** crear las cuentas de Z.ai y Cloudflare (gratis, sin tarjeta) y cargar 2–5 USD en DeepSeek de respaldo.
- **Sesión 8:** crear las cuentas de Render y cron-job.org (sin tarjeta) y el proyecto `lukia-prod` en Supabase; aprobar cualquier gasto. *(11/12: ya no hace falta tarjeta, se cambió Cloud Run por Render Free.)*

## 12. Lo que queda a criterio del constructor
- Nombres internos, estructura de carpetas y librerías menores.
- El formato exacto de la cola en Kotlin.
- Cada cuánto corre la tarea de fondo.
- El texto exacto de los mensajes, siguiendo el tono de la propuesta: simple, peruano y sin palabras de banco.

## Cómo se comprueba el mapa completo
- **Sesiones 0 a 8:** con la app instalada en un celular real, un Yape real aparece solo, un gasto en efectivo dictado se guarda, "¿Me alcanza?" muestra una proyección, y al reinstalar y entrar con Google vuelve todo.
- **En cada sesión:** CI verde (`npm test`, `cargo fmt`, `clippy`, `cargo test`).

## Avance (actualizar al terminar cada sesión)
| # | Estado | Fecha | Notas para la siguiente sesión |
|---|---|---|---|
| 0 | Hecha | 28/11/2026 | Cambios guardados en `borrador-play` (PR #2 a `dev`); falta que un compañero lo apruebe para unirlo. La versión 5 (1.0.0) está aprobada y activa en "Prueba cerrada - Alpha" desde el 28/11. Testers: solo algunos; recordar al usuario completar 12–15 antes del 30/11 |
| 1 | Hecha | 28/11/2026 | Diseño aprobado por el usuario en su celular (vivo V2418), con modo oscuro y claro. Detalle en "Diseño aprobado" (sección 9) y prototipo en `docs/diseno.html`. Sesión 2: pasar los colores a NativeWind con modo oscuro y claro, cargar Plus Jakarta Sans y armar los componentes base. El usuario quiere ver la app compilada en su celular |
| 2 | Hecha | 01/12/2026 | Base nueva en `app/src/` (Expo Router, NativeWind 4, tema Oscuro/Claro/Sistema, SQLite con migraciones, componentes base); PR #6. El usuario la aprobó en su celular. Los ajustes van en `expo-sqlite/kv-store`, no en una tabla. Los gastos de la 1.0 se importan una vez y no se borran. APK local: `npx expo prebuild -p android` y `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` con JDK 21 (`~/.local/share/jdk21`; Java 27 no sirve), unos 12 min; la cola gratis de EAS tardó más de 1 h. Sesión 3: crear los dos clientes OAuth (Android y Web) y Postgres en Docker; quitar el `shortcut:` de `src/app/index.tsx` (siempre abre en Bienvenida) y conectar "Continuar con Google". Faltan en Ajustes: Cerrar sesión y Borrar mi cuenta |
| 3 | Hecha | 01/12/2026 | Servidor con Postgres (Docker local y en el CI), `/auth/google`, `DELETE /sesion` y `DELETE /cuenta`; app con Continuar con Google, Cerrar sesión y Borrar mi cuenta; PR #7. Probado en el celular del usuario. Google Cloud está en la **cuenta del usuario** (proyecto `lukia-516419`), no en la de Alex. Creados el cliente Web y los Android de pruebas y de subida; **falta el de la llave de firma de Play** (huella en el Play Console de Alex). La pantalla de Google sigue en "Testing": solo entran los correos de *Usuarios de prueba*; publicarla en la sesión 8 (pide la página de privacidad y el dominio). Para probar en el celular: `app/.env` con `EXPO_PUBLIC_API_URL=http://<IP de la PC>:8080` y `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; `server/.env` con `GOOGLE_CLIENT_ID`; tras `expo prebuild`, agregar a mano `android:usesCleartextTraffic="true"` en `android/app/src/main/AndroidManifest.xml` (solo en local, la carpeta no va a git). Sesión 4: si el servidor responde 401, borrar el token y volver a Bienvenida (`shortcut:` en `src/app/index.tsx`); centralizar los errores del servidor. Sesión 8: las sesiones no vencen (`shortcut:` en `server/src/auth.rs`). Pendiente que el usuario decida si "Borrar mi cuenta" también borra los datos del celular |
| 4 | Hecha | 01/12/2026 | `POST /sync` en el servidor (tabla `movimientos` con `version` de una secuencia como cursor; gana el `actualizado_en` más reciente y al celular que pierde se le devuelve la ganadora; valida cada campo y responde 422). En la app: `src/datos/sync.ts` (sube lo pendiente y baja lo nuevo; corre al abrir, al volver al frente, al volver la señal o cambiar de red, y tras cambiar una categoría), todas las llamadas pasan por `api()` en `src/sesion.ts` (15 s de límite; un 401 olvida el token y vuelve a Bienvenida, sin borrar datos), marca de dueño de los datos (`usuario` en kv-store) para no mezclar cuentas, y "Cerrar sesión"/"Borrar mi cuenta" limpian el celular (ver decisión en la sección 4). Probado en el celular del usuario: un cambio en modo avión llegó solo al servidor al volver la señal. Nuevo paquete `expo-network` (agrega el permiso `ACCESS_WIFI_STATE`: declararlo en "Seguridad de los datos" en la sesión 8). Sesión 5: guardar los gastos nuevos con `pendiente_sync = 1` y llamar a `sincronizar()` después; `por_revisar` no se sincroniza: si otro celular revisa un movimiento, en este sigue en "Revisar" (arreglarlo en la sesión 6, cuando haya avisos por revisar). Pendientes menores: si dos celulares sincronizan al mismo tiempo, uno podría saltarse una fila (`shortcut:` en `server/src/sync.rs`) |
| 5 | Hecha | 06/12/2026 | Aprobada por el usuario en su celular el 06/12 (APK local contra el servidor de la PC; el servidor local se enciende con `set -a; . ./.env; set +a; cargo run`, porque no lee `.env` solo). Servidor: `POST /ia/interpretar` (`server/src/ia.rs`): cadena Z.ai → Cloudflare → DeepSeek (cada uno entra solo si están sus variables en `server/.env`; 6 s por proveedor y 13 s en total), validación en Rust (el monto debe salir de los números de la frase), límite de 20 por día en `uso_ia` (día de Lima; cuenta aunque la IA falle, para que no se pueda abusar forzando fallas). Probado con claves reales: Z.ai responde en 1–2,5 s y a veces pasa los 6 s en la primera llamada (Cloudflare lo cubre). App: lector de frases `src/frase.ts` (si está seguro no llama a la IA), pantalla "Anotar efectivo" con vista previa y chips de categoría, recordatorio diario con `expo-notifications` (21:00 por defecto, se cambia o apaga en Ajustes; se apaga al cerrar sesión o tras un 401). Tras agregar `expo-notifications` hay que correr `npx expo prebuild --clean` antes del APK local. **Pendientes:** cargar DeepSeek y confirmar el nombre del modelo `deepseek-flash`; cambiar el token de Cloudflare (salió en la conversación); si el usuario niega el permiso de avisos, Ajustes igual muestra el recordatorio encendido; Sesión 6: `/ia/categorizar` y la caché comercio → categoría pasan aquí (decisión del 02/12) |
| 6 | Hecha | 11/12/2026 | Rama `sesion-6`, unida a `dev` el 11/12 (cerrada desde la sesión 8 a pedido del usuario). Agregado al final: actualizaciones por GitHub (`src/actualizacion.ts` y `componentes/Actualizacion.tsx`: la app mira el último Release de `lukia-app/lukia`, baja `lukia.apk` y abre el instalador; `scripts/publicar-version.sh` sube la versión, compila, firma con la llave de subida y publica) y marcar varios movimientos para borrarlos juntos. Lo de antes: 11/12: los anuncios de Yape y los bancos con monto se colaban como movimientos. Decisión: solo se anota lo que tiene forma de comprobante (`ENTRA`/`SALE` en `src/avisos.ts`: verbos en pasado y "consumo/compra/abono…" solo pegados al monto o tras "realizaste"); lo dudoso se descarta en notificaciones igual que en correos, ya no queda "por revisar". Costo aceptado: un pago real con una redacción desconocida no se anota solo. Ya está en las pruebas un anuncio real de Yape (crédito "de hasta S/.4,000"); agregar más cuando lleguen. Arreglado también: un retiro con tarjeta en un agente BCP salía como pago a la persona "Débito BCP" |
| 7 | Hecha (falta probar en el celular) | 09/12/2026 | Rama `sesion-7`. Cálculo en `src/alcanza.ts` (función pura con pruebas), consultas en `src/datos/db.ts` (`totalesDesde`, `primerMovimiento`, `gastosPorCategoria`, `gastosPorDia`, `leerSaldo`/`guardarSaldo`), Inicio con el mensaje, el ritmo y la hoja "Ajustar con mi saldo", y Reportes con dona por categoría (6 mayores + "Otros") y barras de cada día del mes. Colores de la torta en `src/colores.js` (`torta`), expuestos por `useTema()`. Pendientes: el saldo no acepta 0 (usa `leerMonto`) y no hay forma de quitarlo, solo cambiarlo; Reportes muestra solo el mes actual (sin selector de mes). Sesión 6: el aviso de lectura va arriba del mensaje en Inicio (hay un comentario marcando el lugar) |
| 8 | En curso | 11/12/2026 | Rama `sesion-8` (desde `dev`). Servidor en Render Free con despertador (decisión del 11/12, sección 4). Supabase `lukia-prod` creado (org `LukIA`, Free, `us-east-1`, Data API apagada); se conecta por el *Session pooler* (`aws-2-us-east-1.pooler.supabase.com:5432`, probado). Las claves están fuera del repo, en `~/Documents/lukia-secretos.md`. La contraseña de la base salió en la conversación: cambiarla antes de que entren los amigos. Servidor en `https://lukia-servidor.onrender.com` (servicio `srv-dce7t85bedkc73eidmk0`, publica la rama `sesion-8`: pasarlo a `dev` cuando se unan las sesiones 6 y 7, que cambian el servidor), probado con `/health` y las tablas creadas en Supabase; despertador en cron-job.org cada 10 min. La app se reparte por GitHub (no Play) para cualquiera: la pantalla de Google pasó a **En producción** el 11/12 (marca con página principal `lukia-app.github.io/lukia/` y privacidad nueva en `privacidad.html`, publicadas desde la rama `borrador-play`). Gmail (`gmail.readonly`, restringido) muestra "app no verificada" y lo pueden aceptar 100 personas en total; la verificación de Google solo si la app crece. Copia diaria de la base: el usuario decidió saltarla el 11/12 (cada celular guarda sus movimientos; hacerla cuando haya usuarios que dependan de la app, p. ej. con GitHub Actions en un repo privado). Falta: cambiar la contraseña de la base y el token de Cloudflare, y el APK final con `EXPO_PUBLIC_API_URL=https://lukia-servidor.onrender.com` (sin `usesCleartextTraffic`) cuando la sesión 6 esté unida. La imagen `server/Dockerfile` ya existía; el servidor ya lee `PORT`, escucha en `0.0.0.0`, corre las migraciones al arrancar y `/health` no toca Postgres **11/12 (tarde):** sesiones 6, 7 (venía dentro de la 6) y 8 unidas a `dev` y a `main` (PR #11, #12 y #13). Desde ahora `main` es lo estable: Render publica `main` y las versiones salen de ahí. Publicada la **v2.0.0** en GitHub Releases (`lukia.apk`, firmada con la llave de subida, apunta a `https://lukia-servidor.onrender.com`; `app/.env` local ya tiene esa dirección). Falta: que el usuario la instale y entre con Google contra el servidor real, publicar una 2.0.1 para comprobar que la actualización llega sola, y cambiar la contraseña de la base y el token de Cloudflare. Quien tenga la versión de Play debe desinstalarla antes (otra firma) **11/12 (noche):** Play Protect bloquea sin opción cualquier APK bajado de internet que declare el lector de notificaciones (regla de Google en 185 países). Decisión del usuario (no hay tiempo para Play): la versión de GitHub se compila **sin** el módulo `lukia-notificaciones` (`expo.autolinking.android.exclude` en `app/package.json`); la app ya lo trata como ausente y la activación empieza en Gmail. Para la versión completa (demo por cable), quitar esa exclusión antes de compilar. A futuro, la lectura de Yape/Plin para todos exige repartir por Play Store |
| 9–12 | Extras | | |
| 13 | Hecha (falta probar en el celular) | 12/12/2026 | Adelantada y ampliada a pedido del usuario: **Lukia**, asistente de chat. Rama `sesion-13-lukia`. Servidor: `server/src/chat.rs` (`POST /ia/chat`, misma cadena de IA con 12 s por proveedor y 25 s en total, 500 fichas; valida cada acción y descarta las malas sin tumbar la respuesta; los montos del perfil deben salir del último mensaje del usuario y con números, "2 mil" incluido, para que la IA no repita un saldo viejo; acepta montos como texto o número), migración `0005_uso_chat.sql`. Probado con Cloudflare real: responde en 1–2 s con acciones; Z.ai dio 429 y tiempo agotado ese día. Lección: si las respuestas anteriores de Lukia vuelven como json con `"a":[]`, la IA deja de mandar acciones; por eso vuelven como texto. App: `src/lukia.ts` (perfil, planes, chat en kv-store; resumen para la IA; proyección), `src/app/lukia.tsx` (chat con burbujas, sugerencias, micrófono que manda solo al terminar de hablar), `componentes/Lukia.tsx` y `componentes/Graficos.tsx` (dona y barras sacadas de Reportes, más la línea de proyección). La primera vez que se abre la app con sesión (marca `lukia:conocida`, la decide `src/app/index.tsx`) se abre Lukia con "Saltar"; también les sale una vez a quienes ya usaban la app. Decir solo la plata de hoy ya cuenta como perfil; después está en Inicio con los planes guardados. Nuevo paquete nativo `expo-speech-recognition` (permiso de micrófono): correr `npx expo prebuild --clean` antes del APK. Fuera a propósito: seguir cuánto lleva ahorrado cada plan, que Lukia lea en voz alta, crear movimientos desde el chat. Para que funcione en el APK, el servidor de Render (`main`) debe tener `/ia/chat`. **12/12, tarde (tras probar en el celular):** (1) el chat dio "no pudo responder" con un mensaje largo: Z.ai dio 429/tiempo agotado y Cloudflare no llegó en 12 s; ahora 18 s por proveedor, 30 s en total y la app espera 35 s. (2) Dos modos de voz: dictar (el micrófono de la caja) y **conversar** (botón de ondas arriba: Lukia responde en voz alta con `expo-speech` y vuelve a escuchar sola). Pendiente: la voz de hombre que pasará el usuario; hoy se usa la del celular en `es-US` (`vozDeLukia` en `src/app/lukia.tsx`). (3) La primera conversación termina cuando Lukia tiene todo: la app manda en DATOS "primera conversación" y "le falta contarte"; cuando no falta nada, Lukia lo avisa, arma el plan con la proyección y aparece "Ir a la app". La meta del perfil tiene que salir de las palabras del usuario. (4) Cada gráfico trae una frase que lo explica y el plan muestra su camino semana a semana. (5) Retiro en un agente: se anota como "Retiro de agente" en Otros, sin preguntar (decisión del usuario: no importa en qué se gaste después). (6) Render no publicó solo al unir a `main` (12/12): se publicó a mano con `render deploys create`; revisar el auto-deploy |
| 14 | Hecha (falta que el usuario la pruebe en el celular) | 12/12/2026 | Rama `sesion-14`. (1) **Repetidos:** causa: el mismo Yape llega por correo de Yape y del banco, y tras volver a entrar los correos se releían antes de bajar lo del servidor. Ahora la sincronización baja primero y después lee correos; `guardarAvisos` se salta la misma huella; los correos de cada banco cuentan como una app aparte (`gmail.<dominio>`); `quitarRepetidos` (en `aplicarSync`, una vez al abrir y cuando baja algo) borra los que ya había, quedándose con el de id menor. Comprobado en el celular del usuario: −20, −1 y +500 quedaron una vez. Migración 3: índice en `huella`. (2) **Primer análisis:** la primera vez se leen los correos desde el día 1 del mes pasado (hasta 300, de a 4 y con un reintento si Gmail responde 403/429: con 10 a la vez Gmail cortó), marca `correos:analisis`; en Activar se ve una animación y cuántos movimientos salieron. DATOS de Lukia trae lo que entró y salió el mes pasado. (3) Plan **mensual** (`mensual` en vez de `semanal`), gráfico **mes a mes** (`meses`) y los mensajes de Lukia viajan con `[gráfico: x]` para que elija otro si se lo piden. La app manda `version: 2`; a las apps viejas el servidor no les manda balance ni `meses` y les pasa el plan mensual a semanal. (4) **Burbuja flotante** de Lukia en las pestañas (`BurbujaFlotante`). (5) **Archivos:** clip en el chat (`expo-document-picker`), `POST /ia/archivo` (PDF con `pdftotext`, que pide `poppler-utils` en la imagen y en el CI; si tiene clave la app la pide; fotos con `glm-4.6v-flash` de Z.ai y de respaldo `@cf/meta/llama-4-scout-17b-16e-instruct`). El servidor saca los movimientos con la IA, revisa que cada monto esté en el archivo y suma él los totales; ese texto va a `/ia/chat` como ARCHIVO. (6) **Balance** (acción `balance`): tarjeta en el chat que se descarga como imagen (`react-native-view-shot`), página HTML o Excel (.xlsx armado a mano en `src/balance.ts`, porque SheetJS ya no está en npm y npm no acepta su tarball), con `expo-sharing`; sin nombres de personas. (7) **Animaciones de espera** (`componentes/Esperando.tsx`): en el chat según lo pedido y en el primer análisis. (8) **Menos alucinaciones:** el servidor revisa las cifras de cada respuesta (deben estar en DATOS, ARCHIVO, lo que dijo el usuario o salir de una cuenta simple) y quita las frases con cifras inventadas; probado con IA real (Cloudflare respondió casi siempre: Z.ai dio 429 o tiempo agotado). Nuevos paquetes nativos: correr `npx expo prebuild --clean` antes del APK. **Para publicar:** primero el servidor en Render (`main`, con `poppler-utils`) y después la versión de la app. Pendiente: probar en el celular archivos, balance, plan mensual y el primer análisis completo; Z.ai casi no responde (revisar su cupo o subir Cloudflare al primer lugar); un estado de cuenta de más de ~100 movimientos vuelve como texto crudo, sin totales. La voz de hombre sigue sin confirmar. Render no publica solo al unir a `main`. |
| 15 | Hecha | 13/12/2026 | Rama `sesion-15` (la 14 se unió a `dev` el 12/12, PR #26). (1) **Lista:** la fila va en blanco, sin "¿En qué fue esto?"; arriba el banco o la app (`origenDeMovimiento` en `src/movimientos.ts`, sale de la huella: paquete del aviso o `gmail.<dominio>`), abajo comercio/persona/nota y la hora. Los correos de antes del 12/12 (huella `gmail:<hash>`) no guardaron el banco: muestran el método (Yape, Plin, Tarjeta). El chip "Revisar" sigue igual. (2) **Chats guardados:** botón de chats en la cabecera de Lukia (no sale en la primera conversación ni con una respuesta en camino): Nuevo chat, Borrar chat (con confirmación) y los anteriores para reabrir. El abierto sigue en `lukia:chat`; los anteriores en `lukia:chats` (hasta 20, `cambiarDeChat` en `src/lukia.ts`), se borran al cerrar sesión. (3) **Símbolos:** en Anotar efectivo, sin monto en números ni en palabras sale "No entendí, escribe cuánto fue." sin llamar a la IA; en el servidor el monto de la IA solo vale si sale de los dígitos que escribió el usuario (sin dígitos, `centimos: null` y la app usa su lector de palabras). (4) **Seguridad (servidor):** arreglado: `\0` daba 500 en `/sync` y la IA, fechas fuera de rango daban 500, categoría de solo espacios, cifras gigantes de un archivo desbordaban los totales (tope S/ 9 999 999.99 por movimiento), "personas" pasaba como recorte. Probado y bien: órdenes metidas en el texto o en archivos, montos raros, tokens falsos, movimientos con el `id` de otro usuario, topes de cuerpo (2 MB, 10 MB en archivos) y de uso diario, emojis/RTL/SQL. **Pendientes para decidir con el usuario:** borrar la cuenta y volver a entrar reinicia el tope diario de IA (contar por cuenta de Google); un usuario puede ensuciar la caché compartida comercio → categoría metiendo órdenes junto a otros comercios (pedir uno por llamada cuesta más IA); las sesiones no vencen; `/sync` acepta montos hasta ~21 millones (la app limita a S/ 999 999.99). **12/12:** sesiones 14 y 15 unidas a `dev` y `main` (PR #26, #27 y #28) y servidor publicado a mano en Render (`render deploys create`; `/ia/archivo` ya responde). APK de prueba compilado contra Render y firmado con la llave de subida (se instala encima de la v2.0.0); falta que el usuario lo pruebe y, si va bien, publicar la versión con `scripts/publicar-version.sh`. **12/12, ajustes tras probar** (rama `sesion-15-ajustes`): burbuja de espera sin estirarse; chat con menú hamburguesa y cajón desde la izquierda (`componentes/CajonChats.tsx`): historial + Nuevo chat, borrar manteniendo presionado con confirmación, y borrar un chat borra los planes que Lukia armó en él (decisión del usuario); acción `olvidar` (saldo, ahorro, ingreso, meta, plan, planes) solo si el último mensaje pide olvidar y nombra lo que se olvida; si no pasa, Lukia responde que no borró nada (versión 3 del chat; las apps viejas no la reciben); barra de memoria bajo la cabecera (Lukia ve los últimos 12 mensajes; llena, sugiere un chat nuevo); Anotar efectivo rediseñado con /ui-ux-pro-max: caja de varias líneas, micrófono propio (al terminar de hablar interpreta solo), ejemplos y el celular lee centenas y miles en palabras. Cada pantalla atiende solo el dictado que empezó. **13/12:** ajustes unidos a `dev` y `main` (PR #30 y #32), servidor publicado en Render (`olvidar` ya funciona) y APK instalado por cable. Probado por el usuario: todo funciona. **Publicada la v2.1.0** en GitHub Releases (versionCode 3, firmada con la llave de subida, sin el lector de notificaciones). **13/12, arreglo del chat:** Lukia ahora ve los últimos 40 mensajes (antes 12; `MAX_MENSAJES` en el servidor y `MAX_ENVIADOS` en la app, van juntos: el servidor se publica antes que el APK). La barra de memoria muestra "Memoria del chat" y el porcentaje; cabecera con más aire. Publicado en Render a mano (el autodeploy no saltó) y **publicada la v2.2.1** (versionCode 5) en GitHub Releases. |
