import { render, screen } from '@testing-library/react-native';
import { FilaMovimiento } from '../src/componentes/FilaMovimiento';
import type { Movimiento } from '../src/movimientos';

const base: Movimiento = {
  id: 'a', tipo: 'gasto', centimos: 800, categoria: 'Comida y menú', metodo: 'efectivo', origen: 'manual', comercio: null,
  nota: null, contraparte: null, fecha: new Date().toISOString(), por_revisar: 0,
};

test('el efectivo y la tarjeta llevan su distintivo', async () => {
  await render(<FilaMovimiento movimiento={base} />);
  expect(screen.getByTestId('metodo-efectivo')).toBeTruthy();
  await render(<FilaMovimiento movimiento={{ ...base, metodo: 'tarjeta' }} />);
  expect(screen.getByTestId('metodo-tarjeta')).toBeTruthy();
});

test('Yape, Plin y los bancos se reconocen por su dibujo', async () => {
  await render(<FilaMovimiento movimiento={{ ...base, metodo: 'yape' }} />);
  expect(screen.getByTestId('logo-Yape').props.width).toBe(18);
  // el banco de la huella manda sobre el método
  await render(<FilaMovimiento movimiento={{ ...base, metodo: 'tarjeta', huella: 'gmail.notificacionesbcp.com.pe:abc' }} />);
  expect(screen.getByTestId('logo-BCP')).toBeTruthy();
  expect(screen.queryByTestId('metodo-tarjeta')).toBeNull();
});

test('en "Otros" el dibujo del medio ocupa el lugar del signo de pregunta, salvo si falta revisar', async () => {
  const otros = { ...base, categoria: 'Otros', metodo: 'plin' as const };
  await render(<FilaMovimiento movimiento={otros} />);
  expect(screen.getByTestId('logo-Plin').props.width).toBe(40);
  await render(<FilaMovimiento movimiento={{ ...otros, por_revisar: 1 }} />);
  expect(screen.getByTestId('logo-Plin').props.width).toBe(18);
});
