import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { leerAviso, textoDeHuella, type Aviso } from '../avisos';
import { nombrePropio } from './avisos';
import { CLAVE_ANALISIS, CLAVE_CORREOS, CLAVE_CORREOS_VISTOS, CLAVE_GMAIL_PAUSA, guardarAvisos, inicioDelMes } from './db';
import { configurarGoogle } from '../sesion';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
// Solo se piden los correos de los bancos; los demás ni se listan. La búsqueda es solo un primer filtro:
// cualquiera puede llamarse "BCP", así que lo que decide es el dominio real del remitente (DOMINIOS)
// sin la publicidad de Yape ni las encuestas: eran la mayoría de los correos del primer análisis (12/12)
const BANCOS = 'from:(bcp OR yape OR scotiabank OR interbank OR bbva OR banbif OR bn.com.pe) -from:novedadesyape.pe -from:medallia.com';
const MAX_PRIMERA = 300; // correos en el primer análisis: un mes y medio de pagos de sobra
const A_LA_VEZ = 2; // correos que se bajan juntos: con 10 y con 4, Gmail respondió 403 (12/12)
// shortcut: si Gmail frena sin decir hasta cuándo, se supone 15 min; subirlo si vuelve a frenar al terminar
const PAUSA_SIN_HORA = 15 * 60_000;
// shortcut: dominios supuestos salvo scotiabank; los rechazados salen en el log para corregir la lista
const DOMINIOS = [
  'bcp.com.pe', 'notificacionesbcp.com.pe', 'viabcp.com', 'yape.pe', 'yape.com.pe', 'scotiabank.com.pe',
  'interbank.pe', 'interbank.com.pe', 'bbva.pe', 'bbva.com', 'banbif.com.pe', 'bn.com.pe',
];

/** El dominio de banco del que viene el correo (o de un subdominio suyo), o null si no es de un banco. */
export function remitenteDeBanco(from: string): string | null {
  const dominio = /@([^>\s]+)>?\s*$/.exec(from)?.[1].toLowerCase();
  return (dominio && DOMINIOS.find((d) => dominio === d || dominio.endsWith(`.${d}`))) || null;
}

/** true si el correo saluda a otra persona ("Hola Doris,"): llega a este Gmail pero es de otra cuenta. */
export function paraOtraPersona(texto: string, nombre: string | null): boolean {
  const saludo = /\b(?:hola|estimad[oa])\s+(\p{L}+)/iu.exec(texto)?.[1];
  return !!nombre && !!saludo && saludo.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase() !== nombre;
}

export const leeCorreos = () => Storage.getItemSync(CLAVE_CORREOS) === 'si';

/** Hasta cuándo Gmail pidió no llamarlo, o null. Llamarlo antes alarga el bloqueo (13/12). */
export function gmailEnPausaHasta(ahora = Date.now()): Date | null {
  const hasta = Number(Storage.getItemSync(CLAVE_GMAIL_PAUSA));
  return hasta > ahora ? new Date(hasta) : null;
}

/** Gmail frenó por muchos pedidos: lo leído hasta ahí se guarda y se sigue después de la pausa. */
class GmailEnPausa extends Error {}
/** true cuando ya se leyó el mes pasado completo (el primer análisis). */
export const correosAnalizados = () => Storage.getItemSync(CLAVE_ANALISIS) === 'si';

/** Qué correos pedir: lo de los últimos días o, la primera vez, desde el día 1 del mes pasado. */
export function busqueda(primera: boolean, hoy = new Date()): string {
  if (!primera) return `${BANCOS} newer_than:3d`;
  const desde = inicioDelMes(hoy, -1);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${BANCOS} after:${desde.getFullYear()}/${dos(desde.getMonth() + 1)}/01`;
}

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

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

async function pedir<T>(url: string, token: string, intento = 0): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (r.ok) return r.json();
  // el motivo que da Gmail (p. ej. "rateLimitExceeded") y su mensaje: no traen datos del correo
  const error: { message?: string; status?: string; errors?: { reason?: string }[] } | null = await Promise.resolve()
    .then(() => r.json())
    .then((j) => j?.error ?? null, () => null);
  const motivo = error?.errors?.[0]?.reason ?? error?.status ?? null;
  // Gmail frena con 403/429 si se le pide muy rápido (pasó en el primer análisis, 12/12)
  if ((r.status === 403 || r.status === 429) && /rate|limit|quota|RESOURCE_EXHAUSTED/i.test(motivo ?? 'rate')) {
    // "User-rate limit exceeded. Retry after 2026-12-13T17:30:00Z": hasta esa hora todo pedido falla
    const hasta = Date.parse(/retry after (\S+)/i.exec(error?.message ?? '')?.[1] ?? '');
    // sin hora suele ser un frenazo corto: espera 2, 4 y 8 s
    if (!hasta && intento < 3) {
      await esperar(2000 * 2 ** intento);
      return pedir(url, token, intento + 1);
    }
    Storage.setItemSync(CLAVE_GMAIL_PAUSA, String(hasta || Date.now() + PAUSA_SIN_HORA));
    throw new GmailEnPausa(`Gmail pidió esperar (${motivo ?? 'sin motivo'})`);
  }
  throw new Error(`Gmail respondió ${r.status} (${motivo ?? 'sin motivo'})`);
}

type Correo = { snippet: string; internalDate: string; payload?: Parte & { headers?: { name: string; value: string }[] } };

/** Los ids de los correos que cumplen `q`, hasta `max`, pasando las páginas de Gmail. */
async function listar(q: string, token: string, max: number): Promise<string[]> {
  const ids: string[] = [];
  let pagina: string | undefined;
  do {
    const r = await pedir<{ messages?: { id: string }[]; nextPageToken?: string }>(
      `${API}?maxResults=${Math.min(max, 100)}&q=${encodeURIComponent(q)}${pagina ? `&pageToken=${pagina}` : ''}`, token,
    );
    ids.push(...(r.messages ?? []).map((m) => m.id));
    pagina = r.nextPageToken;
  } while (pagina && ids.length < max);
  return ids.slice(0, max);
}

/**
 * Lee los correos de los bancos de los últimos 3 días (la primera vez, desde el día 1 del mes pasado, para que
 * Lukia conozca tus gastos) y los guarda como movimientos. Cada correo se baja una sola vez (los ids vistos
 * quedan en CLAVE_CORREOS_VISTOS). Todo pasa en el celular: el texto del correo no sale de aquí.
 * Devuelve cuántos movimientos creó.
 */
export async function leerCorreos(): Promise<number> {
  if (!leeCorreos() || gmailEnPausaHasta()) return 0;
  const primera = !correosAnalizados();
  const accessToken = await tokenDeGmail();
  let ids: string[];
  try {
    ids = await listar(busqueda(primera), accessToken, primera ? MAX_PRIMERA : 25);
  } catch (e) {
    if (e instanceof GmailEnPausa) return 0;
    throw e;
  }
  const vistos: string[] = JSON.parse(Storage.getItemSync(CLAVE_CORREOS_VISTOS) ?? '[]');
  const nuevos = ids.filter((id) => !vistos.includes(id));
  const nombre = nombrePropio();

  async function leerUno(id: string) {
    const m = await pedir<Correo>(`${API}/${id}?format=full`, accessToken);
    const from = m.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value ?? '';
    const banco = remitenteDeBanco(from);
    if (!banco) {
      console.warn('correo ignorado de', from.replace(/^.*@/, '@'));
      return null;
    }
    // un correo por banco: el mismo Yape llega por correo de Yape y del banco (se juntan como avisos de dos apps),
    // pero dos pagos iguales seguidos del mismo banco son dos pagos
    const aviso: Aviso = { app: `gmail.${banco}`, titulo: '', texto: sinEntidades(m.snippet), hora: Number(m.internalDate) };
    let leido = leerAviso(aviso);
    // el resumen se corta a unas 200 letras: en las constancias de Scotiabank, justo antes del monto
    if (!leido) {
      aviso.texto = textoDelCuerpo(m.payload);
      leido = leerAviso(aviso);
    }
    // en un correo, sin "pagaste"/"recibiste" claro suele ser publicidad ("monto preaprobado de S/ 3000")
    if (!leido || leido.dudoso || paraOtraPersona(aviso.texto, nombre)) return null;
    const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuella(aviso, leido.centimos));
    return { huella, aviso, leido };
  }

  // A_LA_VEZ trabajadores: cada uno toma el siguiente correo apenas termina el suyo
  const listos: NonNullable<Awaited<ReturnType<typeof leerUno>>>[] = [];
  const cola = [...nuevos];
  const hechos: string[] = [];
  let fallo: unknown = null;
  const trabajador = async () => {
    for (let id = cola.shift(); id && !fallo; id = cola.shift()) {
      try {
        const r = await leerUno(id);
        if (r) listos.push(r);
        hechos.push(id);
      } catch (e) {
        fallo ??= e;
      }
    }
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, trabajador));
  // de lo más viejo a lo más nuevo, para que un pase entre cuentas encuentre primero la salida
  listos.sort((a, b) => a.aviso.hora - b.aviso.hora);
  const creados = listos.length ? guardarAvisos(listos, nombre) : 0;
  // después de guardar: si algo falla antes, se vuelven a bajar. Si Gmail cortó a la mitad, se guarda lo
  // avanzado y la próxima vez sigue con el resto (el primer análisis se marca solo cuando termina)
  Storage.setItemSync(CLAVE_CORREOS_VISTOS, JSON.stringify(fallo ? [...new Set([...vistos, ...hechos])] : ids));
  // con Gmail en pausa no es un error: queda lo leído y se sigue solo después
  if (fallo && !(fallo instanceof GmailEnPausa)) throw fallo;
  if (primera && !fallo) Storage.setItemSync(CLAVE_ANALISIS, 'si');
  return creados;
}
