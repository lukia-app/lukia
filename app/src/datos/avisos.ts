import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { APPS, leerAviso, textoDeHuella, type Aviso } from '../avisos';
import { guardarAvisos } from './db';

/** Lo que el usuario dejó encendido en Ajustes (todo, al principio). */
export const appLeida = (nombre: string) => Storage.getItemSync(`leer:${nombre}`) !== 'no';

export function ponerAppLeida(nombre: string, leer: boolean) {
  Storage.setItemSync(`leer:${nombre}`, leer ? 'si' : 'no');
  avisarAppsAlLector();
}

/** Le dice al módulo de Kotlin de qué apps puede guardar avisos. */
export function avisarAppsAlLector() {
  LukiaNotificaciones?.ponerApps(APPS.filter((a) => appLeida(a.nombre)).map((a) => a.paquete));
}

/** Pasa los avisos que esperan en la cola a movimientos. Devuelve cuántos movimientos nuevos hay. */
export async function procesarAvisos(): Promise<number> {
  if (!LukiaNotificaciones) return 0;
  avisarAppsAlLector();
  // shortcut: la cola se vacía antes de guardar; si la app se cierra justo en medio se pierden esos avisos
  const lineas = LukiaNotificaciones.vaciarCola();
  const listos = [];
  for (const linea of lineas) {
    let aviso: Aviso;
    try {
      aviso = JSON.parse(linea);
    } catch {
      continue;
    }
    const leido = leerAviso(aviso);
    if (!leido) continue;
    const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuella(aviso, leido.centimos));
    listos.push({ huella, aviso, leido });
  }
  return listos.length ? guardarAvisos(listos) : 0;
}
