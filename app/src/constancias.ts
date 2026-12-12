import { categoriaDeAviso } from './avisos';
import { leerMonto } from './montos';
import type { Movimiento } from './movimientos';

/** Una línea de texto de la imagen y dónde está (en píxeles). */
export type Linea = { texto: string; x: number; y: number; alto: number };

export type ConstanciaLeida = {
  tipo: Movimiento['tipo'];
  /** null si no se encontró el monto: lo escribe el usuario. */
  centimos: number | null;
  metodo: Movimiento['metodo'];
  /** Nombre de la persona o negocio: nunca sale del celular. */
  contraparte: string | null;
  /** null si la constancia no dice la fecha. */
  fecha: Date | null;
  operacion: string | null;
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** Junta en un renglón lo que está a la misma altura ("Monto" a la izquierda y "S/ 20.00" a la derecha). */
export function enRenglones(lineas: Linea[]): string {
  const renglones: Linea[][] = [];
  for (const l of [...lineas].sort((a, b) => a.y + a.alto / 2 - (b.y + b.alto / 2))) {
    const ultimo = renglones.at(-1);
    const centro = l.y + l.alto / 2;
    if (ultimo && centro < ultimo[0].y + ultimo[0].alto && centro > ultimo[0].y) ultimo.push(l);
    else renglones.push([l]);
  }
  return renglones.map((r) => r.sort((a, b) => a.x - b.x).map((l) => l.texto).join(' ')).join('\n');
}

// "S/ 1,250.50", "S/20". "S/" y el número pueden quedar en renglones distintos
const MONTO = /s\/\.?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?!\d)/gi;
// Montos que no son el del pago
const OTRO_MONTO = /saldo|comision|itf|impuesto|descuento|limite|disponible|ahorraste/;
const ENTRA = /\b(te yape|te pline|te envi|te transfiri|te deposit|te pag|recibiste|has recibido|abono recibido|monto recibido|pago recibido)/;

function leerMontoDePago(texto: string): number | null {
  for (const m of texto.matchAll(MONTO)) {
    // la etiqueta está en el mismo renglón o, si el monto va solo, en el de arriba
    const antes = texto.slice(0, m.index).split('\n');
    const etiqueta = antes.at(-1)!.trim() || (antes.at(-2) ?? '');
    if (OTRO_MONTO.test(sinTildes(etiqueta.toLowerCase()))) continue;
    const centimos = leerMonto(`${m[1].replace(/,/g, '')}.${m[2] ?? '00'}`);
    if (centimos) return centimos;
  }
  return null;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const FECHA_LETRAS = /\b(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)[a-z]*\.?,?\s*(?:del?\s+)?(20\d{2})\b/;
const FECHA_NUMEROS = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/;
const HORA = /\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?\s*m\b)?/;

/** La fecha y hora del pago, en la hora del celular. Sin hora, la de ahora si es hoy o el mediodía. */
function leerFecha(texto: string, ahora: Date): Date | null {
  const plano = sinTildes(texto.toLowerCase());
  const letras = FECHA_LETRAS.exec(plano);
  const m = letras ?? FECHA_NUMEROS.exec(plano);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = letras ? MESES.indexOf(m[2] === 'sep' ? 'set' : m[2]) : Number(m[2]) - 1;
  const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  // solo después de la fecha: en una captura, la primera hora es la del reloj del celular
  const h = HORA.exec(plano.slice(m.index + m[0].length));
  let hora = h ? Number(h[1]) : 12;
  if (h?.[3]) hora = (hora % 12) + (h[3] === 'p' ? 12 : 0);
  const fecha = new Date(anio, mes, dia, hora, h ? Number(h[2]) : 0);
  if (fecha.getMonth() !== mes || fecha.getDate() !== dia) return null; // "31/02" o una hora imposible
  if (!h && fecha.toDateString() === ahora.toDateString()) return ahora;
  // un pago no es del futuro: se leyó mal (con una hora de margen por si el reloj está corrido)
  return fecha.getTime() > ahora.getTime() + 3_600_000 ? null : fecha;
}

// Etiquetas que van antes del nombre, en su renglón o en el de arriba
const A_QUIEN = /^(?:enviado a|yapeaste a|pagaste a|plineaste a|para|destinatario|beneficiario|titular(?: destino)?|nombre(?: del (?:beneficiario|destinatario))?|empresa|comercio|recibido de|de)\b\s*:?\s*/;
const NO_ES_NOMBRE = /codigo|seguridad|datos|operacion|transaccion|transferencia|destino|origen|celular|fecha|hora|comparti|monto|total|exitos|cuenta|yape|plin|tarjeta|mensaje|constancia|soles|comision|banco|interbank|bbva|bcp|scotiabank|gracias|listo/;

function comoNombre(texto: string): string | null {
  const limpio = texto.replace(/[|•]/g, ' ').replace(/\s+/g, ' ').trim();
  return /^\p{Lu}[\p{L}.*&' -]{1,58}$/u.test(limpio) && !NO_ES_NOMBRE.test(sinTildes(limpio.toLowerCase())) ? limpio : null;
}

function leerNombre(texto: string): string | null {
  const renglones = texto.split('\n').map((r) => r.trim()).filter(Boolean);
  const planos = renglones.map((r) => sinTildes(r.toLowerCase()));
  for (const [i, plano] of planos.entries()) {
    const etiqueta = A_QUIEN.exec(plano);
    if (!etiqueta) continue;
    // sinTildes quita marcas pero cada letra sigue siendo una: los largos coinciden
    const resto = renglones[i].slice(etiqueta[0].length);
    const nombre = resto ? comoNombre(resto) : comoNombre(renglones[i + 1] ?? '');
    if (nombre) return nombre;
  }
  // Yape pone el nombre solo, debajo del monto
  const monto = renglones.findIndex((r) => r.search(MONTO) >= 0);
  return monto >= 0 ? comoNombre(renglones[monto + 1] ?? '') : null;
}

/** Entiende el texto de una constancia de Yape, Plin o del banco. Lo que no encuentra queda en null. */
export function leerConstancia(texto: string, ahora = new Date()): ConstanciaLeida {
  const plano = sinTildes(texto.toLowerCase());
  // manda lo que sale primero: un yapeo a Plin dice "¡Yapeaste!" arriba y "Destino: Plin" abajo
  const medio = /yape|plin|tarjeta/.exec(plano)?.[0] as 'yape' | 'plin' | 'tarjeta' | undefined;
  return {
    tipo: ENTRA.test(plano) ? 'ingreso' : 'gasto',
    centimos: leerMontoDePago(texto),
    metodo: medio ?? 'otro',
    contraparte: leerNombre(texto),
    fecha: leerFecha(texto, ahora),
    operacion: /operacion\D{0,20}(\d{5,})/.exec(plano)?.[1] ?? null,
  };
}

/** Lo que identifica a una constancia, para no anotarla dos veces. Se guarda solo su hash. */
export function textoDeHuellaConstancia(c: ConstanciaLeida, texto: string): string {
  return c.operacion
    ? `${c.centimos}|${c.operacion}`
    : `${c.centimos}|${c.fecha?.getTime() ?? ''}|${sinTildes(texto.toLowerCase()).replace(/\s+/g, ' ').trim()}`;
}

/** La categoría que se propone, con las mismas reglas que un aviso. */
export const categoriaDeConstancia = (c: ConstanciaLeida, recordada: string | null) =>
  categoriaDeAviso({ ...c, centimos: c.centimos ?? 0, comercio: null, dudoso: false }, recordada);
