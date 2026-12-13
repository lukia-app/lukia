import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { buscarActualizacion } from '../src/actualizacion';
import { Actualizacion } from '../src/componentes/Actualizacion';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/actualizacion', () => ({
  ...jest.requireActual('../src/actualizacion'),
  buscarActualizacion: jest.fn(),
}));

const APK = 'https://github.com/lukia-app/lukia/releases/download/v1.0.1/lukia.apk';

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(buscarActualizacion).mockResolvedValue({ version: '1.0.1', notas: 'Ahora lee Plin', apk: APK });
});

test('sin versión nueva no muestra nada', async () => {
  jest.mocked(buscarActualizacion).mockResolvedValue(null);
  await render(<Actualizacion />);
  expect(screen.queryByText(/versión nueva/)).toBeNull();
});

test('Descargar abre el APK en el navegador y cierra la hoja', async () => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await render(<Actualizacion />);
  expect(await screen.findByText('Hay una versión nueva de LukIA (1.0.1)')).toBeTruthy();
  expect(screen.getByText('Ahora lee Plin')).toBeTruthy();

  await fireEvent.press(screen.getByText('Descargar'));
  expect(abrir).toHaveBeenCalledWith(APK);
  expect(screen.queryByText(/versión nueva/)).toBeNull();
});

test('Más tarde cierra la hoja', async () => {
  await render(<Actualizacion />);
  await fireEvent.press(await screen.findByText('Más tarde'));
  expect(screen.queryByText(/versión nueva/)).toBeNull();
});
