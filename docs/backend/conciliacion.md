# Conciliación: dónde chocan las investigaciones y cómo se resuelve

> Parte del [diagnóstico del backend](README.md). Las 4 investigaciones (IA, ahorro de tokens, servidor y hosting) se hicieron en paralelo. Aquí se cruzan. Cada choque dice qué afirma cada documento, por qué no encajan y qué se propone. Las propuestas marcadas **(decide el usuario)** cambian el mapa y esperan su visto bueno.

## C1. El lote global de comercios cada 10 minutos no encaja con el hosting

- **[ia/03](ia/03-evitar-llamadas.md)** propone una tarea de fondo en el servidor que, cada 10 minutos, junte los comercios pendientes de todos los usuarios en una sola llamada.
- **[hosting/02](hosting/02-opciones.md)**: Cloud Run con facturación por petición solo da CPU mientras atiende una petición, y escala a cero. Una tarea de fondo no corre si no hay peticiones.
- **[hosting/01](hosting/01-capacidad.md)**: Neon se duerme a los 5 minutos. Una tarea cada 10 minutos lo despertaría 144 veces al día y gastaría casi todas sus horas gratis incluso con 20 usuarios.
- **Resolución:** en la v2 **no hay tareas de fondo**. El lote se arma en el celular: hasta 30 comercios por petición, una vez por sincronización. La tarea global queda como opción solo si el límite real de Z.ai lo exige y el hosting tiene CPU siempre encendida.

## C2. Dos diseños distintos de la tabla `uso_ia`

- **[servidor/05](servidor/05-ia-cuota-y-respaldo.md)**: clave `(usuario_id, dia)` y un límite diario total, aplicado en un solo `INSERT … ON CONFLICT … WHERE`.
- **[ia/05](ia/05-medicion-y-set-de-oro.md)**: clave `(usuario_id, dia, ruta)` con columnas de tokens, para medir el costo por ruta.
- **Choque:** con una fila por ruta, un límite total ya no se puede aplicar de forma atómica en una sola sentencia.
- **Resolución (decisión del constructor):** la clave es `(usuario_id, dia, ruta)` y hay **un límite por ruta**: `interpretar` 20, `categorizar` 10 lotes y `leer-saldo` 5 al día. Así se mide y se limita con la misma fila, y el `UPDATE … WHERE llamadas + $costo <= $limite` sigue siendo atómico. El día se calcula en `America/Lima`.

## C3. Neon gratis no aguanta el lanzamiento, pero el servidor está pensado para Neon

- **[hosting/01](hosting/01-capacidad.md)**: el plan gratis de Neon (100 CU-horas al mes) se acaba cerca de los **60 usuarios activos al día**. Cuando se acaba, **la base se apaga hasta el mes siguiente** y la app queda caída.
- **[servidor/06](servidor/06-sqlx-y-neon.md)** usa detalles de Neon: el pooler en modo transacción y una URL directa para las migraciones.
- **El volumen no es el problema.** Las horas se gastan porque la base **se despierta** con cada sincronización. Optimizar la IA no cambia esto (ver el script [`hosting/calc/capacidad.py`](hosting/calc/capacidad.py)).
- **Resolución:** el código solo depende de dos variables, `DATABASE_URL` y `DATABASE_URL_DIRECTA`, y no usa nada exclusivo de Neon. Así se puede cambiar de base sin tocar el código.
- **Qué base usar después de la prueba cerrada (decide el usuario).** Las opciones están en [hosting/04](hosting/04-recomendacion-y-riesgos.md):

| Opción | Costo | Contra |
|---|---|---|
| Neon Launch | unos 15 USD/mes con 200 usuarios | Hay que pagar |
| **Supabase Free (recomendado, [ADR 0012](adr/0012-supabase-free-para-el-lanzamiento.md))** | 0 USD | La conexión directa es solo IPv6. Se usa el pooler en **modo sesión** (puerto 5432), que sí acepta las consultas preparadas (VERIFICADO). No tiene copias automáticas |
| Servidor y Postgres juntos en una VM de Oracle Always Free (Santiago) | 0 USD | El equipo se ocupa de las copias de seguridad, los parches y el TLS |

## C4. Cloud Run: ¿0.25 vCPU con concurrencia 1, o 1 vCPU con concurrencia alta?

- **[hosting/04](hosting/04-recomendacion-y-riesgos.md)** recomienda 0.25 vCPU con concurrencia 1, porque Cloud Run cobra el tiempo que la petición espera a la IA.
- **Recalculado con el ahorro de [ia/03](ia/03-evitar-llamadas.md)** (script `capacidad.py`, perfil "optimizado"): con 2000 usuarios al día y 1 vCPU se usan unos 170 000 vCPU-s de los 180 000 gratis. Con 200 usuarios, unos 17 000.
- **Contra de la concurrencia 1:** hay más arranques en frío, y el cortacircuito y el semáforo, que viven en la memoria de cada instancia, no sirven de nada.
- **Resolución:** empezar con **1 vCPU, concurrencia 20 y `--max-instances 3`**. Medir `billable_instance_time` y bajar a 0.25 vCPU solo si se acerca al cupo gratis.

## C5. El semáforo por proveedor solo vale dentro de cada instancia

- **[ia/02](ia/02-carga-y-cadena.md)** propone un `tokio::Semaphore` de 1 permiso para Z.ai, porque terceros dicen que permite 1 petición a la vez (NO VERIFICADO).
- **Choque:** con varias instancias, cada una tiene su propio semáforo, así que el límite no es global.
- **Resolución:** se acepta. Si Z.ai responde 429, la petición pasa al siguiente proveedor y Z.ai queda "en pausa" según `Retry-After`. No hace falta un candado compartido (Redis o Postgres) para esta escala.

## C6. Proveedor de IA: el mapa dice DeepSeek y la investigación propone otro **(decide el usuario)**

- **Mapa:** DeepSeek `deepseek-flash`, con unos 5 USD de saldo.
- **[ia/02](ia/02-carga-y-cadena.md)** propone una cadena: Z.ai `glm-4.7-flash` y `glm-4.6v-flash` (0 USD), luego Cloudflare Workers AI con el mismo modelo GLM (0 USD), y DeepSeek solo como red de seguridad (2–5 USD).
- **Qué cambia en el código:** casi nada. Los tres proveedores son compatibles con OpenAI y comparten `cliente_openai.rs`. Solo cambian la URL, la clave, el modelo y un campo `extra`.
- **Si se aprueba:** hay que actualizar la sección 4 del mapa y sus sesiones 5 y 8.

## C7. Los nombres de las categorías en el prompt y en el mapa

- **[ia/04](ia/04-prompts-y-esquemas.md)** usa códigos cortos para gastar menos tokens. El mapa (sección 6) usa los nombres que ve el usuario.
- **Resolución:** la tabla de equivalencias vive en un solo lugar, `server/src/dominio/categoria.rs`, y se prueba contra el set de oro.

| Código | Categoría del mapa | Código | Categoría del mapa |
|---|---|---|---|
| comida | Comida y menú | salud | Salud |
| pasajes | Pasajes | personas | Yape a personas |
| universidad | Universidad | otros (con `t=g`) | Otros |
| celular | Celular e internet | mesada | Mesada o propina |
| salidas | Salidas | cachuelo | Cachuelo o trabajo |
| compras | Compras | devolucion | Me devolvieron |
| | | otros (con `t=i`) | Otros ingresos |

## C8. El lector en el celular y el OCR cambian las sesiones 5 y 7 **(decide el usuario)**

- **En la sesión 5**, la app llama a `/ia/interpretar` solo cuando el lector de reglas duda.
- **En la sesión 7**, el saldo se lee con ML Kit en el celular, y `/ia/leer-saldo` queda como respaldo detrás de un interruptor.
- **Es compatible con el mapa:** la pantalla 5 ya pedía una vista previa que el usuario confirma. Y el development build ya hace falta por el módulo Kotlin de notificaciones.
- **Gana privacidad:** la captura del saldo, que puede mostrar nombres, deja de salir del celular.

## C9. La migración del repo anterior (`LimitCodev/lukia`, PR #1)

- **Ese esquema sigue la propuesta original:** cuentas anónimas con un token y el servidor como única fuente de los datos. No encaja con el mapa, que usa login con Google, `/sync` con versiones y sin nombres de personas.
- **Se rescatan dos ideas:** el control de cuota en una sola sentencia, que ya está en C2, y la vista que compara los resultados del cuestionario con el artículo del profesor. Esa vista solo sirve si las respuestas llegan al servidor, y hoy van por Google Forms.
- **Fallo conocido de ese archivo:** su `me_alcanza` puede dividir entre cero cuando el usuario no tiene gastos.

## C10. La hora pico de DeepSeek cae en el recordatorio de la noche

- El pico de DeepSeek va de 01:00 a 04:00 y de 06:00 a 10:00 UTC, de lunes a viernes, salvo feriados chinos. En Lima son las 20:00 a 23:00 y la 01:00 a 05:00. El primer tramo coincide con el recordatorio de efectivo. VERIFICADO el 29-nov-2026: https://api-docs.deepseek.com/quick_start/pricing
- **Resolución:** DeepSeek solo actúa de respaldo, así que el efecto es de céntimos. Además, la hora del recordatorio ya se puede cambiar en Ajustes.

## C11. La competencia pide un campo `confianza` que el esquema de IA no tiene

- **[competencia/05](competencia/05-recomendaciones.md)**, punto A4: pedir a la IA un nivel de confianza y resaltar la vista previa cuando es menor de 0.8. Se apoya en arXiv 2508.05425, donde las respuestas con confianza mayor de 0.8 acertaron el 90.4 %, frente al 73.5 % del total.
- **[ia/04](ia/04-prompts-y-esquemas.md)** usa un esquema mínimo sin ese campo, para ahorrar tokens.
- **Resolución:** se agrega una clave `c` con un número de 0 a 1, que cuesta unos 5 tokens de salida. El servidor valida el rango. La app resalta la vista previa si `c < 0.8`. Ese umbral se ajusta con el set de oro, porque la confianza que declara el modelo no está calibrada.

## C12. "Somos los únicos que leen Yape" es falso

- **[competencia/02](competencia/02-apps-en-play.md)**: Kipu, yaPagué y NotiCobro ya leen las notificaciones de Yape, Plin o bancos.
- **Resolución:** en la ficha y en la presentación se dice qué combina LukIA, no que sea la única. Lo que ninguna app revisada junta: gastos tomados del aviso del banco, ingresos de Yape, frase con IA para el efectivo, "¿Me alcanza?" sin configurar nada, y gratis sin anuncios.

Sigue en [revisión del constructor](revision-del-constructor.md) (C13–C18).
