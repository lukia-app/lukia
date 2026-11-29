# Competencia · 05 · Recomendaciones

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

## 6. Recomendación

**Esfuerzo:** S = menos de medio día · M = 1–3 días · L = más de una semana. **Tokens:** si el cambio gasta tokens de IA.

### 6.1 Antes de la presentación (7–14 dic 2026): solo cambios S, sin abrir el alcance del mapa

| # | Mejora | Evidencia | Esfuerzo | Tokens |
|---|---|---|---|---|
| A1 | **Medir y mostrar la "tasa de captura"**: movimientos capturados solos ÷ movimientos reales de la semana (se compara contra el historial de Yape y del banco). Basta una línea en Reportes o en la demo: "Esta semana anoté sola 23 de 25" | La idea central del mapa; no hay literatura que lo mida (sección 3); Finvot y Jackito discuten si se puede | S | No |
| A2 | **Reglas locales antes de llamar a la IA** para frases simples ("menu 8", "pasaje 2.50 efectivo"): monto con expresión regular + diccionario de palabras a categoría. La IA solo entra si falta algo | GPT-4o sin ejemplos: 60.4 % en un dominio difícil (arXiv 2508.05425); ahorra tokens (meta del CONTEXTO) | S | **Ahorra** |
| A3 | **Caché de categoría por comercio** (local, y en el servidor solo con nombres de comercio) que **aprende de las correcciones** del usuario. Confirmar en el código si `/ia/categorizar` ya lo hace | PennyWise "learned merchant categories"; Luca "aprende del comercio" | S | **Ahorra** |
| A4 | **Pedir `confianza` en el JSON de la IA**: si es menor de 0.8, mostrar la vista previa resaltada en vez de guardar en silencio | Con confianza > 0.8, 90.4 % frente a 73.5 % general (arXiv 2508.05425) | S | ~+5 tokens de salida |
| A5 | **"¿Me alcanza?" en lenguaje de por día**: "Puedes gastar S/ 18 por día hasta el 30". Es la misma cuenta del §8 del mapa con una plantilla más | PennyWise "per-day allowance"; Spendee "cómo acabarás el mes"; los presupuestos solos no cambian el gasto (Clarity Money) | S | No |
| A6 | **Prueba de idempotencia y de doble aviso** (Yape + banco, ±3 min) con 10 casos reales anonimizados, más una prueba de `/sync` enviado dos veces | Reseñas de duplicados en Money Lover, Mobills y Spendee | S | No |
| A7 | **Demo de recuperación**: borrar la app → instalar → entrar con Google → todo vuelve | Bluecoins: "imposible restaurar"; Monefy pide respaldo | S (ensayo) | No |
| A8 | **Pantalla "Activar lectura": copiar el formato honesto de Kipu y Vitmora**: "Viene apagada", "No leo SMS", "No pido claves", "Solo leo estas apps", "Los nombres no salen del celular", "Puedes retirarlo cuando quieras" | Fichas de Kipu, Vitmora y Finvot (VERIFICADO); anti-meta del mapa sobre el rechazo de Google | S | No |

**No hacer antes del 7/12:** presupuestos por categoría, gamificación, chat o coach, Gmail. La evidencia de efecto es débil o el costo es alto, y no cabe en el plazo.

### 6.2 Después de la presentación (ordenadas por valor/esfuerzo)

| # | Mejora | Evidencia | Esfuerzo | Tokens |
|---|---|---|---|---|
| D1 | **Lo no reconocido como sugerencia + botón "No es gasto" / "Entre mis cuentas" en el aviso** (sin mandar nada a la IA) | PennyWise | M | No |
| D2 | **Mosaico de Ajustes rápidos + widget** para anotar efectivo en 1 toque | Kipu ("sin abrir la app"), PennyWise | M | Igual que hoy |
| D3 | **Varios movimientos en una frase** ("menú 8 y pasaje 2.50"): `/ia/interpretar` devuelve una lista | Vitmora, finbrain | S–M (cambia el contrato de la API) | Igual por llamada; menos llamadas |
| D4 | **Detectar recurrentes y suscripciones** por comercio, monto y periodicidad, en Rust y sin IA | PennyWise, Cashew, Spendee, Kipu | M | No |
| D5 | **Ocultar montos y bloquear con huella** | PennyWise, Monefy, Money Lover | S–M | No |
| D6 | **"Compartir con LukIA"** (intención de compartir de Android) para pegar el texto o la captura de un voucher | ControlaT (autocopiado), finbrain (pegar SMS), Neto (foto de voucher) | M | Sí, si es imagen |
| D7 | Me debes (extra del mapa) | Neto, Cashew, PennyWise | M | No |
| D8 | Wrapped o tarjeta para compartir, **con medición A/B** | PennyWise Share Studio; gamificación con efecto mixto (Hashim 2021 contra Mainz) | M | Opcional |
| D9 | Categorizar en el celular con un modelo pequeño | Qwen 3.5 0.8B: 94.75 F1 tras afinarlo (arXiv 2606.08051) | L | **Elimina** los tokens de categorizar, pero agranda el APK |
| D10 | Coach con IA (sesión 13) **acotado a datos propios**, con un enlace a los movimientos que lo respaldan | Mercado Pago, "IA inútil"; PennyWise enlaza cada respuesta con sus transacciones | L | Sí |
| D11 | Importar desde Gmail (iOS y Yape solo con DNI) | Finti, Luca, Jackito, Neto | L; ver Riesgos | Sí |

