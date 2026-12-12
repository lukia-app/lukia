// Movimientos repetidos con SQL real (node:sqlite), no con una base falsa: la regla vive en las consultas.
import {
  aplicarSync, categoriaRecordada, constanciaRepetida, guardarAvisos, guardarConstancia, listarMovimientos, type FilaSync,
} from '../src/datos/db';

type Sentencia = { run: (...a: never[]) => { changes: number | bigint }; get: (...a: never[]) => unknown; all: (...a: never[]) => unknown[] };
// eslint-disable-next-line @typescript-eslint/no-require-imports -- node:sqlite no trae tipos en este proyecto
const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (r: string) => { prepare: (q: string) => Sentencia; exec: (q: string) => void } };
const mockSql = new DatabaseSync(':memory:');
const mockBase = {
  runSync: (q: string, ...a: unknown[]) => ({ changes: Number(mockSql.prepare(q).run(...(a as never[])).changes) }),
  getFirstSync: (q: string, ...a: unknown[]) => mockSql.prepare(q).get(...(a as never[])) ?? null,
  getAllSync: (q: string, ...a: unknown[]) => mockSql.prepare(q).all(...(a as never[])),
  execSync: (q: string) => mockSql.exec(q),
  withTransactionSync: (fn: () => void) => {
    mockSql.exec('BEGIN');
    try {
      fn();
      mockSql.exec('COMMIT');
    } catch (e) {
      mockSql.exec('ROLLBACK');
      throw e;
    }
  },
};
jest.mock('expo-sqlite', () => ({ openDatabaseSync: () => mockBase }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));
jest.mock('../modules/lukia-notificaciones', () => ({ __esModule: true, default: null }));
let mockId = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockId}` }));

const hora = Date.UTC(2026, 11, 10, 15);
const leido = { tipo: 'gasto' as const, centimos: 2000, metodo: 'yape' as const, comercio: null, contraparte: 'JUAN', dudoso: false };
const correo = (huella: string, minutos = 0, banco = 'gmail.yape.pe') => ({
  huella,
  aviso: { app: banco, titulo: '', texto: '…', hora: hora + minutos * 60_000 },
  leido,
});
const visibles = () => listarMovimientos().length;

beforeEach(() => {
  listarMovimientos(); // abre y migra la base
  mockSql.exec('DELETE FROM movimientos; DELETE FROM avisos_procesados;');
});

test('el mismo Yape avisado por correo de Yape y del banco se anota una vez', () => {
  expect(guardarAvisos([correo('yape'), correo('banco', 2, 'gmail.notificacionesbcp.com.pe')], null)).toBe(1);
  // a más de 3 minutos es otro pago
  expect(guardarAvisos([correo('otro', 10)], null)).toBe(1);
  // dos pagos iguales seguidos con correo del mismo banco son dos pagos
  expect(guardarAvisos([correo('otro2', 11)], null)).toBe(1);
  expect(visibles()).toBe(3);
});

test('un correo releído tras volver a entrar no se anota otra vez', () => {
  expect(guardarAvisos([correo('h1')], null)).toBe(1);
  mockSql.exec('DELETE FROM avisos_procesados'); // como tras cerrar sesión y bajar todo del servidor
  expect(guardarAvisos([correo('h1')], null)).toBe(0);
});

test('al sincronizar se quitan los repetidos que ya había, quedándose con el de id menor', () => {
  const fila = (id: string, huella: string, minutos = 0): FilaSync => ({
    id, tipo: 'gasto', centimos: 2000, categoria: 'Otros', metodo: 'yape', origen: 'notificacion', comercio: null,
    nota: null, fecha: new Date(hora + minutos * 60_000).toISOString(), huella, actualizado_en: '2026-12-10T15:00:00.000Z',
    borrado: false,
  });
  aplicarSync([], [
    fila('b', 'gmail:x'), fila('a', 'gmail:x'), // la misma huella dos veces (bajó una copia)
    fila('c', 'gmail:y', 1), // el mismo pago por el correo de otro banco
    fila('d', 'com.bcp:z', 2), // y por el aviso del banco
    fila('e', 'com.bcp:w', 20), fila('g', 'com.bcp:v', 21), // dos pagos iguales seguidos en la misma app sí son dos
    fila('f', 'gmail:q', 40), // otro pago, más tarde
  ]);
  expect(listarMovimientos().map((m) => m.id).sort()).toEqual(['a', 'e', 'f', 'g']);
  // los borrados quedan pendientes de subir, para que el servidor y los otros celulares también los quiten
  expect(mockSql.prepare("SELECT count(*) AS n FROM movimientos WHERE borrado = 1 AND pendiente_sync = 1").get()).toEqual({ n: 3 });
});

const constancia = {
  tipo: 'gasto' as const, centimos: 2000, categoria: 'Salidas', metodo: 'yape' as const, comercio: null, nota: null,
  contraparte: 'JUAN', por_revisar: 0, fecha: new Date(hora), huella: 'c1',
};

test('una constancia reemplaza al mismo pago avisado por correo, y el correo que llega después no lo repite', () => {
  guardarAvisos([correo('h1', 1)], null);
  expect(constanciaRepetida('c1', 'gasto', 2000, new Date(hora))).toBe('aviso');
  guardarConstancia(constancia);
  expect(listarMovimientos()).toMatchObject([{ origen: 'captura', categoria: 'Salidas', contraparte: 'JUAN' }]);
  expect(guardarAvisos([correo('h2', 2, 'gmail.notificacionesbcp.com.pe')], null)).toBe(0);
  expect(visibles()).toBe(1);
});

test('la misma constancia compartida dos veces se reconoce, y otro pago no', () => {
  guardarConstancia(constancia);
  expect(constanciaRepetida('c1', 'gasto', 2000, new Date(hora))).toBe('constancia');
  expect(constanciaRepetida('c2', 'gasto', 2000, new Date(hora + 600_000))).toBeNull();
  expect(categoriaRecordada('JUAN')).toBe('Salidas');
});

test('dos constancias del mismo monto a la misma hora son dos pagos: las confirmó el usuario', () => {
  guardarConstancia(constancia);
  guardarConstancia({ ...constancia, huella: 'c2' });
  expect(visibles()).toBe(2);
});
