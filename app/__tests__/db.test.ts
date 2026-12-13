import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import {
  aplicarSync, borrarMovimiento, totalesDesde, gastosPorDia, gastosViejosAFilas, guardarAvisos, guardarMovimiento, guardarSaldo, importarGastosViejos, leerSaldo,
  limpiarDatosLocales, migrar, type FilaSync,
} from '../src/datos/db';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: jest.fn(), setItemSync: jest.fn(), removeItemSync: jest.fn() } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id-1' }));

const id = () => 'id';

test('convierte los gastos de la versión 1.0', () => {
  const texto = JSON.stringify([{ centimos: 850, descripcion: 'Menú', fecha: Date.UTC(2026, 10, 28, 18) }]);
  expect(gastosViejosAFilas(texto, id)).toEqual([
    ['id', 850, 'Menú', '2026-11-28T18:00:00.000Z', '2026-11-28T18:00:00.000Z'],
  ]);
});

test('distingue lo ilegible (null) de las entradas sueltas inválidas', () => {
  expect(gastosViejosAFilas(null, id)).toEqual([]);
  expect(gastosViejosAFilas('{roto', id)).toBeNull();
  expect(gastosViejosAFilas('{"a":1}', id)).toBeNull();
  const mezcla = JSON.stringify([{ centimos: 0, descripcion: 'x', fecha: 1 }, { centimos: 100, descripcion: 'ok', fecha: 0 }, null]);
  expect(gastosViejosAFilas(mezcla, id)).toHaveLength(1);
  // fuera de los límites del servidor: se salta o se recorta para no trabar la sincronización
  const grandes = JSON.stringify([{ centimos: 2 ** 31, descripcion: 'x', fecha: 0 }, { centimos: 1, descripcion: 'y'.repeat(600), fecha: 0 }]);
  const filas = gastosViejosAFilas(grandes, id)!;
  expect(filas).toHaveLength(1);
  expect(filas[0][2]).toHaveLength(500);
});

function dbFalsa(version: number, yaImportado = false) {
  const sql: string[] = [];
  return {
    sql,
    getFirstSync: (s: string) => (s.startsWith('PRAGMA') ? { user_version: version } : yaImportado ? { 1: 1 } : null),
    withTransactionSync: (fn: () => void) => fn(),
    execSync: (s: string) => sql.push(s),
    runSync: (s: string) => sql.push(s.trim()),
  };
}

test('migrar crea las tablas una sola vez', () => {
  const nueva = dbFalsa(0);
  migrar(nueva as never);
  expect(nueva.sql[0]).toContain('CREATE TABLE movimientos');
  expect(nueva.sql).toContain('CREATE TABLE pases_propios (fecha TEXT NOT NULL, centimos INTEGER NOT NULL);');
  expect(nueva.sql.at(-1)).toBe('PRAGMA user_version = 3');

  const alDia = dbFalsa(3);
  migrar(alDia as never);
  expect(alDia.sql).toEqual([]);
});

test('importa lo viejo una sola vez y no marca nada si está dañado', () => {
  const viejo = JSON.stringify([{ centimos: 100, descripcion: 'a', fecha: 0 }]);
  jest.mocked(Storage.getItemSync).mockReturnValue(viejo);
  const primera = dbFalsa(1);
  importarGastosViejos(primera as never);
  expect(primera.sql.filter((s) => s.startsWith('INSERT'))).toHaveLength(1);

  const segunda = dbFalsa(1, true);
  importarGastosViejos(segunda as never);
  expect(segunda.sql).toEqual([]);

  jest.mocked(Storage.getItemSync).mockReturnValue('{roto');
  const danada = dbFalsa(1);
  importarGastosViejos(danada as never);
  expect(danada.sql).toEqual([]);
});

// db() abre la base una sola vez: todas las pruebas de abajo comparten esta
const abierta = { ...dbFalsa(1, true), getAllSync: (): unknown[] => [], llamadas: [] as unknown[][] };
abierta.runSync = ((s: string, ...args: unknown[]) => {
  abierta.llamadas.push([s.trim().split(/\s+/)[0], ...args]);
  return { changes: 1 };
}) as never;

describe('con la base abierta', () => {
  beforeAll(() => jest.mocked(openDatabaseSync).mockReturnValue(abierta as never));
  beforeEach(() => {
    abierta.sql.length = 0;
    abierta.llamadas.length = 0;
  });

  const fila: FilaSync = {
    id: 'a', tipo: 'gasto', centimos: 850, categoria: 'Salidas', metodo: 'yape', origen: 'notificacion',
    comercio: null, nota: null, fecha: '2026-12-01T17:00:00Z', huella: null, actualizado_en: '2026-12-01T18:00:00.5Z',
    borrado: true,
  };

  test('aplicarSync marca solo lo no editado y guarda las fechas como toISOString', () => {
    // la fila que llegó más la limpieza de repetidos (esta base falsa siempre responde 1 cambio)
    expect(aplicarSync([{ ...fila, actualizado_en: 'x' }], [fila])).toBe(2);
    expect(abierta.llamadas[0]).toEqual(['UPDATE', 'a', 'x']);
    expect(abierta.llamadas[1]).toEqual([
      'INSERT', 'a', 'gasto', 850, 'Salidas', 'yape', 'notificacion', null, null,
      '2026-12-01T17:00:00.000Z', null, '2026-12-01T18:00:00.500Z', 1,
    ]);
  });

  test('borrarMovimiento lo marca borrado y pendiente de subir, sin quitarlo', () => {
    borrarMovimiento('a');
    const [orden, actualizado, id] = abierta.llamadas[0];
    expect([orden, id]).toEqual(['UPDATE', 'a']);
    expect(Date.now() - Date.parse(actualizado as string)).toBeLessThan(5000);
  });

  test('guardarMovimiento inserta con id nuevo, fecha de ahora y pendiente de subir', () => {
    const id = guardarMovimiento({
      tipo: 'gasto', centimos: 800, categoria: 'Otros', metodo: 'efectivo', origen: 'frase', comercio: null, nota: 'Menú',
      contraparte: null, por_revisar: 1,
    });
    expect(id).toBe('id-1');
    const [orden, ...valores] = abierta.llamadas[0];
    expect(orden).toBe('INSERT');
    expect(valores.slice(0, 9)).toEqual(['id-1', 'gasto', 800, 'Otros', 'efectivo', 'frase', null, 'Menú', null]);
    expect(valores[10]).toBeNull(); // sin huella
    expect(valores[9]).toBe(valores[11]); // fecha = actualizado_en
    expect(Date.now() - Date.parse(valores[9] as string)).toBeLessThan(5000);
    expect(valores[12]).toBe(1);
  });

  test('guardarAvisos guarda el aviso nuevo con su fecha y huella, y se salta el repetido de otra app', () => {
    const aviso = { app: 'com.bcp.bank.bcp', titulo: 'Consumo', texto: '…', hora: Date.UTC(2026, 11, 9, 15) };
    const leido = { tipo: 'gasto' as const, centimos: 2550, metodo: 'tarjeta' as const, comercio: 'TAMBO', contraparte: null, dudoso: false };
    const antes = abierta.getFirstSync;
    const runAntes = abierta.runSync;
    abierta.runSync = ((sql: string, ...args: unknown[]) => {
      abierta.llamadas.push([sql.trim().split(/\s+/)[0], ...args]);
      return { changes: 1 };
    }) as never;
    abierta.getFirstSync = (() => null) as never;
    expect(guardarAvisos([{ huella: 'h1', aviso, leido }], 'ANA')).toBe(1);
    expect(abierta.llamadas[1]).toEqual([
      'INSERT', 'id-1', 'gasto', 2550, 'Comida y menú', 'tarjeta', 'notificacion', 'TAMBO', null, null,
      '2026-12-09T15:00:00.000Z', 'com.bcp.bank.bcp:h1', expect.any(String), 0,
    ]);
    abierta.getFirstSync = (() => ({ 1: 1 })) as never; // ya hay uno igual de otra app
    expect(guardarAvisos([{ huella: 'h2', aviso, leido }], 'ANA')).toBe(0);
    abierta.getFirstSync = (() => null) as never;

    // una salida a tu nombre es un pase: se borra su entrada si ya llegó y se anota aparte, sin guardar gasto
    abierta.llamadas.length = 0;
    expect(guardarAvisos([{ huella: 'h3', aviso, leido: { ...leido, contraparte: 'Ana Pér' } }], 'ANA')).toBe(0);
    expect(abierta.llamadas.map((l) => l[0])).toEqual(['INSERT', 'UPDATE', 'INSERT']);
    expect(abierta.llamadas.at(-1)).toEqual(['INSERT', '2026-12-09T15:00:00.000Z', 2550]);
    // sin saber tu nombre no se toma como pase: se guarda
    expect(guardarAvisos([{ huella: 'h4', aviso, leido: { ...leido, contraparte: 'Ana Pér' } }], null)).toBe(1);
    // una salida a otra persona tampoco
    expect(guardarAvisos([{ huella: 'h5', aviso, leido: { ...leido, contraparte: 'JUAN PEREZ' } }], 'ANA')).toBe(1);

    // la entrada de un pase ya anotado (o el mismo pase avisado por otra app) no se guarda
    const sql: string[] = [];
    abierta.getFirstSync = ((q: string) => (sql.push(q), q.includes('pases_propios') ? { 1: 1 } : null)) as never;
    expect(guardarAvisos([{ huella: 'h6', aviso, leido: { ...leido, tipo: 'ingreso' } }], 'ANA')).toBe(0);
    expect(guardarAvisos([{ huella: 'h7', aviso, leido: { ...leido, contraparte: 'ANA PER' } }], 'ANA')).toBe(0);
    expect(sql.filter((q) => q.includes('pases_propios'))).toHaveLength(2);
    abierta.getFirstSync = antes;
    abierta.runSync = runAntes;
  });

  test('totalesDesde sin fin cuenta lo de hoy: SQLite compara las fechas como texto', () => {
    const args: string[] = [];
    const antes = abierta.getFirstSync;
    abierta.getFirstSync = ((_: string, ...a: string[]) => (args.push(...a), { entradas: 0, salidas: 0 })) as never;
    totalesDesde(new Date('2026-12-01T05:00:00Z'));
    abierta.getFirstSync = antes;
    const [desde, hasta] = args;
    const hoy = '2026-12-12T15:35:00.000Z'; // así guarda la fecha un movimiento
    expect(hoy >= desde && hoy < hasta).toBe(true);
  });

  test('gastosPorDia suma por día local y deja en 0 los días sin gastos', () => {
    const local = (dia: number, hora: number) => new Date(2026, 1, dia, hora).toISOString();
    abierta.getAllSync = (() => [
      { fecha: local(1, 0), centimos: 500 },
      { fecha: local(1, 23), centimos: 300 },
      { fecha: local(28, 12), centimos: 100 },
    ]) as never;
    const dias = gastosPorDia(new Date(2026, 1, 10));
    expect(dias).toHaveLength(28);
    expect(dias[0]).toBe(800);
    expect(dias[27]).toBe(100);
    expect(dias[5]).toBe(0);
  });

  test('limpiar borra las tablas, el cursor, el saldo, el dueño, lo de Lukia y lo de la 1.0', () => {
    limpiarDatosLocales();
    expect(abierta.sql.join(' ')).toMatch(/DELETE FROM movimientos;.*contrapartes_locales;.*avisos_procesados;.*pases_propios;/);
    for (const clave of ['gastos', 'sync:cursor', 'saldo', 'fijos', 'tope', 'usuario', 'lukia:perfil', 'lukia:planes', 'lukia:chat', 'lukia:conocida']) expect(Storage.removeItemSync).toHaveBeenCalledWith(clave);
  });
});

test('el saldo se guarda con su fecha y se ignora si está dañado', () => {
  guardarSaldo(12_050);
  const [clave, texto] = jest.mocked(Storage.setItemSync).mock.calls[0];
  expect(clave).toBe('saldo');
  jest.mocked(Storage.getItemSync).mockReturnValue(texto as string);
  expect(leerSaldo()).toEqual({ centimos: 12_050, fecha: expect.any(String) });

  for (const malo of [null, '{roto', '{"centimos":1.5,"fecha":"x"}', '{"centimos":100}']) {
    jest.mocked(Storage.getItemSync).mockReturnValue(malo);
    expect(leerSaldo()).toBeNull();
  }
});
