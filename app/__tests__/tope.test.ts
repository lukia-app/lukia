import { avisoDeTope, estadoTope, guardarTope, leerTope } from '../src/tope';

const mockDatos = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockDatos.get(k) ?? null,
    setItemSync: (k: string, v: string) => mockDatos.set(k, v),
    removeItemSync: (k: string) => mockDatos.delete(k),
  },
}));

test('avisa desde el 80 % y al pasarse, y antes no dice nada', () => {
  expect(avisoDeTope(99_999)).toBe(''); // sin tope
  guardarTope(60_000);
  expect(leerTope()).toBe(60_000);
  expect(avisoDeTope(47_999)).toBe('');
  expect(avisoDeTope(48_000)).toBe('Te quedan S/ 120.00 de tu tope del mes');
  expect(avisoDeTope(62_000)).toBe('Te pasaste por S/ 20.00 de tu tope del mes');
  expect(estadoTope(120_000, 60_000).parte).toBe(1); // la barra no se sale
  guardarTope(null);
  expect(leerTope()).toBeNull();
});

test('un tope dañado se ignora', () => {
  for (const malo of ['x', '-5', '0', '1.5']) {
    mockDatos.set('tope', malo);
    expect(leerTope()).toBeNull();
  }
});
