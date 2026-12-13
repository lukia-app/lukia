import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { gmailEnPausaHasta, leerCorreos, permitirCorreos } from '../src/datos/correos';
import { sincronizar } from '../src/datos/sync';
import Activar from '../src/app/activar';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// La versión de GitHub se compila sin el lector de avisos: el módulo nativo no existe
jest.mock('../src/datos/avisos', () => ({ avisarAppsAlLector: jest.fn() }));
jest.mock('../src/datos/correos', () => ({ permitirCorreos: jest.fn(), leerCorreos: jest.fn(async () => 0), gmailEnPausaHasta: jest.fn(() => null) }));
jest.mock('../src/datos/sync', () => ({ sincronizar: jest.fn() }));
jest.mock('../modules/lukia-notificaciones', () => ({ __esModule: true, default: null }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { setItemSync: jest.fn() } }));
jest.mock('../src/datos/db', () => ({ CLAVE_CONSTANCIAS: 'constancias:vistas', inicioDelMes: () => new Date(0), movimientosEntre: () => [{}, {}, {}] }));

async function irACorreos() {
  await render(<Activar />);
  await fireEvent.press(screen.getByText('Entendido'));
}

test('sin el lector de avisos son dos pasos: constancias y Gmail, sin el de la batería', async () => {
  await render(<Activar />);
  expect(screen.getByText('PASO 1 DE 2')).toBeTruthy();
  expect(screen.getByText('Paga, comparte y listo')).toBeTruthy();
  expect(screen.queryByText('Deja que LukIA anote por ti')).toBeNull();
  await fireEvent.press(screen.getByText('Entendido'));
  expect(Storage.setItemSync).toHaveBeenCalledWith('constancias:vistas', 'si'); // ya no hace falta el aviso de Inicio
  expect(screen.getByText('PASO 2 DE 2')).toBeTruthy();
  await fireEvent.press(screen.getByText('Ahora no'));
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('al dar permiso muestra que está leyendo los correos y después cuántos movimientos encontró', async () => {
  let terminar = () => {};
  jest.mocked(permitirCorreos).mockResolvedValue(true);
  jest.mocked(sincronizar).mockReturnValue(new Promise<void>((r) => (terminar = r)));
  await irACorreos();
  fireEvent.press(screen.getByText('Leer mis correos del banco')); // sin await: el análisis sigue hasta terminar()
  expect(await screen.findByText('Estoy revisando tus correos')).toBeTruthy();
  await act(async () => terminar());
  expect(await screen.findByText(/Encontré 3 movimientos/)).toBeTruthy();
  expect(screen.getByText('Seguir')).toBeTruthy();
});

test('si Gmail pidió esperar, muestra lo encontrado y desde qué hora sigue', async () => {
  jest.mocked(permitirCorreos).mockResolvedValue(true);
  jest.mocked(sincronizar).mockResolvedValue();
  jest.mocked(gmailEnPausaHasta).mockReturnValue(new Date(2026, 11, 13, 18, 30));
  await irACorreos();
  await fireEvent.press(screen.getByText('Leer mis correos del banco'));
  expect(await screen.findByText(/Encontré 3 movimientos/)).toBeTruthy();
  expect(screen.getByText(/Gmail me pidió esperar un rato\. Desde las 6:30/)).toBeTruthy();
  jest.mocked(gmailEnPausaHasta).mockReturnValue(null);
});

test('si Gmail falla en el análisis, vuelve al paso y lo dice en vez de decir "Listo"', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(permitirCorreos).mockResolvedValue(true);
  jest.mocked(sincronizar).mockResolvedValue();
  jest.mocked(leerCorreos).mockRejectedValueOnce(new Error('Gmail respondió 403'));
  await irACorreos();
  await fireEvent.press(screen.getByText('Leer mis correos del banco'));
  expect(await screen.findByText(/No pude leer tus correos/)).toBeTruthy();
  expect(screen.queryByText('¡Listo!')).toBeNull();
});

test('sin la casilla de Gmail (o si cancela) no queda en silencio: dice qué marcar', async () => {
  jest.mocked(permitirCorreos).mockResolvedValue(false);
  jest.mocked(leerCorreos).mockClear();
  await irACorreos();
  await fireEvent.press(screen.getByText('Leer mis correos del banco'));
  expect(await screen.findByText(/No me diste permiso/)).toBeTruthy();
  expect(leerCorreos).not.toHaveBeenCalled();
});
