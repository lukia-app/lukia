import { fireEvent, render, screen } from '@testing-library/react-native';
import Movimientos from '../src/app/(tabs)/movimientos';
import { cambiarCategoria, listarMovimientos } from '../src/datos/db';
import { sincronizar } from '../src/datos/sync';
import type { Movimiento } from '../src/movimientos';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/datos/db', () => ({ listarMovimientos: jest.fn(), cambiarCategoria: jest.fn() }));
jest.mock('../src/datos/sync', () => ({
  sincronizar: jest.fn(),
  useRecargar: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));

const pendiente: Movimiento = {
  id: 'a', tipo: 'gasto', centimos: 2500, categoria: 'Otros', metodo: 'tarjeta', origen: 'notificacion', comercio: null,
  nota: null, contraparte: null, fecha: new Date().toISOString(), por_revisar: 1,
};

test('muestra lo pendiente y guarda la categoría elegida', async () => {
  jest.mocked(listarMovimientos).mockReturnValue([pendiente]);
  await render(<Movimientos />);
  expect(screen.getByText('Revisar 1')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('¿En qué fue esto?, − S/ 25.00'));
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
  await fireEvent.press(screen.getByLabelText('¿En qué fue esto?, − S/ 25.00'));
  await fireEvent.press(screen.getByText('Guardar'));
  expect(cambiarCategoria).not.toHaveBeenCalled();
});
