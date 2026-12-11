#!/usr/bin/env bash
# Publica una versión nueva de LukIA como GitHub Release con el APK firmado (asset "lukia.apk").
# Uso: scripts/publicar-version.sh <version> "<notas>"
set -euo pipefail

VERSION="${1:?Uso: $0 <version> \"<notas>\"}"
NOTAS="${2:?Faltan las notas de la versión}"
TAG="v$VERSION"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
APP="$RAIZ/app"
REPO="lukia-app/lukia"
export JAVA_HOME="$HOME/.local/share/jdk21/jdk-21.0.13.1+2"
export ANDROID_HOME="$HOME/Android/Sdk"
BT="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)"

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "La versión debe ser tipo 1.2.3"; exit 1; }
[[ -f "$APP/lukia-upload.jks" && -f "$APP/credentials.json" ]] || { echo "Falta la llave de firma en app/"; exit 1; }

# 1. Comprobaciones
if git -C "$RAIZ" ls-remote --exit-code --tags origin "refs/tags/$TAG" >/dev/null 2>&1 \
  || gh release view "$TAG" -R "$REPO" >/dev/null 2>&1; then
  echo "La etiqueta $TAG ya existe."; exit 1
fi
ACTUAL="$(node -p "require('$APP/app.json').expo.version")"
if [[ "$VERSION" == "$ACTUAL" || "$(printf '%s\n%s\n' "$ACTUAL" "$VERSION" | sort -V | tail -1)" != "$VERSION" ]]; then
  echo "La versión $VERSION debe ser mayor que la actual ($ACTUAL)."; exit 1
fi

# 2. Versión y versionCode (Android solo instala encima si versionCode crece)
node -e '
const fs = require("fs"), f = process.argv[1], j = JSON.parse(fs.readFileSync(f, "utf8"));
j.expo.version = process.argv[2];
j.expo.android.versionCode = (j.expo.android.versionCode || 1) + 1;
fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
console.log("app.json: versión " + j.expo.version + ", versionCode " + j.expo.android.versionCode);
' "$APP/app.json" "$VERSION"

# 3. Compilar
echo "Generando android/..."
(cd "$APP" && npx expo prebuild -p android --clean)

# La API está en http (IP local): sin esto Android bloquea las peticiones en el APK de release.
if grep -q '^EXPO_PUBLIC_API_URL=http://' "$APP/.env" 2>/dev/null; then
  MANIFEST="$APP/android/app/src/main/AndroidManifest.xml"
  grep -q 'usesCleartextTraffic' "$MANIFEST" \
    || sed -i 's|<application |<application android:usesCleartextTraffic="true" |' "$MANIFEST"
  grep -q 'usesCleartextTraffic="true"' "$MANIFEST" || { echo "No pude activar http en el manifiesto."; exit 1; }
fi

echo "Compilando APK (tarda varios minutos)..."
(cd "$APP/android" && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a \
  -Dorg.gradle.jvmargs="-Xmx2560m -XX:MaxMetaspaceSize=512m" --max-workers=3)

# 4. Volver a firmar con la llave real (el build sale firmado con la llave de prueba)
SALIDA="$APP/android/app/build/outputs/apk/release"
FINAL="$SALIDA/lukia.apk"  # el nombre del archivo es el nombre del asset en GitHub
KS_PATH="$(node -p "require('$APP/credentials.json').android.keystore.keystorePath")"
[[ "$KS_PATH" = /* ]] || KS_PATH="$APP/$KS_PATH"
KS_ALIAS="$(node -p "require('$APP/credentials.json').android.keystore.keyAlias")"
KS_PASS="$(node -p "require('$APP/credentials.json').android.keystore.keystorePassword")"
KEY_PASS="$(node -p "require('$APP/credentials.json').android.keystore.keyPassword")"
export KS_PASS KEY_PASS  # se pasan por entorno para que no salgan en la lista de procesos

"$BT/zipalign" -f -P 16 4 "$SALIDA/app-release.apk" "$SALIDA/alineado.apk"
"$BT/apksigner" sign --ks "$KS_PATH" --ks-key-alias "$KS_ALIAS" \
  --ks-pass env:KS_PASS --key-pass env:KEY_PASS --out "$FINAL" "$SALIDA/alineado.apk"
unset KS_PASS KEY_PASS
"$BT/apksigner" verify "$FINAL"
echo "Firma correcta."

# 5. Publicar
gh release create "$TAG" "$FINAL" -R "$REPO" --title "LukIA $VERSION" --notes "$NOTAS" --latest
echo "Listo: https://github.com/$REPO/releases/latest/download/lukia.apk"
echo "Recuerda guardar el cambio de app/app.json en git."
