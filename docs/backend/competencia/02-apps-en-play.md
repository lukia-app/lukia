# Competencia · 02 · Apps en Google Play

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026 (fichas públicas de Play, arXiv, reseñas visibles). Ninguna app se instaló ni se probó. Etiquetas: **VERIFICADO**, **NO VERIFICADO**, **INFERIDO**.

## 1. Hallazgos: competidores en Google Play (Perú y LatAm)

Datos de cada ficha de Play, consultada hoy con `hl=es_419&gl=PE`. Todo lo de la tabla está **VERIFICADO** con la URL `https://play.google.com/store/apps/details?id=<paquete>`. Los precios exactos de premium no aparecen en la ficha pública. "Freemium" quiere decir que la ficha muestra "Compras directas desde la app".

### 1.1 Apps peruanas o que leen pagos de Yape, Plin o bancos peruanos

| App (paquete) | Nota · opiniones · descargas | Precio | Qué hace (según su ficha o web) | Permiso y privacidad |
|---|---|---|---|---|
| **Kipu** (`com.vigo.kipu`) | sin nota · 10+ | Gratis **con anuncios** ("un banner discreto y algún anuncio ocasional") | Gasto en 3 toques desde el **mosaico de Ajustes rápidos** (Quick Settings), sin abrir la app. "Ingresos automáticos (opcional)": "Solo registra pagos recibidos: ignora publicidad, saldos y gastos". Funciona en Perú, Argentina, Chile y Bolivia. Inicio con Google, funciona sin internet y sincroniza | "Viene apagada… concedes el permiso de acceso a notificaciones". "No guarda el texto de la notificación: solo monto, moneda, fecha y **remitente**". SQLCipher + Keystore. Web: https://kipu.danielvigo.com/ |
| **ControlaT** (`lat.contro.app`) | sin nota · 50+ | no aparece | Asistente por **WhatsApp** ("Almuerzo 25"). "Autocopiado de Pagos (Yape, Plin y bancos): copia el mensaje de confirmación… y la app detectará automáticamente el monto". Registro por voz | No lee notificaciones según su ficha; trabaja con el texto que copias |
| **Quipuk** (`com.quipuk.app`) | 4.5 · 6 · 500+ | Freemium, en BETA | Registro "escribiendo, tomando una foto o por voz". Pagos programados | no aparece |
| **NotiCobro** (`com.noticobro`) | sin nota · 50+ | no aparece | Para **negocios**: lee notificaciones de Yape, Interbank, BBVA y Scotiabank y extrae "monto, nombre del cliente y código de seguridad"; lo anuncia en voz alta | Guarda nombre y código: lo contrario de la anti-meta de LukIA |
| **yaPagué** (`com.yapealert`) | 4.3 · 21 | no aparece | "Caja registradora" por voz para cobros de Yape y Plin (negocios) | Lee notificaciones |
| **Neto** (web + WhatsApp, sin app nativa) | — | **S/ 0 para anotar; Pro S/ 10 al mes o S/ 99 al año** | Lenguaje natural ("gasté 45 en almuerzo") y **fotos de vouchers de Yape o Plin**. La IA categoriza y arma un resumen mensual. La lectura de correos del banco es una función beta de Pro | "Nunca pedimos tu clave del banco" (NO VERIFICADO, dicho por el vendedor). https://neto.pe/ |
| **Jackito** (agente por WhatsApp, Telegram y web) | — | Gratis; Lite US$ 4.99; Pro US$ 12.99 al mes | Chat. Con Gmail u Outlook (Pro) importa los correos de consumo del banco | Su blog dice "Ninguna app captura Yape automáticamente: eso no existe todavía" (27-nov-2026). Es **falso** frente a Kipu y yaPagué. https://jackito.app/blog/mejores-apps-gastos-peru (VERIFICADO que lo dice) |
| **Finti** (web) | No la encontré en la búsqueda de Play Perú | "100% gratis para empezar"; fondos desde S/ 50 | Gmail importa gastos de BCP y Yape. Chat asesor con IA. Dice leer notificaciones de BCP y Yape, sin explicar cómo | "Acceso de solo lectura a Gmail" (NO VERIFICADO). https://www.usefinti.app/ |
| **Luca** (web + Google Sheets) | — | Gratis, sin anuncios | Apps Script en tu Drive que lee cada 15 min los correos de BCP y Yape y los pasa a tu hoja. Categoriza con Gemini (opcional) | "Luca no tiene base de datos". https://lucaa.lat/ (VERIFICADO que lo dice) |
| **conto** (GitHub) | no publicada | — | Flutter + Kotlin `NotificationListenerService` para Yape, Plin, BCP, Interbank y BBVA. SQLite local + Firebase. Categoriza con reglas | "en fase de diseño de arquitectura". https://github.com/cxrlosfer3/conto |

### 1.2 Apps con IA o lenguaje natural (LatAm y otras)

| App (paquete) | Nota · descargas | Precio | Función clave (cita de la ficha) |
|---|---|---|---|
| **Vitmora** (`com.vitmora.app`) | 50+ | no aparece | "Escribe o dicta… 'Gasté 85 en la compra y 30 en la cena'" (**varios gastos en una frase**). "Sin vinculación bancaria. Sin acceso a SMS" |
| **finbrain** (`com.finbrain.app`) | 100+ | no aparece | "Pegar SMS o texto de recibo"; "registrar varios gastos en un solo mensaje" |
| **Finvot** (`com.finvot.finvotapp`) | 1 K+ | Freemium | "Lee tus gastos automáticamente desde… correo, SMS, WhatsApp y Apple Pay", con IA. Dice: "La mayoría de apps… te hacen registrar cada gasto a mano. Por eso terminas abandonándolas" |
| **Abacus** (`com.voiceexpenses.mobile`) | 10+ | no aparece | Voz: "Gasté 150 pesos en taxi y almuerzo" |
| **AI Money** (`com.cuentate.aimoney`) | 10 k+ | Anuncios + freemium | Asistente "Denis" con IA |
| **Expense AI** (`ai.myexpense.app`) | 5 K+ | Freemium | Escaneo de recibos y chat sobre tus gastos |
| **Mercado Pago** (`com.mercadopago.wallet`) | 4.7 · 15.4 M · 100 M+ | Anuncios | "Asistente IA". Las 3 reseñas visibles lo critican: "la IA solo tiene el nombre… es totalmente inútil" |

### 1.3 Gestores populares de registro manual

| App (paquete) | Nota · opiniones · descargas | Modelo | Automatización | Lo que piden o critican las reseñas visibles |
|---|---|---|---|---|
| **Monefy** (`com.monefy.app.lite`) | 4.7 · 195 k · 10 M+ | Freemium | Ninguna; "un solo clic… no necesitas rellenar nada excepto la cantidad" | Piden "copias de seguridad automáticas y programadas en la nube" y separador de miles |
| **Wallet / BudgetBakers** (`com.droid4you.application.wallet`) | 4.8 · 390 k · 10 M+ | Freemium | Sincroniza con bancos (en Perú no lo verifiqué) | Los pagos programados no se descuentan solos |
| **Registro Contable / Money Manager** (`com.realbyteapps.moneymanagerfree`) | 4.8 · 470 k · 10 M+ | Anuncios + freemium | Manual, doble entrada | Elogian 10 años de historial; problemas con la cuenta de compra |
| **Money Lover** (`com.bookmark.money`) | 4.4 · 208 k · 5 M+ | Anuncios + freemium | Dice que "predice tus gastos futuros basándose en tu historial" | "se cuelga… querer sincronizar cada transacción, a veces **duplica**… o no la registra" |
| **Mobills** (`br.com.gerenciadorfinanceiro.controller`) | 4.1 · 294 k · 10 M+ | Anuncios + freemium | Manual | "problemas de sincronización al guardar"; anuncios aunque pagues premium |
| **1Money** (`org.pixelrush.moneyiq`) | 4.4 · 128 k · 5 M+ | Anuncios + freemium | Manual de un toque | Piden una guía de cada ícono |
| **Spendee** (`com.cleevio.spendee`) | 4.5 · 64.6 k · 1 M+ | Freemium | "pagos con Google Wallet se registran solos"; recibos con IA; "mira desde hoy cómo acabarás el mes" | "Desde que cambiaron la interfaz funciona mucho peor. Va lento"; "NO sincroniza" |
| **Organizze** (`com.organizze.android`) | 4.3 · 57.2 k · 1 M+ | Freemium | "Funciona incluso sin conexión" | Piden varias monedas |
| **Bluecoins** (`com.rammigsoftware.bluecoins`) | 4.7 · 41 k · 1 M+ | Anuncios + freemium | "registra transacciones… mediante notificaciones bancarias o SMS" | "me fue **imposible restaurar** mis registros"; "nueva interfaz… sobrecargada" |
| **Cashew** (`com.budget.tracker_app`) | **4.9** · 28.7 k · 500 k+ | Freemium; premium "de manera gratuita" según una reseña | Manual; inicio con Google y respaldo en Drive | Data safety: "**No se recopilan datos**". Piden "tomar información mediante imagen" |
| **Ivy Wallet** (`com.ivy.wallet`) | 4.8 · 13.8 k · 100 k+ | Gratis | Manual. **"A partir del 5 de noviembre de 2024, Ivy Wallet ya no se mantiene"** | "tienes que ser constante y acordarte de introducir los gastos… soy muy olvidadizo" |
| **Mis Gastos / MyExpenses** (`org.totschnig.myexpenses`) | 4.7 · 15.5 k · 1 M+ | Anuncios + freemium; código abierto | Manual | — |
| **axio, antes Walnut** (`com.daamitt.walnut.app`) | sin nota en PE · 10 M+ | — | "aplicación de administración de dinero **basada en SMS**" (India) | Lee SMS: un camino que Play no le permite a LukIA (ver el mapa) |
| **Fintonic** (`com.fintonic`) | sin nota en PE · 1 M+ | — | Hoy es sobre todo de préstamos y FinScore (España) | — |
| MoneyWiz | no verificado | — | — | — |

### 1.4 Apps de bancos y billeteras peruanas

| App | Nota · opiniones · descargas | Funciones de gasto | Reseñas visibles |
|---|---|---|---|
| **Yape** (`com.bcp.innovacxion.yapeapp`) | 4.3 · 786 k · 50 M+ | Historial propio | Un usuario pide **"Modo Oscuro"**; cierres inesperados (VERIFICADO) |
| **Banca Móvil BCP** (`com.bcp.bank.bcp`) | 4.7 · 784 k · 10 M+ | No encontré un control de gastos en la app; BCP lo tenía en otra app, "Organízate" (NO VERIFICADO, https://www.viabcp.com/blog-bcp/mejores-apps-gestion-finanzas-personales) | "ya no funciona la app sin datos como antes" |
| **BBVA Perú** (`com.bbva.nxt_peru`) | 4.4 · 572 k · 10 M+ | "Mi Día a Día" agrupa gastos por categoría y "Mis presupuestos" (NO VERIFICADO: la web devolvió 403. https://www.bbva.pe/personas/productos/cuentas/servicios/dia-a-dia.html) | "La nueva versión es más complicada"; "Demora muchos minutos para ingresar" |
| **Interbank** (`pe.com.interbank.mobilebanking`) | 4.4 · 276 k · 10 M+ | "Activar las alertas de consumo y notificaciones" | "se cuelga a cada rato… cada actualización es peor" |
| **Nequi** (CO, `com.nequi.MobileApp`) | 4.8 · 4.19 M · 50 M+ | — | Lentitud al cargar |

**Lo que dejan ver los bancos (INFERIDO):** cada banco solo ve sus propias cuentas. El BBVA categoriza lo del BBVA, pero no ve Yape (BCP), ni otros bancos, ni el efectivo. Ese hueco entre bancos es justo el espacio de LukIA.

### 1.5 Patrones en las reseñas

**Cómo se obtuvieron.** La ficha pública de Play solo muestra unas 3 reseñas "más relevantes" por app. Leí unas 55 reseñas de 19 apps (VERIFICADO que existen). La muestra es **pequeña y no representativa**: los patrones son INFERIDOS.

| Patrón | Apps donde aparece | Qué significa para LukIA |
|---|---|---|
| Sincronización que duplica o pierde movimientos | Money Lover, Mobills, Spendee | El LWW + uuid del mapa ayuda; hay que **probar el envío repetido de `/sync`** (idempotencia: mandar dos veces lo mismo no debe crear dos movimientos) |
| Lentitud tras un rediseño | Spendee, Bluecoins, BBVA, Interbank, BCP | Medir el arranque en frío y no bloquear la pantalla mientras sincroniza |
| Respaldo que no se restaura | Bluecoins; Monefy pide respaldo automático | El inicio con Google + `/sync` es una ventaja: **mostrarlo en la demo** (borrar la app, reinstalar y recuperar todo) |
| Olvidarse de anotar | Ivy Wallet; Finvot lo usa de argumento | Confirma la idea central de LukIA |
| IA de adorno | Mercado Pago | La IA tiene que hacer algo medible (ordenar la frase de efectivo), no ser un chat genérico |
| Anuncios aunque pagues | Mobills | "Gratis sin anuncios" es un argumento real para LukIA |
| Modo oscuro | Yape | LukIA ya lo tiene |

---

