# Play · ¿Puede LukIA mostrar los logos de Yape, Plin y los bancos?

> Parte del [diagnóstico del backend](../README.md). Investigado el 13-dic-2026 para el PR #31. **No es asesoría legal:** si se quiere seguir con los logos oficiales, conviene confirmarlo con un abogado de propiedad intelectual o con INDECOPI.

## Decisión (13-dic-2026)

**Opción A: íconos propios.** La tomó el usuario después de leer esta investigación. El commit que la aplica cambia `app/src/componentes/LogoMedio.tsx` y borra `trazosLogos.ts`; los trazos oficiales ya no están en la app.

**Por qué:**
- LukIA se va a publicar en Google Play, y la política de Play pide permiso escrito para usar logos ajenos aunque la app sea gratis. Sin ese permiso, el riesgo es que se suspenda la app o la cuenta de desarrollador, y eso frenaría toda la publicación por un detalle visual.
- Para decir de dónde vino un pago basta con el color y las letras del medio de pago. Ese es el uso informativo que permite la Decisión 486, sin copiar el dibujo de nadie.
- Volver a los logos oficiales cuesta un solo commit, si algún día llegan los permisos (opción B).
- **Ojo con el historial:** el commit `6594443` con los trazos oficiales sigue en la rama del PR. Si el PR se integra con **"Squash and merge"**, a `dev` solo llega el estado final, sin esos trazos. Al borrar la rama después del merge, dejan de verse en el repo.

## Respuesta corta

**No cobrar ni lucrar no basta para usar los logos.** Ni Google Play ni la norma andina de marcas hacen una excepción para las apps gratuitas. La forma segura de mostrar de dónde vino un pago es:

1. Usar **íconos propios** que evoquen el medio de pago (color y letras, como en el commit `908529f`), sin copiar los trazos del logo.
2. Si se quieren los logos oficiales, pedir **permiso por escrito** a cada dueño y avisar a Google Play **antes** de enviar la app.

## Qué logos usaba la app

Hasta el 13-dic-2026, `app/src/componentes/trazosLogos.ts` (commit `6594443`) guardaba los trazos de 8 marcas: Yape, BCP, BBVA, BanBif, Banco de la Nación, Interbank, Scotiabank y Plin. Según el propio archivo, salen de vectores de Wikimedia Commons o de sus íconos de Play. `LogoMedio.tsx` los dibujaba en la esquina de cada movimiento y en el detalle.

## 1. Google Play

Es el riesgo más concreto, porque LukIA se va a publicar en Play.

- **Política de propiedad intelectual:** pide no usar marcas ajenas, como logos, sin permiso o de forma que confunda. También pide tener documentación escrita o licencia de toda propiedad intelectual de terceros. Se aplica igual al contenido **dentro de la app** y a la ficha de la tienda. **No menciona ninguna excepción para apps gratuitas** ni el uso "referencial".
- **Política de suplantación:** prohíbe los elementos dentro de la app que hagan creer que hay una relación con otra empresa. Uno de sus ejemplos es copiar el logo de un negocio para parecer su app oficial.
- **Si hay permiso:** Google pide escribir al equipo de Play **antes** de enviar la app, con la documentación.
- **Consecuencia:** puede suspender la app y, si se repite, cerrar la cuenta de desarrollador. Eso pondría en riesgo toda la publicación de LukIA, no solo esta pantalla.

**Lectura para LukIA:** el logo pequeño en la esquina de un movimiento informa y no reemplaza al ícono de LukIA, así que el riesgo de confusión es bajo. Pero la política pide permiso de todos modos, y la revisión de Play no se discute caso por caso antes de rechazar.

Fuentes:
- https://support.google.com/googleplay/android-developer/answer/9888072
- https://support.google.com/googleplay/android-developer/answer/9888374

## 2. Ley de marcas en el Perú (Decisión 486 de la Comunidad Andina)

- **Artículo 157:** un tercero puede usar una marca ajena para **informar**, por ejemplo para decir con qué medio se pagó, si cumple **todas** estas condiciones a la vez:
  - lo hace de buena fe;
  - no la usa como si fuera su propia marca;
  - no confunde al público sobre el origen.
- **El Tribunal Andino interpreta estas excepciones de forma restrictiva.** Para decidir, mira toda la conducta del tercero, no solo un uso puntual.
- **El lucro no es una de las condiciones.** Que la app sea gratis ayuda a mostrar buena fe, pero no da permiso por sí solo.
- **Lectura para LukIA:** escribir "Yape" o "Plin" como texto para decir de dónde vino un pago calza bien en el uso informativo. Copiar el **dibujo exacto** del logo es más difícil de defender: no hace falta para informar.

Fuentes (doctrina; falta leer el texto oficial de la Decisión 486 en https://www.comunidadandina.org):
- https://ius360.com/mas-alla-del-agotamiento-el-uso-informativo-de-la-marca-y-sus-limites/
- https://www.asuntoslegales.com.co/analisis/sara-merizalde-533166/usos-permitidos-de-una-marca-ajena-2429511

## 3. Derechos de autor y términos de los dueños

- **Un logo también es una obra gráfica.** Copiar sus trazos es reproducirlo, aparte del tema de la marca. Que el vector esté en Wikimedia Commons **no** lo libera: Commons suele marcar estos logos como marcas registradas y deja el permiso de uso a cargo de quien lo usa.
- **Yape (BCP):** sus términos dicen que la marca, el logo y los diseños pertenecen al BCP. También prohíben reproducirlos o usarlos sin su autorización. BCP defiende la marca de forma activa: se opuso al registro de "YAPA" por parecido gráfico y fonético.
- **Plin:** no se encontró un manual de marca público ni reglas para terceros.
- **Bancos:** no se buscaron uno por uno. Se espera la misma postura que la de BCP.

Fuentes:
- https://www.yape.com.pe/terminos-y-condiciones/yape-persona
- https://www.yape.com.pe/terminos-y-condiciones/yape-empresa
- https://mundoemprende.pe/emprendedor-peruano-enfrenta-yape-disputa-marcas/

## Opciones

| Opción | Riesgo en Play | Riesgo legal | Trabajo |
|---|---|---|---|
| **A. Íconos propios** (color y letras, sin copiar trazos), como en `908529f` | Bajo | Bajo: uso informativo | Cambiar `LogoMedio.tsx` y borrar `trazosLogos.ts` |
| **B. Logos oficiales con permiso escrito** de cada dueño, avisando a Play antes | Bajo | Bajo | Pedir 8 permisos y esperar respuestas |
| **C. Logos oficiales sin permiso** (lo que hay hoy en `6594443`) | Medio o alto: suspensión de la app o de la cuenta | Medio: BCP defiende su marca | Ninguno |

**Recomendación:** A para la versión de Play y para la beta pública, mientras no haya permisos. Se puede pedir B en paralelo, empezando por Yape y Plin, que son la mayoría de los pagos. Si llegan los permisos, se vuelve a los logos oficiales con un solo commit.

## Pendiente

- ~~Decisión del usuario entre A, B y C.~~ Se eligió A el 13-dic-2026.
- Leer el texto oficial de los artículos 155 a 158 de la Decisión 486.
- Si se elige B: escribir a BCP (Yape), a Plin y a cada banco, y guardar las respuestas fuera del repo público.
