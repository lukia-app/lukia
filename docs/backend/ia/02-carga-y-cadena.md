# IA · 02 · Carga estimada y cadena de proveedores

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Carga estimada (INFERIDO)

**Supuestos por llamada:**

| Ruta | Llamadas por usuario y día | Entrada (fija + variable) | Salida |
|---|---|---|---|
| `/ia/interpretar` | 2 | 400 = 350 (prompt de sistema, categorías y 3 ejemplos) + 50 | 60 (JSON de 5 campos, sin thinking) |
| `/ia/categorizar` | 1 (los 3 comercios en un solo lote) | 350 = 300 + 50 | 60 |
| `/ia/leer-saldo` | 0,3 | 1700 = 200 de texto + unos 1500 de imagen | 20 |

**Por usuario activo y día:** 3,3 peticiones, unos 1660 tokens de entrada y unos 186 de salida, o sea unos 1850 en total. Con thinking encendido la salida se multiplica: hay que apagarlo siempre.

| Escenario | Peticiones/día | Imágenes/día | Tokens/día | Tokens/mes (×30) |
|---|---|---|---|---|
| Prueba cerrada: 20 usuarios | 66 | 6 | 37 mil | 1,1 millones |
| Lanzamiento: 200 usuarios | 660 | 60 | 369 mil | 11 millones |
| Éxito: 2000 usuarios | 6600 | 600 | 3,7 millones | 111 millones |

**Hora pico:** se supone que el 25 % de las peticiones llega en la hora del recordatorio nocturno. Con 2000 usuarios eso son unas 1650 por hora, o sea unas **27,5 por minuto**. Con 1 sola petición a la vez y 1–2 segundos por respuesta, Z.ai da 30–60 por minuto: queda al límite. El límite de 1 petición a la vez quedó VERIFICADO el 29-nov-2026 ([ia/01](01-proveedores.md)). Con el perfil optimizado son 5–8 por minuto y sobra.

**¿Lo gratis alcanza?**

| Proveedor (gratis) | 20 usuarios | 200 usuarios | 2000 usuarios | Motivo |
|---|---|---|---|---|
| Z.ai Flash | Sí | Sí | Al límite en hora pico | Sin tope diario; concurrencia de 1 (VERIFICADO en el panel, 29-nov-2026) |
| Cloudflare Workers AI | Sí (310 Neurons) | Sí (3100 Neurons) | No (31 000 Neurons; unos 7 USD/mes más el plan Paid) | Unos 15,5 Neurons por usuario y día |
| Groq | Sí | Parcial | No | 200 mil tokens por día por modelo y 8 mil por minuto |
| OpenRouter `:free` | No (50 por día) / Sí con 10 USD | Sí con 10 USD | No | Tope de 1000 por día |
| Gemini gratis | Probablemente | Dudoso | No | El tope diario se ve solo con sesión; además, cláusulas de datos y de edad |
| Mistral, Alibaba | No | No | No | Sin API gratis, o cuota de una sola vez |

**Costo si se paga todo (para comparar):**

| Opción | 20 usuarios | 200 usuarios | 2000 usuarios | Cálculo |
|---|---|---|---|---|
| DeepSeek `deepseek-flash`, todo a precio de pico | 0,25 USD/mes | 2,5 USD/mes | 25 USD/mes | El prefijo fijo (unos 1060 tokens, el 64 %) acierta en caché; las imágenes no |
| Gemini `gemini-2.5-flash-lite` pagado | 0,15 USD/mes | 1,4 USD/mes | 14 USD/mes | — |

Con DeepSeek fuera de pico el costo se reduce a la mitad.

## Recomendación

1. **Cadena de proveedores.** Todos son compatibles con OpenAI: la misma petición a `/chat/completions` cambia solo `base_url`, la clave, `model` y un `extra` en JSON.
   - **Primero, Z.ai.** Texto: `glm-4.7-flash`, con `thinking:{type:"disabled"}`, `response_format:{type:"json_object"}` y `temperature` 0. Imagen: `glm-4.6v-flash` (sin `response_format`; el JSON se pide en el prompt).
   - **Segundo, Cloudflare Workers AI.** `@cf/zai-org/glm-4.7-flash` es el mismo modelo, así que el prompt se comporta igual. Para imagen, `@cf/meta/llama-3.2-11b-vision-instruct` o gemma-4. Cuesta 0 USD hasta unos 645 usuarios por día.
   - **Tercero, solo como red de seguridad: DeepSeek `deepseek-flash`.** Recargar 2–5 USD. También lee imágenes. Si recibe el 10 % del tráfico, con 2000 usuarios cuesta unos 2,5 USD al mes.
   - **Groq gratis** puede ser un cuarto eslabón opcional para texto, a 0 USD.
2. **Cambio de proveedor en el servidor Rust** (reqwest y tokio):
   - Guardar una lista ordenada de proveedores. Cada uno con `{base_url, clave, modelo_texto, modelo_vision, extra_json, permisos}`.
   - Un `tokio::sync::Semaphore` por proveedor. Para Z.ai, 1 permiso al principio, que se ajusta cuando se vea el límite real. Esperar el permiso como máximo 1–2 s y, si no llega, pasar al siguiente.
   - Pasar al siguiente proveedor ante HTTP 429 (Z.ai `1302`, `1305` o `1113`), 5xx, timeout de 8–10 s o JSON que no pasa la validación.
   - **No** reintentar en el mismo proveedor dentro de la misma petición.
   - Ante 429, "enfriar" el proveedor `Retry-After` segundos, o 60 s si no lo indica (un `Instant` en un `Mutex` o en atómicos). Las peticiones siguientes lo saltan mientras dure.
   - Un 400 con `1301` (contenido sensible) sí puede pasar al siguiente. Otros 400 son error del prompt: registrarlos y no reintentar.
   - Validar siempre cada campo antes de aceptar la respuesta, como ya dice el mapa. Anotar en un log qué proveedor respondió, para medir.
3. **Gastar menos tokens:**
   - Mantener un caché global de comercio → categoría en Postgres (con el nombre normalizado), para llamar a la IA solo con comercios nuevos.
   - Poner el prompt fijo **al inicio** y siempre idéntico, para aprovechar la caché de prefijo de DeepSeek y Z.ai.
   - Achicar la captura en el celular, recortando a la zona del saldo, antes de enviarla.
   - Opcional: usar OCR en el propio celular (ML Kit, gratis y sin conexión) para leer el saldo y llamar a la IA solo si el OCR duda. Así se ahorran tokens y los nombres que salen en la captura no salen del celular.
4. **Antes de decidir**, armar el set de 50–100 frases peruanas sintéticas ("menu 8 lucas efectivo", "le yapeé 5 a mi pata", "cachuelo 50 soles") y medir qué porcentaje acierta cada proveedor de la cadena.

## Riesgos

- **Z.ai sin SLA y con límites invisibles.** Puede cambiar o retirar los Flash gratis en cualquier momento: ya están en "Other Pricing", mientras el modelo nuevo, GLM-5.3-Flash, es de pago. Sin un respaldo listo, la app se queda sin IA.
- **El modo JSON de Z.ai** no está confirmado para `glm-4.7-flash` y **no existe** en el de visión. Hay que validar en el servidor y tener una respuesta de error clara.
- **Privacidad de las capturas de saldo:** pueden mostrar el nombre del usuario. Hay que recortarlas en el celular. DeepSeek procesa en China, Z.ai en Singapur y Groq en Estados Unidos. Todo eso debe ir en `docs/privacidad.html` y en el formulario "Seguridad de los datos" de Play.
- **Gemini gratis:** entrena con los datos, tiene revisores humanos y exige que la app no sea probable para menores de 18. Para usarlo, solo con plan pagado y revisando la cláusula de edad.
- **La hora del recordatorio nocturno** cae en el pico de DeepSeek (precio doble) y concentra la carga sobre la concurrencia de Z.ai. Conviene repartir las horas (ya se elige en Ajustes) o encolar.
- **El "granted balance" de DeepSeek** caduca y no está garantizado.
- **Alibaba cobra solo** al acabarse la cuota si no se activa "Free Quota Only".

## Preguntas abiertas

- ¿Cuál es el identificador exacto de los Flash gratis (`glm-4.7-flash`, `glm-4.6v-flash`)? ¿Funciona `response_format` en `glm-4.7-flash`? Se resuelve con una llamada de prueba cuando haya clave.
- ¿Cuántos tokens cuenta una captura de 1080×2400 en `glm-4.6v-flash` y en `deepseek-flash`? Cambia el cálculo de `/ia/leer-saldo`.
- ¿Cómo se apaga el razonamiento de `glm-4.7-flash` en Cloudflare (`chat_template_kwargs.enable_thinking`)?
- ~~¿Cuál es el límite real gratis de Z.ai?~~ Resuelto el 29-nov-2026: 1 petición a la vez para `glm-4.7-flash` y `glm-4.6v-flash`, sin tope diario ([ia/01](01-proveedores.md)). Sigue abierto el de Gemini Flash-Lite.
- ~~¿La app acepta usuarios de 16–17 años?~~ Resuelto: la ficha de Play está declarada para 18+. Gemini sigue descartado por entrenar con los datos.

## Necesita login

- Z.ai, límites por clave y modelo: https://z.ai/manage-apikey/rate-limits
- Gemini, límites gratis por proyecto: https://aistudio.google.com (botón "View your active rate limits in AI Studio")
- DeepSeek, saldo regalado y su caducidad: https://platform.deepseek.com (página Billing)
- Groq, límites exactos de la organización: https://console.groq.com/settings/limits
- OpenRouter, ajustes de privacidad para modelos gratis: https://openrouter.ai/settings/privacy
- Mistral, límites y suscripciones: https://console.mistral.ai (Admin Panel → Limits)
- SiliconFlow, límites de los modelos gratis: consola de https://cloud.siliconflow.com
