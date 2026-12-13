import Storage from 'expo-sqlite/kv-store';
import { aplicarSync, contarPendientes, pendientesDeSubir, type FilaSync } from '../src/datos/db';
import { renderHook } from '@testing-library/react-native';
import { sincronizar, useRecargar } from '../src/datos/sync';
import { api, tokenActual } from '../src/sesion';
import { leerCorreos } from '../src/datos/correos';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: jest.fn((k: string, v: string) => mockKv.set(k, v)) },
}));
jest.mock('../src/sesion', () => ({ api: jest.fn(), tokenActual: jest.fn() }));
jest.mock('../src/avisoTope', () => ({ avisarTope: jest.fn(async () => {}) }));
jest.mock('../src/datos/avisos', () => ({ procesarAvisos: async () => 0, categorizarComercios: async () => 0 }));
jest.mock('../src/datos/correos', () => ({ leerCorreos: jest.fn(async () => 0) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../src/datos/db', () => ({
  CLAVE_CURSOR: 'sync:cursor',
  CLAVE_USUARIO: 'usuario',
  pendientesDeSubir: jest.fn(),
  aplicarSync: jest.fn(),
  contarPendientes: jest.fn(),
}));

const fila = { id: 'a', actualizado_en: '2026-12-01T18:00:00.000Z' } as FilaSync;

beforeEach(() => {
  jest.clearAllMocks();
  mockKv.clear();
  jest.mocked(tokenActual).mockReturnValue('t');
  jest.mocked(pendientesDeSubir).mockReturnValue([fila]);
  jest.mocked(contarPendientes).mockReturnValue(0);
});

test('sube lo pendiente desde el cursor guardado y guarda lo que llega', async () => {
  mockKv.set('sync:cursor', '7');
  jest.mocked(api).mockResolvedValue({ cambios: [fila], cursor: 9 });
  jest.mocked(aplicarSync).mockReturnValue(1);
  const cargar = jest.fn();
  const { unmount } = await renderHook(() => useRecargar(cargar));

  await sincronizar();
  expect(api).toHaveBeenCalledWith('POST', '/sync', { cambios: [fila], cursor: 7 });
  expect(aplicarSync).toHaveBeenCalledWith([fila], [fila]);
  expect(mockKv.get('sync:cursor')).toBe('9');
  expect(cargar).toHaveBeenCalledTimes(1);

  // si solo volvió lo recién subido, las pantallas no recargan
  jest.mocked(aplicarSync).mockReturnValue(0);
  await sincronizar();
  expect(cargar).toHaveBeenCalledTimes(1);
  await unmount();
});

test('sin internet no marca nada ni mueve el cursor', async () => {
  jest.mocked(api).mockRejectedValue(new TypeError('Network request failed'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});

  await expect(sincronizar()).resolves.toBeUndefined();
  expect(aplicarSync).not.toHaveBeenCalled();
  expect(Storage.setItemSync).not.toHaveBeenCalled();
});

test('sin sesión no llama al servidor', async () => {
  jest.mocked(tokenActual).mockReturnValue(null);
  await sincronizar();
  expect(api).not.toHaveBeenCalled();
});

test('si se cerró sesión mientras viajaba, la respuesta se descarta', async () => {
  jest.mocked(api).mockImplementation(async () => {
    jest.mocked(tokenActual).mockReturnValue(null);
    return { cambios: [fila], cursor: 9, usuario: 'u1' };
  });
  await sincronizar();
  expect(aplicarSync).not.toHaveBeenCalled();
  expect(mockKv.size).toBe(0);
});

test('dos llamadas a la vez comparten la misma vuelta', async () => {
  jest.mocked(api).mockResolvedValue({ cambios: [], cursor: 0 });
  await Promise.all([sincronizar(), sincronizar()]);
  expect(api).toHaveBeenCalledTimes(1);
});

test('repite si algo se editó mientras viajaba', async () => {
  jest.mocked(api).mockResolvedValue({ cambios: [], cursor: 0 });
  jest.mocked(contarPendientes).mockReturnValueOnce(1).mockReturnValue(0);
  await sincronizar();
  expect(api).toHaveBeenCalledTimes(2);
});

test('lee los correos después de bajar lo del servidor y sube lo que crearon', async () => {
  const orden: string[] = [];
  jest.mocked(api).mockImplementation(async () => (orden.push('sync'), { cambios: [], cursor: 1, usuario: 'u1' }));
  jest.mocked(leerCorreos).mockImplementationOnce(async () => (orden.push('correos'), 2));
  await sincronizar();
  expect(orden).toEqual(['sync', 'correos', 'sync']);
});
