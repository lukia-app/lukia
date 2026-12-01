# IA · 07b · Traducir, comprimir y poner un modelo en contenedor

> Parte de [ia/07 · Capa intermedia](07-capa-intermedia.md). Etiquetas: **VERIFICADO**, **NO VERIFICADO** e **INFERIDO** (cuentas en [`calc/`](calc/)).

## 1. ¿Traducir español→inglés ahorra tokens?

**Evidencia publicada:**

- **Petrov et al., NeurIPS 2023** (VERIFICADO, https://arxiv.org/abs/2305.15425, Tabla 1, corpus FLORES-200). Prima del español frente al inglés: **1,99** con GPT-2/RoBERTa y **1,55** con `cl100k_base` (ChatGPT/GPT-4). Es decir, en prosa traducida el español usa 55 % más tokens con un tokenizador de 100k.
- **Nayeem et al., 2025** (VERIFICADO, https://arxiv.org/html/2510.09947v2, Tabla 1, tokens por palabra en noticias):

  | Tokenizador | Inglés formal | Español formal | Español informal |
  |---|---|---|---|
  | GPT-4o (o200k) | 1,22 | 1,36 | 1,32 |
  | Qwen2.5-72B | 1,25 | 1,61 | 1,53 |
  | DeepSeek-V3 | 1,23 | 1,55 | 1,53 |

  - Con DeepSeek-V3, una palabra en español cuesta ~26 % más tokens que una en inglés: 1,55 / 1,23 (INFERIDO).

**Medición en NUESTRO caso** (INFERIDO, `calc/tokens_es_en.py`, BPE Qwen):

| Frase (español) | Tokens | Traducción (inglés) | Tokens |
|---|---|---|---|
| menu 8 lucas efectivo | 7 | lunch 8 soles cash | 7 |
| pasaje 2.50 | 7 | bus fare 2.50 | 7 |
| luca y media chifa | 6 | 1.50 soles chinese food | 8 |
| yapeé 20 a mi pata | 10 | sent 20 via yape to my friend | 10 |
| cachuelo 80 lucas | 9 | side job 80 soles | 7 |
| … (12 frases) | **95** | | **93** |

- Promedio: 7,9 tokens en español y 7,8 en inglés, una razón de **1,02**.
- Control en prosa (una oración larga): 40 frente a 24 tokens, una razón de 1,67. Concuerda con los papers: la prima existe en prosa, no en nuestras frases.
- **Por qué la prima casi desaparece aquí:**
  - Los números se parten en dígitos sueltos en los dos idiomas.
  - Marcas como `yape`, `plin` o `claro` cuestan lo mismo.
  - Al traducir, la jerga se vuelve frases más largas: "chifa" pasa a "chinese food" y "pata" a "my friend".
- **Prompt de sistema** (borrador de `ia/04`): 186 tokens en español y 176 en inglés, un ahorro de 10 tokens (5 %). Además ese prompt es fijo, así que va en la caché de prefijo, que DeepSeek cobra a 0,006 USD por millón (VERIFICADO en `ia/03`). **No hace falta ninguna capa para esto**: basta con escribir la constante en inglés, si el set de oro muestra la misma precisión.
- **¿Compensa?** No (INFERIDO, `calc/capa_intermedia.py`):
  - Por llamada, el ahorro máximo es de ~0,2 tokens en la frase y 10 en el prompt en caché.
  - Una traducción cuesta al menos ~18 tokens de un modelo extra (8 de entrada + 10 de salida), más la latencia.

## 2. ¿Traducir al inglés mejora la precisión?

- **Etxaniz et al., 2023** (VERIFICADO, https://arxiv.org/abs/2308.01223 y https://ar5iv.labs.arxiv.org/html/2308.01223). Es un preprint, sin revisión por pares en la página:
  - **Self-translate** (el mismo modelo traduce al inglés y después resuelve) supera a la inferencia directa. Con LLaMA-30B, el promedio de 5 tareas pasa de 43,1 a 46,6 (+3,5).
  - Una traducción externa (NLLB-3.3B) da 54,2.
  - Pero son **modelos base** (sin ajuste de instrucciones), con pocos ejemplos, en tareas de razonamiento y comprensión (XNLI, XCOPA, MGSM…). No usaron jerga ni extracción a JSON.
- **Liu et al., NAACL 2025** (VERIFICADO, https://arxiv.org/abs/2403.10258): traducir al inglés "no es óptimo en todos los casos". En tareas ligadas a la cultura, que piden entender a fondo el idioma, **preguntar en el idioma nativo funciona mejor**. La jerga peruana de plata es justo un caso cultural.
- **Jerga y traducción automática:** no se halló un benchmark de jerga peruana ni de traducción de jerga latinoamericana (NO VERIFICADO). Ya estaba anotado en `ia/01b`. Riesgos concretos (INFERIDO, sin probar):
  - "luca" puede quedar como nombre propio ("Luke").
  - "pata" puede volverse "leg" o "paw".
  - "mi vieja" puede quedar como "my old lady", que se lee como persona o como ingreso.
  - "yapeé" puede salir sin traducir o mal conjugado.
  - Además, el prompt de `ia/04` define reglas sobre palabras en español (`luca=mango=sol`). Si la frase llega traducida, esas anclas se pierden.
- **Conclusión:** para GLM-4.7-Flash y DeepSeek, modelos de chat grandes y multilingües, con español de muchos recursos y una tarea de extracción, no hay evidencia de que traducir mejore. Sí hay un riesgo directo sobre el monto. Se puede medir barato con el set de oro, comparando el prompt en español y en inglés **sin traducir la frase** ([07d](07d-experimento.md), paso 3).

## 3. Compresión de prompts (LLMLingua y parecidos)

- **LLMLingua** (VERIFICADO, https://arxiv.org/abs/2310.05736, EMNLP 2023): comprime "hasta 20×" con poca pérdida. Se evaluó en GSM8K, BBH, ShareGPT y Arxiv, todos prompts largos.
- **LLMLingua-2** (VERIFICADO, https://arxiv.org/html/2403.12968v2, Findings ACL 2024):
  - Comprime 2× a 5×. El compresor es XLM-RoBERTa-large, de 355M parámetros.
  - Los prompts evaluados promedian **3003 tokens** en MeetingBank, 10 295 en LongBench, 9788 en ZeroSCROLLS, 2366 en GSM8K y **774 en BBH**, el más corto.
  - Comprimir tarda 0,4 a 0,5 s en una GPU V100.
  - El paper no habla de prompts cortos.
- **Aplicado a nosotros** (INFERIDO):
  - Nuestro prompt de 150 a 190 tokens es 4 veces más corto que el caso más corto evaluado.
  - Es fijo y ya está en caché: se comprime **una vez a mano**, no en cada llamada.
  - La parte variable son 8 tokens: comprimirla 2× ahorra 4 tokens con un modelo de 355M, en GPU, por llamada.
  - Además, estos métodos borran tokens "poco informativos", y en nuestras frases cada palabra es un dato ("8", "lucas", "efectivo").
  - **No sirve.** La "compresión" útil aquí es manual: claves de una letra (ya diseñadas) y la pregunta parcial ([07c](07c-modelo-pequeno-y-salida.md), sección 7).

## 4. Modelo pequeño en contenedor como capa

**Datos de los modelos:**

| Modelo | Archivo GGUF Q4_K_M | Q8_0 | Licencia | Fuente |
|---|---|---|---|---|
| Qwen3-0.6B | 397 MB | 639 MB | Apache-2.0 | VERIFICADO, https://huggingface.co/unsloth/Qwen3-0.6B-GGUF |
| Qwen3.5-0.8B (híbrido Gated DeltaNet, con visión) | 533 MB | 812 MB | Apache-2.0 | VERIFICADO, https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF y https://huggingface.co/Qwen/Qwen3.5-0.8B |
| Gemma 3 270M (170M son embeddings, vocabulario de 256k) | no medido | — | Gemma Terms (NO VERIFICADO hoy) | VERIFICADO, https://developers.googleblog.com/en/introducing-gemma-3-270m/ |

**Motor:**

- El servidor de llama.cpp acepta `grammar` y `json_schema`, y opciones como `--threads`, `--parallel` y `cache_prompt` (VERIFICADO, https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md).
- Ollama usa el mismo motor, con más capas encima.
- vLLM-CPU apunta a servidores grandes, no a 1–2 vCPU (NO VERIFICADO; sin medir).

**Cloud Run:**

- 1 vCPU permite hasta 4 GiB y 2 vCPU hasta 8 GiB (VERIFICADO, https://docs.cloud.google.com/run/docs/configuring/services/memory-limits).
- Los archivos que se escriben en el disco cuentan como memoria (VERIFICADO, misma página).
- Para modelos en la imagen: "best suited for smaller models less than 10 GB". El arranque "depende del tamaño del modelo". No da segundos (VERIFICADO, https://docs.cloud.google.com/run/docs/configuring/services/gpu-best-practices).
- Cupo gratis: 180 000 vCPU-s y 360 000 GiB-s. Tier 1: 0,000024 USD por vCPU-s y 0,0000025 USD por GiB-s (VERIFICADO el 29-nov en `hosting/02-opciones.md`, https://cloud.google.com/run/pricing).

**Velocidad en CPU:** no se halló un benchmark publicado de Qwen3-0.6B con 2 hilos en x86 (NO VERIFICADO).

- Lo más cercano: ~21 tokens/s de generación con 0.6B Q8 en un Raspberry Pi CM5 (NO VERIFICADO, blog en https://hashnode-hub.vercel.app/posts/682432507da5ff91f5f0985a).
- Supuesto para 2 vCPU de Cloud Run (INFERIDO, **hay que medirlo**): 150 a 400 tokens/s al leer el prompt y 20 a 40 tokens/s al generar.

**Costo con 2000 usuarios** (INFERIDO, `calc/capa_intermedia.py`):

- Carga: 800 frases al día llegan al servidor (2000 × 2 × 20 %, según `ia/06`).
- Capa de traducción: unos 56 tokens de prompt y 10 de salida, o sea 0,45 a 1,0 s por frase.
- Se cobra el contenedor (2 vCPU, 2 GiB) **y también** el servidor Rust, que espera la respuesta (1 vCPU), porque Cloud Run cobra tiempo de pared (`hosting/01`).
- Total: **+28 000 a 63 000 vCPU-s al mes** y +23 000 a 52 000 GiB-s.
- Hoy el servidor optimizado gasta 170 100 vCPU-s al mes con 2000 usuarios (`hosting/calc/capacidad.py`). Le quedan **9 900** de margen. Con la capa se pasa: **+0,44 a 1,27 USD al mes**.
- Si la capa también atiende comercios (265 a 938 llamadas al día), ese costo se duplica.
- Si el modelo corre en el **mismo** contenedor que Rust, toda la instancia (también `/sync`) pasa a 2 vCPU y 2 GiB. Sería peor: duplica la base de 170k.
- Con 20 y 200 usuarios, la capa cabe en el cupo gratis (0,3k a 6k vCPU-s al mes, escalado lineal; INFERIDO). Sale "gratis" en USD, pero igual no ahorra tokens y suma latencia y piezas.

**Arranque en frío:**

- El servicio escala a cero (de noche no hay tráfico). La primera petición de la mañana carga una imagen con 0,4 a 0,5 GB de modelo.
- Estimado: 3 a 15 s (NO VERIFICADO, sin cifra oficial). Puede pasar el **timeout de 8 s por intento** fijado en C13, y entonces esa petición termina en el respaldo igual.

**Comparado con el modelo grande gratis:**

- Con las cifras de `ia/01b` (GLM-4.7-Flash en Cloudflare: 5500 neuronas por millón de tokens de entrada y 36 400 de salida, 10 000 neuronas gratis al día; VERIFICADO), las 800 frases diarias cuestan ~1617 neuronas.
- **El cupo gratis de Cloudflare alcanza para ~4900 frases al día sin ninguna capa.** El modelo grande gratis ya es más barato que cualquier vCPU propia.
