import { Platform } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';

const ULTIMA = 'https://api.github.com/repos/lukia-app/lukia/releases/latest';

export type Nueva = { version: string; notas: string; apk: string };

function partes(version: string) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return m && m.slice(1).map(Number);
}

/** true solo si `remota` es mayor que `local` (x.y.z, con o sin "v"). Si alguna no se entiende, no hay actualización. */
export function esMasNueva(remota: string, local: string) {
  const a = partes(remota);
  const b = partes(local);
  if (!a || !b) return false;
  const i = a.findIndex((n, j) => n !== b[j]);
  return i >= 0 && a[i] > b[i];
}

/** La última versión publicada en GitHub si es más nueva que la instalada. Sin internet o con error, null sin avisar. */
export async function buscarActualizacion(): Promise<Nueva | null> {
  // la versión de Google Play la actualiza la tienda
  if (process.env.EXPO_PUBLIC_TIENDA === 'play') return null;
  if (Platform.OS !== 'android' || !nativeApplicationVersion) return null;
  try {
    const r = await fetch(ULTIMA, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const { tag_name, body, assets } = await r.json();
    // Sin el APK subido todavía no hay nada que instalar
    const apk = assets?.find((a: { name: string }) => a.name === 'lukia.apk')?.browser_download_url;
    if (typeof tag_name !== 'string' || !apk || !esMasNueva(tag_name, nativeApplicationVersion)) return null;
    return { version: tag_name.replace(/^v/, ''), notas: body ?? '', apk };
  } catch {
    return null;
  }
}

/** Baja el APK a la caché y devuelve su content:// para el instalador. `onAvance` recibe 0–100, o -1 si no se sabe el tamaño. */
export async function descargarApk(url: string, onAvance: (porcentaje: number) => void, signal: AbortSignal) {
  const archivo = new File(Paths.cache, 'lukia.apk');
  if (archivo.exists) archivo.delete(); // nunca reusar uno viejo o a medias
  await File.downloadFileAsync(url, archivo, {
    signal,
    onProgress: ({ bytesWritten, totalBytes }) => onAvance(totalBytes > 0 ? Math.floor((bytesWritten / totalBytes) * 100) : -1),
  });
  return archivo.contentUri;
}

/** Abre el instalador de Android. Si falta el permiso de "apps desconocidas", Android lleva a ese ajuste. */
export function instalarApk(contentUri: string) {
  return startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION: el instalador lee el archivo de LukIA
  });
}
