import { fireEvent, render, screen } from '@testing-library/react-native';
import Inicio from '../src/app/(tabs)/index';
import Reportes from '../src/app/(tabs)/reportes';
import { gastosPorCategoria, gastosPorDia, guardarSaldo } from '../src/datos/db';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null } }));
jest.mock('../src/datos/db', () => ({
  CLAVE_CONSTANCIAS: 'constancias:vistas',
  listarMovimientos: () => [],
  datosAlcanza: () => ({
    hoy: new Date(),
    mes: { entradas: 60_000, salidas: 34_000 },
    gastoReciente: 0,
    primerMovimiento: new Date(2026, 0, 1),
    saldo: null,
  }),
  guardarSaldo: jest.fn(),
  gastosPorCategoria: jest.fn(),
  gastosPorDia: jest.fn(),
}));
jest.mock('../src/lukia', () => ({
  ...jest.requireActual('../src/lukia'),
  leerPlanes: () => [{ id: 'p1', nombre: 'Laptop', meta: 120_000, semanal: 4000, recorte: 'Salidas' }],
}));
jest.mock('../src/avisoTope', () => ({ topeCambiado: async () => {} }));
jest.mock('../src/datos/sync', () => ({ useRecargar: (fn: () => void) => require('react').useEffect(fn, [fn]) }));

test('Inicio muestra si alcanza y guarda el saldo escrito', async () => {
  await render(<Inicio />);
  // versión sin lector de avisos: cuenta cómo se anota ahora
  expect(screen.getByText(/comparte la constancia/)).toBeTruthy();
  expect(screen.getByText(/Vas bien: te sobrarían S\/ 260.00/)).toBeTruthy();
  // Lukia a mano y su plan guardado
  expect(screen.getByText('Pregúntale a Lukia')).toBeTruthy();
  expect(screen.getByText('Laptop')).toBeTruthy();
  expect(screen.getByText(/en 30 semanas/)).toBeTruthy();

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
