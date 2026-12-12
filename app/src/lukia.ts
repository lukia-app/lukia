import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { calcularAlcance, type Alcance } from './alcanza';
import { CLAVE_CHAT, CLAVE_PERFIL, CLAVE_PLANES, datosAlcanza, gastosPorCategoria, guardarSaldo } from './datos/db';
import { formatearMonto } from './montos';

export type Grafico = 'categorias' | 'dias' | 'proyeccion';
/** Lo que manda `/ia/chat` (server/src/chat.rs), ya revisado por el servidor. */
export type Accion =
  | { tipo: 'perfil'; saldo: number | null; ahorro: number | null; ingreso: number | null; meta: string | null }
  | { tipo: 'grafico'; grafico: Grafico }
  | { tipo: 'plan'; nombre: string; meta: number; semanal: number; recorte: string | null };
export type Perfil = { ahorro?: number; ingreso?: number; meta?: string };
export type Plan = { id: string; nombre: string; meta: number; semanal: number; recorte: string | null };
export type Mensaje = { id: string; rol: 'u' | 'l'; texto: string; grafico?: Grafico; plan?: Plan };

const MAX_CHAT = 50; // mensajes que se guardan en el celular
export const MAX_ENVIADOS = 12; // los que van al servidor: su tope
const MAX_PLANES = 5;
const MAX_CONTEXTO = 3000; // tope del servidor

function leer<T>(clave: string, vacio: T): T {
  try {
    return JSON.parse(Storage.getItemSync(clave) ?? 'null') ?? vacio;
  } catch {
    return vacio;
  }
}

/** null si todavía no pasó por la primera conversación (ni la saltó). */
export const leerPerfil = () => leer<Perfil | null>(CLAVE_PERFIL, null);
export const guardarPerfil = (p: Perfil) => Storage.setItemSync(CLAVE_PERFIL, JSON.stringify(p));
export const leerPlanes = () => leer<Plan[]>(CLAVE_PLANES, []);
export const leerChat = () => leer<Mensaje[]>(CLAVE_CHAT, []);
export const guardarChat = (m: Mensaje[]) => Storage.setItemSync(CLAVE_CHAT, JSON.stringify(m.slice(-MAX_CHAT)));

export const nuevoMensaje = (rol: Mensaje['rol'], texto: string): Mensaje => ({ id: Crypto.randomUUID(), rol, texto });

/** Semanas para llegar a la meta guardando `semanal` cada semana. */
export const semanasDe = (p: Pick<Plan, 'meta' | 'semanal'>) => Math.ceil(p.meta / p.semanal);

/**
 * Guarda lo que pidió Lukia (perfil, saldo y plan) y arma su mensaje con el gráfico o el plan.
 * Un gráfico y un plan por mensaje: si la IA manda más, se queda el primero.
 */
export function respuestaDeLukia(texto: string, acciones: Accion[]): Mensaje {
  const m = nuevoMensaje('l', texto);
  for (const a of acciones) {
    if (a.tipo === 'perfil') {
      if (a.saldo !== null) guardarSaldo(a.saldo);
      const p = { ...leerPerfil() };
      if (a.ahorro !== null) p.ahorro = a.ahorro;
      if (a.ingreso !== null) p.ingreso = a.ingreso;
      if (a.meta !== null) p.meta = a.meta;
      guardarPerfil(p);
    } else if (a.tipo === 'grafico') {
      m.grafico ??= a.grafico;
    } else if (!m.plan) {
      const { tipo: _, ...datos } = a;
      m.plan = { id: Crypto.randomUUID(), ...datos };
      Storage.setItemSync(CLAVE_PLANES, JSON.stringify([...leerPlanes(), m.plan].slice(-MAX_PLANES)));
    }
  }
  return m;
}

/** Saldo día por día de hoy a fin de mes al ritmo actual. Sin saldo, parte de lo que sobra del mes. */
export function proyeccion(alcance: Alcance, mes: { entradas: number; salidas: number }): number[] {
  const inicio = alcance.saldoHoy ?? mes.entradas - mes.salidas;
  return Array.from({ length: alcance.diasQueFaltan + 1 }, (_, k) => inicio - alcance.ritmo * k);
}

type Filas = { categoria: string; centimos: number }[];
const DIA_Y_MES = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long' });
const lista = (filas: Filas) =>
  filas.length ? filas.map((f) => `${f.categoria} ${formatearMonto(f.centimos)}`).join(', ') : 'nada';

/** El resumen que lee la IA (mensaje DATOS): solo cifras que calcula el celular. */
export function armarContexto(d: {
  hoy: Date;
  alcance: Alcance;
  mes: { entradas: number; salidas: number };
  perfil: Perfil | null;
  planes: Plan[];
  categorias: Filas;
  categoriasAntes: Filas;
}): string {
  const { perfil, alcance } = d;
  const datosPerfil = [
    perfil?.ahorro !== undefined && `tiene ahorrado ${formatearMonto(perfil.ahorro)}`,
    perfil?.ingreso !== undefined && `le entra ${formatearMonto(perfil.ingreso)} al mes`,
    perfil?.meta && `ahorra para ${perfil.meta}`,
  ].filter(Boolean);
  return [
    `hoy: ${DIA_Y_MES.format(d.hoy)}, faltan ${alcance.diasQueFaltan} días para fin de mes`,
    `perfil: ${datosPerfil.length ? datosPerfil.join(', ') : 'vacío'}`,
    `plata hoy: ${alcance.saldoHoy === null ? 'no la dijo' : formatearMonto(alcance.saldoHoy)}`,
    `este mes: entró ${formatearMonto(d.mes.entradas)}, salió ${formatearMonto(d.mes.salidas)}`,
    `gasta unos ${formatearMonto(alcance.ritmo)} al día`,
    `¿me alcanza?: ${alcance.mensaje}`,
    `gasto por categoría este mes: ${lista(d.categorias)}`,
    `gasto por categoría el mes pasado: ${lista(d.categoriasAntes)}`,
    `planes de ahorro: ${
      d.planes.length
        ? d.planes.map((p) => `${p.nombre} (meta ${formatearMonto(p.meta)}, ${formatearMonto(p.semanal)} por semana)`).join(', ')
        : 'ninguno'
    }`,
  ]
    .join('\n')
    .slice(0, MAX_CONTEXTO);
}

/** Lo que Lukia necesita saber de la plata del usuario ahora, leído de la base. */
export function datosDeHoy(hoy = new Date()) {
  const datos = datosAlcanza(hoy);
  const alcance = calcularAlcance(datos);
  return {
    alcance,
    mes: datos.mes,
    contexto: armarContexto({
      hoy,
      alcance,
      mes: datos.mes,
      perfil: leerPerfil(),
      planes: leerPlanes(),
      categorias: gastosPorCategoria(hoy),
      categoriasAntes: gastosPorCategoria(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)),
    }),
  };
}
