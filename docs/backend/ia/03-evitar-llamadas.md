# IA · 03 · Evitar llamadas: lector, marcas, caché y OCR

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Resumen

1. La llamada más barata es la que no se hace. Con tres filtros en el celular (lector de frases con reglas, diccionario de ~150 marcas y OCR en el propio teléfono para el saldo) más una caché de comercios **compartida** en Postgres, se evita entre el 81 % y el 95 % de los tokens frente al diseño literal del mapa (INFERIDO, sección 5).
2. Con 2000 usuarios activos al día se pasa de ~4,2 M tokens/día y ~8600 llamadas/día a ~0,2–0,33 M tokens/día y ~1100–1800 llamadas/día. Con DeepSeek `deepseek-flash` a precio pico eso cuesta ~2,6–3,8 USD/mes en vez de ~47 USD/mes (INFERIDO).
3. La captura de saldo no necesita IA en la mayoría de los casos: ML Kit lee el texto en el celular, sin internet, y una regla elige el `S/` más grande. El usuario confirma con un toque. Además, así la imagen (que puede traer nombres de personas) **no sale del celular**.
4. Prompts de ~40–150 tokens, claves JSON de una letra, categorías como palabras cortas de una lista cerrada, `thinking` apagado, `temperature: 0`, `max_tokens` bajo y un solo reintento.
5. Ni DeepSeek ni Z.ai ofrecen hoy "JSON Schema estricto" en su modo JSON: solo `json_object` (VERIFICADO). La validación real la hace Rust con `serde` (enums y `deny_unknown_fields`).
6. Para gratis (Z.ai Flash), el cuello de botella no son los tokens sino el **número de llamadas y la concurrencia** (terceros reportan ~1 petición simultánea; NO VERIFICADO). Por eso conviene juntar comercios en lotes en el servidor.
7. Medición: `uso_ia` por ruta con tokens de entrada, caché y salida; un set de oro de 50 casos compartido por Jest, `cargo test` (IA falsa, en CI) y un script manual contra la IA real.

## Hallazgos con fuentes

### Proveedores: lo que importa para gastar poco

- **DeepSeek, precios** (VERIFICADO, https://api-docs.deepseek.com/quick_start/pricing): `deepseek-flash` (DeepSeek-V4.1-Flash-1017) cobra por millón de tokens 0,006 USD de entrada con caché, 0,30 USD de entrada sin caché y 1,2 USD de salida en hora pico. Fuera de pico es la mitad. Pico: 01:00–04:00 y 06:00–10:00 UTC, de lunes a viernes. Acepta imágenes, salida JSON y llamadas a funciones.
  - Nota (INFERIDO): 01:00–04:00 UTC son las 20:00–23:00 en Lima. El recordatorio de la noche cae en hora pico. A esta escala la diferencia es de centavos.
- **DeepSeek, caché de contexto** (VERIFICADO, https://api-docs.deepseek.com/guides/kv_cache): está activada por defecto para todos. Solo hay acierto si la petición coincide completa con una "unidad de prefijo" guardada. Funciona "best-effort" y se borra sola "en unas horas o unos días". En `usage` aparecen `prompt_cache_hit_tokens` y `prompt_cache_miss_tokens`. La página no da un largo mínimo.
- **DeepSeek, modo thinking** (VERIFICADO, https://api-docs.deepseek.com/guides/thinking_mode y https://api-docs.deepseek.com/api/create-chat-completion): viene **encendido por defecto**. Se apaga con `"thinking": {"type": "disabled"}`. Ese campo manda sobre `reasoning_effort`. `usage.completion_tokens_details.reasoning_tokens` cuenta los tokens de razonamiento. En modo thinking, `temperature` no tiene efecto. Sin thinking, `max_tokens` vale 8K por defecto (rango 1–393216).
- **DeepSeek, salida JSON** (VERIFICADO, https://api-docs.deepseek.com/guides/json_mode y referencia de la API): `response_format` acepta solo `text` y `json_object`, no `json_schema`. El prompt debe decir "json" y traer un ejemplo del formato. Problema conocido: a veces devuelve `content` vacío (espacios) con `finish_reason: stop`, y hay que reintentar.
- **DeepSeek, imágenes** (VERIFICADO, https://api-docs.deepseek.com/guides/vision):
  - Acepta JPEG, PNG, GIF y WebP.
  - `detail: "low"` reduce la imagen a 512×512 antes de procesarla.
  - Hay un tope de **1024 tokens por imagen**.
  - Las imágenes chicas (menos de ~544×544) se agrandan. Las grandes se achican a ~1300×1300 px de área.
  - La regla de tokens por píxel no está publicada: hay una calculadora en https://api-docs.deepseek.com/quick_start/token_usage.
- **DeepSeek, regla de conteo** (VERIFICADO, token_usage): 1 carácter en inglés ≈ 0,3 tokens. Para el español se usa la misma regla (INFERIDO).
- **DeepSeek, concurrencia** (VERIFICADO, https://api-docs.deepseek.com/quick_start/rate_limit): `deepseek-flash` permite 2500 peticiones simultáneas por cuenta. Si se pasa, responde 429.
- **Z.ai, precios** (VERIFICADO, https://docs.z.ai/guides/overview/pricing): GLM-4.7-Flash, GLM-4.5-Flash y GLM-4.6V-Flash (visión) son gratis en entrada, caché y salida. GLM-4.7-FlashX cuesta 0,07 / 0,01 / 0,4 USD por millón. La página no publica límites de uso de los modelos gratis.
- **Z.ai, límites de los Flash gratis** (NO VERIFICADO, agregadores como https://free-llm.com/provider/z-ai y https://www.developersdigest.tech/models/free-api/zai): reportan ~1 petición simultánea y ~1 petición por segundo. Un sitio habla de ~1000 peticiones al día. El dato oficial estaría en la consola (ver "Necesita login").
- **Z.ai, caché** (VERIFICADO, https://docs.z.ai/guides/capabilities/cache): es implícita y automática. "Pequeñas diferencias de formato" bajan el acierto. Los tokens en caché suelen cobrarse al 50 %. Se ven en `usage.prompt_tokens_details.cached_tokens`. En los modelos Flash da igual, porque son gratis.
- **Z.ai, salida estructurada** (VERIFICADO, https://docs.z.ai/guides/capabilities/struct-output): solo `response_format: {"type":"json_object"}`. Pide describir el esquema en el mensaje de sistema y validar en el código (la propia guía usa `jsonschema` y recomienda validar en varias capas).
- **Z.ai, thinking** (VERIFICADO solo para `glm-4.7`, https://docs.z.ai/guides/llm/glm-4.7): `"thinking": {"type": "disabled"|"enabled"}`, encendido por defecto. La página no confirma que GLM-4.7-Flash lo acepte: hay que probarlo y revisar `reasoning_tokens` en la respuesta.
- **Z.ai, tokens por imagen** (INFERIDO a partir de https://huggingface.co/docs/transformers/en/model_doc/glm46v): con parches de 14 px unidos de a 2×2, sale ~1 token por cada bloque de 28×28 px. Una imagen de 512×512 costaría ~330 tokens. Hay que medirlo.
- **Referencia de cómo cobran otros por imágenes** (VERIFICADO, https://developers.openai.com/api/docs/guides/images-vision): en modelos por mosaico, `detail: low` cuesta un fijo de 85 tokens. En modelos por parches de 32×32 px se multiplica el número de parches por un factor. Sirve para entender por qué **achicar y recortar** la imagen baja el costo en cualquier proveedor.

### OCR en el celular (captura de saldo)

- **ML Kit Text Recognition v2** (VERIFICADO, https://developers.google.com/ml-kit/vision/text-recognition/v2/android):
  - Funciona en el dispositivo y pide Android API 23 o más.
  - Versión incluida en la app: `com.google.mlkit:text-recognition:16.0.1`, unos +4 MB por arquitectura.
  - Versión servida por Google Play services: `com.google.android.gms:play-services-mlkit-text-recognition:19.0.2`, unos +260 KB, pero el modelo puede tener que descargarse antes del primer uso.
  - Lo ideal es que cada carácter mida al menos 16×16 px. Por encima de 24×24 px no mejora.
- **Paquetes para Expo/React Native**:
  - `@infinitered/react-native-mlkit-text-recognition` (VERIFICADO en el registro de npm, https://registry.npmjs.org/@infinitered/react-native-mlkit-text-recognition/latest, y en la documentación, https://docs.infinite.red/react-native-mlkit/text-recognition/). Versión 5.0.1, publicada ~25-nov-2025. Es un módulo de Expo y acepta cualquier versión de Expo (`expo: "*"`). Se usa con `recognizeText(ruta)`, que devuelve `text` y `blocks → lines → elements`, cada uno con su `frame` (left, top, right, bottom). **No está verificado con Expo SDK 58**: hay que probarlo en el build.
  - `@react-native-ml-kit/text-recognition` 2.0.0 (VERIFICADO en npm). Usa autolinking, sin plugin de Expo.
- **¿Hace falta un development build?** Sí, porque es código nativo (INFERIDO a partir de https://docs.expo.dev/develop/development-builds/introduction/: un development build es "tu propia versión de Expo Go" y se reconstruye al agregar una librería con código nativo). LukIA ya necesita un development build por el módulo Kotlin de notificaciones, así que esto **no agrega trabajo**.

### Evitar llamadas: cachés de comercios (experiencia de la industria)

- **Ntropy** (NO VERIFICADO, blog del proveedor, https://www.ntropy.com/blog/caching-framework):
  - Si en vez del texto crudo usan como llave el texto con las entidades reemplazadas por etiquetas, el acierto de la caché sube a 97,5–98,7 %, frente a 36,5 % con el texto crudo (con los dígitos ocultos).
  - En categorización llegan a 96,2 % con 100k transacciones.
  - Refrescan las entradas cada 12–18 meses.
  - Una tarea nueva tarda 2–3 meses en superar 95 % de acierto.
  - Lección: **normalizar la llave importa más que cualquier truco de prompt**.
- **Ramp** (NO VERIFICADO, blog, https://builders.ramp.com/post/fixing-merchant-classifications-with-ai): las correcciones de los usuarios **no se aplican a ciegas**. Un LLM con acciones cerradas decide si son legítimas y rechaza ~1 de cada 4. Lección: una corrección de un usuario no debe cambiar la respuesta para todos sin control.
- **Mercado Libre y ANNA** (NO VERIFICADO, resúmenes en https://www.zenml.io/llmops-database/financial-transaction-categorization-at-scale-using-llms-and-custom-embeddings y https://zenml.io/llmops-database/cost-effective-llm-transaction-categorization-for-business-banking): la categorización fue ~2/3 del gasto en LLM de ANNA, y su palanca principal fue procesar por lotes, sin tiempo real.
- **Postgres en Neon** (VERIFICADO, https://neon.com/docs/extensions/pg-extensions): `unaccent` 1.1 y `pg_trgm` 1.6 están disponibles en Postgres 14 a 19.

### Diseño del prompt: evidencia

- **Lotes en un solo prompt** (VERIFICADO, artículo revisado por pares: Cheng, Kasai y Yu, EMNLP 2023 Industry, https://arxiv.org/abs/2301.08721): mandar varias muestras en un prompt reduce los tokens hasta 5× con 6 muestras, manteniendo el rendimiento. También se cumple en modelos de chat. El tamaño del lote y la dificultad de la tarea influyen.
- **JSON y precisión** (VERIFICADO, artículo revisado por pares: Tam et al., EMNLP 2024 Industry, https://arxiv.org/abs/2408.02442): forzar el formato **empeora el razonamiento**, pero en **clasificación** el modo JSON compite o mejora, porque acota las respuestas posibles. Nuestras tres rutas son de clasificación o extracción, no de razonamiento.
- **Pocos ejemplos frente a ninguno** (VERIFICADO, https://arxiv.org/abs/2502.11830 y https://arxiv.org/abs/2307.02179): los ejemplos ayudan de forma desigual, según la tarea y el modelo, y a veces empeoran. La recomendación común es **medir con unas 100 muestras etiquetadas** en vez de suponer.

Sigue en [03b-orden-de-consulta-y-ocr](03b-orden-de-consulta-y-ocr.md).
