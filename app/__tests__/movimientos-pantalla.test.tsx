import { fireEvent, render, screen } from '@testing-library/react-native';
import Movimientos from '../src/app/(tabs)/movimientos';
import { borrarMovimiento, cambiarCategoria, listarMovimientos, listarPases } from '../src/datos/db';
import { sincronizar } from '../src/datos/sync';
import type { Movimiento } from '../src/movimientos';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/datos/db', () => ({ listarMovimientos: jest.fn(), cambiarCategoria: jest.fn(), listarPases: jest.fn(() => []), borrarMovimiento: jest.fn() }));
const mockParams: { ver?: string } = {};
jest.mock('expo-router', () => ({
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
  useLocalSearchParams: () => mockParams,
  router: { setParams: jest.fn() },
}));
jest.mock('../src/datos/sync', () => ({
  sincronizar: jest.fn(),
  useRecargar: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));

const pendiente: Movimiento = {
  id: 'a', tipo: 'gasto', centimos: 2500, categoria: 'Otros', metodo: 'tarjeta', origen: 'notificacion', comercio: null,
  nota: null, contraparte: null, fecha: new Date().toISOString(), por_revisar: 1,
};
// sin huella, el origen es el método; abajo va la categoría (no hay comercio) y la hora
const FILA = /^Tarjeta, Otros · .+, − S\/ 25\.00$/;

test('muestra lo pendiente y guarda la categoría elegida', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  await render(<Movimientos />);
  expect(screen.getByText('Revisar 1')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(FILA));
  await fireEvent.press(screen.getByText('Pasajes'));
  await fireEvent.press(screen.getByText('Guardar'));

  expect(cambiarCategoria).toHaveBeenCalledWith('a', 'Pasajes');
  expect(sincronizar).toHaveBeenCalled();
});

test('sin movimientos explica qué va a pasar', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([]);
  await render(<Movimientos />);
  expect(screen.getByText(/Aún no hay movimientos/)).toBeTruthy();
});

test('Guardar no hace nada hasta elegir categoría', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  jest.mocked(cambiarCategoria).mockClear();
  await render(<Movimientos />);
  await fireEvent.press(screen.getByLabelText(FILA));
  await fireEvent.press(screen.getByText('Guardar'));
  expect(cambiarCategoria).not.toHaveBeenCalled();
});

test('Borrar pide un segundo toque, quita el movimiento de la lista y lo sincroniza', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  await render(<Movimientos />);
  await fireEvent.press(screen.getByLabelText(FILA));
  await fireEvent.press(screen.getByText('Borrar este movimiento'));
  expect(borrarMovimiento).not.toHaveBeenCalled(); // un toque sin querer no borra
  await fireEvent.press(screen.getByText('Sí, borrar (no se puede deshacer)'));
  expect(borrarMovimiento).toHaveBeenCalledWith('a');
  expect(screen.queryByLabelText(FILA)).toBeNull();
});

test('los pases entre tus cuentas van aparte, en su propio filtro', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  jest.mocked(listarPases).mockReturnValue([{ fecha: '2026-12-09T15:00:00.000Z', centimos: 100 }]);
  await render(<Movimientos />);
  expect(screen.queryByText('S/ 1.00')).toBeNull();
  await fireEvent.press(screen.getByText('Entre tus cuentas'));
  expect(screen.getByText('S/ 1.00')).toBeTruthy();
  expect(screen.getByText(/No cuenta como gasto ni como ingreso/)).toBeTruthy();
  expect(screen.queryByLabelText(FILA)).toBeNull();
});

test('Seleccionar permite borrar varios a la vez, después de confirmar', async () => {
  const otro: Movimiento = { ...pendiente, id: 'b', centimos: 1000, por_revisar: 0, comercio: 'TAMBO' };
  const tercero: Movimiento = { ...pendiente, id: 'c', centimos: 300, por_revisar: 0, comercio: 'OXXO' };
  jest.mocked(listarMovimientos).mockReturnValue([pendiente, otro, tercero]);
  jest.mocked(borrarMovimiento).mockClear();
  await render(<Movimientos />);

  await fireEvent.press(screen.getByText('Seleccionar'));
  await fireEvent.press(screen.getByLabelText(FILA));
  await fireEvent.press(screen.getByLabelText(/^Tarjeta, TAMBO · .+, − S\/ 10\.00$/));
  await fireEvent.press(screen.getByText('Borrar 2 movimientos'));
  expect(borrarMovimiento).not.toHaveBeenCalled(); // todavía falta confirmar
  await fireEvent.press(screen.getByText('Sí, borrar'));

  expect(jest.mocked(borrarMovimiento).mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
  expect(screen.queryByLabelText(/TAMBO/)).toBeNull();
  expect(screen.getByLabelText(/^Tarjeta, OXXO · .+, − S\/ 3\.00$/)).toBeTruthy();
  expect(screen.getByText('Seleccionar')).toBeTruthy(); // vuelve al modo normal
});

test('mantener presionado un movimiento empieza a seleccionar con ese marcado', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  await render(<Movimientos />);
  await fireEvent(screen.getByLabelText(FILA), 'longPress');
  expect(screen.getByText('Borrar 1 movimiento')).toBeTruthy();
  expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy();
});

test('cambiar de filtro deja de seleccionar, para no borrar lo que ya no se ve', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  await render(<Movimientos />);
  await fireEvent(screen.getByLabelText(FILA), 'longPress');
  await fireEvent.press(screen.getByText('Entradas'));
  expect(screen.queryByText(/^Borrar/)).toBeNull();
  await fireEvent.press(screen.getByText('Todo'));
  expect(screen.queryByRole('checkbox')).toBeNull();
});

test('desde Inicio, un movimiento tocado se abre directo', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  mockParams.ver = 'a';
  await render(<Movimientos />);
  expect(screen.getByText('Borrar este movimiento')).toBeTruthy();
  delete mockParams.ver;
});
