import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { leerAviso, textoDeHuella, type Aviso } from '../avisos';
import { nombrePropio } from './avisos';
import { CLAVE_CORREOS, guardarAvisos } from './db';

const GMAIL = 'https://www.googleapis.com/auth/gmail.readonly';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
// Solo se piden los correos de los bancos; los demás ni se listan. La búsqueda es solo un primer filtro:
// cualquiera puede llamarse "BCP", así que lo que decide es el dominio real del remitente (DOMINIOS)
const BUSQUEDA = 'from:(bcp OR yape OR scotiabank OR interbank OR bbva OR banbif OR bn.com.pe) newer_than:3d';
// shortcut: dominios supuestos salvo scotiabank; los rechazados salen en el log para corregir la lista
const DOMINIOS = [
  'bcp.com.pe', 'notificacionesbcp.com.pe', 'viabcp.com', 'yape.pe', 'yape.com.pe', 'scotiabank.com.pe',
  'interbank.pe', 'interbank.com.pe', 'bbva.pe', 'bbva.com', 'banbif.com.pe', 'bn.com.pe',
];

/** true si el correo viene de un dominio de banco (o un subdominio suyo). */
export function remitenteDeBanco(from: string): boolean {
  const dominio = /@([^>\s]+)>?\s*$/.exec(from)?.[1].toLowerCase();
  return !!dominio && DOMINIOS.some((d) => dominio === d || dominio.endsWith(`.${d}`));
}

export const leeCorreos = () => Storage.getItemSync(CLAVE_CORREOS) === 'si';

/** Pide a Google permiso para leer Gmail. Devuelve false si la persona no lo dio. */
export async function permitirCorreos(): Promise<boolean> {
  const r = await GoogleSignin.addScopes({ scopes: [GMAIL] });
  const dado = !!r?.data?.scopes?.includes(GMAIL);
  Storage.setItemSync(CLAVE_CORREOS, dado ? 'si' : 'no');
  return dado;
}

export function dejarDeLeerCorreos() {
  Storage.setItemSync(CLAVE_CORREOS, 'no');
}

// El resumen de Gmail viene con algunos caracteres escapados como en HTML
const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
export const sinEntidades = (s: string) => s.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e: string) => ENTIDADES[e]);

async function pedir<T>(url: string, token: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Gmail respondió ${r.status}`);
  return r.json();
}

/**
 * Lee los correos de los bancos de los últimos 3 días y los guarda como movimientos (los ya vistos se saltan
 * por su huella). Todo pasa en el celular: el texto del correo no sale de aquí. Devuelve cuántos movimientos creó.
 */
export async function leerCorreos(): Promise<number> {
  if (!leeCorreos()) return 0;
  if (!GoogleSignin.getCurrentUser()) await GoogleSignin.signInSilently();
  const { accessToken } = await GoogleSignin.getTokens();
  const { messages = [] } = await pedir<{ messages?: { id: string }[] }>(
    `${API}?maxResults=25&q=${encodeURIComponent(BUSQUEDA)}`, accessToken,
  );
  const listos = [];
  for (const { id } of messages) {
    // "metadata" trae el resumen, la hora y el remitente, sin el cuerpo: el resumen ya tiene monto y comercio
    const m = await pedir<{ snippet: string; internalDate: string; payload?: { headers?: { name: string; value: string }[] } }>(
      `${API}/${id}?format=metadata&metadataHeaders=From`, accessToken,
    );
    const from = m.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value ?? '';
    if (!remitenteDeBanco(from)) {
      console.warn('correo ignorado de', from.replace(/^.*@/, '@'));
      continue;
    }
    const aviso: Aviso = { app: 'gmail', titulo: '', texto: sinEntidades(m.snippet), hora: Number(m.internalDate) };
    const leido = leerAviso(aviso);
    if (!leido) continue;
    const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuella(aviso, leido.centimos));
    listos.push({ huella, aviso, leido });
  }
  // de lo más viejo a lo más nuevo, para que un pase entre cuentas encuentre primero la salida
  listos.sort((a, b) => a.aviso.hora - b.aviso.hora);
  return listos.length ? guardarAvisos(listos, nombrePropio()) : 0;
}
