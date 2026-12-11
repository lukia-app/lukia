# IA · 07c · Modelo pequeño, salida restringida, normalización y servicios gratis

> Parte de [ia/07 · Capa intermedia](07-capa-intermedia.md). Etiquetas: **VERIFICADO**, **NO VERIFICADO** e **INFERIDO** (cuentas en [`calc/`](calc/)).

## 5. Que un modelo pequeño REEMPLACE al grande (en el servidor o en el celular)

**Evidencia:** Huang et al., "How Small Can You Go?", ICDM 2026 (VERIFICADO, https://arxiv.org/abs/2606.08051).

- La tarea es extraer datos de comercios desde descriptores de transacciones con ruido, muy parecida a nuestro `categorizar`.
- Resultados:
  - Qwen 3.5 0.8B: **94,75 F1** tras LoRA.
  - Qwen 3.5 4B: 96,60 F1 solo con un prompt JSON.
  - LLaMA 3.1-8B con LoRA: 96,75 F1.
- La página no dice el tamaño del dataset, los idiomas ni el F1 de los modelos sin afinar.
- Lectura (INFERIDO): con datos etiquetados, un modelo de menos de 1B se acerca a uno de 8B en esta tarea. **Pero hace falta el dataset.**
  - Nuestro set de oro tiene 50 casos: sirve para evaluar, no para entrenar.
  - Se podría generar un dataset sintético (por ejemplo, unas 2000 frases etiquetadas por el modelo grande y revisadas a mano). Eso es trabajo de semanas para el equipo.

**En el servidor (opción D)** (INFERIDO):

- Tokens del modelo grande: solo el ~10 % que el modelo pequeño marque como inseguro.
- CPU: unos 28 tokens de prompt y 20 de salida con gramática, o sea 0,7 a 1,45 s por frase.
- Resultado: **+41 000 a 85 000 vCPU-s al mes**, o sea **+0,75 a 1,81 USD al mes** en Cloud Run, para ahorrar 0,73 USD al mes de DeepSeek. Queda empatado o se pierde plata, con mucha más complejidad.

**En el celular (opción E):**

- **LiteRT-LM** (sucesor de la API LLM Inference de MediaPipe; API de Kotlin estable; Apache-2.0). Fuentes VERIFICADAS: https://github.com/google-ai-edge/LiteRT-LM y https://developers.google.com/edge/litert-lm/overview. Cifras oficiales en CPU, **solo con teléfonos de gama alta**:

  | Modelo | Tamaño | Teléfono | Lectura del prompt (tokens/s) | Generación (tokens/s) |
  |---|---|---|---|---|
  | Qwen2.5-0.5B | 521 MB | Samsung S24 Ultra | 251 | 30 |
  | Qwen3-0.6B | 586 MB | Vivo X300 Pro | 165 | 9 |
  | Gemma3-1B | 1005 MB | Samsung S24 Ultra | 177 | 33 |

  - En gama media, que es lo que usan los universitarios, se estiman entre 2 y 3 veces menos (INFERIDO): ~1,5 a 3 s por frase y 1 a 3 s para cargar el modelo la primera vez.
- **Entrega por Play:** las "AI packs" de Play for On-device AI llegan hasta 1,5 GB cada una y la app completa hasta 4 GB. Se entregan al instalar, justo después ("fast-follow") o cuando se piden. Si la descarga pasa de 200 MB y no hay Wi-Fi, **el usuario tiene que aceptar gastar datos móviles**. Se puede limitar a teléfonos con cierta RAM. Requiere AGP 8.8 o más y la librería `com.google.android.play:ai-delivery:0.1.1-alpha01`, que está en alfa (VERIFICADO, https://developer.android.com/google/play/on-device-ai).
- **React Native:** existe `llama.rn` (binding de llama.cpp), versión `0.13.0-rc.12`, una versión candidata (VERIFICADO en https://registry.npmjs.org/llama.rn/latest). No está probada con Expo SDK 58 (NO VERIFICADO).
- **Alternativa mucho más liviana para "categoría sin internet":** un clasificador de texto, no un LLM.
  - El Text Classifier de MediaPipe con "average word embedding" tarda **0,14 ms** en un Pixel 6, y la variante MobileBERT 57,68 ms (VERIFICADO, https://developers.google.com/edge/mediapipe/solutions/text/text_classifier).
  - Pesa del orden de 1 MB (NO VERIFICADO; la página no da el tamaño).
  - Cubre solo la categoría. El monto lo sigue sacando el lector, que es lo correcto, porque el monto no debe adivinarse.
- **Conclusión:** en el celular cuesta 0 tokens y 0 vCPU, y la frase no sale del teléfono (mejor privacidad). Pero son 400 a 530 MB de descarga, RAM y batería en teléfonos modestos, más un módulo nativo. **No vale la pena para cubrir ~0,4 frases por usuario al día** que hoy cuestan ~0,0004 USD.

## 6. Decodificación restringida (gramáticas y JSON Schema)

| Proveedor | Qué ofrece | Fuente |
|---|---|---|
| DeepSeek | `response_format` solo acepta `json_object`. **Además**: tool calls con `strict: true` en `https://api.deepseek.com/beta`. Acepta `enum`, `pattern`, `anyOf`; exige `required` completo y `additionalProperties: false`; funciona con y sin thinking. No acepta `minLength`/`maxLength` | VERIFICADO: https://api-docs.deepseek.com/guides/tool_calls (json_object: `ia/03`) |
| Z.ai | Solo `json_object`. Recomienda validar en el código | VERIFICADO en `ia/03`: https://docs.z.ai/guides/capabilities/struct-output |
| Cloudflare Workers AI | JSON Mode con `json_schema`, pero "can't guarantee". Puede devolver el error `JSON Mode couldn't be met`. Sin streaming. **`glm-4.7-flash` no está en la lista de modelos de JSON Mode**, aunque su ficha lista `response_format` | VERIFICADO: https://developers.cloudflare.com/workers-ai/features/json-mode/ y https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/ |
| llama.cpp (propio) | `grammar` (GBNF) y `json_schema` | VERIFICADO: README del servidor |

Para nosotros (INFERIDO):

- **Probar el `strict` de DeepSeek** como respaldo de pago. Así el `enum` de categorías viene garantizado y se evita el fallo por JSON inválido, que con C13 cuenta como fallo del proveedor.
  - Costo: la definición de la herramienta entra como tokens de prompt fijos (van en caché) y la salida trae el envoltorio de la llamada a herramienta.
  - Hay que medir con `usage` si sale más caro que `json_object`.
- Las gramáticas **no acortan** la salida por sí solas. Lo que la acorta es pedir menos campos:

  | Salida | Tokens |
  |---|---|
  | JSON completo | 25 |
  | Sin la clave `n` | 20 |
  | Arreglo | 14 |
  | `g\|8\|comida\|efectivo` | 10 |
  | `{"k":"comida"}` | 6 |

  (INFERIDO, `calc/tokens_parcial.py`.) Salirse del modo JSON para ahorrar 10 a 15 tokens no vale el riesgo con proveedores que solo validan `json_object`.

## 7. Normalización determinística como "capa" (sin modelo)

Esta es la versión de la idea que **sí** funciona. `ia/03b` ya tiene el lector (montos, jerga, ~150 palabras y método). Falta lo siguiente:

1. **Pregunta parcial** (lo que más ahorra).
   - Si el lector ya tiene monto, tipo y método, y solo duda de la categoría, el celular manda `{texto, ya: {t, s, m}}`. Rust usa un segundo prompt fijo que solo pide `k`.
   - Medido (INFERIDO): prompt de 49 tokens en vez de 186, y salida de 6 en vez de 25.
   - Con el supuesto de que el 60 % de las frases dudosas ya traen monto, el promedio por llamada baja de **227 a 123 tokens (-46 %)**. Con 2000 usuarios, DeepSeek pasa de 0,81 a 0,46 USD al mes. El cupo gratis de Cloudflare pasa de ~4900 a ~9100 frases al día.
   - Ventaja extra: el modelo **ya no toca el monto** en esos casos, que es el error más caro.
2. **Sacar del prompt la línea de jerga numérica** (`luca=mango=sol; "8 con 50"=8.50…`, ~25 tokens) cuando el lector ya normalizó el monto. Se deja solo en el prompt completo, para los casos "falla" (sin monto).
3. **Que Rust repita la validación**: el monto de la IA tiene que ser uno de los números del texto. Ya está en `ia/04`, porque el servidor no tiene el lector (C13).
4. **Diccionario con tolerancia a errores de tipeo.** Una distancia de edición de 1 sobre palabras de 4 letras o más ("almuerso", "pasajw", "recaga") sube la tasa de "seguro" sin IA. Hay que medir cuántas frases dudosas son errores de tipeo.
5. **Memoria del usuario para palabras.** Igual que `comercios_locales`: si el usuario corrige "chifa" → comida o "pata" → personas, se guarda palabra → categoría en el celular. La siguiente vez es "seguro". Con el tiempo bajan las llamadas por usuario (INFERIDO; se mide con `uso_ia.evitadas`).
6. **Jerga pendiente de confirmar** con 3–4 estudiantes ("china" = 0,50 y otras), como ya dice `ia/06`.
7. **Prompt en inglés (opcional)**: escribir la constante en inglés ahorra 10 tokens en caché. Solo si el set de oro da igual o mejor. Las categorías se quedan en español, porque son la salida.

**Errores:** no hay datos publicados. El efecto se mide con el set de oro ([07d](07d-experimento.md), paso 2).

## 8. Servicios gratis que podrían hacer de capa

| Servicio | Límite gratis | ¿Sirve como capa? | Fuente |
|---|---|---|---|
| Cloudflare Workers AI | 10 000 neuronas al día. `llama-3.2-1b`: 2457 de entrada y 18 252 de salida por millón; `m2m100-1.2b` (traductor): 31 050 por millón; `glm-4.7-flash`: 5500 y 36 400 | **No.** Traducir con m2m100 cuesta ~0,56 neuronas por frase, 10 veces lo que ahorra en GLM. El LLM de 1B cuesta ~0,3 neuronas por frase para ahorrar ~0,05 (INFERIDO). Sí sirve como **proveedor directo**, que es lo que ya está en la cadena | VERIFICADO: https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| Hugging Face Inference Providers | **Los usuarios gratis no tienen créditos mensuales**: deben comprarlos. PRO: 2 USD al mes | No | VERIFICADO: https://huggingface.co/docs/inference-providers/pricing |
| Groq | La página pública muestra los límites del plan Developer (por ejemplo, 30 RPM y 1000 RPD en modelos de 20–27B). Los del plan gratis solo se ven en la consola. Terceros dicen 30 RPM y entre 1000 y 14 400 RPD para `llama-3.1-8b-instant` | No como capa. Quizá como otro respaldo | Developer: VERIFICADO, https://console.groq.com/docs/rate-limits · Plan gratis: NO VERIFICADO |
| OpenRouter `:free` | 50 peticiones al día sin haber comprado 10 USD | No | VERIFICADO en `ia/01b` |
| Google AI Edge (LiteRT-LM, MediaPipe) | Gratis y en el teléfono | Solo como opción E o como clasificador liviano | VERIFICADO (sección 5) |

**Privacidad** (INFERIDO): cada servicio que se agregue es un tercero más que recibe la frase. Hay que declararlo en la política y en Data Safety de Play. Una capa en el celular o una determinística no agrega ninguno.
