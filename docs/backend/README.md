# Diagnóstico del backend de LukIA

> Investigación del 29-nov-2026 para las **sesiones 3 a 8 del mapa** (servidor Rust, IA y publicación). Se basa en el [mapa aprobado](../superpowers/specs/2026-11-28-lukia-mapa-design.md) y solo reabre dos decisiones: el **proveedor de IA** y el **hosting**. Todo lo que cambia el mapa es una **propuesta** que espera el visto bueno del equipo.

## Respuesta corta

1. **¿Pide pagar al inicio?** Casi nada. Hay que registrar una **tarjeta** en Google Cloud para usar Cloud Run, aunque el cobro esperado es 0 USD con una alerta de presupuesto de 1 USD. DeepSeek, que queda de respaldo, pide una recarga de **2 a 5 USD**. Z.ai y Cloudflare son gratis y no piden tarjeta.
2. **¿Alcanza para la app publicada en Play?**

| Escenario | Usuarios activos al día | IA | Servidor | Base de datos | Total al mes |
|---|---|---|---|---|---|
| Prueba cerrada | 20 | 0 USD | 0 USD | Neon Free: 0 USD | **0 USD** |
| Lanzamiento | 200 | 0 USD | 0 USD | Neon Free **no alcanza**: hay que cambiar de base | **0 a 15 USD** |
| Éxito | 2000 | 0 a 3 USD | 0 a 1 USD (con [ADR 0006](adr/0006-ia-solo-cuando-las-reglas-dudan.md); sin él, unos 6.5 USD) | Hay que pagar la base después de unos 3 meses | **1 a 25 USD** |

3. **Lo que más importa:**
   - El plan gratis de Neon se acaba cerca de los **60 usuarios activos al día**. Cuando se acaba, **la app se cae hasta el mes siguiente**. Hay que decidir la base del lanzamiento antes de abrir la app a todos ([ADR 0007](adr/0007-base-de-datos-intercambiable.md)).
   - Con el lector en el celular y la caché, se calcula entre un **81 % y un 95 % menos de tokens** que mandar todo a la IA. Es un cálculo (INFERIDO): se confirma con el set de oro ([ia/06](ia/06-ahorro-estimado-y-riesgos.md)).

Todas las cifras salen de [`hosting/calc/capacidad.py`](hosting/calc/capacidad.py) y de las páginas oficiales citadas en cada documento.

## Cómo leer esto

Cada afirmación lleva una etiqueta:

- **VERIFICADO:** fuente oficial leída el 29-nov-2026.
- **NO VERIFICADO:** blog, foro o terceros.
- **INFERIDO:** cálculo o criterio propio.

Empieza por la [conciliación](conciliacion.md) y la [revisión del constructor](revision-del-constructor.md): dicen dónde chocaban los documentos y qué valor manda.

## Índice

| Carpeta | Qué contiene |
|---|---|
| [`ia/`](ia/) | [01 Proveedores](ia/01-proveedores.md) · [01b Otros y español](ia/01b-otros-proveedores-y-espanol.md) · [02 Carga y cadena](ia/02-carga-y-cadena.md) · [03 Evitar llamadas](ia/03-evitar-llamadas.md) · [03b Orden y OCR](ia/03b-orden-de-consulta-y-ocr.md) · [04 Prompts y esquemas](ia/04-prompts-y-esquemas.md) · [05 Medición y set de oro](ia/05-medicion-y-set-de-oro.md) · [05b Cómo correrlo](ia/05b-como-correr-y-metas.md) · [06 Ahorro y riesgos](ia/06-ahorro-estimado-y-riesgos.md) · [07 Capa intermedia](ia/07-capa-intermedia.md) |
| [`servidor/`](servidor/) | [00 Versiones](servidor/00-versiones-y-fuentes.md) · [01 Estructura](servidor/01-estructura.md) · [02 Estado y errores](servidor/02-estado-y-errores.md) · [03 Config y auth](servidor/03-config-y-auth.md) · [04 Sync](servidor/04-sync.md) · [05 Cuota y respaldo](servidor/05-ia-cuota-y-respaldo.md) · [06 SQLx y Neon](servidor/06-sqlx-y-neon.md) · [07 Pruebas](servidor/07-pruebas.md) · [08 Observabilidad](servidor/08-observabilidad.md) · [09 Despliegue](servidor/09-despliegue.md) · [10 Metodología](servidor/10-metodologia.md) · [11 Riesgos](servidor/11-riesgos-y-preguntas.md) |
| [`hosting/`](hosting/) | [01 Capacidad](hosting/01-capacidad.md) · [02 Opciones](hosting/02-opciones.md) · [03 Monitoreo y carga](hosting/03-monitoreo-carga-y-play.md) · [04 Recomendación](hosting/04-recomendacion-y-riesgos.md) · [calc/](hosting/calc/capacidad.py) |
| [`competencia/`](competencia/) | [01 Resumen](competencia/01-resumen.md) · [02 Apps en Play](competencia/02-apps-en-play.md) · [03 Código y papers](competencia/03-codigo-y-papers.md) · [04 Mercado y brechas](competencia/04-mercado-y-brechas.md) · [05 Recomendaciones](competencia/05-recomendaciones.md) · [06 Validación](competencia/06-validacion-y-riesgos.md) |
| [`play/`](play/) | [Privacidad y Google Play](play/privacidad-y-play.md) · [Página "Borrar mi cuenta"](play/borrar-cuenta.md) |
| [`seguridad/`](seguridad/README.md) | [Amenazas](seguridad/README.md) · [01 Abuso de IA](seguridad/01-abuso-de-ia.md) · [02 Datos de usuarios](seguridad/02-datos-de-usuarios.md) · [03 Secretos y equipo](seguridad/03-secretos-y-equipo.md) · [04 Lista por sesión](seguridad/04-lista-por-sesion.md) |
| [`adr/`](adr/README.md) | Doce decisiones, una por archivo |
| [`conciliacion.md`](conciliacion.md) | Choques entre documentos y su resolución (C1–C12) |
| [`revision-del-constructor.md`](revision-del-constructor.md) | Correcciones de la revisión (C13–C19): **mandan sobre el resto** |

## Decisiones que le tocan al equipo

Ordenadas de mayor a menor impacto:

1. **La base de datos.** Se recomienda **Supabase Free desde la prueba cerrada**, con el pooler en modo sesión y una copia diaria propia ([ADR 0012](adr/0012-supabase-free-para-el-lanzamiento.md)). Las alternativas son Neon Launch (unos 15 USD al mes) u Oracle Always Free.
2. **El proveedor de IA:** pasar del DeepSeek del mapa a la cadena Z.ai → Cloudflare → DeepSeek ([ADR 0005](adr/0005-cadena-de-proveedores-ia.md)).
3. **Llamar a la IA solo cuando el lector del celular duda, y leer el saldo con OCR en el celular.** Cambia las sesiones 5 y 7 ([ADR 0006](adr/0006-ia-solo-cuando-las-reglas-dudan.md)).
4. **Quién pone la tarjeta** de Google Cloud y la recarga de DeepSeek.
5. **Si la app sincroniza en segundo plano.** La propuesta es que no, mientras se use Neon ([ADR 0008](adr/0008-sin-tareas-de-fondo.md)).
6. **Cuánto dura una sesión.** Se proponen 90 días renovables con el uso, más `POST /auth/salir` ([seguridad/02](seguridad/02-datos-de-usuarios.md)).
7. **Si se permite un celular o varios por usuario.** Con un celular, la regla "gana el cambio más reciente" basta ([ADR 0003](adr/0003-sync-cursor-por-version.md)).
8. **Los límites diarios de IA por usuario.** La propuesta es 20 frases, 10 lotes de comercios y 5 saldos ([ADR 0004](adr/0004-cuota-ia-en-postgres.md)).
9. **Las dudas de categoría.** ¿Tambo y Plaza Vea son "comida" o "compras"? ¿Qué jerga entra en el set de oro, por ejemplo "china" o "mango"?
10. **Si las migraciones corren al arrancar el servidor** o en un paso aparte del despliegue.

## Necesita login

Estos datos no se pudieron confirmar sin una cuenta. Ninguno bloquea la sesión 2.

| Plataforma | Qué confirmar |
|---|---|
| ~~Z.ai: límites~~ | **Verificado el 29-nov-2026:** 1 petición a la vez en `glm-4.7-flash` y `glm-4.6v-flash`, sin tope diario. Falta: si `json_object` funciona en el Flash, con la primera llamada real |
| ~~Cloudflare: neuronas~~ | **Verificado el 29-nov-2026:** `@cf/zai-org/glm-4.7-flash` gasta 5500 neuronas por millón de tokens de entrada y 36 400 por millón de salida. Una frase con ~200 de entrada y ~30 de salida gasta unas 2,2 neuronas, así que el cupo gratis da unas 4500 llamadas al día (INFERIDO). Al pasarse, falla y no cobra |
| ~~DeepSeek: saldo~~ | **Verificado el 29-nov-2026 en el panel del equipo:** 0 USD de saldo, sin saldo de regalo y sin consumo. La recarga mínima es de 2 USD más 6 % de IVA (2,12 USD), con tarjeta o PayPal, y es un pago único: la página no ofrece recarga automática. La alerta de saldo está apagada; conviene encenderla. La cuenta está a nombre de un correo personal: conviene usar el correo del proyecto ([seguridad/03](seguridad/03-secretos-y-equipo.md)). **Actualizado el 13-dic-2026:** se recargaron 2 USD por PayPal. Hay una clave por desarrollador, y la llamada gratuita `GET /user/balance` confirmó la cuenta disponible con 2.00 USD |
| Neon: consola | Las CU-horas gastadas cada semana de la prueba cerrada |
| Google Cloud: facturación | La tarjeta, el presupuesto de 1 USD y el ID de cliente OAuth de tipo Web |
| Supabase: panel | El tamaño del pool del modo sesión y la región `us-east-1` al crear el proyecto |

## Lo que no cubre

- La app (Expo): solo se toca lo que el servidor necesita de ella.
- La ley peruana de datos personales, más allá de una primera lectura ([play/](play/privacidad-y-play.md)).
- Pruebas con claves reales: ninguna llamada se hizo a un proveedor de pago.
