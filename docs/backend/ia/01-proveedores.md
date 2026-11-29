# IA · 01 · Proveedores: precios, límites y datos

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Resumen

1. **Gratis y apto para la app publicada: Z.ai.** `GLM-4.7-Flash` (texto) y `GLM-4.6V-Flash` (imagen) cuestan 0 USD. Los Términos dicen que el contenido de la API **no** se usa para entrenar sin permiso explícito. Los datos se procesan en Singapur. Perú no está en la lista de países prohibidos.
2. **Lo que Z.ai no publica:** el límite real del plan gratis (concurrencia, peticiones por día). Solo se ve con sesión iniciada. Los agregadores hablan de **1 petición a la vez** (NO VERIFICADO).
3. **Respaldo gratis: Cloudflare Workers AI.** Sirve el **mismo modelo** `@cf/zai-org/glm-4.7-flash`, da 10 000 Neurons por día gratis (unos 645 usuarios activos/día con los supuestos de [ia/02](02-carga-y-cadena.md)) y no entrena con los datos.
4. **Red de seguridad pagada: DeepSeek `deepseek-flash`.** Unos pocos USD de saldo, solo cuando fallan los dos gratis. Tiene caché de prefijo automática a 0,003–0,006 USD por millón de tokens.
5. **Gemini (plan gratis) queda descartado como principal.** En el plan gratis Google usa los datos para mejorar sus productos, y hay revisores humanos. Los términos prohíben apps "probablemente usadas por menores de 18", y aunque LukIA está declarada para 18+ en Play, algunos cachimbos tienen 16 o 17 años y la cláusula habla de uso probable, no de la edad declarada. Los límites gratis solo se ven con sesión iniciada.
6. **Mistral (Free no incluye API) y Alibaba (la cuota gratis de `qwen-flash` y `qwen3-vl-flash` se retiró para cuentas nuevas) no sirven.** OpenRouter `:free` da 50 peticiones por día, o 1000 si se compran 10 USD de créditos una sola vez. Groq gratis alcanza para la prueba cerrada, no para el lanzamiento.
7. **Carga (INFERIDO):** unos 1850 tokens y 3,3 peticiones por usuario activo y día. Eso da 66, 660 o 6600 peticiones por día, y 37 mil, 369 mil o 3,7 millones de tokens por día, para 20, 200 y 2000 usuarios.
8. **Conclusión:** Z.ai más Cloudflare cubre 20 y 200 usuarios a 0 USD. Con 2000 usuarios, el cuello de botella es la concurrencia de Z.ai en la hora pico (el recordatorio de la noche). Cloudflare absorbe el exceso, y DeepSeek costaría unos 2 USD al mes si recibiera el 10 % del tráfico.

## Hallazgos con fuentes

### Z.ai (Zhipu internacional)

- **Precio:** `GLM-4.7-Flash`, `GLM-4.5-Flash` y `GLM-4.6V-Flash` marcan "Free" en entrada, entrada en caché, almacenamiento y salida. **VERIFICADO**: https://docs.z.ai/guides/overview/pricing
  - Ojo: los tres aparecen ahora dentro del acordeón **"Other Pricing"**, y no en "Latest Models" (allí está `GLM-5.3-Flash`, a 0,15/0,50 USD). Las notas de versión no anuncian su retiro. **VERIFICADO**: https://docs.z.ai/release-notes/new-released. Que puedan retirarlos es una suposición. **INFERIDO**.
  - Versiones pagadas cercanas: `GLM-4.7-FlashX` a 0,07/0,40 USD y `GLM-4.6V-FlashX` a 0,04/0,40 USD por millón de tokens. **VERIFICADO** (misma URL).
- **Identificadores del modelo:** el esquema de la API solo enumera `glm-5.3`, `glm-5.2`, `glm-5.1`, `glm-5`, `glm-4.7` y `glm-4.6` (texto), y `glm-5.3-flash`, `glm-5.3-flashx` y `glm-5.3-flashx-legal` (visión). **No** aparecen los Flash gratis. **VERIFICADO**: https://docs.z.ai/api-reference/llm/chat-completion
  - Los identificadores esperados son `glm-4.7-flash`, `glm-4.5-flash` y `glm-4.6v-flash`, en minúsculas y siguiendo la convención. Hay que confirmarlos con la primera llamada. **NO VERIFICADO** (OpenRouter usa `z-ai/glm-4.7-flash`: https://openrouter.ai/z-ai/glm-4.7-flash/api).
- **Ficha técnica:**
  - `GLM-4.7-Flash`: solo texto, contexto de 200K y salida máxima de 128K. Se describe como "Lightweight, Completely Free". **VERIFICADO**: https://docs.z.ai/guides/llm/glm-4.7
  - `GLM-4.6V-Flash`: entrada de video, imagen, texto y archivo, con contexto de 128K. **VERIFICADO**: https://docs.z.ai/guides/vlm/glm-4.6v
- **Base URL compatible con OpenAI:** `https://api.z.ai/api/paas/v4`, con `Authorization: Bearer`. Los ejemplos usan el SDK de OpenAI. **VERIFICADO**: https://docs.z.ai/api-reference/introduction
- **Modo JSON:** `response_format: {"type":"json_object"}`. La API dice: "Only text models support this field". La guía nombra `glm-5`, `glm-4.7` y `glm-4.6` como modelos con salida estructurada.
  - Para `glm-4.7-flash` no está confirmado. **NO VERIFICADO**.
  - Para `glm-4.6v-flash` **no** aplica, porque es un modelo de visión. Hay que pedir el JSON en el prompt y validarlo en el servidor.
  - Fuentes **VERIFICADO**: https://docs.z.ai/api-reference/llm/chat-completion y https://docs.z.ai/guides/capabilities/struct-output
- **Thinking:** se apaga con `"thinking": {"type": "disabled"}`. Viene activado por defecto en la serie GLM-4.7, y con `enabled` GLM-4.7 "will think compulsorily". Solo GLM-5.3 y 5.3-Flash no permiten apagarlo. El parámetro sirve para "GLM-4.6 series and higher", así que en `GLM-4.5-Flash` no está garantizado. **VERIFICADO**: https://docs.z.ai/guides/capabilities/thinking-mode y la referencia de la API.
- **Imagen:** se envía como `{"type":"image_url","image_url":{"url": "<URL o Base64>"}}`, en jpg, jpeg o png. Cada imagen debe pesar menos de 5 MB y medir como máximo 6000×6000 píxeles. **VERIFICADO**: referencia de la API.
  - No está documentado si el Base64 va como data URI o crudo. **NO VERIFICADO**.
  - Tampoco está documentado cuántos tokens cuenta una imagen. **NO VERIFICADO**.
- **Límites del plan gratis:** el FAQ manda a `https://z.ai/manage-apikey/rate-limits`, que pide sesión iniciada. Sin sesión, la URL `docs.z.ai/api-reference/rate-limit.md` redirige a la web. **VERIFICADO**: https://docs.z.ai/help/faq.md
  - **Concurrencia real (VERIFICADO el 29-nov-2026 con la sesión del equipo en https://z.ai/manage-apikey/rate-limits):**

    | Modelo | Peticiones a la vez |
    |---|---|
    | `GLM-4.7-Flash` | **1** |
    | `GLM-4.6V-Flash` | **1** |
    | `GLM-4.5-Flash` | 2 |
    | `GLM-4.7-FlashX` | 3 |
    | `GLM-4.6V-FlashX` | 3 |
    | `GLM-5.3-Flash` | 50 |

    No hay límite de peticiones por día: el límite es solo cuántas van al mismo tiempo. La página también dice que, en la prueba gratis, las peticiones de más de 8K de contexto bajan al 1 % de la concurrencia. Las nuestras son de menos de 1K.
  - **Lo que significa (INFERIDO):** con unos 1,5 s por llamada, una sola petición a la vez da como máximo unas 40 por minuto.
    - Se supone, como en [ia/02](02-carga-y-cadena.md), que el 25 % de las llamadas del día cae en la hora del recordatorio.
    - Con 2000 usuarios y el perfil optimizado (1100–1800 llamadas al día), son unas 5–8 por minuto. Z.ai está ocupado entre el 11 y el 19 % del tiempo.
    - Con el perfil del mapa (6600 al día), son unas 27 por minuto. Z.ai está ocupado cerca del 70 % del tiempo.
    - Como la cadena no hace cola ([revisión C13](../revision-del-constructor.md)), la parte que encuentra a Z.ai ocupado se parece a ese porcentaje, y pasa a Cloudflare. Con el perfil optimizado, Cloudflare recibe unas 200–350 llamadas al día, lejos de sus ~4500.
  - **El precio gratis sigue vigente:** `GLM-4.7-Flash`, `GLM-4.5-Flash` y `GLM-4.6V-Flash` marcan "Free" en las cuatro columnas, dentro de "Other Pricing". VERIFICADO el 29-nov-2026: https://docs.z.ai/guides/overview/pricing#other-pricing
- **Errores:**
  - `1302` (HTTP 429): "Rate limit reached for requests".
  - `1305` (HTTP 429): "service may be temporarily overloaded".
  - `1113` (HTTP 429): sin saldo.
  - `1301` (HTTP 400): contenido sensible.
  - **VERIFICADO**: https://docs.z.ai/api-reference/api-code
- **Entrenamiento:** para clientes de la API, "we will not use your User Content for developing or improving Services unless you explicitly agree". Para usuarios individuales (la web de chat) sí se reservan ese derecho. **VERIFICADO**: https://docs.z.ai/legal-agreement/terms-of-use (actualizado el 14-abr-2026).
- **Dónde están los datos:** el DPA dice "Customer Data is generally processed in Singapore" y "do not store any of the content the Customer or its End Users provide or generate". La entidad es JINGSHENG HENGXING TECHNOLOGY PTE. LTD., de Singapur. **VERIFICADO**: https://docs.z.ai/legal-agreement/privacy-policy
  - Ojo: el FAQ dice que parte del contenido "may be cached on our cloud platform" (caché de contexto). **VERIFICADO**: FAQ.
- **Uso en producción o comercial:**
  - Los Términos permiten "develop downstream systems, applications or functions to your end users". **VERIFICADO**.
  - No hay ninguna cláusula que prohíba usar los modelos gratis en producción. **VERIFICADO** (por ausencia en los Términos).
  - Tampoco hay SLA: "reserve the right to discontinue, suspend or modify the Services at any time". **VERIFICADO**.
  - Una cláusula prohíbe "decision-making activities". La categorización de gastos personales no es una decisión sobre terceros, así que la leo como riesgo bajo. **INFERIDO**.
- **Países y registro:**
  - Están prohibidos Iran, North Korea, Cuba, Crimea, Donetsk y Zaporizhzhia. **Perú no está** en la lista. **VERIFICADO**: Términos.
  - El registro pide email o teléfono. Las guías dicen que basta un email o una cuenta de Google y que no se pide tarjeta para los modelos gratis. **NO VERIFICADO**: https://developer.puter.com/tutorials/how-to-get-zai-glm-api-key/
  - Las recargas con tarjeta **no admiten 3DS**. Eso importa si un día se paga FlashX con una tarjeta peruana. **VERIFICADO**: FAQ.
- **Edad:** la política de privacidad dice que sus servicios "not directed to … under 18". Esa política no cubre el contenido que procesan para clientes de la API. **VERIFICADO**. Para LukIA el riesgo es menor que con Gemini. **INFERIDO**.

### DeepSeek `deepseek-flash`

- **Modelo:** `deepseek-flash`, servido por DeepSeek-V4.1-Flash-1017. Tiene contexto de 1M, salida JSON, herramientas e **imagen: sí**.
- **Precio** por millón de tokens (fuera de pico / en pico):
  - Entrada con acierto de caché: 0,003 / 0,006 USD.
  - Entrada sin caché: 0,15 / 0,30 USD.
  - Salida: 0,60 / 1,20 USD.
  - El precio fuera de pico es la mitad. El pico va de 01:00 a 04:00 y de 06:00 a 10:00 UTC, de lunes a viernes. En Perú (UTC-5) eso es de 20:00 a 23:00 y de 01:00 a 05:00, justo la hora del recordatorio de la noche.
  - **VERIFICADO**: https://api-docs.deepseek.com/quick_start/pricing
- **"Granted balance"** es saldo regalado por DeepSeek, que se gasta **antes** que el saldo recargado y **caduca**. La fecha se ve en la página de facturación. **VERIFICADO**: página de precios y FAQ.
  - No hay garantía de un crédito al registrarse. Unos agregadores hablan de 5 millones de tokens por 30 días y otros dicen que hoy se empieza con saldo 0. **NO VERIFICADO**: https://www.getaiperks.com/en/ai/deepseek-students
- **Caché de contexto:** viene activada para todos y es automática y por prefijo. Solo acierta si el prefijo coincide completo. En `usage` se ven `prompt_cache_hit_tokens` y `prompt_cache_miss_tokens`. Se borra "within a few hours to a few days" y funciona "best-effort". **VERIFICADO**: https://api-docs.deepseek.com/guides/kv_cache
- **Thinking:** viene activado por defecto, con esfuerzo `high`. Se apaga con `{"thinking": {"type": "disabled"}}`, el mismo parámetro que Z.ai. **VERIFICADO**: https://api-docs.deepseek.com/guides/thinking_mode
- **Concurrencia:** 2500 por cuenta para `deepseek-flash`. Al pasarse responde HTTP 429. Mientras espera manda líneas vacías o `: keep-alive`, y corta a los 10 minutos si no empezó. **VERIFICADO**: https://api-docs.deepseek.com/quick_start/rate_limit
- **Privacidad:** los datos se procesan y guardan en la República Popular China. La política sobre datos personales menciona entrenamiento con opción de exclusión. Los términos de la plataforma no dicen nada claro sobre entrenar con datos de la API. **VERIFICADO**: https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html y https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html

### Google Gemini (Flash y Flash-Lite)

- **Modelos con plan gratis ("Free of charge"):** `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-2.5-flash` y `gemini-2.5-flash-lite`.
  - `gemini-2.5-flash` está obsoleto: desde el 1-dic-2026 redirige a `gemini-3.5-flash-lite`.
  - Precio pagado más bajo: `gemini-2.5-flash-lite`, a 0,10/0,40 USD.
  - **"Used to improve our products": Sí en el plan gratis, No en el pagado.**
  - **VERIFICADO**: https://aistudio.google.com/docs/pricing
- **Límites del plan gratis:** la página oficial ya **no** muestra números. Dice "can be viewed in Google AI Studio", así que necesita sesión. Los límites son por proyecto y el contador diario se reinicia a medianoche del Pacífico. **VERIFICADO**: https://aistudio.google.com/docs/rate-limits
  - En dic-2025 Flash bajó de 250 a 20 peticiones por día. Para Flash-Lite circulan cifras de 500 a 1000 por día. **NO VERIFICADO**: https://discuss.ai.google.dev/t/do-they-really-think-we-wouldnt-notice-a-92-free-tier-quota-nerf/111262 y https://www.scriptbyai.com/gemini-api-free-tier-limits/
- **Términos** (vigentes desde el 23-mar-2026). **VERIFICADO**: https://aistudio.google.com/docs/terms
  - Plan gratis: "human reviewers may read, annotate, and process your API input and output". También: "Do not submit sensitive, confidential, or personal information to the Unpaid Services."
  - "You must be 18 years of age or older to use the APIs". Además, no se puede usar en una app "directed towards or is likely to be accessed by individuals under the age of 18".
- **Perú** está en la lista de regiones disponibles. **VERIFICADO**: https://aistudio.google.com/docs/available-regions
- **Endpoint compatible con OpenAI:** `https://generativelanguage.googleapis.com/v1beta/openai/`. Acepta imagen como data URI en Base64. El thinking solo se apaga con `reasoning_effort: "none"` en los modelos 2.5; en Gemini 3 y 4 "cannot be turned off". **VERIFICADO**: https://aistudio.google.com/docs/openai

### Groq

- **Plan gratis** (tabla de la pestaña "Free Plan Limits"): `openai/gpt-oss-20b`, `openai/gpt-oss-120b` y `qwen/qwen3.8-27b` tienen cada uno 30 peticiones por minuto, 1000 por día, 8000 tokens por minuto y 200 000 tokens por día. Los límites son por organización y los tokens en caché no cuentan. **VERIFICADO**: https://console.groq.com/docs/rate-limits
  - El texto también dice "the limits shown below are the base limits for the Developer plan", así que hay ambigüedad.
- **Visión:** `qwen/qwen3.8-27b` acepta hasta 3 imágenes. **Cada imagen cuenta 2048 tokens.** Acepta Base64 como data URL. **VERIFICADO**: https://console.groq.com/docs/vision
- **JSON:** `json_object` funciona en todos los modelos, y `json_schema` estricto en los gpt-oss y en qwen3.8-27b. **VERIFICADO**: https://console.groq.com/docs/structured-outputs
- **Datos:** por defecto no retiene los datos de inferencia y tiene opción de cero retención (ZDR). Los datos están en GCP, en Estados Unidos. La página no habla de entrenamiento. **VERIFICADO**: https://console.groq.com/docs/your-data
- **Registro:** no se pide tarjeta en el plan gratis. **NO VERIFICADO**.

Sigue en [01b-otros-proveedores-y-espanol](01b-otros-proveedores-y-espanol.md).
