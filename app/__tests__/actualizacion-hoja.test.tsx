import { fireEvent, render, screen } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import { buscarActualizacion } from '../src/actualizacion';
import { Actualizacion } from '../src/componentes/Actualizacion';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn(async () => ({ resultCode: 0 })) }));
const mockBorrar = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    static downloadFileAsync = jest.fn();
    exists = true;
    contentUri = 'content://lukia/cache/lukia.apk';
    delete = mockBorrar;
  },
}));
jest.mock('../src/actualizacion', () => ({
  ...jest.requireActual('../src/actualizacion'),
  buscarActualizacion: jest.fn(),
}));

const APK = 'https://github.com/lukia-app/lukia/releases/download/v1.0.1/lukia.apk';
const bajar = jest.mocked(File.downloadFileAsync);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(buscarActualizacion).mockResolvedValue({ version: '1.0.1', notas: 'Ahora lee Plin', apk: APK });
});

test('sin versión nueva no muestra nada', async () => {
  jest.mocked(buscarActualizacion).mockResolvedValue(null);
  await render(<Actualizacion />);
  expect(screen.queryByText(/versión nueva/)).toBeNull();
});

test('Actualizar baja el APK con avance y luego abre el instalador', async () => {
  let terminar = () => {};
  bajar.mockImplementation((_url, _destino, opciones) => {
    opciones?.onProgress?.({ bytesWritten: 45, totalBytes: 100 });
    return new Promise((ok) => { terminar = () => ok({} as never); });
  });
  await render(<Actualizacion />);
  expect(await screen.findByText('Hay una versión nueva de LukIA (1.0.1)')).toBeTruthy();
  expect(screen.getByText('Ahora lee Plin')).toBeTruthy();

  void fireEvent.press(screen.getByText('Actualizar'));
  expect(await screen.findByText('Descargando… 45%')).toBeTruthy();
  expect(mockBorrar).toHaveBeenCalled(); // el APK viejo se borra antes de bajar
  expect(bajar).toHaveBeenCalledWith(APK, expect.anything(), expect.anything());

  terminar();
  await fireEvent.press(await screen.findByText('Instalar y reiniciar'));
  expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.VIEW', {
    data: 'content://lukia/cache/lukia.apk', type: 'application/vnd.android.package-archive', flags: 1,
  });
  expect(screen.getByText('Instalar y reiniciar')).toBeTruthy(); // si vuelve del instalador o del ajuste, sigue ahí
});

test('si la descarga falla, avisa y deja probar otra vez', async () => {
  bajar.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({} as never);
  await render(<Actualizacion />);
  await fireEvent.press(await screen.findByText('Actualizar'));
  expect(screen.getByText(/No se pudo actualizar/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Probar otra vez'));
  expect(bajar).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Instalar y reiniciar')).toBeTruthy();
});

test('Más tarde cierra la hoja', async () => {
  await render(<Actualizacion />);
  await fireEvent.press(await screen.findByText('Más tarde'));
  expect(screen.queryByText(/versión nueva/)).toBeNull();
});
