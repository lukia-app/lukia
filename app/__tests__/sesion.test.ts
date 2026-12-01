import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { borrarCuenta, cerrarSesion, entrarConGoogle, haySesion } from '../src/sesion';

const mockGuardado = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => mockGuardado.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockGuardado.set(k, v),
  deleteItemAsync: async (k: string) => void mockGuardado.delete(k),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), signIn: jest.fn(), signOut: jest.fn(async () => null) },
  isSuccessResponse: (r: { type: string }) => r.type === 'success',
}));

const respuesta = (status: number, cuerpo: object = {}) =>
  ({ ok: status < 300, status, json: async () => cuerpo }) as Response;
const fetchFalso = jest.fn();
globalThis.fetch = fetchFalso;

beforeEach(() => {
  mockGuardado.clear();
  fetchFalso.mockReset();
});

test('entrar cambia el token de Google por uno de LukIA', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'success', data: { idToken: 'g123' } } as never);
  fetchFalso.mockResolvedValue(respuesta(200, { token: 'lukia' }));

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
