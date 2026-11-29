# IA · 07 · ¿Una capa intermedia que traduzca o comprima antes del modelo grande?

> Parte del [diagnóstico del backend](../README.md). Pedido del equipo: ¿una capa (contenedor o servicio gratis) que pase la frase a "formato máquina" o inglés y procese la salida, para gastar menos tokens? Etiquetas: **VERIFICADO** (fuente oficial o paper leído hoy, con URL) · **NO VERIFICADO** (blog, foro, terceros o dato no leído hoy) · **INFERIDO** (cálculo propio; la cuenta está en `calc/`).
>
> Scripts (sin dependencias, `python3 -I`):
> - `calc/tokens_es_en.py`: cuenta tokens en español y en inglés con un tokenizador BPE real.
> - `calc/tokens_parcial.py`: cuenta tokens de prompts y salidas alternativos.
> - `calc/capa_intermedia.py`: compara las opciones (tokens, neuronas, vCPU-s y USD).
>
> Tokenizador usado: el BPE de la familia Qwen2/Qwen3 (151 387 fusiones). Sus archivos `vocab.json` y `merges.txt` ya estaban en la caché local de Hugging Face del equipo, así que **no se descargó nada**. GLM-4.x y DeepSeek-V3 usan BPE de bytes con vocabularios de 128k a 151k, parecidos pero no iguales. Las cifras exactas de nuestros proveedores salen del campo `usage` (ver el experimento).

## Resumen

**Veredicto: una capa con modelo (traductor o compresor) entre el usuario y el modelo grande gasta más de lo que ahorra.** No conviene construirla.

1. **Traducir la frase al inglés no ahorra tokens en nuestro caso.**
   - En 12 frases típicas de LukIA, el español suma 95 tokens y el inglés 93: una diferencia de 2 % (INFERIDO, medido con BPE Qwen).
   - El "impuesto" del español (+55 % en GPT-4 según Petrov et al.) aparece en prosa, no en frases de 3 a 8 palabras llenas de números y marcas.
   - El prompt de sistema en inglés ahorra 10 de 186 tokens (5 %). Ese prompt ya va en caché y **se puede escribir en inglés una sola vez, a mano, sin ninguna capa**.
2. **Traducir tampoco promete más precisión, y sí arriesga la jerga.**
   - La evidencia a favor de "pensar en inglés" viene de modelos base de 2023, en tareas de razonamiento.
   - Para tareas ligadas a la cultura, preguntar en el idioma original funciona mejor (Liu et al., NAACL 2025).
   - "Luca", "pata", "chifa" y "yapeé" son justo lo que una traducción automática puede romper. El monto es el error más caro.
3. **El costo de la capa supera el ahorro con cualquier cuenta.**
   - Con el m2m100 de Cloudflare, traducir una frase cuesta unas **10 veces más neuronas** de las que ahorra en GLM-4.7-Flash (INFERIDO).
   - En un contenedor propio en Cloud Run, la capa suma entre 28 000 y 63 000 vCPU-s al mes con 2000 usuarios. Al servidor optimizado le quedan **solo 9 900 vCPU-s de margen gratis**, así que la capa lo saca del plan gratis: +0,44 a 1,27 USD al mes para ahorrar ~0,002 USD de DeepSeek (INFERIDO).
4. **Lo que sí ahorra es una "capa" determinística, sin modelo, en el celular: normalizar y preguntar solo lo que falta.**
   - Si el lector ya sacó el monto, el tipo y el método, al modelo se le pide **solo la categoría**.
   - El prompt baja de 186 a 49 tokens y la salida de 25 a 6.
   - Resultado: ~46 % menos tokens por llamada (de 227 a 123 en promedio) y ~43 % menos costo, con cero infraestructura (INFERIDO).
5. **Que un modelo pequeño reemplace al grande es viable técnicamente, pero hoy no compensa.**
   - Un modelo de 0,8B afinado con LoRA llegó a 94,75 F1 en una tarea muy parecida (extraer datos de comercios en transacciones; VERIFICADO, arXiv 2606.08051).
   - Pero necesita un dataset etiquetado que no tenemos. En el servidor cuesta más vCPU que lo que ahorra (0,75 a 1,81 USD al mes contra 0,73 USD de DeepSeek).
   - En el celular pesa 400 a 530 MB.
   - Queda como experimento para más adelante, no para el lanzamiento.
6. **Recomendación:** no construir el contenedor. Implementar la "capa" determinística ([07c](07c-modelo-pequeno-y-salida.md), sección 7) y medir con el set de oro y `uso_ia`. Volver a evaluar un modelo pequeño solo si el gasto de IA pasa de ~10 USD al mes o si categorizar sin internet se vuelve un requisito.

Detalle: [07b](07b-traducir-y-comprimir.md) (traducir, precisión, compresión y contenedor), [07c](07c-modelo-pequeno-y-salida.md) (modelo pequeño, salida restringida, normalización y servicios gratis) y [07d](07d-experimento.md) (experimento).

## Cálculo comparativo (2000 usuarios activos al día, solo `/ia/interpretar`, 800 frases al día)

Todo INFERIDO salvo los precios, que son VERIFICADOS (`calc/capa_intermedia.py`). Tokens contados con BPE Qwen e incluyen ~8 tokens de plantilla de chat (estimado).

| Opción | Tokens del grande por llamada | Tokens del grande al día | DeepSeek (USD/mes, pico) | Neuronas de Cloudflare al día | vCPU-s extra al mes en Cloud Run | USD extra al mes en Cloud Run | Latencia por frase | Precisión esperada | Complejidad |
|---|---|---|---|---|---|---|---|---|---|
| **A. Sin capa** (diseño actual) | 227 | 181 600 | 0,81 | 1617 | 0 | 0 | ~1,5 s (supuesto de `hosting/01`) | Línea base (por medir) | — |
| **B. Normalización + pregunta parcial** | **123** | **98 700** | **0,46** | **879** | 0 | 0 | ~1,2–1,5 s (salida 4 veces más corta) | Igual o mejor: el monto lo fija el lector | Baja: un prompt `const` más, una rama en Rust y casos en el set de oro |
| **C. Traducir con modelo pequeño en contenedor** | 217 | 173 600 | 0,80 | 1573 (+447 si traduce m2m100) | 28 000–63 000 | 0,44–1,27 | +0,45–1,0 s, y +3–15 s en frío (NO VERIFICADO) | Igual o peor: se pierde la jerga | Alta: otro servicio, imagen de 0,5 GB y dos puntos de falla |
| **D. Modelo pequeño afinado reemplaza (contenedor)** | 23 (10 % de respaldo) | 18 200 | 0,08 | 162 | 41 000–85 000 | 0,75–1,81 | 0,7–1,45 s; +3–15 s en frío | ~95 F1 en una tarea parecida, pero **solo con un dataset que no existe** | Muy alta: dataset, LoRA, evaluación y despliegue |
| **E. Modelo en el celular** | 23 (10 % de respaldo) | 18 200 | 0,08 | 162 | 0 | 0 | ~1,5–3 s en gama media; funciona sin internet | Igual que D, un poco menos por la cuantización | Muy alta: módulo nativo, AI pack, 400–530 MB y RAM |

Lectura:

- Con 2000 usuarios, **todo el gasto de frases en DeepSeek es menos de 1 USD al mes**. Ninguna capa con modelo puede ahorrar más que eso, y las de contenedor ya cuestan más solo en Cloud Run.
- B ahorra ~43 % sin infraestructura nueva.
- Si C o D procesan también los comercios, su costo en Cloud Run se duplica.
- Con 20 y 200 usuarios, las vCPU de C y D caben en el cupo gratis, pero el ahorro de tokens es de centavos y la latencia empeora igual.

## Recomendación

1. **No construir la capa de traducción ni de compresión.** Los números de arriba muestran que gasta más de lo que ahorra, y que pone en riesgo la jerga y el monto.
2. **Implementar la capa determinística de [07c](07c-modelo-pequeno-y-salida.md), sección 7**, en este orden:
   1. La pregunta parcial (prompt `SOLO_CATEGORIA`).
   2. La memoria del usuario para palabras.
   3. El diccionario con tolerancia a errores de tipeo.
   4. Sacar la línea de jerga del prompt parcial.
3. **Probar en el set de oro** el prompt de sistema en inglés frente al español, sin traducir la frase. Si empatan, quedarse con el que tenga menos tokens medidos con `usage`.
4. **Probar el `strict` de DeepSeek** (tool calls en `/beta`) en el respaldo de pago, para no perder llamadas por JSON inválido.
5. **Dejar el modelo pequeño (D o E) como experimento de fase 3.** Primero la variante más liviana: un clasificador de texto en el celular, solo para la categoría. Volver a evaluarlo solo si:
   - el gasto de IA pasa de ~10 USD al mes, o
   - desaparecen los proveedores gratis, o
   - "categorizar sin internet" se vuelve un requisito del producto.

## Riesgos

- **La traducción cambia montos o personas** ("mi vieja", "luca y media"). Es el error más caro, y por eso la traducción queda descartada.
- **Pasarse del cupo gratis de Cloud Run** con 2000 usuarios: con cualquier contenedor de modelo, el margen de 9900 vCPU-s se acaba.
- **Arranque en frío mayor que el timeout de 8 s** (C13): la capa fallaría justo en la primera petición del día.
- **El supuesto del 60 %** (frases dudosas que ya traen monto) decide el ahorro de B. Si fuera 30 %, el ahorro baja a ~28 %: 0,3 × 71 + 0,7 × 202 = 163 tokens frente a 227 (INFERIDO). Se mide en el paso 2.
- **El tokenizador usado es Qwen, no GLM ni DeepSeek.** Las razones (español/inglés ≈ 1,02 y -46 % en B) deberían mantenerse, pero las cifras absolutas pueden moverse ±10–20 % (INFERIDO). Se confirma con `usage`.
- **Los modelos en el celular** dependen de librerías en alfa o en versión candidata (`ai-delivery 0.1.1-alpha01`, `llama.rn 0.13.0-rc.12`) y no están probados con Expo SDK 58.
- **La licencia de Gemma** (Gemma Terms of Use) no se revisó hoy. Qwen3 es Apache-2.0.

## Preguntas abiertas

1. ¿Qué parte de las frases "dudosas" ya trae monto? Se mide con el set de oro y después con `uso_ia`.
2. ¿Cuántos tokens cuentan de verdad GLM-4.7-Flash y DeepSeek para las frases y los dos prompts? Se mide con `usage`.
3. ¿El `strict` de DeepSeek sale más caro que `json_object` por el envoltorio de la herramienta?
4. ¿GLM-4.7-Flash en Cloudflare respeta `response_format` con `json_schema`, aunque no esté en la lista de JSON Mode?
5. ¿Hace falta categorizar sin internet? Solo eso justificaría un modelo en el celular.
6. Velocidad real de un modelo de 0,6B en 2 vCPU y arranque en frío en Cloud Run ([07d](07d-experimento.md), pasos 4 y 5).


## Necesita login

- **Groq:** límites reales del plan gratis en https://console.groq.com/settings/limits.
- **Cloudflare:** uso diario de neuronas en el panel de Workers AI, para confirmar las 1617 neuronas al día estimadas.
- **DeepSeek:** probar `strict` en `/beta` y ver el consumo en https://platform.deepseek.com/usage.
- **Google Cloud:** desplegar el contenedor de prueba para medir el arranque en frío real. Solo si se decide seguir con D.
