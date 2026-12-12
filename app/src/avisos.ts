import { categoriasDe } from './categorias';
import { leerFrase } from './frase';
import { leerMonto } from './montos';
import type { Movimiento } from './movimientos';

/** Un aviso tal como lo guarda el módulo de Kotlin. */
export type Aviso = { app: string; titulo: string; texto: string; hora: number };

export type AvisoLeido = {
  tipo: Movimiento['tipo'];
  centimos: number;
  metodo: Movimiento['metodo'];
  comercio: string | null;
  /** Nombre de la persona: nunca sale del celular. */
  contraparte: string | null;
  /** No se supo si entró o salió plata. */
  dudoso: boolean;
};

// Paquetes confirmados en un celular real el 09/12, salvo BBVA. Plin no tiene app propia: avisa el banco.
export const APPS = [
  { nombre: 'Yape', paquete: 'com.bcp.innovacxion.yapeapp' },
  { nombre: 'BCP', paquete: 'com.bcp.bank.bcp' },
  { nombre: 'Interbank', paquete: 'pe.com.interbank.mobilebanking' },
  { nombre: 'BBVA', paquete: 'com.bbva.nxt_peru' },
  { nombre: 'Scotiabank', paquete: 'pe.com.scotiabank.blpm.android.client' },
  { nombre: 'Banco de la Nación', paquete: 'pe.com.bn.app.bancodelanacion' },
] as const;

const YAPE = APPS[0].paquete;

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

// "S/ 1,250.50", "S/.12", "S/ 8" (solo soles: un aviso en dólares no se entiende y se ignora)
const MONTO = /S\/\.?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/i;
// Solo cuenta lo que tiene forma de comprobante: verbos en pasado ("te yapeo", no "te yapeamos") y palabras
// como "compra" solo pegadas al monto ("consumo de S/ 25"); los anuncios ("compra y gana S/ 20") no la tienen
const PEGADO = String.raw`\s+(?:de|por)\s+s\/`;
const ENTRA = new RegExp(
  String.raw`\b(recibiste|has recibido|monto recibido|te yapeo|te plineo|te envio|te enviaron|te transfirio|te deposito|te pago|(?:abono|deposito|devolucion)${PEGADO})`,
);
const SALE = new RegExp(
  String.raw`\b(monto enviado|pagaste|yapeaste|acabas de yapear|monto de yapeo|plineaste|enviaste|transferiste|retiraste|realizaste una? (?:consumo|compra|retiro|pago|cargo)|(?:consumo|compra|retiro|cargo|debito)${PEGADO})`,
);
// Un "consumo" con tarjeta en "PLIN-NOMBRE" o "YAPE-NOMBRE" es un pago a una persona
const A_PERSONA = /^(PLIN|YAPE)-\s*(.+)$/i;
// Lo que sigue a "en" en un consumo: "consumo de S/ 25.00 en TAMBO SAN ISIDRO." → comercio
const COMERCIO = /\ben\s+([\p{Lu}\d*][\p{Lu}\p{N}*&'.\- ]{1,40}?)(?=\s*(?:[.,;]|\s+(?:el|con|por|a las)\b|$))/u;
// "Juan Perez te envió…" o "…te yapeó Juan Perez" / "Yapeaste S/ 10 a Juan Perez" / "Enviado a: Juan Per***"
const PERSONA_ANTES = /^([\p{L}.]+(?:\s+[\p{L}.]+){0,3})\s+te\s+(?:yape|envi|plin|transfiri)/iu;
const PERSONA_DESPUES = /\b(?:de|a):?\s+(\p{Lu}[\p{L}.]*(?:\s+\p{Lu}[\p{L}.]*){0,3})/u;

export const RETIRO_DE_AGENTE = 'Retiro de agente';

/** Lee un aviso de Yape o del banco. Devuelve null si no hay un monto en soles (no hay nada que anotar). */
export function leerAviso(aviso: Aviso): AvisoLeido | null {
  const completo = `${aviso.titulo}. ${aviso.texto}`;
  const m = MONTO.exec(completo);
  if (!m) return null;
  const centimos = leerMonto(`${m[1].replace(/,/g, '')}.${m[2] ?? '00'}`);
  if (!centimos) return null;

  const plano = sinTildes(completo.toLowerCase());
  const entra = ENTRA.test(plano);
  const sale = SALE.test(plano);
  const tipo = entra && !sale ? 'ingreso' : 'gasto';
  const metodo: Movimiento['metodo'] =
    aviso.app === YAPE || plano.includes('yape')
      ? 'yape'
      : plano.includes('plin')
        ? 'plin'
        : /tarjeta|consumo|compra/.test(plano)
          ? 'tarjeta'
          : 'otro';

  // sacar plata en un agente: no importa en qué se gaste después, solo de dónde salió
  if ((sale || !entra) && /\bretir/.test(plano) && /\bagente/.test(plano)) {
    return { tipo: 'gasto', centimos, metodo: 'otro', comercio: RETIRO_DE_AGENTE, contraparte: null, dudoso: false };
  }
  const lugar = /consumo|compra/.test(plano) ? (COMERCIO.exec(aviso.texto)?.[1].trim() ?? null) : null;
  const aPersona = lugar && A_PERSONA.exec(lugar);
  if (aPersona) {
    const metodoPersona = aPersona[1].toLowerCase() as 'plin' | 'yape';
    return { tipo, centimos, metodo: metodoPersona, comercio: null, contraparte: aPersona[2].trim(), dudoso: entra === sale };
  }
  // con tarjeta la persona solo sale de "PLIN-…"/"YAPE-…": si no, "Tarjeta de Débito BCP" parece un nombre
  const persona = lugar || metodo === 'tarjeta'
    ? null
    : (PERSONA_ANTES.exec(aviso.texto)?.[1] ?? PERSONA_DESPUES.exec(aviso.texto.slice(m.index ?? 0))?.[1] ?? null);

  return { tipo, centimos, metodo, comercio: lugar, contraparte: persona?.trim() ?? null, dudoso: entra === sale };
}

/**
 * Categoría con lo que se sabe en el celular. `porRevisar` si hay que preguntarle al usuario
 * (o, para un comercio, a la IA). `recordada` es la que el usuario eligió antes para esa persona.
 */
export function categoriaDeAviso(l: AvisoLeido, recordada: string | null): { categoria: string; porRevisar: boolean } {
  // quien recibió un gasto tuyo también te puede pagar: esa categoría no sirve para un ingreso
  if (recordada && categoriasDe(l.tipo).includes(recordada)) return { categoria: recordada, porRevisar: l.dudoso };
  const otros = l.tipo === 'ingreso' ? 'Otros ingresos' : 'Otros';
  if (l.comercio === RETIRO_DE_AGENTE) return { categoria: otros, porRevisar: false };
  if (l.comercio) {
    const { categoria, tipo } = leerFrase(l.comercio);
    return categoria && tipo === 'gasto' ? { categoria, porRevisar: l.dudoso } : { categoria: otros, porRevisar: true };
  }
  // A una persona: es "Yape a personas"; de una persona: no se sabe si es mesada, cachuelo o devolución
  if (l.tipo === 'gasto' && l.contraparte) return { categoria: 'Yape a personas', porRevisar: l.dudoso };
  return { categoria: otros, porRevisar: true };
}

/** Texto para la huella anti-duplicados: app + monto + minuto + texto normalizado. Se guarda solo su hash. */
export function textoDeHuella(a: Aviso, centimos: number): string {
  const minuto = Math.floor(a.hora / 60000);
  const texto = sinTildes(`${a.titulo} ${a.texto}`.toLowerCase()).replace(/\s+/g, ' ').trim();
  return `${a.app}|${centimos}|${minuto}|${texto}`;
}

const DIA = 86_400_000;

/** Para la versión sin lector de avisos: se muestra en Inicio hasta que el usuario lo abra. */
export const AVISO_CONSTANCIAS = 'Al pagar, comparte la constancia de Yape, Plin o tu banco con LukIA y la anoto.';

/** Qué decir en Inicio si la lectura automática no anda. `ultimo` es la hora del último aviso guardado (0 si nunca). */
export function avisoDeLectura(permiso: boolean, ultimo: number, ahora = Date.now()): string | null {
  if (!permiso) return 'La lectura automática está apagada: tus pagos de Yape y del banco no se anotan solos.';
  const dias = Math.floor((ahora - ultimo) / DIA);
  return ultimo > 0 && dias >= 3
    ? `No leo avisos desde hace ${dias} días. Revisa que tu celular no haya apagado LukIA.`
    : null;
}
