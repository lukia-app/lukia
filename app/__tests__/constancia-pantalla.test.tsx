import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { clearSharedPayloads, getResolvedSharedPayloadsAsync, getSharedPayloads } from 'expo-sharing';
import LukiaConstancias from '../modules/lukia-constancias';
import Constancia from '../src/app/constancia';
import { redirectSystemPath } from '../src/app/+native-intent';
import { constanciaRepetida, guardarConstancia } from '../src/datos/db';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => false }, useLocalSearchParams: () => ({ n: '1' }),
}));
jest.mock('expo-sharing', () => ({
  clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn(), getResolvedSharedPayloadsAsync: jest.fn(),
}));
jest.mock('expo-crypto', () => ({ digestStringAsync: async () => 'huella', CryptoDigestAlgorithm: { SHA256: 'SHA-256' } }));
jest.mock('../modules/lukia-constancias', () => ({ __esModule: true, default: { leerTexto: jest.fn() } }));
jest.mock('../src/datos/db', () => ({
  categoriaRecordada: () => null, constanciaRepetida: jest.fn(() => null), guardarConstancia: jest.fn(),
}));
jest.mock('../src/datos/sync', () => ({ sincronizar: jest.fn() }));

const imagen = { value: 'content://x', shareType: 'image' as const, mimeType: 'image/png' };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSharedPayloads).mockReturnValue([imagen]);
  jest.mocked(getResolvedSharedPayloadsAsync).mockResolvedValue([{ ...imagen, contentType: 'image', contentUri: 'file:///c.png' } as never]);
  jest.mocked(LukiaConstancias!.leerTexto).mockResolvedValue([
    { texto: '¡Yapeaste!', x: 0, y: 0, alto: 30 },
    { texto: 'S/ 20', x: 0, y: 50, alto: 60 },
    { texto: 'Rosa Quispe M.', x: 0, y: 130, alto: 30 },
  ]);
});

test('imagen compartida: muestra lo que leyó, guarda una vez y borra la copia', async () => {
  await render(<Constancia />);
  expect(await screen.findByText('− S/ 20.00')).toBeTruthy();
  expect(screen.getByText(/Rosa Quispe M\. · Yape/)).toBeTruthy();
  expect(clearSharedPayloads).toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Guardar'));
  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarConstancia).toHaveBeenCalledTimes(1);
  expect(guardarConstancia).toHaveBeenCalledWith(
    expect.objectContaining({ tipo: 'gasto', centimos: 2000, contraparte: 'Rosa Quispe M.', nota: null, comercio: null, huella: 'huella' }),
  );
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('si no se puede leer, deja escribir el monto y guardar', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(LukiaConstancias!.leerTexto).mockRejectedValue(new Error('imagen dañada'));
  await render(<Constancia />);
  expect(await screen.findByText(/No encontré el monto/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarConstancia).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('¿Cuánto fue?'), '7.5');
  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarConstancia).toHaveBeenCalledWith(expect.objectContaining({ centimos: 750 }));
});

test('la misma constancia otra vez no se puede guardar de nuevo', async () => {
  jest.mocked(constanciaRepetida).mockReturnValue('constancia');
  await render(<Constancia />);
  expect(await screen.findByText('Esta constancia ya está anotada.')).toBeTruthy();
  expect(screen.queryByText('Guardar')).toBeNull();
});

test('lo compartido abre la constancia y los demás enlaces siguen igual', () => {
  expect(redirectSystemPath({ path: 'lukia://expo-sharing', initial: true })).toMatch(/^\/constancia\?n=\d+$/);
  expect(redirectSystemPath({ path: '/ajustes', initial: true })).toBe('/ajustes');
});
