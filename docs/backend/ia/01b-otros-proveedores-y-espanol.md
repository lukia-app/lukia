# IA · 01b · Cloudflare, otros proveedores y calidad en español peruano

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### Cloudflare Workers AI

- **Plan gratis:** 10 000 Neurons por día, que se reinician a las 00:00 UTC. Lo que pase de eso cuesta 0,011 USD por cada 1000 Neurons, y requiere el plan Workers Paid. **VERIFICADO**: https://developers.cloudflare.com/workers-ai/platform/pricing/
  - Workers Paid tiene una cuota mínima de 5 USD al mes. **NO VERIFICADO** (dato conocido; la página leída no lo dice).
- **Modelos útiles:**
  - `@cf/zai-org/glm-4.7-flash`: 5500 Neurons por millón de tokens de entrada y 36 400 por millón de salida (0,06/0,40 USD).
  - `@cf/meta/llama-3.2-11b-vision-instruct`: 4410 y 61 493 Neurons.
  - `@cf/google/gemma-4-26b-a4b-it`: 9091 y 27 273 Neurons.
  - `@cf/deepseek-ai/deepseek-v4.1-flash-1017` y `@cf/zai-org/glm-5.3-flash` exigen el plan pagado.
  - **VERIFICADO**: página de precios.
- **Ficha de `glm-4.7-flash` en Cloudflare:** contexto de 131 072 tokens. Acepta `response_format`, `tools` y `chat_template_kwargs`, y ofrece un endpoint `/v1/chat/completions` compatible con OpenAI. **VERIFICADO**: https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/
  - Cómo apagar el razonamiento no está documentado. Un resumen de búsqueda menciona `enable_thinking` (por defecto `true`). **NO VERIFICADO**.
- **Límites:** 300 peticiones por minuto en generación de texto y 720 en imagen a texto. **VERIFICADO**: https://developers.cloudflare.com/workers-ai/platform/limits/
- **Datos:** "Cloudflare does not use Customer Content processed by Workers AI to train AI models". No retiene la entrada ni la salida en la inferencia normal. **VERIFICADO**: https://developers.cloudflare.com/workers-ai/platform/data-usage/
- **Visión de gemma-4-26b en Cloudflare:** OpenRouter la marca con entrada de imagen. En Cloudflare no lo confirmé. **NO VERIFICADO**.

### OpenRouter `:free`

- **Límites:** 20 peticiones por minuto y **50 por día** si se compraron menos de 10 USD de créditos, o **1000 por día** con al menos 10 USD comprados. Con saldo negativo fallan incluso los modelos gratis. **VERIFICADO**: https://openrouter.ai/docs/api/reference/limits
- **Modelos gratis de hoy** (vistos en la API `/api/v1/models`): `google/gemma-4-26b-a4b-it:free` y `google/gemma-4-31b-it:free` aceptan imagen y JSON, y `nvidia/nemotron-3.5-super-vl:free` acepta imagen. **Ya no hay** `z-ai/glm-4.7-flash:free`. **VERIFICADO**: https://openrouter.ai/api/v1/models
- **Entrenamiento:** hay ajustes de cuenta separados para modelos pagados y gratis, con la opción "routing to providers that may train on your data". **VERIFICADO**: https://openrouter.ai/docs/guides/privacy/provider-logging

### Mistral

- **El modo Free "doesn't include API access"**. Para crear claves de la API hay que activar la facturación por uso. **VERIFICADO**: https://docs.mistral.ai/deployment/laplateforme/tier/

### Alibaba Model Studio (Qwen internacional)

- **Cuota gratis:** se da **una sola vez**, unos 1M de tokens por modelo durante 90 días, y solo en la región de Singapur.
  - **`qwen-flash`, `qwen3-vl-flash` y las familias `qwen-vl` ya no dan cuota a usuarios nuevos.**
  - Sin activar "Free Quota Only" (viene apagado), al acabarse la cuota **se cobra automáticamente**.
  - **VERIFICADO**: https://www.alibabacloud.com/help/en/model-studio/new-free-quota

### SiliconFlow

- **Límites:** "The Rate Limits for free models are fixed", pero la página no da los números. Las cuentas nuevas empiezan en el nivel L0 de los modelos pagados (1000 peticiones por minuto y 40 000 tokens por minuto). **VERIFICADO**: https://docs.siliconflow.com/en/userguide/rate-limits/rate-limit-and-upgradation
- **Modelos gratis:** son pequeños, y los agregadores reportan un crédito de 14 yuanes al registrarse. **NO VERIFICADO**: https://yangmao.ai/en/providers/siliconflow/free-tier/

### Calidad con el español peruano ("lucas", "menú", "yapeé", "cachuelo")

- **No existe un benchmark de jerga peruana.** Lo más cercano:
  - Un estudio de variación léxica en 21 países, Perú incluido: https://arxiv.org/abs/2602.09346
  - IberBench, que incluye español peruano como variedad, pero no evalúa jerga: https://arxiv.org/html/2504.16921v1
  - **NO VERIFICADO** en cuanto a resultados específicos para Perú.
- **Ninguna fuente pública mide estas frases.** La única evidencia válida será un set propio de 50 a 100 frases sintéticas, con su resultado esperado, corrido contra cada proveedor. **INFERIDO**.

