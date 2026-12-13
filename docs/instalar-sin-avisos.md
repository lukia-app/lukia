# Instalar LukIA desde el APK con el mínimo de avisos

Pruebas del 12/12/2026 en un Samsung A05s (Android 15), bajando el APK con Chrome y abriéndolo con el
instalador del celular, como cualquier usuario. `adb` solo se usó para tocar la pantalla y tomar capturas.

## Qué ve la persona hoy

| Paso | Aviso | ¿Se puede quitar? |
|---|---|---|
| Chrome descarga el APK desde GitHub | "¿Confirmas que quieres descargar desde este sitio? Asegúrate de que github.com sea de confianza" | No. Chrome lo muestra con todo APK. Desde una IP local el aviso es más duro ("Es posible que el archivo sea dañino"): publicar siempre en GitHub |
| Primera vez que instala apps desde Chrome | Android pide permitir "Instalar apps desconocidas" | No. Es un ajuste de Android, una sola vez |
| Play Protect | "Se recomienda analizar la app" → **Analizar app** → "Esta app parece segura" → Instalar | Sí: desaparece cuando Google ya analizó ese mismo archivo (ver abajo) |

## Qué causaba el bloqueo

| APK probado | Resultado de Play Protect |
|---|---|
| v2.0.0 publicada (`lukia.apk`), llave de subida | "Se bloqueó la app no segura" |
| El mismo código, otro paquete y otra llave, tras "Analizar app" | "Esta app parece segura" |
| Código nuevo (sin `REQUEST_INSTALL_PACKAGES`), **la misma llave de subida**, tras "Analizar app" | "Esta app parece segura" |
| Cualquier APK con el lector de avisos (`BIND_NOTIFICATION_LISTENER_SERVICE`) | "Se bloqueó la app para proteger tu dispositivo", sin opción de instalar |
| Reinstalar un APK que ya se analizó | Ningún aviso de Play Protect |

Conclusiones:

1. El veredicto "no segura" quedó pegado al archivo de la v2.0.0, no a la llave ni al código. No hace falta cambiar de llave.
2. La versión de GitHub nunca puede llevar el lector de avisos (regla de Google para apps instaladas desde internet).
3. Se quitó `REQUEST_INSTALL_PACKAGES` (instalar APK desde la app): Google pide "solo los permisos mínimos" y es lo que usan las apps que bajan otras apps. La actualización ahora abre la descarga en el navegador.
4. Se bloquearon los permisos que traían las librerías sin usarse (insignias, biometría, FCM, install referrer).

## Las tres versiones y el lector de avisos de pago

El lector de avisos (leer la notificación de Yape, Plin o del banco y anotar el pago solo) no se borró: el código sigue en `app/modules/lukia-notificaciones`. Lo que cambia es qué versión lo trae:

| Versión | Comando | Lector | Para quién |
|---|---|---|---|
| Web (beta pública) | `scripts/compilar.sh web` | No | Cualquiera que baje el APK de GitHub. Anota compartiendo la constancia, con los correos del banco y con el botón + |
| Play | `scripts/compilar.sh play` | Sí | Google Play (primero "Prueba interna"). Es la versión oficial cuando Google la apruebe |
| Demo | `scripts/compilar.sh demo` | Sí | Solo el celular de demostración, instalado por cable: `adb install -r app/android/app/build/outputs/apk/release/app-release.apk` (firmado antes con la llave de subida) |

- La demo es la misma app que irá a Play. Sirve para mostrar a un jurado o evaluador cómo se anota sola un pago de Yape. Play Protect la bloquea si se descarga, por eso nunca se publica.
- Al abrir la demo por primera vez, Android pide dar el acceso a notificaciones en Ajustes. Instalada por cable no aparece "Ajustes restringidos".
- `compilar.sh` falla si la versión web trae el lector o si la de Play o la demo no lo traen.

## Al publicar una versión

1. `scripts/publicar-version.sh <versión> "<notas>"`.
2. En un celular con Play Protect, bajar `https://github.com/lukia-app/lukia/releases/latest/download/lukia.apk` con Chrome, instalar y tocar **Analizar app**. Con eso Google conoce el archivo y a los siguientes no les pide analizar (comprobado en el mismo celular; en otros celulares está por confirmar).
3. Si alguna vez sale "app no segura" con una versión nueva: apelar en https://support.google.com/googleplay/android-developer/contact/protectappeals

## Lo que falta o no depende de nosotros

- **Verificación de desarrolladores de Android:** desde el 30/09/2026 rige en Brasil, Indonesia, Singapur y Tailandia; Google la extiende al mundo en 2027. Entonces habrá que registrar el paquete `com.lukiapp.finanzas` y la huella SHA-256 de la llave en el Android Developer Console, o el APK no se podrá instalar en esos países.
- Celulares sin servicios de Google (Huawei recientes): no tienen Play Protect, pero tampoco pueden entrar con Google.
