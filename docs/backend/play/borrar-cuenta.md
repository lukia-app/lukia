# Play · Página web "Borrar mi cuenta"

> Parte del [diagnóstico del backend](../README.md). Decisión del usuario (29-nov-2026): una página estática, publicada en GitHub Pages o Vercel, que pide el borrado por el correo propio del proyecto. En el servidor no hay código nuevo. Se publica en la sesión 8, junto con la política nueva.

## Qué exige Google Play

Fuente VERIFICADA: https://support.google.com/googleplay/android-developer/answer/13327111

1. **La página nombra la app y al desarrollador** tal como aparecen en la ficha de Play.
2. **Explica los pasos para pedir el borrado**, sin obligar a instalar la app.
3. **Dice qué datos se borran y cuáles se guardan**, por cuánto tiempo y por qué.
4. **El enlace va en Play Console**: Política de la app → Seguridad de los datos → Eliminación de datos.

Además, la app tiene su propio botón: Ajustes → Borrar mi cuenta, que llama a `DELETE /cuenta`. La página web no lo reemplaza: Play pide los dos caminos.

## Cómo se atiende un pedido (proceso interno, no va en la página)

1. **El pedido llega** a `lukia0088@gmail.com`.
2. **Se verifica la identidad.** Solo se borra si el correo llega **desde la misma cuenta de Google** con la que se entra a LukIA. Si llega desde otra, se responde pidiendo que escriba desde esa cuenta. Nunca se piden contraseñas ni códigos.
3. **Una persona con acceso a producción** borra con `DELETE FROM usuarios WHERE correo = $1`. El CASCADE borra movimientos, saldos, sesiones y uso de IA. Lo anota en un registro interno con la fecha y sin el correo, y responde confirmando.
4. **El plazo es de 7 días** desde que se verifica el pedido.

## Texto propuesto para la página

```markdown
# Borrar tu cuenta de LukIA

LukIA es una app de Android para anotar gastos, hecha por estudiantes universitarios en Perú
(desarrollador en Google Play: <NOMBRE DEL DESARROLLADOR TAL CUAL EN PLAY>).

## Desde la app (lo más rápido)

1. Abre LukIA.
2. Ve a **Ajustes → Borrar mi cuenta** y confirma.
3. Tu cuenta y tus datos se borran del servidor en ese momento.

## Sin la app

1. Escribe a **lukia0088@gmail.com** desde el **mismo correo de Google** con el que entras a LukIA.
2. Pon en el asunto: **Borrar mi cuenta**.
3. Te responderemos cuando esté hecho, en un plazo máximo de **7 días**.

Para proteger tu cuenta, solo borramos si el pedido llega desde ese correo.
Nunca te pediremos contraseñas ni códigos.

## Qué se borra

- Tu cuenta: el correo y el identificador de Google.
- Todos tus movimientos (gastos e ingresos), saldos y notas guardados en el servidor.
- Tus sesiones abiertas y tu historial de uso de la IA.

## Qué se guarda y por cuánto tiempo

- **Copias de seguridad de la base de datos:** hasta **6 horas** después del borrado.
  Luego desaparecen solas.
- **Nombres de comercios** (por ejemplo, "Tambo") en una lista compartida de categorías.
  No están unidos a tu cuenta ni dicen quién compró. Por eso no se borran.
- **Los servicios de IA** que leen tu frase o el nombre del comercio no guardan ese texto
  para entrenar. Puede quedar en su caché unos minutos.
- **En tu celular:** los datos siguen ahí hasta que desinstales LukIA o borres sus datos
  desde los ajustes de Android.

Más detalles en la [política de privacidad](privacidad.html).
```

## Antes de publicarla

- **Cambiar `<NOMBRE DEL DESARROLLADOR…>`** por el nombre exacto de la ficha.
- **Revisar el plazo de retención** si se cambia de base. Neon guarda 6 horas; otros proveedores pueden guardar más (ver [ADR 0007](../adr/0007-base-de-datos-intercambiable.md)).
- **Confirmar el tiempo de caché del proveedor de IA que se use.** "Unos minutos" no está verificado para Z.ai: su política solo dice que puede quedar en caché un tiempo ([ia/01](../ia/01-proveedores.md)).
- **Publicarla en la misma carpeta que `privacidad.html`**, para que el enlace relativo funcione. Si el repo ya publica `docs/` en GitHub Pages, basta con `docs/borrar-cuenta.html`.
