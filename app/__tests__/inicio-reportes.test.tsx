import { fireEvent, render, screen } from '@testing-library/react-native';
import Inicio from '../src/app/(tabs)/index';
import Reportes from '../src/app/(tabs)/reportes';
import { gastosPorCategoria, gastosPorDia, guardarSaldo } from '../src/datos/db';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/datos/db', () => ({
  listarMovimientos: () => [],
  totalesDelMes: () => ({ entradas: 60_000, salidas: 34_000 }),
  totalesDesde: () => ({ entradas: 0, salidas: 0 }),
  primerMovimiento: () => new Date(2026, 0, 1),
  leerSaldo: () => null,
  guardarSaldo: jest.fn(),
  gastosPorCategoria: jest.fn(),
  gastosPorDia: jest.fn(),
}));
jest.mock('../src/datos/sync', () => ({ useRecargar: (fn: () => void) => require('react').useEffect(fn, [fn]) }));

test('Inicio muestra si alcanza y guarda el saldo escrito', async () => {
  await render(<Inicio />);
  expect(screen.getByText(/Vas bien: te sobrarían S\/ 260.00/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Ajustar con mi saldo'));
  await fireEvent.changeText(screen.getByLabelText('Tu plata hoy (S/)'), 'mucho');
  await fireEvent.press(screen.getByText('Guardar'));
  expect(screen.getByText(/Escríbelo con números/)).toBeTruthy();
  expect(guardarSaldo).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('Tu plata hoy (S/)'), '120.50');
  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarSaldo).toHaveBeenCalledWith(12_050);
});

test('Reportes muestra cada categoría con su monto y porcentaje', async () => {
  jest.mocked(gastosPorCategoria).mockReturnValue([
    { categoria: 'Comida y menú', centimos: 7500 },
    { categoria: 'Pasajes', centimos: 2500 },
  ]);
  jest.mocked(gastosPorDia).mockReturnValue([0, 4000, 6000]);
  await render(<Reportes />);
  expect(screen.getByText('S/ 75.00')).toBeTruthy();
  expect(screen.getByText('75%')).toBeTruthy();
  expect(screen.getByLabelText('Gasto por día: el más alto fue el día 3 con S/ 60.00')).toBeTruthy();
});

test('Reportes sin gastos explica qué va a pasar', async () => {
  jest.mocked(gastosPorCategoria).mockReturnValue([]);
  jest.mocked(gastosPorDia).mockReturnValue([0, 0]);
  await render(<Reportes />);
  expect(screen.getByText(/Cuando tengas gastos este mes/)).toBeTruthy();
});
