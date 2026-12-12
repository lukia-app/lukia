import { calcularAlcance } from "../src/alcanza";
import { gastosPorCategoria, guardarSaldo } from "../src/datos/db";
import {
  armarContexto,
  leerPerfil,
  leerPlanes,
  proyeccion,
  respuestaDeLukia,
  semanasDe,
} from "../src/lukia";

const mockKv = new Map<string, string>();
jest.mock("expo-sqlite/kv-store", () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => mockKv.set(k, v),
  },
}));
jest.mock("expo-crypto", () => ({ randomUUID: () => "id" }));
jest.mock("../src/datos/db", () => ({
  CLAVE_PERFIL: "lukia:perfil",
  CLAVE_PLANES: "lukia:planes",
  CLAVE_CHAT: "lukia:chat",
  guardarSaldo: jest.fn(),
  gastosPorCategoria: jest.fn(() => [{ categoria: "Salidas", centimos: 5000 }]),
}));

beforeEach(() => {
  mockKv.clear();
  jest.clearAllMocks();
});

test("Lukia guarda el perfil por partes, el saldo y un plan; el gráfico va en su mensaje", () => {
  expect(leerPerfil()).toEqual({});
  respuestaDeLukia("ok", [{ tipo: "perfil", saldo: 30_000, ingreso: 60_000 }]);
  expect(guardarSaldo).toHaveBeenCalledWith(30_000);
  const m = respuestaDeLukia("Mira", [
    { tipo: "perfil", meta: "una laptop" },
    { tipo: "grafico", grafico: "categorias" },
    { tipo: "grafico", grafico: "dias" },
    {
      tipo: "plan",
      nombre: "Laptop",
      meta: 120_000,
      semanal: 4000,
      recorte: "Salidas",
    },
  ]);
  expect(leerPerfil()).toEqual({ ingreso: 60_000, meta: "una laptop" });
  // el gráfico guarda los datos de ese momento
  expect(m).toMatchObject({
    rol: "l",
    texto: "Mira",
    grafico: {
      tipo: "categorias",
      categorias: [{ categoria: "Salidas", centimos: 5000 }],
    },
    plan: { nombre: "Laptop", semanal: 4000 },
  });
  expect(gastosPorCategoria).toHaveBeenCalledTimes(1);
  expect(leerPlanes()).toEqual([m.plan]);
  expect(semanasDe(m.plan!)).toBe(30);
});

test("un dato dañado en el celular no rompe a Lukia", () => {
  mockKv.set("lukia:planes", "{roto");
  expect(leerPlanes()).toEqual([]);
});

const base = {
  hoy: new Date(2026, 11, 28),
  gastoReciente: 14 * 1000,
  primerMovimiento: new Date(2026, 0, 1),
  mes: { entradas: 60_000, salidas: 50_000 },
};

test("la proyección baja al ritmo diario hasta fin de mes", () => {
  // sin saldo: parte de lo que sobra del mes y termina en el sobrante de "¿Me alcanza?"
  const sinSaldo = calcularAlcance({ ...base, saldo: null });
  const puntos = proyeccion(sinSaldo, base.mes);
  expect(puntos).toEqual([10_000, 9000, 8000, 7000]);
  expect(puntos.at(-1)).toBe(sinSaldo.sobrante);
  // con saldo: parte del saldo de hoy
  const conSaldo = calcularAlcance({
    ...base,
    saldo: { centimos: 2500, entradas: 0, salidas: 0 },
  });
  expect(proyeccion(conSaldo, base.mes)).toEqual([2500, 1500, 500, -500]);
});

test("el resumen para la IA lleva perfil, cifras del mes y planes", () => {
  const alcance = calcularAlcance({ ...base, saldo: null });
  const vacio = armarContexto({
    ...base,
    alcance,
    perfil: {},
    planes: [],
    categorias: [],
    categoriasAntes: [],
  });
  expect(vacio).toContain("perfil: vacío");
  expect(vacio).toContain("plata hoy: no la dijo");
  expect(vacio).toContain("planes de ahorro: ninguno");
  // si ya dijo su plata, la IA no vuelve a presentarse
  const soloSaldo = armarContexto({
    ...base,
    alcance: calcularAlcance({
      ...base,
      saldo: { centimos: 30_000, entradas: 0, salidas: 0 },
    }),
    perfil: {},
    planes: [],
    categorias: [],
    categoriasAntes: [],
  });
  expect(soloSaldo).toContain("perfil: ya dijo su plata de hoy");

  const lleno = armarContexto({
    ...base,
    alcance,
    perfil: { ahorro: 200_000, meta: "un viaje" },
    planes: [
      { id: "p", nombre: "Viaje", meta: 120_000, semanal: 4000, recorte: null },
    ],
    categorias: [{ categoria: "Salidas", centimos: 12_000 }],
    categoriasAntes: [],
  });
  expect(lleno).toContain(
    "perfil: tiene ahorrado S/ 2000.00, ahorra para un viaje",
  );
  expect(lleno).toContain("este mes: entró S/ 600.00, salió S/ 500.00");
  expect(lleno).toContain("gasto por categoría este mes: Salidas S/ 120.00");
  expect(lleno).toContain("Viaje (meta S/ 1200.00, S/ 40.00 por semana)");
  expect(lleno.length).toBeLessThanOrEqual(3000);
});
