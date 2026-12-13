import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { escucharToques, guardarRecordatorio, leerRecordatorio, permisoDeAvisos, prepararRecordatorio } from '../src/recordatorio';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => void mockKv.set(k, v) },
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationHandler: jest.fn(),
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
  setNotificationChannelAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockKv.clear();
});

test('por defecto está encendido a las 21:00', () => {
  expect(leerRecordatorio()).toEqual({ encendido: true, hora: 21 });
});

test('al cambiar la hora cancela y vuelve a programar el mismo aviso', async () => {
  await guardarRecordatorio({ encendido: true, hora: 19 });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('recordatorio-efectivo');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: 'recordatorio-efectivo',
      trigger: expect.objectContaining({ type: 'daily', hour: 19, minute: 0 }),
    }),
  );
  expect(leerRecordatorio()).toEqual({ encendido: true, hora: 19 });
});

test('apagado no programa nada', async () => {
  await guardarRecordatorio({ encendido: false, hora: 21 });
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('pide permiso una sola vez', async () => {
  await prepararRecordatorio();
  await prepararRecordatorio();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});

test('tocar el aviso abre Anotar efectivo', () => {
  jest.mocked(Notifications.getLastNotificationResponse).mockReturnValue({
    notification: { request: { content: { data: { url: '/anotar-efectivo' } } } },
  } as never);
  escucharToques();
  expect(router.navigate).toHaveBeenCalledWith('/anotar-efectivo');
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();
});

test('permisoDeAvisos: con permiso no pregunta; sin él pregunta, y si Android ya no deja, abre los ajustes', async () => {
  const abrirAjustes = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  expect(await permisoDeAvisos(true)).toBe(true);
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();

  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
  expect(await permisoDeAvisos()).toBe(false); // sin pedir, solo mira
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
  expect(await permisoDeAvisos(true)).toBe(true);
  expect(abrirAjustes).not.toHaveBeenCalled();

  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
  expect(await permisoDeAvisos(true)).toBe(false);
  expect(abrirAjustes).toHaveBeenCalledTimes(1);
});
