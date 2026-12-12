import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { router } from 'expo-router';
import { limpiarDatosLocales } from '../src/datos/db';
import { apagarRecordatorio } from '../src/recordatorio';
import { api, borrarCuenta, cerrarSesion, entrarConGoogle, haySesion } from '../src/sesion';

const mockGuardado = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => mockGuardado.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockGuardado.set(k, v),
  deleteItemAsync: async (k: string) => void mockGuardado.delete(k),
}));
const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  // "?." porque sesion.ts lee el kv al importarse, antes de que exista mockKv
  default: { getItemSync: (k: string) => mockKv?.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v) },
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('../src/datos/db', () => ({ limpiarDatosLocales: jest.fn() }));
jest.mock('../src/recordatorio', () => ({ apagarRecordatorio: jest.fn(() => Promise.resolve()) }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { hasPlayServices: jest.fn(async () => true), configure: jest.fn(), signIn: jest.fn(), signOut: jest.fn(async () => null) },
  isSuccessResponse: (r: { type: string }) => r.type === 'success',
}));

const respuesta = (status: number, cuerpo: object = {}) =>
  ({ ok: status < 300, status, json: async () => cuerpo }) as Response;
const fetchFalso = jest.fn();
globalThis.fetch = fetchFalso;

beforeEach(() => {
  mockGuardado.clear();
  mockKv.clear();
  fetchFalso.mockReset();
  jest.clearAllMocks();
});

test('entrar cambia el token de Google por uno de LukIA', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'success', data: { idToken: 'g123' } } as never);
  fetchFalso.mockResolvedValue(respuesta(200, { token: 'lukia', usuario: 'u1' }));

  expect(await entrarConGoogle()).toBe(true);
  expect(JSON.parse(fetchFalso.mock.calls[0][1].body)).toEqual({ id_token: 'g123' });
  expect(haySesion()).toBe(true);
});

test('si la persona cancela no se guarda nada', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'cancelled', data: null } as never);

  expect(await entrarConGoogle()).toBe(false);
  expect(fetchFalso).not.toHaveBeenCalled();
  expect(haySesion()).toBe(false);
});

test('si el servidor rechaza el login no queda sesión', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'success', data: { idToken: 'g123' } } as never);
  fetchFalso.mockResolvedValue(respuesta(401));

  await expect(entrarConGoogle()).rejects.toThrow();
  expect(haySesion()).toBe(false);
});

test('cerrar sesión sin internet borra el token igual', async () => {
  mockGuardado.set('token', 'lukia');
  fetchFalso.mockRejectedValue(new TypeError('Network request failed'));

  await cerrarSesion();
  expect(fetchFalso.mock.calls[0][1].headers.authorization).toBe('Bearer lukia');
  expect(haySesion()).toBe(false);
});

test('si borrar la cuenta falla, la sesión sigue para reintentar', async () => {
  mockGuardado.set('token', 'lukia');
  fetchFalso.mockResolvedValue(respuesta(500));

  await expect(borrarCuenta()).rejects.toThrow();
  expect(haySesion()).toBe(true);

  fetchFalso.mockResolvedValue(respuesta(204));
  await borrarCuenta();
  expect(haySesion()).toBe(false);
});

test('si Google falla al salir, la cuenta borrada no se muestra como error', async () => {
  mockGuardado.set('token', 'lukia');
  fetchFalso.mockResolvedValue(respuesta(204));
  jest.mocked(GoogleSignin.signOut).mockRejectedValueOnce(new Error('sin Play Services'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});

  await expect(borrarCuenta()).resolves.toBeUndefined();
  expect(haySesion()).toBe(false);
});

test('si entra otra cuenta, primero se limpia lo de la anterior', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'success', data: { idToken: 'g' } } as never);
  fetchFalso.mockResolvedValue(respuesta(200, { token: 't', usuario: 'u1' }));
  await entrarConGoogle(); // la primera vez no se borra nada (por ejemplo, lo importado de la 1.0)
  await entrarConGoogle(); // la misma cuenta tampoco
  expect(limpiarDatosLocales).not.toHaveBeenCalled();

  fetchFalso.mockResolvedValue(respuesta(200, { token: 't', usuario: 'u2' }));
  await entrarConGoogle();
  expect(limpiarDatosLocales).toHaveBeenCalledTimes(1);
});

test('un 401 olvida la sesión y vuelve a Bienvenida, sin borrar los datos', async () => {
  mockGuardado.set('token', 'vencido');
  fetchFalso.mockResolvedValue(respuesta(401));

  await expect(api('POST', '/sync', {})).rejects.toMatchObject({ status: 401 });
  expect(haySesion()).toBe(false);
  expect(router.replace).toHaveBeenCalledWith('/bienvenida');
  expect(limpiarDatosLocales).not.toHaveBeenCalled();
  expect(apagarRecordatorio).toHaveBeenCalled(); // sin sesión no avisa en la noche
});

test('cerrar sesión y borrar la cuenta limpian el celular', async () => {
  mockGuardado.set('token', 'lukia');
  fetchFalso.mockResolvedValue(respuesta(204));
  await cerrarSesion();
  expect(limpiarDatosLocales).toHaveBeenCalledTimes(1);

  mockGuardado.set('token', 'lukia');
  fetchFalso.mockResolvedValue(respuesta(401)); // la cuenta ya no existía
  await borrarCuenta();
  expect(limpiarDatosLocales).toHaveBeenCalledTimes(2);
});

test('si borrar la cuenta falla, no se limpia el celular', async () => {
  mockGuardado.set('token', 'lukia');
  fetchFalso.mockResolvedValue(respuesta(500));
  await expect(borrarCuenta()).rejects.toThrow();
  expect(limpiarDatosLocales).not.toHaveBeenCalled();
});
