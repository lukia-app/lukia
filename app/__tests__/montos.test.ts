import { formatearMonto, leerMonto, montoConSigno } from '../src/montos';

test.each([
  ['8', 800],
  ['8.50', 850],
  ['8,50', 850],
  ['8.5', 850],
  [' 0.05 ', 5],
  ['19.99', 1999],
])('leerMonto acepta %p', (texto, centimos) => {
  expect(leerMonto(texto)).toBe(centimos);
});

test.each(['', 'abc', '0', '0.00', '-5', '1.234', '1,000', '1.2.3', '8.', '1e3'])('leerMonto rechaza %p', (texto) => {
  expect(leerMonto(texto)).toBeNull();
});

test('formatearMonto muestra dos decimales', () => {
  expect(formatearMonto(850)).toBe('S/ 8.50');
  expect(formatearMonto(5)).toBe('S/ 0.05');
});

test('montoConSigno no depende solo del color', () => {
  expect(montoConSigno('ingreso', 1500)).toBe('+ S/ 15.00');
  expect(montoConSigno('gasto', 800)).toBe('− S/ 8.00');
});
