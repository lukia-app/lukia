# Competencia · 04 · Mercado y análisis de brechas

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

## 4. Hallazgos: contexto de mercado

| Dato | Valor | Estado y fuente |
|---|---|---|
| Usuarios activos al mes de Yape | **17 millones** al cierre del 3T-2026; 71 transacciones por usuario al mes | VERIFICADO: https://gestion.pe/tu-dinero/yape-alcanza-los-17-millones-de-usuarios-activos-en-que-se-enfocara-ahora-noticia/ (16-nov-2026, CFO de Credicorp) |
| Yape al 1T-2026 | 16.4 M de usuarios activos al mes, "aproximadamente 82% de la PEA", 67 transacciones por usuario al mes | VERIFICADO: https://grupocredicorp.com/yape-alcanzo-16-4-millones-de-usuarios-activos-mensuales-consolidando-su-cobertura-a-nivel-nacional/ |
| Plin | No encontré una cifra oficial de 2026; las fuentes se contradicen (3.6 M solo de Plin BBVA, sin año) | NO VERIFICADO |
| Transferencias interoperables | "ya superan los 270 millones de operaciones mensuales"; pagos digitales por persona: más de 600 en 2025 (59 antes de la pandemia) | VERIFICADO: https://elperuano.pe/noticia/294355-los-pagos-digitales-se-expanden (26-abr-2026, gerente general del BCR) |
| Android en Perú | **82.66 %** contra iOS 17.33 % (octubre 2026) | VERIFICADO: https://gs.statcounter.com/os-market-share/mobile/peru |
| Billeteras digitales | 9 de cada 10 usuarios de servicios financieros digitales usan billetera; ~3/4 a diario; 67 % de adultos con cuenta o billetera en 2025 (42 % en 2020) | NO VERIFICADO (resumen del buscador de la nota SBS de marzo 2026; la web de la SBS dio error de redirección) |
| Universitarios de Lima | n = 379 (universidades privadas): 81 % dependen total o parcialmente de sus padres (38 % y 43 %); 79 % tienen cuenta de ahorro | VERIFICADO: https://gestion.pe/tu-dinero/universitarios-en-lima-un-40-de-en-peligro-de-desertar-cuando-hacen-crash-noticia/ (estudio Habla Latam + UTEC) |
| Público al que se puede llegar (cálculo) | ~83 % de los usuarios de Yape tendrían Android | INFERIDO (82.66 % × usuarios; supone la misma proporción en todos los segmentos) |

**Lo que no pude obtener:**
- El reporte del sistema de pagos del BCRP (marzo 2026): el sitio bloquea las descargas automáticas.
- La encuesta de capacidades financieras de la SBS con el desglose de 18 a 25 años.
- Un perfil Ipsos 2025-2026 del universitario.

---

## 5. Análisis de brechas

### 5.1 Matriz de funciones (✔ sí · ✖ no · ◐ parcial · ? no verificado)

Datos de los competidores: VERIFICADOS en sus fichas o webs de las secciones 1 y 2. LukIA: **según el mapa**, no medido (gran parte se construye antes del 6/12).

| Función | **LukIA** | Kipu | Neto | ControlaT | Finti | PennyWise | Monefy | Wallet | Cashew |
|---|---|---|---|---|---|---|---|---|---|
| Captura gastos sola (aviso del banco) | ✔ | ✖ (solo ingresos) | ✖ | ◐ (copiar y pegar) | ◐ (Gmail) | ✔ (SMS, sin Perú) | ✖ | ? (bancos de otros países) | ✖ |
| Captura ingresos de Yape sola | ✔ | ✔ | ✖ | ◐ | ◐ | ✖ en Perú | ✖ | ✖ | ✖ |
| Efectivo con frase en lenguaje natural | ✔ (IA) | ✖ (3 toques) | ✔ (WhatsApp) | ✔ (WhatsApp y voz) | ? | ✔ (en el celular) | ✖ | ✖ | ✖ |
| Varios gastos en una frase | ✖ (el mapa devuelve un solo objeto) | ✖ | ? | ? | ? | ? | ✖ | ✖ | ✖ |
| Lee una captura (saldo o voucher) | ✔ (saldo) | ✖ | ✔ (voucher) | ✖ | ✖ | ✖ | ✖ | ✖ | ✖ |
| Pronóstico "¿me alcanza?" sin configurar nada | ✔ | ✖ | ? | ✖ | ✖ | ✔ (safe-to-spend) | ✖ | ◐ | ◐ (presupuestos) |
| Funciona sin internet | ✔ | ✔ | ✖ | ? | ? | ✔ | ✔ | ? | ✔ |
| Inicio con Google + recuperar en otro celular | ✔ | ✔ | ✔ | ? | ? | ✖ (archivo de respaldo) | ◐ | ✔ | ✔ |
| Gratis y sin anuncios | ✔ | ✖ (anuncios) | ◐ (Pro S/ 10) | ? | ◐ | ✔ (+ Pro opcional) | ◐ | ◐ | ◐ |
| Los nombres no salen del celular | ✔ | ? (guarda el "remitente" y sincroniza) | ✖ (manda las fotos al servidor) | ? | ✖ (Gmail) | ✔ | n/a | n/a | n/a |
| Acceso directo sin abrir la app (mosaico o widget) | ✖ | ✔ | n/a | ✖ | ? | ✔ | ? | ? | ✔ (widgets) |
| Detecta suscripciones o recurrentes | ✖ | ✔ (recurrentes) | ? | ? | ? | ✔ | ✖ | ✔ | ✔ |
| Deudas ("Me debes") | extra | ✖ | ✔ | ✔ (gastos compartidos) | ✖ | ✔ | ✖ | ✔ | ✔ |
| Bloqueo o montos ocultos | ✖ | ? | n/a | ? | ? | ✔ | ✔ | ✔ | ? |

### 5.2 Dónde LukIA ya es única (INFERIDO)
- Es la **única** de las revisadas que captura **gastos** (por el aviso del banco) **e** ingresos (Yape) de forma automática, en el celular y para Perú. Kipu deja fuera los gastos a propósito.
- Reúne captura automática, efectivo por IA y pronóstico, gratis **y sin anuncios**.
- Tiene una regla de privacidad explícita ("los nombres no salen del celular"). Kipu sincroniza el "remitente" y NotiCobro guarda nombre y código.
- Se apoya en un artículo académico y se mide con un instrumento ya publicado. Ningún competidor tiene eso.

### 5.3 Dónde va atrás
- **Pruebas de mercado:** Kipu ya está publicada en producción; LukIA sigue en prueba cerrada.
- **Agregar rápido sin abrir la app:** Kipu y PennyWise ya tienen el mosaico de Ajustes rápidos.
- **Varios gastos en una frase:** Vitmora y finbrain lo hacen.
- **Lo que el lector no entiende:** el mapa lo deja "por revisar" (bien), pero PennyWise lo convierte en una sugerencia de un toque, además del botón "No es gasto".
- **Recurrentes y suscripciones**, y **ocultar montos o bloquear la app**: los tienen casi todos los grandes.
- **iOS y usuarios de Yape solo con DNI:** Finti, Luca y Jackito cubren el caso con correo. LukIA lo descarta (es una no-meta, está bien) y lo cubre con la frase y la captura.

---

