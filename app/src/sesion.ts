import * as SecureStore from 'expo-secure-store';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

const API = process.env.EXPO_PUBLIC_API_URL;
const CLAVE = 'token';

// El ID del cliente Web hace que el id_token traiga como "aud" lo que el servidor espera
GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });

/** El token de LukIA va en el almacén cifrado del celular, no en los ajustes. */
export const haySesion = () => !!SecureStore.getItem(CLAVE);

function pedir(metodo: string, ruta: string, cuerpo?: object) {
  const token = SecureStore.getItem(CLAVE);
  return fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: cuerpo && JSON.stringify(cuerpo),
  });
}

/** Abre Google y cambia su token por uno de LukIA. Devuelve false si la persona canceló. */
export async function entrarConGoogle() {
  const r = await GoogleSignin.signIn();
  if (!isSuccessResponse(r)) return false;
  if (!r.data.idToken) throw new Error('Google no devolvió idToken');
  const res = await pedir('POST', '/auth/google', { id_token: r.data.idToken });
  if (!res.ok) throw new Error(`/auth/google respondió ${res.status}`);
  const { token } = await res.json();
  await SecureStore.setItemAsync(CLAVE, token);
  return true;
}

async function olvidarSesion() {
  await SecureStore.deleteItemAsync(CLAVE);
  // la próxima vez deja elegir otra cuenta; si Google falla, la sesión de LukIA ya se cerró igual
  await GoogleSignin.signOut().catch(console.warn);
}

/** Cierra la sesión aunque no haya internet: el token del celular se borra igual. */
export async function cerrarSesion() {
  await pedir('DELETE', '/sesion').catch(() => {});
  await olvidarSesion();
}

/** Borra la cuenta en el servidor. Si falla, la sesión sigue para poder reintentar. */
export async function borrarCuenta() {
  const res = await pedir('DELETE', '/cuenta');
  // 401: la cuenta o la sesión ya no existen en el servidor
  if (!res.ok && res.status !== 401) throw new Error(`/cuenta respondió ${res.status}`);
  await olvidarSesion();
}
