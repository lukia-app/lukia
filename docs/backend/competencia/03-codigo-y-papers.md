# Competencia · 03 · Código abierto y literatura académica

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

## 2. Hallazgos: código abierto (ideas, no código)

Datos de `gh api repos/...` hoy (VERIFICADO): licencia, estrellas y último push.

| Repo | Licencia | ★ | Último push | Idea reutilizable (no copiar código) |
|---|---|---|---|---|
| sarim2000/pennywiseai-tracker (PennyWise) | **AGPL-3.0** | 629 | 2026-11-29 | (a) Las notificaciones de bancos que no reconoce se vuelven **"suggested transactions"**: sugerencias que el usuario confirma, en vez de perderse. (b) Un botón de un toque **"Not an expense"** en el aviso. (c) "learned merchant categories" + reglas. (d) "per-day allowance, safe-to-spend… month-end forecast": cuánto puedes gastar por día y cómo cerrarás el mes. (e) Mosaico de Ajustes rápidos, añadir por voz y teclado con calculadora. (f) Ocultar montos agitando el celular. (g) Asistente con Qwen 2.5 **en el celular**. Soporta 179 bancos de 26 países; de LatAm solo Bancolombia, ninguno de Perú |
| jameskokoska/Cashew | GPL-3.0 | 4,847 | 2026-03-09 | Inicio con Google + respaldo en Drive; deudas y préstamos como tipo de movimiento; inicio personalizable. No acepta contribuciones |
| Ivy-Apps/ivy-wallet | GPL-3.0 | 3,183 | 2026-10-22 | Sin mantenimiento: un aviso sobre el riesgo de depender de un solo desarrollador |
| actualbudget/actual | **MIT** | 30,539 | 2026-11-28 | "local-first" con sincronización entre dispositivos. Su diseño de sync es una referencia para revisar el LWW de LukIA |
| firefly-iii/firefly-iii | AGPL-3.0 | 25,368 | 2026-11-29 | Reglas de categorización por comercio. Para web y servidor propio; no aplica directo |
| mtotschnig/MyExpenses | GPL-3.0 | 1,204 | 2026-11-29 | Android nativo con 1 M+ descargas: muestra que el código abierto puede sostenerse |
| saurabhgupta050890/transaction-sms-parser | MIT | 62 | 2026-05-27 | Organización de parsers por banco con pruebas por plantilla (India) |
| peteretelej/sms-transaction-parser | Apache-2.0 | 10 | 2026-10-07 | Parser en Kotlin de mensajes de dinero móvil (África). Sirve de modelo de **pruebas con textos reales anonimizados** |
| Repos peruanos de oyentes de Yape (BrunoPM2001/yapeListener, Jozelom/yape-listener, LectorNotificacionesYape, etc.) | sin licencia | 0–2 | 2025–2026 | Confirman que la técnica es conocida. **Sin licencia no se puede reutilizar su código** |

**Nota de licencias (INFERIDO, derecho de autor general):**
- Copiar código GPL o AGPL obliga a publicar LukIA con la misma licencia. Si se toma solo la **idea** (por ejemplo, "sugerencias en vez de descartar"), no hay obligación.
- El código MIT o Apache sí se puede copiar, pero conservando el aviso de licencia.

---

## 3. Hallazgos: literatura académica 2023–2026 (más tres clásicos)

| Estudio | Método | Resultado (tamaño del efecto) | Estado | Qué implica para LukIA |
|---|---|---|---|---|
| Carlin, Olafsson y Pagel (2023), *Review of Finance* 27(3):977-996, doi 10.1093/rof/rfac040 | Datos de transacciones de la app Meniga (Islandia), diferencias antes y después del lanzamiento | Las comisiones por fondos insuficientes bajaron un **26.8 % a los 18 meses** y un 38.4 % a los 2 años. El interés por sobregiro y la mora de tarjeta subieron un poco: resultados mixtos | Metadatos VERIFICADOS (https://ideas.repec.org/a/oup/revfin/v27y2023i3p977-996..html); cifras NO VERIFICADAS (resumen del buscador) | Mirar la app más seguido se asocia a menos sobregiros: el **pronóstico visible** tiene sustento |
| Kaiser, Lusardi, Menkhoff y Urban (2022), *JFE* 145(2) | Metaanálisis de 76 experimentos aleatorios, n > 160,000 | Conocimiento ≈ **0.19–0.20 DE**; comportamiento ≈ **0.09–0.10 DE** | NO VERIFICADO (resúmenes secundarios; https://www.nber.org/papers/w27057.pdf) | Enseñar cambia poco la conducta; mejor **feedback automático** que lecciones |
| Common Cents Lab × Clarity Money (2019) | Experimento de campo, n = 9,035, 3 grupos, 13 semanas | Los presupuestos subieron el uso de la app (de 1 vez cada 4 semanas a 1 vez cada 3, p < 0.001) pero **no cambiaron el gasto** (US$ 676 / 681 / 673). Los que presupuestaban gastaron 1.3–1.4 veces lo previsto | VERIFICADO (https://finsights.guide/case-studies/GfCI1P8I/clarity-money-budgeting-experiment) | No invertir en presupuestos por categoría antes del 7/12 |
| Hashim, Scopelliti y Steinmetz (2021), informe TFI | Campo, n = 331 (Reino Unido), 4 semanas, versión gamificada contra control | Con gamificación, **~20 % más probabilidad** de cumplir la meta de ahorro; no la encontraron más divertida. Una réplica de 2024 dio apoyo "tentativo" | NO VERIFICADO (https://openaccess.city.ac.uk/id/eprint/26272/) | La gamificación queda para después y con medición |
| Tesis de Mainz (sin fecha confirmada) | Campo, ~30,000 usuarios, 14 semanas | Los retos gamificados aumentan el uso a corto plazo, **sin efecto duradero** en el ahorro | NO VERIFICADO (https://openscience.ub.uni-mainz.de/bitstreams/9dd8e159-0da1-4088-bba8-79fef5640bd7/download) | Igual que la fila anterior |
| Patel et al. (2026), *Scientific Reports* (PMC13811821) | Ensayo aleatorio: sustituir hábitos + fijar metas con un registro web de gastos, 12 semanas | Según el buscador, el grupo con metas gastó ~£1,021 menos; no aísla el efecto del registro | Título, revista y año VERIFICADOS (API de Europe PMC); cifras NO VERIFICADAS (PMC pidió captcha) | Metas + feedback, no solo registro |
| Epstein et al. (2016), CHI, "Beyond Abandonment…" | Encuesta n = 193 + 12 entrevistas | El esfuerzo de anotar a mano es una causa frecuente de abandono, también en finanzas; anotar compras innecesarias genera culpa | NO VERIFICADO (https://pmc.ncbi.nlm.nih.gov/articles/PMC5428074/) | Base académica de "la app lleva la cuenta sola" |
| Aluffi et al. (2025), arXiv:2508.05425 | Clasificación de transacciones de pymes, 11 categorías, modelo afinado + datos sintéticos | **73.5 %** de precisión; **90.4 %** cuando la confianza pasa de 0.8; **GPT-4o sin ejemplos: 60.4 %** | VERIFICADO (https://arxiv.org/abs/2508.05425 y la versión html v1, tabla 6) | No confiar a ciegas en la IA: **pedir confianza** y mandar a "por revisar" lo dudoso |
| "How Small Can You Go?" (2026), arXiv:2606.08051 | LoRA sobre modelos de 270M a 8B para extraer el comercio de una transacción | LLaMA-3.1-8B: 96.95 F1; **Qwen 3.5 0.8B: 94.75 F1** | VERIFICADO (API de arXiv) | A futuro, un modelo pequeño **en el celular** podría categorizar sin gastar tokens (esfuerzo L) |
| AWS Bedrock receipt-item categorisation (2026), arXiv:2604.01615 | Compara 4 LLM, con y sin ejemplos, midiendo el costo | Claude 3.7 Sonnet tuvo el mejor equilibrio entre precisión y costo; los ejemplos cambian el costo | VERIFICADO (resumen) | Medir precisión **y** tokens con un set propio |
| To (2026), arXiv:2601.08640 | Diseño dirigido por metas + gamificación para jóvenes; entrevistas, encuestas y pruebas de usabilidad | Solo cualitativo, sin tamaño de efecto | VERIFICADO (resumen) | Referencia de método para la evaluación |
| Oros Alzamora (2024), *KALLPAY* (U. Andina del Cusco) | Encuesta cuantitativa sobre adopción de Yape en universitarios del Cusco | La facilidad de uso y la interoperabilidad explican la adopción; los de 18–24 años son los que más adoptan | NO VERIFICADO (https://revistas.uandina.edu.pe/index.php/Kallpay/article/download/1013/467) | Contexto peruano para la introducción |

**Brecha de investigación (INFERIDO):** no encontré ningún artículo revisado por pares que mida la **precisión de capturar pagos desde notificaciones** en LatAm. LukIA podría publicar ese dato: es una contribución propia para la presentación.

---

