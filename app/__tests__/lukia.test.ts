import { calcularAlcance } from '../src/alcanza';
import { gastosPorCategoria, guardarSaldo } from '../src/datos/db';
import {
  armarContexto, caminoDelPlan, explicacion, faltaContar, leerPerfil, leerPlanes, proyeccion, respuestaDeLukia, semanasDe,
} from '../src/lukia';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('../src/datos/db', () => ({
  CLAVE_PERFIL: 'lukia:perfil', CLAVE_PLANES: 'lukia:planes', CLAVE_CHAT: 'lukia:chat', guardarSaldo: jest.fn(),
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
  expect(semanasDe(m.plan!)).toBe(30);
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
    ...base, alcance, perfil: {}, planes: [], categorias: [], categoriasAntes: [], primeraVez: true,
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
    planes: [], categorias: [], categoriasAntes: [], primeraVez: true,
  });
  expect(completo).toContain('le falta contarte: nada');

  const lleno = armarContexto({
    ...base,
    alcance,
    perfil: { ahorro: 200_000, meta: 'un viaje' },
    planes: [{ id: 'p', nombre: 'Viaje', meta: 120_000, semanal: 4000, recorte: null }],
    categorias: [{ categoria: 'Salidas', centimos: 12_000 }],
    categoriasAntes: [],
    primeraVez: false,
  });
  expect(lleno).toContain('primera conversación: no');
  expect(lleno).toContain('perfil: tiene ahorrado S/ 2000.00, ahorra para un viaje');
  expect(lleno).toContain('este mes: entró S/ 600.00, salió S/ 500.00');
  expect(lleno).toContain('gasto por categoría este mes: Salidas S/ 120.00');
  expect(lleno).toContain('Viaje (meta S/ 1200.00, S/ 40.00 por semana)');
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
    { semana: 8, juntado: 32_000 },
    { semana: 15, juntado: 60_000 },
    { semana: 23, juntado: 92_000 },
    { semana: 30, juntado: 120_000 },
  ]);
  // meta corta: menos barras que semanas, y la última nunca pasa la meta
  expect(caminoDelPlan({ meta: 1000, semanal: 600 })).toEqual([
    { semana: 1, juntado: 600 },
    { semana: 2, juntado: 1000 },
  ]);
});

test('lo que falta contar: una meta sin monto no basta y un cero sí cuenta', () => {
  expect(faltaContar({ ahorro: 0, ingreso: 60_000, meta: 'un viaje' }, true, false)).toEqual(['cuánto necesita para un viaje']);
  expect(faltaContar({ ahorro: 0, ingreso: 60_000, meta: 'un viaje de 1500' }, true, false)).toEqual([]);
  expect(faltaContar({}, false, false)).toHaveLength(4);
  // con un plan armado, la meta ya está
  expect(faltaContar({ ahorro: 0, ingreso: 60_000 }, true, true)).toEqual([]);
});
