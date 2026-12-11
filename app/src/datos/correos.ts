import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { leerAviso, textoDeHuella, type Aviso } from '../avisos';
import { nombrePropio } from './avisos';
import { CLAVE_CORREOS, CLAVE_CORREOS_VISTOS, guardarAvisos } from './db';
import { configurarGoogle } from '../sesion';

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

/** true si el correo saluda a otra persona ("Hola Doris,"): llega a este Gmail pero es de otra cuenta. */
export function paraOtraPersona(texto: string, nombre: string | null): boolean {
  const saludo = /\b(?:hola|estimad[oa])\s+(\p{L}+)/iu.exec(texto)?.[1];
  return !!nombre && !!saludo && saludo.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase() !== nombre;
}

export const leeCorreos = () => Storage.getItemSync(CLAVE_CORREOS) === 'si';

/**
 * Pide a Google permiso para leer Gmail. Devuelve false si la persona no lo dio.
 * Se entra otra vez con Google en vez de usar addScopes: en Android addScopes deja guardada una cuenta
 * incompleta y después Google no entrega el token. Se confirma preguntándole a Gmail.
 * shortcut: no revisa que elija la misma cuenta con la que entró a LukIA; si hace falta, comparar el correo.
 */
export async function permitirCorreos(): Promise<boolean> {
  configurarGoogle(true);
  const r = await GoogleSignin.signIn();
  const dado =
    isSuccessResponse(r) &&
    (await pedir(`${API}?maxResults=1`, await tokenDeGmail()).then(
      () => true,
      (e) => (console.warn('Gmail no respondió al pedir permiso', String(e)), false),
    ));
  if (!dado) configurarGoogle(false);
  Storage.setItemSync(CLAVE_CORREOS, dado ? 'si' : 'no');
  return dado;
}

export function dejarDeLeerCorreos() {
  Storage.setItemSync(CLAVE_CORREOS, 'no');
  configurarGoogle(false);
}

async function tokenDeGmail() {
  if (!GoogleSignin.getCurrentUser()) await GoogleSignin.signInSilently();
  return (await GoogleSignin.getTokens()).accessToken;
}

// El resumen y el cuerpo de Gmail vienen con caracteres escapados como en HTML
const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'",
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Ntilde: 'Ñ',
};
export const sinEntidades = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&([a-zA-Z]+|#39);/g, (e, nombre: string) => ENTIDADES[nombre] ?? e);

type Parte = { mimeType?: string; body?: { data?: string }; parts?: Parte[] };

/** Texto del cuerpo del correo (base64url, UTF-8, a veces HTML), en una sola línea. */
export function textoDelCuerpo(p: Parte | undefined): string {
  if (!p) return '';
  if (p.body?.data && /^text\/(plain|html)/.test(p.mimeType ?? '')) {
    const binario = atob(p.body.data.replace(/-/g, '+').replace(/_/g, '/'));
    let texto = binario;
    try {
      texto = decodeURIComponent(binario.replace(/[%\x80-\xff]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`));
    } catch {} // no era UTF-8: se deja tal cual
    return sinEntidades(texto.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1500);
  }
  for (const hija of p.parts ?? []) {
    const texto = textoDelCuerpo(hija);
    if (texto) return texto;
  }
  return '';
}

async function pedir<T>(url: string, token: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Gmail respondió ${r.status}`);
  return r.json();
}

type Correo = { snippet: string; internalDate: string; payload?: Parte & { headers?: { name: string; value: string }[] } };

/**
 * Lee los correos de los bancos de los últimos 3 días y los guarda como movimientos. Cada correo se baja una
 * sola vez (los ids vistos quedan en CLAVE_CORREOS_VISTOS). Todo pasa en el celular: el texto del correo
 * no sale de aquí. Devuelve cuántos movimientos creó.
 */
export async function leerCorreos(): Promise<number> {
  if (!leeCorreos()) return 0;
  const accessToken = await tokenDeGmail();
  const { messages = [] } = await pedir<{ messages?: { id: string }[] }>(
    `${API}?maxResults=25&q=${encodeURIComponent(BUSQUEDA)}`, accessToken,
  );
  const vistos: string[] = JSON.parse(Storage.getItemSync(CLAVE_CORREOS_VISTOS) ?? '[]');
  const nuevos = messages.filter(({ id }) => !vistos.includes(id));
  const nombre = nombrePropio();
  const listos = [];
  for (const { id } of nuevos) {
    const m = await pedir<Correo>(`${API}/${id}?format=full`, accessToken);
    const from = m.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value ?? '';
    if (!remitenteDeBanco(from)) {
      console.warn('correo ignorado de', from.replace(/^.*@/, '@'));
      continue;
    }
    const aviso: Aviso = { app: 'gmail', titulo: '', texto: sinEntidades(m.snippet), hora: Number(m.internalDate) };
    let leido = leerAviso(aviso);
    // el resumen se corta a unas 200 letras: en las constancias de Scotiabank, justo antes del monto
    if (!leido) {
      aviso.texto = textoDelCuerpo(m.payload);
      leido = leerAviso(aviso);
    }
    // en un correo, sin "pagaste"/"recibiste" claro suele ser publicidad ("monto preaprobado de S/ 3000")
    if (!leido || leido.dudoso || paraOtraPersona(aviso.texto, nombre)) continue;
    const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuella(aviso, leido.centimos));
    listos.push({ huella, aviso, leido });
  }
  // de lo más viejo a lo más nuevo, para que un pase entre cuentas encuentre primero la salida
  listos.sort((a, b) => a.aviso.hora - b.aviso.hora);
  const creados = listos.length ? guardarAvisos(listos, nombre) : 0;
  // después de guardar: si algo falla antes, se vuelven a bajar
  Storage.setItemSync(CLAVE_CORREOS_VISTOS, JSON.stringify(messages.map(({ id }) => id)));
  return creados;
}
