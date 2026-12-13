import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { leerCorreos, permitirCorreos } from '../src/datos/correos';
import { sincronizar } from '../src/datos/sync';
import Activar from '../src/app/activar';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// La versión de GitHub se compila sin el lector de avisos: el módulo nativo no existe
jest.mock('../src/datos/avisos', () => ({ avisarAppsAlLector: jest.fn() }));
jest.mock('../src/datos/correos', () => ({ permitirCorreos: jest.fn(), leerCorreos: jest.fn(async () => 0) }));
jest.mock('../src/datos/sync', () => ({ sincronizar: jest.fn() }));
jest.mock('../modules/lukia-notificaciones', () => ({ __esModule: true, default: null }));
jest.mock('../src/datos/db', () => ({ inicioDelMes: () => new Date(0), movimientosEntre: () => [{}, {}, {}] }));

test('sin el lector de avisos, la activación empieza en el paso de Gmail', async () => {
  await render(<Activar />);
  expect(screen.getByText('Lo que pagas tú')).toBeTruthy();
  expect(screen.queryByText('Deja que LukIA anote por ti')).toBeNull();
});

test('al dar permiso muestra que está leyendo los correos y después cuántos movimientos encontró', async () => {
  let terminar = () => {};
  jest.mocked(permitirCorreos).mockResolvedValue(true);
  jest.mocked(sincronizar).mockReturnValue(new Promise<void>((r) => (terminar = r)));
  await render(<Activar />);
  fireEvent.press(screen.getByText('Leer mis correos del banco')); // sin await: el análisis sigue hasta terminar()
  expect(await screen.findByText('Estoy revisando tus correos')).toBeTruthy();
  await act(async () => terminar());
  expect(await screen.findByText(/Encontré 3 movimientos/)).toBeTruthy();
  expect(screen.getByText('Seguir')).toBeTruthy();
});

test('si Gmail falla en el análisis, vuelve al paso y lo dice en vez de decir "Listo"', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(permitirCorreos).mockResolvedValue(true);
  jest.mocked(sincronizar).mockResolvedValue();
  jest.mocked(leerCorreos).mockRejectedValueOnce(new Error('Gmail respondió 403'));
  await render(<Activar />);
  await fireEvent.press(screen.getByText('Leer mis correos del banco'));
  expect(await screen.findByText(/No pude leer tus correos/)).toBeTruthy();
  expect(screen.queryByText('¡Listo!')).toBeNull();
});
