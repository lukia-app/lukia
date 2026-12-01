import Storage from 'expo-sqlite/kv-store';
import { gastosViejosAFilas, importarGastosViejos, migrar } from '../src/datos/db';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: jest.fn() } }));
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
  expect(nueva.sql.at(-1)).toBe('PRAGMA user_version = 1');

  const alDia = dbFalsa(1);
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
