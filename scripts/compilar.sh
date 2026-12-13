#!/usr/bin/env bash
# Compila LukIA sin publicar nada. Uso: scripts/compilar.sh web|play|demo
#   web:  APK para GitHub, sin el lector de avisos (Play Protect bloquea el APK que lo trae). Para celulares de 32 y 64 bits.
#   play: AAB para Google Play, con el lector de avisos y sin el actualizador propio (Play no lo permite).
#   demo: APK igual a la versión de Play (con lector), solo para instalar por cable (adb) en el celular de
#         demostración: Play Protect bloquea este APK si se descarga, así que nunca se publica.
# El resultado sale con la llave de prueba: firmarlo con la llave real es otro paso.
set -euo pipefail

VARIANTE="${1:-}"
[[ "$VARIANTE" =~ ^(web|play|demo)$ ]] || { echo "Uso: $0 web|play|demo"; exit 1; }
APP="$(cd "$(dirname "$0")/.." && pwd)/app"
# shellcheck source=entorno-android.sh
source "$(dirname "$0")/entorno-android.sh"
[[ -f "$APP/.env" ]] || { echo "Falta app/.env (ver app/.env.example): sin él la app no llega al servidor."; exit 1; }

if [[ "$VARIANTE" != web ]]; then
  export EXPO_PUBLIC_TIENDA=play
  # carpeta temporal propia: Metro guarda ahí el código ya transformado, con el valor de EXPO_PUBLIC_TIENDA adentro
  TMPDIR="$(mktemp -d)"; export TMPDIR
  cp "$APP/package.json" "$TMPDIR/package.json"
  trap 'cp "$TMPDIR/package.json" "$APP/package.json"; rm -rf "$TMPDIR"' EXIT
  node -e 'const fs = require("fs"), f = process.argv[1], j = JSON.parse(fs.readFileSync(f));
    delete j.expo.autolinking; fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n")' "$APP/package.json"
fi

echo "Generando android/..."
(cd "$APP" && npx expo prebuild -p android --clean --no-install)

# Con la API en http (IP local), sin esto Android bloquea las peticiones en el APK de release.
MANIFEST="$APP/android/app/src/main/AndroidManifest.xml"
if grep -q '^EXPO_PUBLIC_API_URL=http://' "$APP/.env"; then
  grep -q 'usesCleartextTraffic' "$MANIFEST" \
    || sed -i 's|<application |<application android:usesCleartextTraffic="true" |' "$MANIFEST"
  grep -q 'usesCleartextTraffic="true"' "$MANIFEST" || { echo "No pude activar http en el manifiesto."; exit 1; }
fi

echo "Compilando la versión $VARIANTE (tarda varios minutos)..."
TAREA=assembleRelease; [[ "$VARIANTE" == play ]] && TAREA=bundleRelease
# El APK web lleva el código de 32 y 64 bits: comprimido baja de ~75 MB a la mitad (menos datos móviles al descargar).
# Play ya entrega a cada celular solo lo suyo, así que el AAB queda igual.
COMPRIMIR=false; [[ "$VARIANTE" == web ]] && COMPRIMIR=true
# Sin freno, cada parte en C++ lanza un compilador por núcleo: con dos a la vez se llena la memoria y la laptop se congela.
# Un trabajo a la vez, la mitad de los núcleos y la prioridad más baja: en 13 GB el resto del equipo sigue usable.
NUCLEOS=$(( $(nproc) / 2 )); (( NUCLEOS < 2 )) && NUCLEOS=2
(cd "$APP/android" && nice -n 19 taskset -c "0-$(( NUCLEOS - 1 ))" ./gradlew "$TAREA" \
  -PreactNativeArchitectures=armeabi-v7a,arm64-v8a -Pexpo.useLegacyPackaging=$COMPRIMIR \
  -Pkotlin.compiler.execution.strategy=in-process \
  -Dorg.gradle.jvmargs="-Xmx2560m -XX:MaxMetaspaceSize=1g" --max-workers=1 -Dorg.gradle.parallel=false)

# La versión web nunca debe llevar el lector: con él nadie la puede instalar
FUSIONADO="$(find "$APP/android/app/build/intermediates/merged_manifests" -name AndroidManifest.xml | head -1)"
if grep -q BIND_NOTIFICATION_LISTENER_SERVICE "$FUSIONADO"; then LECTOR=si; else LECTOR=no; fi
if [[ "$VARIANTE" == web && "$LECTOR" == si ]] || [[ "$VARIANTE" != web && "$LECTOR" == no ]]; then
  echo "ERROR: en la versión $VARIANTE, lector de avisos = $LECTOR"; exit 1
fi
find "$APP/android/app/build/outputs" \( -name 'app-release.apk' -o -name 'app-release.aab' \) -exec ls -lh {} +
