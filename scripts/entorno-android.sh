# Busca el JDK y el SDK de Android; respeta JAVA_HOME y ANDROID_HOME si ya están puestos. Se usa con `source`.
primero() { local d; for d in "$@"; do [[ -d "$d" ]] && { echo "$d"; return; }; done; return 1; }
JAVA_HOME="${JAVA_HOME:-$(primero "$HOME"/.local/share/jdk21/jdk-21* /usr/lib/jvm/java-21* /usr/lib/jvm/java-17*)}" \
  || { echo "Falta un JDK 17 o 21 (con el 27 no compila)."; exit 1; }
ANDROID_HOME="${ANDROID_HOME:-$(primero "$HOME/Android/Sdk" "$HOME/android-sdk")}" \
  || { echo "Falta el SDK de Android."; exit 1; }
export JAVA_HOME ANDROID_HOME
