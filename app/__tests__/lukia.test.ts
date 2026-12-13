import { calcularAlcance } from '../src/alcanza';
import { gastosPorCategoria, guardarSaldo } from '../src/datos/db';
import {
  armarContexto, borrarChat, cambiarDeChat, llenadoDelChat, caminoDelPlan, explicacion, guardarChat, leerChat, leerChats, nuevoMensaje, faltaContar, leerPerfil, leerPlanes, proyeccion, respuestaDeLukia, periodosDe, paraEnviar, pasosDeEspera,
} from '../src/lukia';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'id') }));
jest.mock('../src/datos/db', () => ({
  CLAVE_PERFIL: 'lukia:perfil', CLAVE_PLANES: 'lukia:planes', CLAVE_CHAT: 'lukia:chat', CLAVE_CHATS: 'lukia:chats', guardarSaldo: jest.fn(), borrarSaldo: jest.fn(),
  gastosPorCategoria: jest.fn(() => [{ categoria: 'Salidas', centimos: 5000 }]),
}));

beforeEach(() => {
  mockKv.clear();
  jest.clearAllMocks();
});

test('Lukia guarda el perfil por partes, el saldo y un plan; el gráfico va en su mensaje', () => {
  expect(leerPerfil()).toEqual({});
  respuestaDeLukia('ok', [{ tipo: 'perfil', saldo: 30_000, ingreso: 60_000 }]);
  expect(guardarSaldo).toHaveBeenCalledWith(30_000);
  const m = respuestaDeLukia('Mira', [
    { tipo: 'perfil', meta: 'una laptop' },
    { tipo: 'grafico', grafico: 'categorias' },
    { tipo: 'grafico', grafico: 'dias' },
    { tipo: 'plan', nombre: 'Laptop', meta: 120_000, semanal: 4000, recorte: 'Salidas' },
  ]);
  expect(leerPerfil()).toEqual({ ingreso: 60_000, meta: 'una laptop' });
  // el gráfico guarda los datos de ese momento
  expect(m).toMatchObject({
    rol: 'l', texto: 'Mira', grafico: { tipo: 'categorias', categorias: [{ categoria: 'Salidas', centimos: 5000 }] },
    plan: { nombre: 'Laptop', semanal: 4000 },
  });
  expect(gastosPorCategoria).toHaveBeenCalledTimes(1);
  expect(leerPlanes()).toEqual([m.plan]);
  expect(periodosDe(m.plan!)).toBe(30);
});

test('un dato dañado en el celular no rompe a Lukia', () => {
  mockKv.set('lukia:planes', '{roto');
  expect(leerPlanes()).toEqual([]);
});

const base = {
  hoy: new Date(2026, 11, 28),
  gastoReciente: 14 * 1000,
  primerMovimiento: new Date(2026, 0, 1),
  mes: { entradas: 60_000, salidas: 50_000 },
};

test('la proyección baja al ritmo diario hasta fin de mes', () => {
  // sin saldo: parte de lo que sobra del mes y termina en el sobrante de "¿Me alcanza?"
  const sinSaldo = calcularAlcance({ ...base, saldo: null });
  const puntos = proyeccion(sinSaldo, base.mes);
  expect(puntos).toEqual([10_000, 9000, 8000, 7000]);
  expect(puntos.at(-1)).toBe(sinSaldo.sobrante);
  // con saldo: parte del saldo de hoy
  const conSaldo = calcularAlcance({ ...base, saldo: { centimos: 2500, entradas: 0, salidas: 0 } });
  expect(proyeccion(conSaldo, base.mes)).toEqual([2500, 1500, 500, -500]);
});

test('el resumen para la IA lleva perfil, cifras del mes y planes', () => {
  const alcance = calcularAlcance({ ...base, saldo: null });
  const vacio = armarContexto({
    ...base, alcance, perfil: {}, planes: [], categorias: [], categoriasAntes: [], mesAntes: { entradas: 0, salidas: 0 }, primeraVez: true,
  });
  expect(vacio).toContain('primera conversación: sí');
  expect(vacio).toContain(
    'le falta contarte: cuánta plata tiene hoy, cuánto tiene ahorrado, cuánto le entra al mes, para qué ahorra y cuánto necesita',
  );
  expect(vacio).toContain('perfil: vacío');
  expect(vacio).toContain('plata hoy: no la dijo');
  expect(vacio).toContain('planes de ahorro: ninguno');
  // con todo contado, Lukia ya puede armar el plan
  const conSaldo = calcularAlcance({ ...base, saldo: { centimos: 30_000, entradas: 0, salidas: 0 } });
  const completo = armarContexto({
    ...base, alcance: conSaldo, perfil: { ahorro: 0, ingreso: 60_000, meta: 'laptop de 3000' },
    planes: [], categorias: [], categoriasAntes: [], mesAntes: { entradas: 0, salidas: 0 }, primeraVez: true,
  });
  expect(completo).toContain('le falta contarte: nada');

  const lleno = armarContexto({
    ...base,
    alcance,
    perfil: { ahorro: 200_000, meta: 'un viaje' },
    planes: [{ id: 'p', nombre: 'Viaje', meta: 120_000, semanal: 4000, recorte: null }],
    categorias: [{ categoria: 'Salidas', centimos: 12_000 }],
    categoriasAntes: [],
    mesAntes: { entradas: 90_000, salidas: 70_000 },
    primeraVez: false,
  });
  expect(lleno).toContain('primera conversación: no');
  expect(lleno).toContain('perfil: tiene ahorrado S/ 2,000.00, ahorra para un viaje');
  expect(lleno).toContain('este mes: entró S/ 600.00, salió S/ 500.00');
  expect(lleno).toContain('gasto por categoría este mes: Salidas S/ 120.00');
  expect(lleno).toContain('Viaje (meta S/ 1,200.00, S/ 40.00 por semana)');
  expect(lleno).toContain('el mes pasado: entró S/ 900.00, salió S/ 700.00');
  expect(lleno.length).toBeLessThanOrEqual(3000);
});

test('cada gráfico trae una frase que lo explica con sus datos', () => {
  const categorias = [
    { categoria: 'Comida y menú', centimos: 6000 },
    { categoria: 'Pasajes', centimos: 4000 },
  ];
  expect(explicacion({ tipo: 'categorias', categorias })).toBe(
    'Lo que más se lleva tu plata es Comida y menú: 60% de lo que gastaste este mes.',
  );
  expect(explicacion({ tipo: 'categorias', categorias: [] })).toBeNull();
  const dias = [1000, 3000, 2000, 0, 0];
  expect(explicacion({ tipo: 'dias', dias, hoy: new Date(2026, 11, 3).toISOString() })).toBe(
    'Tu día más caro fue el 2 (S/ 30.00). En promedio gastas S/ 20.00 al día.',
  );
  expect(explicacion({ tipo: 'proyeccion', puntos: [5000, 2500], conSaldo: true })).toBe(
    'Si sigues gastando como hasta hoy, a fin de mes te quedarían S/ 25.00.',
  );
  expect(explicacion({ tipo: 'proyeccion', puntos: [500, -1500], conSaldo: false })).toMatch(/te faltarían S\/ 15.00/);
  expect(explicacion({ tipo: 'proyeccion', puntos: [], conSaldo: false })).toBeNull();
});

test('el camino del plan llega a la meta en la última semana', () => {
  expect(caminoDelPlan({ meta: 120_000, semanal: 4000 })).toEqual([
    { periodo: 8, juntado: 32_000 },
    { periodo: 15, juntado: 60_000 },
    { periodo: 23, juntado: 92_000 },
    { periodo: 30, juntado: 120_000 },
  ]);
  // meta corta: menos barras que semanas, y la última nunca pasa la meta
  expect(caminoDelPlan({ meta: 1000, semanal: 600 })).toEqual([
    { periodo: 1, juntado: 600 },
    { periodo: 2, juntado: 1000 },
  ]);
  // un plan mensual cuenta en meses
  expect(caminoDelPlan({ meta: 90_000, mensual: 30_000 })).toEqual([
    { periodo: 1, juntado: 30_000 },
    { periodo: 2, juntado: 60_000 },
    { periodo: 3, juntado: 90_000 },
  ]);
  expect(periodosDe({ meta: 100_000, mensual: 30_000 })).toBe(4);
});

test('lo que falta contar: una meta sin monto no basta y un cero sí cuenta', () => {
  expect(faltaContar({ ahorro: 0, ingreso: 60_000, meta: 'un viaje' }, true, false)).toEqual(['cuánto necesita para un viaje']);
  expect(faltaContar({ ahorro: 0, ingreso: 60_000, meta: 'un viaje de 1500' }, true, false)).toEqual([]);
  expect(faltaContar({}, false, false)).toHaveLength(4);
  // con un plan armado, la meta ya está
  expect(faltaContar({ ahorro: 0, ingreso: 60_000 }, true, true)).toEqual([]);
});

test('el gráfico mes a mes compara lo gastado con el mes pasado', () => {
  const meses = [
    { mes: new Date(2026, 10, 1).toISOString(), entradas: 80_000, salidas: 50_000 },
    { mes: new Date(2026, 11, 1).toISOString(), entradas: 60_000, salidas: 65_000 },
  ];
  expect(explicacion({ tipo: 'meses', meses })).toBe('En diciembre llevas gastado S/ 150.00 más que en todo noviembre.');
  expect(explicacion({ tipo: 'meses', meses: meses.slice(1) })).toBeNull();
});

test('lo que viaja al chat: marca el gráfico que mostró Lukia y lleva el último archivo', () => {
  const r = paraEnviar([
    { id: '1', rol: 'u', texto: 'mi estado', archivo: { nombre: 'a.pdf', texto: 'CONSUMO 50.00' } },
    { id: '2', rol: 'l', texto: 'Mira', grafico: { tipo: 'categorias', categorias: [] } },
    { id: '3', rol: 'u', texto: 'otro gráfico' },
  ]);
  expect(r.mensajes).toEqual([
    { rol: 'u', texto: 'mi estado' },
    { rol: 'l', texto: 'Mira [gráfico: categorias]' },
    { rol: 'u', texto: 'otro gráfico' },
  ]);
  expect(r.archivo).toBe('CONSUMO 50.00');
  expect(paraEnviar([{ id: '1', rol: 'u', texto: 'hola' }])).not.toHaveProperty('archivo');
});

test('los pasos de espera siguen a lo que se pidió', () => {
  expect(pasosDeEspera('¿en qué gasto más?')).toContain('Armando el gráfico…');
  expect(pasosDeEspera('ármame un plan')).toContain('Haciendo las cuentas de tu plan…');
  expect(pasosDeEspera('quiero mi balance en excel')).toContain('Armando tu balance…');
  expect(pasosDeEspera('hola', true)[0]).toBe('Leyendo tu archivo…');
});

test('Nuevo chat guarda el abierto y se puede volver a abrir; uno sin mensajes del usuario no se guarda', () => {
  const crypto = jest.requireMock('expo-crypto');
  const saludo = nuevoMensaje('l', 'Hola');
  guardarChat([saludo]);
  expect(cambiarDeChat(null)).toEqual([]);
  expect(leerChats()).toEqual([]); // solo el saludo: no vale la pena guardarlo

  // el título no corta el emoji a la mitad
  const largo = `${'a'.repeat(59)}🙂 y más`;
  guardarChat([saludo, nuevoMensaje('u', largo)]);
  crypto.randomUUID.mockReturnValueOnce('c1');
  cambiarDeChat(null, new Date('2026-12-12T15:00:00Z'));
  const [chat] = leerChats();
  expect(chat).toMatchObject({ id: 'c1', titulo: `${'a'.repeat(59)}🙂`, fecha: '2026-12-12T15:00:00.000Z' });
  expect(leerChat()).toEqual([]);

  // abrir el anterior: el abierto pasa a la lista y el elegido sale de ella
  guardarChat([nuevoMensaje('u', 'otro tema')]);
  crypto.randomUUID.mockReturnValueOnce('c2');
  expect(cambiarDeChat(chat)).toEqual(chat.mensajes);
  expect(leerChat()).toEqual(chat.mensajes);
  expect(leerChats().map((c) => [c.id, c.titulo])).toEqual([['c2', 'otro tema']]);
});

test('borrar un chat borra los planes que Lukia armó en él, y solo esos', () => {
  const crypto = jest.requireMock('expo-crypto');
  crypto.randomUUID.mockReturnValueOnce('m1').mockReturnValueOnce('p1');
  const conPlan = respuestaDeLukia('Ahí va', [{ tipo: 'plan', nombre: 'Laptop', meta: 120_000, semanal: 4000, recorte: null }]);
  guardarChat([nuevoMensaje('u', 'plan laptop'), conPlan]);
  crypto.randomUUID.mockReturnValueOnce('c1');
  cambiarDeChat(null);
  crypto.randomUUID.mockReturnValueOnce('m2').mockReturnValueOnce('p2');
  const otro = respuestaDeLukia('Otro', [{ tipo: 'plan', nombre: 'Viaje', meta: 50_000, semanal: 2000, recorte: null }]);
  guardarChat([nuevoMensaje('u', 'plan viaje'), otro]);
  expect(leerPlanes().map((p) => p.id)).toEqual(['p1', 'p2']);

  borrarChat('c1');
  expect(leerChats()).toEqual([]);
  expect(leerPlanes().map((p) => p.id)).toEqual(['p2']);
  borrarChat(null); // el abierto
  expect(leerChat()).toEqual([]);
  expect(leerPlanes()).toEqual([]);
});

test('olvidar borra solo lo que el usuario pidió', () => {
  const { borrarSaldo } = jest.requireMock('../src/datos/db');
  respuestaDeLukia('ok', [{ tipo: 'perfil', ingreso: 60_000, ahorro: 10_000, meta: 'laptop' }]);
  respuestaDeLukia('ok', [{ tipo: 'plan', nombre: 'Laptop nueva', meta: 120_000, semanal: 4000, recorte: null }]);
  respuestaDeLukia('ok', [{ tipo: 'plan', nombre: 'Viaje', meta: 50_000, semanal: 2000, recorte: null }]);
  const m = respuestaDeLukia('Listo', [
    { tipo: 'olvidar', que: 'ingreso' },
    { tipo: 'olvidar', que: 'plan', plan: 'laptop' }, // lo nombra a su modo
    { tipo: 'olvidar', que: 'saldo' },
  ]);
  expect(m.plan).toBeUndefined(); // olvidar no se dibuja como plan
  expect(leerPerfil()).toEqual({ ahorro: 10_000, meta: 'laptop' });
  expect(leerPlanes().map((p) => p.nombre)).toEqual(['Viaje']);
  expect(borrarSaldo).toHaveBeenCalled();
  respuestaDeLukia('Listo', [{ tipo: 'olvidar', que: 'planes' }]);
  expect(leerPlanes()).toEqual([]);
});

test('llenadoDelChat llega a 1 cuando Lukia ya no ve el inicio', () => {
  const muchos = (n: number) => Array.from({ length: n }, () => nuevoMensaje('u', 'hola'));
  expect(llenadoDelChat(muchos(20))).toBe(0.5);
  expect(llenadoDelChat(muchos(50))).toBe(1);
});
