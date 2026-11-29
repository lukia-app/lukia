# Competencia · 01 · Resumen

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

## Resumen

1. **LukIA ya no es la única app peruana que lee notificaciones de pago.** Kipu (`com.vigo.kipu`, Android, Perú) ya hace casi lo mismo: inicio con Google, funciona sin internet, sincroniza y captura **solo los ingresos** de Yape y de los bancos. Tiene anuncios y unas 10+ descargas (VERIFICADO). conto (Flutter + Kotlin) apunta a lo mismo, pero sigue en fase de diseño (VERIFICADO).
2. **Lo que sí es único (INFERIDO, a partir de 30 fichas revisadas):** juntar en una sola app cinco cosas.
   - Los **gastos** capturados por el aviso del banco.
   - Los **ingresos** capturados por el aviso de Yape.
   - Una frase rápida con IA para el efectivo.
   - Un pronóstico de "¿Me alcanza?" que no pide nada al usuario.
   - Ser gratis sin anuncios, sin que los nombres salgan del celular.

   Ningún competidor revisado reúne las cinco.
3. Los grandes (Monefy, Wallet, Money Lover, Mobills, Registro Contable) tienen entre 5 M+ y 10 M+ descargas y notas de 4.1 a 4.8. Casi todos son de **registro manual** y freemium (VERIFICADO). La queja de fondo es que hay que acordarse de anotar: "tienes que ser constante y acordarte de introducir los gastos" (reseña de Ivy Wallet, VERIFICADO). Eso coincide con la literatura sobre abandono (Epstein et al., 2016).
4. En las reseñas se repiten cuatro quejas: problemas de **sincronización y duplicados**, **lentitud tras un rediseño**, **respaldos que no se pueden restaurar** y una **IA de adorno** que no resuelve nada (Mercado Pago). Las cuatro son evitables y baratas de cuidar.
5. La evidencia académica es modesta.
   - La educación financiera mueve el comportamiento unas **0.10 DE** (Kaiser et al., 2022).
   - Los presupuestos solos **no bajaron el gasto** en un experimento con 9,035 personas (Clarity Money).
   - Una app de seguimiento redujo las comisiones bancarias un **26.8 % en 18 meses** (Carlin et al., 2023).
   - La gamificación aumenta el uso más que el ahorro.

   Conclusión: lo que vale es el **pronóstico y la captura automática**, no los presupuestos ni las medallas.
6. Clasificar con un LLM sin ejemplos es flojo en dominios difíciles: GPT-4o sacó **60.4 %** en transacciones de pymes (VERIFICADO). Las predicciones seguras rinden mucho más: 90 % cuando la confianza pasa de 0.8. Por eso conviene combinar reglas locales, una caché por comercio y la IA solo para lo que quede.
7. Antes de la presentación se proponen **8 cambios pequeños**, casi todos sin gastar tokens. También se propone un **plan de validación** con SUS, el cuestionario del profesor y una comparación dentro de sujetos contra Monefy y Kipu, con la **tasa de captura** como métrica principal.

---

