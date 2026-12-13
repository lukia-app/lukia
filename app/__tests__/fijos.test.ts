import Storage from 'expo-sqlite/kv-store';
import { calcularAlcance } from '../src/alcanza';
import { estadoFijos, fijoDe, ponerFijo, quitarFijo } from '../src/fijos';
import type { Movimiento } from '../src/movimientos';

const mockDatos = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockDatos.get(k) ?? null, setItemSync: (k: string, v: string) => mockDatos.set(k, v) },
}));
beforeEach(() => mockDatos.clear());

const hoy = new Date(2026, 11, 12, 15);
const pago = (comercio: string, centimos: number, mes: number, dia: number): Movimiento => ({
  id: `${comercio}${mes}${dia}`, tipo: 'gasto', centimos, categoria: 'Otros', metodo: 'tarjeta', origen: 'notificacion',
  comercio, nota: null, contraparte: null, fecha: new Date(2026, mes, dia, 12).toISOString(), por_revisar: 0,
});

test('lo que falta pagar este mes se aparta, y lo pagado no', () => {
  ponerFijo({ nombre: 'Netflix', centimos: 4490, dia: 28 });
  ponerFijo({ nombre: 'Gym', centimos: 8000, dia: 5 });
  const e = estadoFijos([pago('NETFLIX', 4490, 10, 28), pago('Gym', 8500, 11, 6)], hoy);
  expect(e.lista.map((f) => [f.fijo.nombre, f.pagado])).toEqual([['Gym', true], ['Netflix', false]]);
  expect(e.porPagar).toBe(4490);
});

test('el alquiler del 1 pagado el 30 cuenta; el del mes pasado y un yapeo chico a la misma persona, no', () => {
  ponerFijo({ nombre: 'Alquiler', centimos: 50_000, dia: 1 });
  expect(estadoFijos([pago('Alquiler', 50_000, 10, 30)], hoy).porPagar).toBe(0);
  expect(estadoFijos([pago('Alquiler', 50_000, 10, 1), pago('Alquiler', 1000, 11, 2)], hoy).porPagar).toBe(50_000);
});

test('un pago del 31 vence el último día en los meses cortos', () => {
  ponerFijo({ nombre: 'Luz', centimos: 6000, dia: 31 });
  expect(estadoFijos([], new Date(2027, 1, 10)).lista[0].vence).toEqual(new Date(2027, 1, 28));
});

test('sugiere lo que se repite al mes; no la bodega de siempre, ni lo que ya dijo que no', () => {
  const spotify = [pago('Spotify', 2090, 10, 10), pago('Spotify', 2090, 11, 10)];
  const bodega = [pago('Bodega', 500, 10, 10), pago('Bodega', 500, 10, 20), pago('Bodega', 500, 10, 25), pago('Bodega', 500, 11, 10)];
  expect(estadoFijos(bodega, hoy).sugerencia).toBeNull();
  expect(estadoFijos([...bodega, ...spotify], hoy).sugerencia).toEqual({ nombre: 'Spotify', centimos: 2090, dia: 10 });
  quitarFijo('Spotify');
  expect(estadoFijos(spotify, hoy).sugerencia).toBeNull();
});

test('una entrada o un gasto sin nombre no puede ser fijo, y un dato dañado no rompe Inicio', () => {
  expect(fijoDe({ ...pago('Ana', 100, 11, 1), tipo: 'ingreso' })).toBeNull();
  expect(fijoDe({ ...pago('', 100, 11, 1), comercio: null })).toBeNull();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  Storage.setItemSync('fijos', '{roto');
  expect(estadoFijos([], hoy).lista).toEqual([]);
});

test('"¿Me alcanza?" descuenta lo que falta pagar', () => {
  const fijos = { lista: [], sugerencia: null, porPagar: 10_000 };
  const datos = { hoy, gastoReciente: 14_000, primerMovimiento: new Date(2026, 9, 1), mes: { entradas: 60_000, salidas: 20_000 }, fijos };
  // 600 − 200 − 100 − 10 × 19 = 110
  expect(calcularAlcance({ ...datos, saldo: null }).sobrante).toBe(11_000);
  // (200 − 100) / 10 = 10 días
  const saldo = (centimos: number) => ({ centimos, entradas: 0, salidas: 0 });
  expect(calcularAlcance({ ...datos, saldo: saldo(20_000) }).mensaje).toBe('A este ritmo te quedas sin plata el día 22.');
  expect(calcularAlcance({ ...datos, saldo: saldo(8000) }).mensaje).toBe(
    'Tienes S/ 80.00 y te falta pagar S/ 100.00 de tus pagos fijos.',
  );
});
