import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { APPS, leerAviso, textoDeHuella, type Aviso } from '../avisos';
import { api } from '../sesion';
import { CLAVE_COMERCIOS, comerciosPorRevisar, guardarAvisos, ponerCategoriaDeComercio } from './db';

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

/** El primer nombre del usuario en mayúsculas y sin tildes ("SEBASTIAN"), para reconocer pases a sí mismo. */
export function nombrePropio(): string | null {
  const nombre = GoogleSignin.getCurrentUser()?.user.givenName?.trim().split(/\s+/)[0];
  return nombre ? nombre.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase() : null;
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
    // sin "pagaste"/"recibiste" claro suele ser publicidad, igual que en los correos
    if (!leido || leido.dudoso) continue;
    const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuella(aviso, leido.centimos));
    listos.push({ huella, aviso, leido });
  }
  return listos.length ? guardarAvisos(listos, nombrePropio()) : 0;
}

/**
 * Le pide al servidor la categoría de los comercios que el celular no conoce (caché compartida y, si falta, IA).
 * Lo que no sepa se queda "por revisar" para el usuario. Devuelve cuántos movimientos cambió.
 */
export async function categorizarComercios(): Promise<number> {
  // a cada comercio se le pregunta una sola vez
  const preguntados = new Set<string>(JSON.parse(Storage.getItemSync(CLAVE_COMERCIOS) ?? '[]'));
  const comercios = comerciosPorRevisar(100).filter((c) => !preguntados.has(c)).slice(0, 20); // el servidor acepta 20
  if (!comercios.length) return 0;
  const { categorias } = await api<{ categorias: (string | null)[] }>('POST', '/ia/categorizar', { comercios });
  let cambiados = 0;
  comercios.forEach((c, i) => {
    if (categorias[i]) cambiados += ponerCategoriaDeComercio(c, categorias[i]);
    preguntados.add(c);
  });
  Storage.setItemSync(CLAVE_COMERCIOS, JSON.stringify([...preguntados]));
  return cambiados;
}
