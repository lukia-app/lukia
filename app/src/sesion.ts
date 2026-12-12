import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { CLAVE_CORREOS, CLAVE_USUARIO, limpiarDatosLocales } from './datos/db';
import { apagarRecordatorio } from './recordatorio';

const API = process.env.EXPO_PUBLIC_API_URL;
const CLAVE = 'token';

export const GMAIL = 'https://www.googleapis.com/auth/gmail.readonly';

/**
 * El ID del cliente Web hace que el id_token traiga como "aud" lo que el servidor espera.
 * Con permiso de Gmail, se pide también aquí: la entrada en silencio solo trae los permisos configurados.
 */
export const configurarGoogle = (gmail: boolean) =>
  GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, scopes: gmail ? [GMAIL] : [] });
configurarGoogle(Storage.getItemSync(CLAVE_CORREOS) === 'si');

/** El token de LukIA va en el almacén cifrado del celular, no en los ajustes. */
export const tokenActual = () => SecureStore.getItem(CLAVE);
export const haySesion = () => !!tokenActual();

/** Error con el código HTTP que respondió el servidor. */
export class ErrorServidor extends Error {
  /** `motivo`: el campo `error` del json de la respuesta, si vino (p. ej. "clave" en /ia/archivo). */
  constructor(readonly status: number, ruta: string, readonly motivo?: string) {
    super(`${ruta} respondió ${status}`);
  }
}

/**
 * Todas las llamadas al servidor pasan por aquí: token, tiempo límite y errores en un solo lugar.
 * Si el servidor ya no reconoce el token, se olvida la sesión y se vuelve a Bienvenida;
 * los datos del celular se quedan por si vuelve a entrar la misma cuenta.
 */
export async function api<T = unknown>(metodo: string, ruta: string, cuerpo?: object, limiteMs = 15_000): Promise<T> {
  const token = SecureStore.getItem(CLAVE);
  const res = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: cuerpo && JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(limiteMs),
  });
  if (res.status === 401 && token) {
    await olvidarSesion();
    router.replace('/bienvenida');
  }
  if (!res.ok) {
    const motivo = await res.json().then((j: { error?: unknown }) => j?.error, () => undefined);
    throw new ErrorServidor(res.status, ruta, typeof motivo === 'string' ? motivo : undefined);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

/** El celular no tiene Servicios de Google Play (Huawei recientes) o están muy viejos. */
export class SinGooglePlay extends Error {}

/** Abre Google y cambia su token por uno de LukIA. Devuelve false si la persona canceló. */
export async function entrarConGoogle() {
  // si solo están viejos, Google mismo ofrece actualizarlos
  await GoogleSignin.hasPlayServices().catch((e) => {
    throw new SinGooglePlay(String(e));
  });
  const r = await GoogleSignin.signIn();
  if (!isSuccessResponse(r)) return false;
  if (!r.data.idToken) throw new Error('Google no devolvió idToken');
  const { token, usuario } = await api<{ token: string; usuario: string }>('POST', '/auth/google', {
    id_token: r.data.idToken,
  });
  // Si quedaron datos de otra cuenta (por ejemplo, tras un 401), no se mezclan con los de esta
  const anterior = Storage.getItemSync(CLAVE_USUARIO);
  if (anterior && anterior !== usuario) limpiarDatosLocales();
  Storage.setItemSync(CLAVE_USUARIO, usuario);
  await SecureStore.setItemAsync(CLAVE, token);
  return true;
}

async function olvidarSesion() {
  await SecureStore.deleteItemAsync(CLAVE);
  // sin sesión no debe avisar (también tras un 401); al volver a entrar se programa otra vez
  apagarRecordatorio().catch(console.warn);
  // la próxima vez deja elegir otra cuenta; si Google falla, la sesión de LukIA ya se cerró igual
  await GoogleSignin.signOut().catch(console.warn);
  configurarGoogle(false);
}

/**
 * Cierra la sesión aunque no haya internet y limpia el celular: al volver a entrar, todo baja del servidor.
 * Antes de llamarla, la pantalla intenta subir lo pendiente.
 */
export async function cerrarSesion() {
  await api('DELETE', '/sesion').catch(() => {});
  await olvidarSesion();
  limpiarDatosLocales();
}

/** Borra la cuenta en el servidor y lo del celular. Si falla, la sesión sigue para poder reintentar. */
export async function borrarCuenta() {
  try {
    await api('DELETE', '/cuenta');
  } catch (e) {
    // 401: la cuenta o la sesión ya no existen en el servidor
    if (!(e instanceof ErrorServidor && e.status === 401)) throw e;
  }
  await olvidarSesion();
  limpiarDatosLocales();
}
