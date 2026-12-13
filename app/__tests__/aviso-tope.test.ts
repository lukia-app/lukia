import * as Notifications from 'expo-notifications';
import { avisarTope, textoDeTope, topeCambiado } from '../src/avisoTope';
import { totalesDelMes } from '../src/datos/db';
import { permisoDeAvisos } from '../src/recordatorio';
import { guardarTope } from '../src/tope';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => void mockKv.delete(k),
  },
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  AndroidNotificationPriority: { HIGH: 'high' },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  setNotificationChannelAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  dismissNotificationAsync: jest.fn(async () => {}),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('../src/recordatorio', () => ({ permisoDeAvisos: jest.fn(async () => true) }));
jest.mock('../src/datos/db', () => ({ totalesDelMes: jest.fn() }));

const DIC = new Date(2026, 11, 12);
const gastado = (salidas: number) => jest.mocked(totalesDelMes).mockReturnValue({ entradas: 0, salidas });
const titulos = () => jest.mocked(Notifications.scheduleNotificationAsync).mock.calls.map(([n]) => n.content.title);

beforeEach(async () => {
  jest.clearAllMocks();
  mockKv.clear();
  guardarTope(60_000);
});

test('avisa al llegar al 80 % y al pasarse, una sola vez cada uno', async () => {
  gastado(47_999);
  await avisarTope(DIC);
  expect(titulos()).toEqual([]);
  gastado(50_000);
  await Promise.all([avisarTope(DIC), avisarTope(DIC)]); // al guardar y al terminar de sincronizar
  expect(titulos()).toEqual(['Ya usaste el 83 % de tu tope del mes']);
  gastado(62_000);
  await avisarTope(DIC);
  gastado(50_000); // borró un gasto
  await avisarTope(DIC);
  gastado(62_000); // y volvió a pasarse
  await avisarTope(DIC);
  expect(titulos()).toEqual(['Ya usaste el 83 % de tu tope del mes', 'Te pasaste de tu tope del mes']);
  await avisarTope(new Date(2027, 0, 20)); // otro mes, otra vez
  expect(titulos()).toHaveLength(3);
});

test('al poner un tope que ya está cerca no avisa al instante, pero sí al pasarse', async () => {
  gastado(50_000);
  await topeCambiado(DIC);
  await avisarTope(DIC);
  expect(titulos()).toEqual([]);
  gastado(60_001);
  await avisarTope(DIC);
  expect(titulos()).toEqual(['Te pasaste de tu tope del mes']);
});

test('sin permiso no lo da por avisado', async () => {
  gastado(50_000);
  jest.mocked(permisoDeAvisos).mockResolvedValueOnce(false);
  await avisarTope(DIC);
  expect(titulos()).toEqual([]);
  await avisarTope(DIC);
  expect(titulos()).toHaveLength(1);
});

test('dice para cuánto tiene que alcanzar', () => {
  expect(textoDeTope(50_000, 60_000, DIC).body).toBe('Te quedan S/ 100.00 para 20 días: unos S/ 5.00 por día.');
  expect(textoDeTope(59_999, 60_000, DIC).title).toBe('Ya usaste el 99 % de tu tope del mes');
  expect(textoDeTope(50_000, 60_000, new Date(2026, 11, 31)).body).toBe('Te quedan S/ 100.00 para hoy, el último día del mes.');
  expect(textoDeTope(60_000, 60_000, DIC).title).toBe('Llegaste a tu tope del mes');
  expect(textoDeTope(62_000, 60_000, DIC).body).toBe('Llevas S/ 620.00 y tu tope era S/ 600.00. Mira en qué se fue.');
});
