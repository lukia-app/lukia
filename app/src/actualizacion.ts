import { Platform } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';

const ULTIMA = 'https://api.github.com/repos/lukia-app/lukia/releases/latest';
// solo se abre una descarga de este repositorio: nunca una URL cualquiera que llegue en la respuesta
const DESCARGAS = 'https://github.com/lukia-app/lukia/releases/download/';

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
    if (typeof tag_name !== 'string' || typeof apk !== 'string' || !apk.startsWith(DESCARGAS)) return null;
    if (!esMasNueva(tag_name, nativeApplicationVersion)) return null;
    return { version: tag_name.replace(/^v/, ''), notas: body ?? '', apk };
  } catch {
    return null;
  }
}
