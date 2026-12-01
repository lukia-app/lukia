# ADR 0005-cadena-de-proveedores-ia · Proveedor de IA detrás de un trait, con cadena de respaldo

- **Estado:** Propuesto · **decide el usuario** (cambia el mapa: DeepSeek → Z.ai primero)
- **Fecha:** 29-nov-2026
- **Detalle:** [ia/01](../ia/01-proveedores.md), [ia/02](../ia/02-carga-y-cadena.md)

## Contexto
LukIA es gratis para siempre. DeepSeek cuesta unos 5 USD. Z.ai ofrece GLM-4.7-Flash y GLM-4.6V-Flash a 0 USD, pero sin SLA y con límites que no publica.

## Decisión
Un trait `ProveedorIa` y un `cliente_openai.rs` compartido. El orden: 1) Z.ai `glm-4.7-flash` y `glm-4.6v-flash` (thinking apagado, `temperature 0`; `json_object` solo en el de texto, porque `glm-4.6v-flash` no lo acepta), 2) Cloudflare Workers AI `@cf/zai-org/glm-4.7-flash`, 3) DeepSeek `deepseek-flash` con 2–5 USD. Se pasa al siguiente ante 429, 5xx, timeout o JSON inválido, con un cortacircuito y pausa según `Retry-After`. Cada respuesta se valida en Rust.

## Alternativas descartadas
- Solo DeepSeek: cuesta dinero.
- Gemini gratis: entrena con los datos, tiene revisores humanos y una cláusula sobre menores.
- Mistral, Qwen y OpenRouter gratis: sin API gratis o con topes que no alcanzan.

## Consecuencias
La política debe nombrar a 3 proveedores y sus países. Hay que confirmar con una clave real los nombres de los modelos, el modo JSON en el Flash y los límites.
