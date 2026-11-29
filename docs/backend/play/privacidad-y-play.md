# Play · Privacidad y lo que cambia en Google Play con el servidor

> Parte del [diagnóstico del backend](../README.md). Junta lo que piden Google Play y la ley peruana en las investigaciones de [IA](../ia/01-proveedores.md) y de [hosting](../hosting/03-monitoreo-carga-y-play.md). No es asesoría legal.

## Resumen

Hoy `docs/privacidad.html` y la ficha (`docs/ficha-play.md`) dicen: **"todo queda en tu celular, no pedimos correo, no enviamos nada a ningún servidor"**. La v2 deja de ser así: hay login con Google, copia de los datos en el servidor y proveedores de IA. **Antes** de subir la versión con servidor hay que cambiar 4 cosas (sesión 8 del mapa):

1. La política de privacidad.
2. El formulario "Seguridad de los datos".
3. El cuestionario de clasificación de contenido (IARC).
4. La ficha de Play.

Si Play encuentra diferencias entre la app y lo declarado, puede rechazar la versión.

## Qué datos salen del celular en la v2

| Dato | A dónde va | Para qué | Se borra con `DELETE /cuenta` |
|---|---|---|---|
| Correo y `sub` de Google | Servidor y Postgres (EE. UU., Virginia) | Entrar y recuperar los datos en otro celular | Sí (CASCADE) |
| Movimientos: monto, categoría, método, origen, comercio, nota y fecha | Servidor y Postgres | Copia de seguridad, `/sync` y `/resumen` | Sí |
| Saldos capturados (solo el número) | Servidor y Postgres | "¿Me alcanza?" | Sí |
| Frase de efectivo, solo cuando el lector del celular duda | Proveedor de IA | Interpretar el gasto | El proveedor no la guarda (ver abajo) |
| Nombre de comercio | Proveedor de IA y caché compartida **sin vínculo con la cuenta** | Categorizar | No hace falta: no identifica a nadie. Hay que decirlo en la política |
| Captura del saldo | **No sale del celular** si se usa el OCR en el celular ([ia/03](../ia/03-evitar-llamadas.md)). Solo sale con el respaldo `/ia/leer-saldo` encendido | Leer el saldo | — |
| Nombres de personas y texto crudo de las notificaciones | **Nunca salen del celular** (anti-meta del mapa) | — | — |

## Proveedores de IA y dónde procesan

Todos los datos de esta tabla son VERIFICADOS en las fuentes citadas en [ia/01](../ia/01-proveedores.md).

| Proveedor | País donde procesa | ¿Entrena con los datos de la API? |
|---|---|---|
| Z.ai | Singapur ("generally processed in Singapore") | No, salvo permiso explícito. No guarda el contenido, aunque puede quedar en caché un tiempo |
| Cloudflare Workers AI | Red de Cloudflare | No ("does not use Customer Content … to train") |
| DeepSeek (respaldo) | República Popular China | No lo dice claro en los términos de la plataforma |

**Para la política:** hay que nombrar a cada proveedor, el país y que solo recibe el texto del gasto o el nombre del comercio, sin datos de la cuenta.

## Lo que exige Google Play

- **Borrar la cuenta.** Hace falta un camino dentro de la app (Ajustes → Borrar mi cuenta) **y** un enlace web para pedirlo sin la app. Se borran también los datos que tengan los proveedores. Si algo se retiene, hay que decirlo. VERIFICADO: https://support.google.com/googleplay/android-developer/answer/13327111
- **Retención en Neon.** El plan gratis guarda un historial de restauración de 6 horas, así que un dato borrado se puede recuperar durante ese tiempo. Hay que declararlo. VERIFICADO: https://neon.com/docs/introduction/plans
- **Cifrado en tránsito: sí.** Cloud Run y los demás hosting dan HTTPS, y Android bloquea el tráfico sin cifrar por defecto.
- **"Seguridad de los datos".** Cambia de "no recopila" a recopila:
  - correo (información personal);
  - información financiera: compras y transacciones, y otra información financiera;
  - contenido generado por el usuario: las frases.

  En cada uno: obligatorio u opcional, para qué se usa (funcionalidad de la app) y que se comparte con los proveedores de IA para procesarlo. Lo que un proveedor procesa por encargo no cuenta como "compartir" según la definición de Play (NO VERIFICADO: hay que revisarlo en el formulario).
- **Clasificación IARC.** El 26-nov se respondió "No" a contenido generado por IA. Con la IA activa hay que rehacer el cuestionario (dato de `PLAY-CONSOLE.md` del repo anterior).
- **Ficha.** `docs/ficha-play.md` promete "Sin cuentas: todo queda en tu celular". Hay que cambiarla en la misma versión. Tampoco hay que prometer funciones de IA antes de que existan.
- **Acceso a notificaciones.** Es aparte del servidor, pero va en la misma revisión: el aviso destacado de la pantalla 2 del mapa y la declaración del permiso (sesión 6).
- **Edad.** LukIA está declarada para 18 años o más. Es coherente con los términos de Z.ai, cuya política no se dirige a menores. Y descarta el problema de Gemini gratis, que prohíbe apps que probablemente usen menores.

## Ley peruana

- La Ley 29733 de protección de datos personales y su reglamento (D.S. 016-2024-JUS, vigente desde el 30-mar-2025) regulan el **flujo transfronterizo**. Los datos irían a EE. UU., Singapur y posiblemente China.
- Qué hay que informar exactamente o si hay que inscribir el banco de datos ante la ANPD no se investigó a fondo. NO VERIFICADO: https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus
- **Recomendación:** que el equipo consulte con el profesor o con la facultad si para un proyecto académico basta el consentimiento informado de la política.

## Lista para la sesión 8

1. Reescribir `docs/privacidad.html` con las dos tablas de arriba, la retención de 6 horas, el borrado y los proveedores.
2. Publicar la página web de "Borrar mi cuenta" ([texto listo](borrar-cuenta.md)) y enlazarla en Play Console.
3. Actualizar "Seguridad de los datos" y rehacer el IARC.
4. Cambiar `docs/ficha-play.md`.
5. En los logs del servidor, nada de correos, tokens, frases ni comercios ([servidor/08](../servidor/08-observabilidad.md)).
