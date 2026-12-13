import * as Crypto from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { calcularAlcance, type Alcance } from './alcanza';
import { agruparCategorias, mayorCategoria } from './categorias';
import {
  borrarSaldo, CLAVE_CHAT, CLAVE_CHATS, CLAVE_CONOCIDA, CLAVE_MODELO, CLAVE_PERFIL, CLAVE_PLANES, datosAlcanza, gastosPorCategoria, gastosPorDia, guardarSaldo,
  inicioDelMes, totalesDelMes, totalesPorMes,
} from './datos/db';
import { formatearMonto } from './montos';
import { MES } from './movimientos';

export type Grafico = 'categorias' | 'dias' | 'proyeccion' | 'meses';
export type Perfil = { ahorro?: number; ingreso?: number; meta?: string };
/** Lo que manda `/ia/chat` (server/src/chat.rs), ya revisado por el servidor. El perfil trae solo lo que dijo. */
export type Accion =
  | ({ tipo: 'perfil'; saldo?: number } & Perfil)
  | { tipo: 'grafico'; grafico: Grafico }
  | ({ tipo: 'plan' } & Omit<Plan, 'id'>)
  | { tipo: 'balance' }
  /** Lo que el usuario pidió olvidar; `plan` es el nombre, solo con `que: 'plan'`. */
  | { tipo: 'olvidar'; que: 'saldo' | 'ahorro' | 'ingreso' | 'meta' | 'plan' | 'planes'; plan?: string };
/** Un plan trae `semanal` o `mensual` (desde el 12/12; los de antes solo `semanal`). */
export type Plan = { id: string; nombre: string; meta: number; semanal?: number; mensual?: number; recorte: string | null };
type Filas = { categoria: string; centimos: number }[];
/** Los datos del gráfico cuando Lukia lo mostró: el chat guarda lo que se vio en ese momento. */
export type DatosGrafico =
  | { tipo: 'categorias'; categorias: Filas }
  | { tipo: 'dias'; dias: number[]; hoy: string }
  | { tipo: 'proyeccion'; puntos: number[]; conSaldo: boolean }
  | { tipo: 'meses'; meses: Mes[] };
export type Mes = { mes: string; entradas: number; salidas: number };
/** `archivo`: lo que salió del archivo que subió el usuario. `balance`: el mes (ISO del día 1) del balance para descargar. */
export type Mensaje = {
  id: string;
  rol: 'u' | 'l';
  texto: string;
  grafico?: DatosGrafico;
  plan?: Plan;
  balance?: string;
  archivo?: { nombre: string; texto: string };
};

const MAX_CHAT = 50; // mensajes que se guardan en el celular
export const MAX_ENVIADOS = 12; // los que van al servidor: su tope
const MAX_PLANES = 5;
const MAX_CONTEXTO = 3000; // tope del servidor

function leer<T>(clave: string, vacio: T): T {
  try {
    return JSON.parse(Storage.getItemSync(clave) ?? 'null') ?? vacio;
  } catch (e) {
    console.warn(`lukia: ${clave} dañado`, e);
    return vacio;
  }
}

export const leerPerfil = () => leer<Perfil>(CLAVE_PERFIL, {});
/** false hasta que termina (o salta) la primera conversación. */
export const yaConoceALukia = () => Storage.getItemSync(CLAVE_CONOCIDA) === 'si';
export const marcarConocida = () => Storage.setItemSync(CLAVE_CONOCIDA, 'si');
export const leerPlanes = () => leer<Plan[]>(CLAVE_PLANES, []);
export const leerChat = () => leer<Mensaje[]>(CLAVE_CHAT, []);
export const guardarChat = (m: Mensaje[]) => Storage.setItemSync(CLAVE_CHAT, JSON.stringify(m.slice(-MAX_CHAT)));

/** El modelo del chat. null: el gratis, con el candado de DeepSeek cerrado; con él abierto, el que eligió. */
export type Modelo = 'gratis' | 'deepseek' | null;
export function leerModelo(): Modelo {
  const m = Storage.getItemSync(CLAVE_MODELO);
  return m === 'gratis' || m === 'deepseek' ? m : null;
}
export const guardarModelo = (m: Modelo) => (m ? Storage.setItemSync(CLAVE_MODELO, m) : Storage.removeItemSync(CLAVE_MODELO));

const guardarPlanes = (p: Plan[]) => Storage.setItemSync(CLAVE_PLANES, JSON.stringify(p));

function olvidar({ que, plan }: Extract<Accion, { tipo: 'olvidar' }>) {
  if (que === 'saldo') return borrarSaldo();
  if (que === 'planes') return guardarPlanes([]);
  if (que === 'plan') {
    // el usuario lo nombra a su modo: "laptop" es el plan "Laptop nueva"
    const nombre = plan?.trim().toLowerCase();
    if (!nombre) return;
    return guardarPlanes(
      leerPlanes().filter((p) => {
        const suyo = p.nombre.toLowerCase();
        return !suyo.includes(nombre) && !nombre.includes(suyo);
      }),
    );
  }
  const { [que]: _, ...resto } = leerPerfil();
  Storage.setItemSync(CLAVE_PERFIL, JSON.stringify(resto));
}

/** Un chat anterior. `titulo`: lo primero que escribió el usuario; `fecha`: cuándo se dejó. */
export type Chat = { id: string; titulo: string; fecha: string; mensajes: Mensaje[] };
const MAX_CHATS = 20;
const MAX_TITULO = 60;
export const leerChats = () => leer<Chat[]>(CLAVE_CHATS, []);

/**
 * Deja el chat abierto entre los anteriores (si el usuario escribió algo) y abre `siguiente`, o uno nuevo si es null.
 * Devuelve los mensajes del chat que queda abierto.
 */
export function cambiarDeChat(siguiente: Chat | null, ahora = new Date()): Mensaje[] {
  const anteriores = leerChats().filter((c) => c.id !== siguiente?.id);
  const abierto = leerChat();
  const primero = abierto.find((m) => m.rol === 'u');
  if (primero) {
    // por letras y no por unidades de texto: cortar un emoji a la mitad deja un símbolo roto
    const titulo = Array.from(primero.texto).slice(0, MAX_TITULO).join('');
    anteriores.unshift({ id: Crypto.randomUUID(), titulo, fecha: ahora.toISOString(), mensajes: abierto });
  }
  Storage.setItemSync(CLAVE_CHATS, JSON.stringify(anteriores.slice(0, MAX_CHATS)));
  const mensajes = siguiente?.mensajes ?? [];
  guardarChat(mensajes);
  return mensajes;
}

/** Borra un chat anterior, o el abierto si es null, y los planes que Lukia armó en él. */
export function borrarChat(id: string | null): void {
  let borrado: Mensaje[];
  if (id === null) {
    borrado = leerChat();
    guardarChat([]);
  } else {
    const chats = leerChats();
    borrado = chats.find((c) => c.id === id)?.mensajes ?? [];
    Storage.setItemSync(CLAVE_CHATS, JSON.stringify(chats.filter((c) => c.id !== id)));
  }
  const suyos = new Set(borrado.flatMap((m) => (m.plan ? [m.plan.id] : [])));
  if (suyos.size) guardarPlanes(leerPlanes().filter((p) => !suyos.has(p.id)));
}

/** Qué tan lleno está el chat: Lukia solo ve los últimos MAX_ENVIADOS mensajes; en 1, ya no ve el inicio. */
export const llenadoDelChat = (mensajes: Mensaje[]) => Math.min(1, mensajes.length / MAX_ENVIADOS);

export const nuevoMensaje = (rol: Mensaje['rol'], texto: string): Mensaje => ({ id: Crypto.randomUUID(), rol, texto });

type Cuota = Pick<Plan, 'meta' | 'semanal' | 'mensual'>;
/** Cuánto guardar y cada cuánto. */
export const cuotaDe = (p: Cuota) =>
  p.mensual ? { monto: p.mensual, periodo: 'mes' as const } : { monto: p.semanal ?? p.meta, periodo: 'semana' as const };
/** Semanas o meses (según la cuota) para llegar a la meta. */
export const periodosDe = (p: Cuota) => Math.ceil(p.meta / cuotaDe(p).monto);

/**
 * Guarda lo que pidió Lukia (perfil, saldo y plan) y arma su mensaje con el gráfico o el plan.
 * Un gráfico y un plan por mensaje: si la IA manda más, se queda el primero.
 */
export function respuestaDeLukia(texto: string, acciones: Accion[]): Mensaje {
  const m = nuevoMensaje('l', texto);
  for (const a of acciones) {
    if (a.tipo === 'perfil') {
      const { tipo: _, saldo, ...datos } = a;
      if (saldo !== undefined) guardarSaldo(saldo);
      Storage.setItemSync(CLAVE_PERFIL, JSON.stringify({ ...leerPerfil(), ...datos }));
    } else if (a.tipo === 'grafico') {
      m.grafico ??= datosDeGrafico(a.grafico);
    } else if (a.tipo === 'balance') {
      const hoy = new Date();
      m.balance = inicioDelMes(hoy).toISOString();
    } else if (a.tipo === 'olvidar') {
      olvidar(a);
    } else if (!m.plan) {
      const { tipo: _, ...datos } = a;
      m.plan = { id: Crypto.randomUUID(), ...datos };
      guardarPlanes([...leerPlanes(), m.plan].slice(-MAX_PLANES));
    }
  }
  return m;
}

/** Lee de la base lo que dibuja el gráfico. Sin datos: categorías vacías, días en 0 o proyección sin puntos. */
export function datosDeGrafico(grafico: Grafico, hoy = new Date()): DatosGrafico {
  if (grafico === 'categorias') return { tipo: grafico, categorias: agruparCategorias(gastosPorCategoria(hoy)) };
  if (grafico === 'dias') return { tipo: grafico, dias: gastosPorDia(hoy), hoy: hoy.toISOString() };
  if (grafico === 'meses') return { tipo: grafico, meses: totalesPorMes(6, hoy) };
  const datos = datosAlcanza(hoy);
  const alcance = calcularAlcance(datos);
  return {
    tipo: grafico,
    puntos: alcance.estado === 'empezando' ? [] : proyeccion(alcance, datos.mes),
    conSaldo: alcance.saldoHoy !== null,
  };
}

/** Una frase que explica el gráfico con sus propios datos. `null` si no hay nada que explicar. */
export function explicacion(g: DatosGrafico): string | null {
  if (g.tipo === 'categorias') {
    const total = g.categorias.reduce((s, f) => s + f.centimos, 0);
    if (!total) return null;
    const mayor = mayorCategoria(g.categorias);
    return `Lo que más se lleva tu plata es ${mayor.categoria}: ${Math.round((mayor.centimos * 100) / total)}% de lo que gastaste este mes.`;
  }
  if (g.tipo === 'dias') {
    const hasta = new Date(g.hoy).getDate();
    const gastado = g.dias.slice(0, hasta).reduce((s, d) => s + d, 0);
    if (!gastado) return null;
    const mayor = Math.max(...g.dias);
    return `Tu día más caro fue el ${g.dias.indexOf(mayor) + 1} (${formatearMonto(mayor)}). En promedio gastas ${formatearMonto(Math.round(gastado / hasta))} al día.`;
  }
  if (g.tipo === 'meses') {
    if (g.meses.length < 2) return null;
    const [antes, ahora] = g.meses.slice(-2);
    const nombre = (m: Mes) => MES.format(new Date(m.mes)).toLowerCase();
    const diferencia = ahora.salidas - antes.salidas;
    return diferencia > 0
      ? `En ${nombre(ahora)} llevas gastado ${formatearMonto(diferencia)} más que en todo ${nombre(antes)}.`
      : `En ${nombre(ahora)} llevas gastado ${formatearMonto(-diferencia)} menos que en todo ${nombre(antes)}.`;
  }
  const final = g.puntos.at(-1);
  if (final === undefined) return null;
  const que = g.conSaldo ? 'te quedarían' : 'te sobrarían';
  return final >= 0
    ? `Si sigues gastando como hasta hoy, a fin de mes ${que} ${formatearMonto(final)}.`
    : `Si sigues gastando como hasta hoy, a fin de mes te faltarían ${formatearMonto(-final)}. Bájale un poco al gasto diario.`;
}

/** Cuánto lleva juntado el plan semana a semana (o mes a mes), en hasta `cortes` pasos hasta la meta. */
export function caminoDelPlan(p: Cuota, cortes = 4): { periodo: number; juntado: number }[] {
  const total = periodosDe(p);
  const pasos = Math.min(cortes, total);
  return Array.from({ length: pasos }, (_, i) => {
    const periodo = Math.ceil((total * (i + 1)) / pasos);
    return { periodo, juntado: Math.min(p.meta, periodo * cuotaDe(p).monto) };
  });
}

/** Saldo día por día de hoy a fin de mes al ritmo actual. Sin saldo, parte de lo que sobra del mes. */
export function proyeccion(alcance: Alcance, mes: { entradas: number; salidas: number }): number[] {
  const inicio = alcance.saldoHoy ?? mes.entradas - mes.salidas;
  return Array.from({ length: alcance.diasQueFaltan + 1 }, (_, k) => inicio - (k && alcance.porPagar) - alcance.ritmo * k);
}

const DIA_Y_MES = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long' });
const lista = (filas: Filas) =>
  filas.length ? filas.map((f) => `${f.categoria} ${formatearMonto(f.centimos)}`).join(', ') : 'nada';

/**
 * Lo que Lukia necesita para armar el plan: cuando no falta nada, lo avisa y lo arma.
 * Una meta sin monto ("un viaje") no basta: el plan necesita cuánto juntar.
 */
export function faltaContar(perfil: Perfil, conSaldo: boolean, conPlan: boolean): string[] {
  return [
    !conSaldo && 'cuánta plata tiene hoy',
    perfil.ahorro === undefined && 'cuánto tiene ahorrado',
    perfil.ingreso === undefined && 'cuánto le entra al mes',
    // con un plan ya armado, la meta y su monto ya están
    !conPlan &&
      (!perfil.meta ? 'para qué ahorra y cuánto necesita' : !/\d/.test(perfil.meta) && `cuánto necesita para ${perfil.meta}`),
  ].filter((f): f is string => !!f);
}

/** El resumen que lee la IA (mensaje DATOS): solo cifras que calcula el celular. */
export function armarContexto(d: {
  hoy: Date;
  alcance: Alcance;
  mes: { entradas: number; salidas: number };
  perfil: Perfil;
  planes: Plan[];
  categorias: Filas;
  categoriasAntes: Filas;
  mesAntes: { entradas: number; salidas: number };
  primeraVez: boolean;
}): string {
  const { perfil, alcance } = d;
  const faltan = faltaContar(perfil, alcance.saldoHoy !== null, d.planes.length > 0);
  const datosPerfil = [
    perfil.ahorro !== undefined && `tiene ahorrado ${formatearMonto(perfil.ahorro)}`,
    perfil.ingreso !== undefined && `le entra ${formatearMonto(perfil.ingreso)} al mes`,
    perfil.meta && `ahorra para ${perfil.meta}`,
  ].filter(Boolean);
  return [
    `primera conversación: ${d.primeraVez ? 'sí' : 'no'}`,
    `le falta contarte: ${faltan.length ? faltan.join(', ') : 'nada'}`,
    `hoy: ${DIA_Y_MES.format(d.hoy)}, faltan ${alcance.diasQueFaltan} días para fin de mes`,
    `perfil: ${datosPerfil.length ? datosPerfil.join(', ') : 'vacío'}`,
    `plata hoy: ${alcance.saldoHoy === null ? 'no la dijo' : formatearMonto(alcance.saldoHoy)}`,
    `este mes: entró ${formatearMonto(d.mes.entradas)}, salió ${formatearMonto(d.mes.salidas)}`,
    `gasta unos ${formatearMonto(alcance.ritmo)} al día, sin contar pagos fijos`,
    // solo el total: el nombre puede ser de una persona y no sale del celular
    `pagos fijos que le faltan este mes: ${formatearMonto(alcance.porPagar)}`,
    `¿me alcanza?: ${alcance.mensaje}`,
    `gasto por categoría este mes: ${lista(d.categorias)}`,
    `el mes pasado: entró ${formatearMonto(d.mesAntes.entradas)}, salió ${formatearMonto(d.mesAntes.salidas)}`,
    `gasto por categoría el mes pasado: ${lista(d.categoriasAntes)}`,
    `planes de ahorro: ${
      d.planes.length
        ? d.planes
            .map((p) => {
              const { monto, periodo } = cuotaDe(p);
              return `${p.nombre} (meta ${formatearMonto(p.meta)}, ${formatearMonto(monto)} por ${periodo})`;
            })
            .join(', ')
        : 'ninguno'
    }`,
  ]
    .join('\n')
    .slice(0, MAX_CONTEXTO);
}

/** El resumen para la IA con la plata del usuario de hoy, leído de la base. */
export function contextoDeHoy(primeraVez: boolean, hoy = new Date()): string {
  const datos = datosAlcanza(hoy);
  return armarContexto({
    hoy,
    alcance: calcularAlcance(datos),
    mes: datos.mes,
    perfil: leerPerfil(),
    planes: leerPlanes(),
    categorias: gastosPorCategoria(hoy),
    categoriasAntes: gastosPorCategoria(inicioDelMes(hoy, -1)),
    mesAntes: totalesDelMes(inicioDelMes(hoy, -1)),
    primeraVez,
  });
}

/**
 * Los mensajes como viajan a `/ia/chat`. Los de Lukia llevan al final qué gráfico mostró, para que pueda elegir
 * otro si se lo piden (el servidor quita la marca si la copia). Va también el último archivo que subió el usuario.
 */
export function paraEnviar(conversacion: Mensaje[]): { mensajes: { rol: Mensaje['rol']; texto: string }[]; archivo?: string } {
  const ultimos = conversacion.slice(-MAX_ENVIADOS);
  const archivo = ultimos.findLast((m) => m.archivo)?.archivo?.texto;
  return {
    mensajes: ultimos.map(({ rol, texto, grafico }) => ({ rol, texto: grafico ? `${texto} [gráfico: ${grafico.tipo}]` : texto })),
    ...(archivo && { archivo }),
  };
}

/** Lo que se va mostrando mientras Lukia responde, según lo que se le pidió (ver `Esperando`). */
export function pasosDeEspera(texto: string, conArchivo = false): string[] {
  const t = texto.toLowerCase();
  if (conArchivo) return ['Leyendo tu archivo…', 'Buscando los montos y las fechas…', 'Armando mi respuesta…'];
  const pasos = ['Pensando…', 'Revisando tus gastos…'];
  if (/plan|ahorr|juntar/.test(t)) pasos.push('Haciendo las cuentas de tu plan…');
  else if (/balance|reporte|excel|archivo|descarg/.test(t)) pasos.push('Armando tu balance…');
  else if (/gr[aá]fic|gasto|gasté|mes|d[ií]a/.test(t)) pasos.push('Armando el gráfico…');
  return [...pasos, 'Escribiendo…'];
}
