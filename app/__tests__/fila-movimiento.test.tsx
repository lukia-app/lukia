import { render, screen } from '@testing-library/react-native';
import { FilaMovimiento } from '../src/componentes/FilaMovimiento';
import type { Movimiento } from '../src/movimientos';

const base: Movimiento = {
  id: 'a', tipo: 'gasto', centimos: 800, categoria: 'Comida y menú', metodo: 'efectivo', origen: 'manual', comercio: null,
  nota: null, contraparte: null, fecha: new Date().toISOString(), por_revisar: 0,
};

test('el efectivo y la tarjeta llevan su distintivo; Yape no lleva uno inventado', async () => {
  await render(<FilaMovimiento movimiento={base} />);
  expect(screen.getByTestId('metodo-efectivo')).toBeTruthy();
  await render(<FilaMovimiento movimiento={{ ...base, metodo: 'tarjeta' }} />);
  expect(screen.getByTestId('metodo-tarjeta')).toBeTruthy();
  await render(<FilaMovimiento movimiento={{ ...base, metodo: 'yape' }} />);
  expect(screen.queryByTestId(/^metodo-/)).toBeNull();
});
