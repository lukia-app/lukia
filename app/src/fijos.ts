import Storage from 'expo-sqlite/kv-store';
import type { Movimiento } from './movimientos';

/** Un pago que el usuario confirmó que se repite cada mes. Solo vive en el celular, como el saldo. */
export type Fijo = { nombre: string; centimos: number; dia: number };
/** Cómo va un pago fijo este mes. */
export type FijoDelMes = { fijo: Fijo; vence: Date; pagado: boolean };
export type EstadoFijos = {
  lista: FijoDelMes[];
  /** Céntimos de los que todavía no se pagan este mes. */
  porPagar: number;
  /** Algo que parece repetirse y el usuario aún no dijo si es fijo. */
  sugerencia: Fijo | null;
};

export const CLAVE_FIJOS = 'fijos';
const VACIO: { fijos: Fijo[]; no: string[] } = { fijos: [], no: [] }; // `no`: los nombres a los que dijo que no

function leer(): typeof VACIO {
  try {
    return { ...VACIO, ...JSON.parse(Storage.getItemSync(CLAVE_FIJOS) ?? 'null') };
  } catch (e) {
    console.warn('fijos dañado', e);
    return VACIO;
  }
}

const clave = (nombre: string) => nombre.trim().toLowerCase();
const DIA_MS = 86_400_000;

export const leerFijos = () => leer().fijos;

/** Lo anota como fijo (o actualiza su monto y su día). */
export function ponerFijo(f: Fijo): void {
  const { fijos, no } = leer();
  const otros = (n: string) => clave(n) !== clave(f.nombre);
  Storage.setItemSync(CLAVE_FIJOS, JSON.stringify({ fijos: [...fijos.filter((x) => otros(x.nombre)), f], no: no.filter(otros) }));
}

/** Deja de ser fijo, y no se vuelve a sugerir. */
export function quitarFijo(nombre: string): void {
  const { fijos, no } = leer();
  const otros = (n: string) => clave(n) !== clave(nombre);
  Storage.setItemSync(CLAVE_FIJOS, JSON.stringify({ fijos: fijos.filter((x) => otros(x.nombre)), no: [...no.filter(otros), nombre] }));
}

/** El pago fijo que saldría de este movimiento, o null si no puede serlo (una entrada, o un gasto sin nombre). */
export function fijoDe(m: Movimiento): Fijo | null {
  const nombre = m.comercio ?? m.contraparte ?? m.nota;
  return m.tipo === 'gasto' && nombre ? { nombre, centimos: m.centimos, dia: new Date(m.fecha).getDate() } : null;
}

/** Si `m` es el pago de `f`. El monto puede variar (la luz), pero un yapeo chico al dueño del cuarto no es el alquiler. */
export function esPagoDe(f: Fijo, m: Movimiento): boolean {
  const nombre = fijoDe(m)?.nombre;
  return !!nombre && clave(nombre) === clave(f.nombre) && m.centimos >= f.centimos / 2 && m.centimos <= f.centimos * 1.5;
}

/**
 * Cómo van los pagos fijos del mes de `hoy`. `movimientos`: los de los últimos 75 días.
 * Un pago cuenta desde 15 días antes de su fecha: así vale el alquiler del 1 pagado el 30, y no el del mes pasado.
 */
export function estadoFijos(movimientos: Movimiento[], hoy: Date): EstadoFijos {
  const { fijos, no } = leer();
  const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const lista = fijos
    .map((fijo) => {
      const vence = new Date(hoy.getFullYear(), hoy.getMonth(), Math.min(fijo.dia, ultimoDia));
      const desde = vence.getTime() - 15 * DIA_MS;
      return { fijo, vence, pagado: movimientos.some((m) => new Date(m.fecha).getTime() >= desde && esPagoDe(fijo, m)) };
    })
    .sort((a, b) => a.vence.getTime() - b.vence.getTime());
  return {
    lista,
    porPagar: lista.reduce((s, f) => s + (f.pagado ? 0 : f.fijo.centimos), 0),
    sugerencia: sugerir(movimientos, [...fijos.map((f) => f.nombre), ...no]),
  };
}

/**
 * Dos pagos al mismo nombre, casi del mismo monto y con un mes de distancia. Si a ese nombre se le paga más seguido
 * (la bodega, el menú) no es un pago fijo.
 */
function sugerir(movimientos: Movimiento[], yaVistos: string[]): Fijo | null {
  const vistos = new Set(yaVistos.map(clave));
  const porNombre = new Map<string, Movimiento[]>();
  for (const m of movimientos) {
    // solo comercios: preguntar por cada persona a la que se le yapea dos veces cansa
    if (m.tipo !== 'gasto' || !m.comercio || vistos.has(clave(m.comercio))) continue;
    const grupo = porNombre.get(clave(m.comercio));
    if (grupo) grupo.push(m);
    else porNombre.set(clave(m.comercio), [m]);
  }
  for (const grupo of porNombre.values()) {
    if (grupo.length < 2 || grupo.length > 3) continue;
    const [antes, ultimo] = grupo.sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-2);
    const dias = (new Date(ultimo.fecha).getTime() - new Date(antes.fecha).getTime()) / DIA_MS;
    if (dias >= 26 && dias <= 35 && Math.abs(ultimo.centimos - antes.centimos) <= antes.centimos * 0.1) return fijoDe(ultimo);
  }
  return null;
}
