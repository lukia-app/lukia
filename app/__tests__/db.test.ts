import Storage from 'expo-sqlite/kv-store';
import { gastosViejosAFilas, migrar } from '../src/datos/db';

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

test('ignora gastos viejos dañados sin romper', () => {
  expect(gastosViejosAFilas(null, id)).toEqual([]);
  expect(gastosViejosAFilas('{roto', id)).toEqual([]);
  expect(gastosViejosAFilas('{"a":1}', id)).toEqual([]);
  const mezcla = JSON.stringify([{ centimos: 0, descripcion: 'x', fecha: 1 }, { centimos: 100, descripcion: 'ok', fecha: 0 }, null]);
  expect(gastosViejosAFilas(mezcla, id)).toHaveLength(1);
});

function dbFalsa(version: number) {
  const sql: string[] = [];
  return {
    sql,
    getFirstSync: () => ({ user_version: version }),
    withTransactionSync: (fn: () => void) => fn(),
    execSync: (s: string) => sql.push(s),
    runSync: (s: string) => sql.push(s),
  };
}

test('migrar crea las tablas una sola vez e importa lo viejo', () => {
  jest.mocked(Storage.getItemSync).mockReturnValue(JSON.stringify([{ centimos: 100, descripcion: 'a', fecha: 0 }]));
  const nueva = dbFalsa(0);
  migrar(nueva as never);
  expect(nueva.sql[0]).toContain('CREATE TABLE movimientos');
  expect(nueva.sql.filter((s) => s.startsWith('INSERT INTO movimientos'.slice(0, 6)))).toHaveLength(1);
  expect(nueva.sql.at(-1)).toBe('PRAGMA user_version = 1');

  const alDia = dbFalsa(1);
  migrar(alDia as never);
  expect(alDia.sql).toEqual([]);
});
