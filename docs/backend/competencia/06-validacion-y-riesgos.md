# Competencia · 06 · Plan de validación, riesgos y preguntas

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

### 6.3 Plan de validación que el equipo puede correr solo

**Aviso:** en esta investigación no se instaló ni probó ninguna app. Esta comparación práctica es trabajo del equipo.

**Diseño.** Estudio **dentro de sujetos** (cada persona usa las 3 apps), con el orden contrabalanceado por cuadrado latino (3 órdenes), de 12 a 20 participantes. Pueden ser los testers de la prueba cerrada.
- **LukIA** (con datos sintéticos o propios).
- **Monefy**: el estándar del registro manual rápido, 10 M+ descargas, 4.7.
- **Kipu**: el competidor peruano más cercano. Si alguien no puede instalarla, Wallet como alternativa.

**Tareas** (las mismas en las 3 apps; un guion leído igual para todos):
1. T1: "Pagaste un menú de S/ 8 en efectivo. Anótalo."
2. T2: "Te yapearon S/ 20". Lo envía un compañero de verdad. En LukIA y Kipu se mide si aparece solo; en Monefy se anota a mano.
3. T3: "Pagaste S/ 12.50 con tarjeta de débito." En LukIA debería entrar por el aviso del banco.
4. T4: "¿Cuánto gastaste en comida este mes?"
5. T5: "¿Te alcanza la plata hasta fin de mes?" La respuesta debe ser sí o no, con una cifra.
6. T6: "Corrige la categoría del gasto T3."

**Qué medir.**
- Tiempo por tarea con cronómetro o grabación de pantalla, **tapando los nombres**.
- Tarea completada (sí/no) y número de errores: toques equivocados, categoría o monto incorrecto.
- Número de toques.
- Facilidad de cada tarea con la SEQ (una pregunta de 1 a 7).
- **SUS** de cada app al final. El promedio de referencia es **68**; más de 80.3 equivale a "A" (VERIFICADO: https://measuringu.com/sus/). Reportar la media con su intervalo de confianza del 95 %.
- El **cuestionario del profesor**, incluido el ítem de diseño (línea base ~33 % de aprobación según el mapa), para comparar directo con su artículo.

**Diario de 7 días (solo LukIA).** Al final de cada día, el tester compara LukIA con su historial de Yape y del banco y cuenta:
- La **tasa de captura**: capturados ÷ reales.
- Los **falsos positivos**: anotados que no eran movimientos.
- Los **duplicados**.
- Los "**por revisar**".

Es el dato más fuerte para la presentación.

**Análisis.**
- Wilcoxon de rangos con signo por pares (LukIA contra cada app) para el tiempo y el SUS, con la mediana, el rango intercuartílico (RIC) y el tamaño de efecto r = Z/√N.
- Con n = 12 solo se detectan diferencias grandes (INFERIDO). Por eso hay que reportarlo como piloto, no como prueba definitiva.

**Ética y privacidad.**
- Consentimiento escrito.
- Montos sintéticos en T1, T3 y T6.
- No guardar capturas con nombres.
- En el diario, el tester cuenta él mismo; el equipo no ve su historial.

---

## Riesgos

1. **Decir "somos los únicos que leen Yape" en la presentación sería falso** (Kipu, yaPagué y NotiCobro ya existen; VERIFICADO). Hay que decir "la única que captura gastos **e** ingresos, con efectivo por IA, gratis y sin anuncios" (sección 5.2).
2. Si Yape o los bancos cambian el texto de sus avisos, los lectores se rompen. Yape Monitor lo advierte (NO VERIFICADO: resumen del buscador; el repo ya no existe). Mitigación: pruebas con textos reales anonimizados + el lector genérico del mapa + la alerta "No leo avisos desde hace 2 días".
3. Política de Play sobre el acceso a notificaciones: ya está en el mapa (interruptor y versión directa). Kipu está publicada con ese permiso. Eso sugiere que el camino es viable, pero **no prueba** que Google vaya a aprobar a LukIA (INFERIDO).
4. **Gmail (D11):** según la documentación conocida, `gmail.readonly` es un permiso restringido y exige una evaluación de seguridad externa con costo. No se volvió a verificar: NO VERIFICADO. Por eso queda como L y probablemente fuera del presupuesto.
5. Las reseñas leídas son pocas (~55) y solo las "más relevantes": los patrones pueden estar sesgados.
6. Copiar código GPL o AGPL (PennyWise, Cashew, Ivy) obligaría a cambiar la licencia de LukIA. Hay que tomar solo ideas.
7. Las métricas del estudio con n = 12–20 son de piloto: no hay que presentarlas como efecto general.

## Preguntas abiertas

1. ¿Ya existe caché de categoría por comercio en `/ia/categorizar`? (A3)
2. ¿El cuestionario del profesor incluye el SUS o se agrega aparte? ¿Se puede añadir la tasa de captura como pregunta?
3. ¿El equipo puede conseguir 12+ personas para la comparación dentro de sujetos entre el 1 y el 13 de diciembre, además de los testers?
4. ¿Las transferencias entre cuentas propias (por ejemplo, BCP → Yape) generan avisos en las dos apps? Si es así, contarían como gasto + ingreso falsos. Hay que probarlo con un celular real.
5. ¿LukIA será de código abierto? Eso cambia qué licencias se pueden aprovechar.

## Necesita login

- Precios exactos de premium de Monefy, Wallet, Spendee, Cashew, etc.: se ven dentro de la app o del flujo de compra de Play.
- Todas las reseñas de cada app (filtradas por país, versión o nota): la ficha pública solo muestra 3. Con Play Console solo se ven las de la propia app: https://play.google.com/console
- Datos de LukIA en la prueba cerrada (Android vitals, informes previos al lanzamiento, retención): https://play.google.com/console
- Texto completo de Patel et al. (2026) en PMC (pidió captcha): https://pmc.ncbi.nlm.nih.gov/articles/PMC13811821
- Reporte del Sistema de Pagos del BCRP, marzo 2026 (bloquea descargas automáticas): https://www.bcrp.gob.pe/docs/Publicaciones/reporte-del-sistema-nacional-de-pagos/2026/marzo/rspf-marzo-2026.pdf
