# IA · 05b · Cómo correr el set de oro y metas

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

**Tres formas de correrlo:**

1. **Jest (CI de la app):** el lector de frases y la elección del monto del OCR sobre el set. Mide qué parte de las frases sale como "segura" y exige 100 % de acierto en el monto de esas frases.
2. **`cargo test` con IA falsa (CI del servidor, ya existe `ci-server.yml`):** un `trait` o una función que devuelve respuestas grabadas. Comprueba:
   - la normalización de las 20 llaves;
   - que se rechaza el JSON inválido, la clave que sobra o una categoría que no existe;
   - que hay un solo reintento;
   - que un acierto en `comercios_cache` no llama a la IA;
   - el upsert de `uso_ia`;
   - el 429 del límite diario.
3. **Evaluación manual con la IA real** (no va en CI, cuesta tokens): un ejemplo de Cargo, por ejemplo `cargo run --example eval_ia`, que lee la clave de una variable de entorno y recorre el set de oro. Imprime:
   - acierto de `t`, `s` y `k`;
   - % de JSON válido sin reintento;
   - tokens medios de entrada, caché y salida por llamada;
   - `reasoning_tokens` (tiene que ser 0);
   - latencia p50 y p95.
   - Con el set de oro completo cuesta menos de 10k tokens, es decir, menos de 0,01 USD en DeepSeek (INFERIDO).

**Metas para aceptar el cambio:**

| Métrica | Meta |
|---|---|
| Monto exacto (lector "seguro" e IA) | 100 % |
| `t` correcto | ≥98 % |
| `k` correcto (frases y comercios) | ≥90 % |
| JSON válido tras ≤1 reintento | ≥99 % |
| Tokens por llamada, `interpretar` | ≤200 (entrada + salida) |
| Tokens por llamada, `categorizar` (N comercios) | ≤160 + 14×N |
| Frases resueltas sin IA | ≥70 % |
| Comercios resueltos sin IA (diccionario + caché, a 30 días con 200 usuarios) | ≥70 % |
| `reasoning_tokens` | 0 |

