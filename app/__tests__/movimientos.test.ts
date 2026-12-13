import { agruparPorDia, detalleDeMovimiento, filtrar, nombreDeMovimiento, origenDeMovimiento, type Movimiento } from '../src/movimientos';

function mov(cambios: Partial<Movimiento>): Movimiento {
  return {
    id: Math.random().toString(), tipo: 'gasto', centimos: 100, categoria: 'Otros', metodo: 'yape', origen: 'notificacion',
    comercio: null, nota: null, contraparte: null, fecha: new Date(2026, 11, 1, 13).toISOString(), por_revisar: 0,
    ...cambios,
  };
}

const hoy = new Date(2026, 11, 1, 20);
const lista = [
  mov({ tipo: 'gasto', centimos: 800, fecha: new Date(2026, 11, 1, 13).toISOString() }),
  mov({ tipo: 'ingreso', centimos: 1500, fecha: new Date(2026, 11, 1, 11).toISOString() }),
  mov({ tipo: 'gasto', centimos: 2500, por_revisar: 1, fecha: new Date(2026, 10, 30, 21).toISOString() }),
  mov({ tipo: 'gasto', centimos: 1000, fecha: new Date(2026, 10, 24, 8).toISOString() }),
];

test('filtrar separa entradas, salidas y por revisar', () => {
  expect(filtrar(lista, 'todo')).toHaveLength(4);
  expect(filtrar(lista, 'entra').map((m) => m.centimos)).toEqual([1500]);
  expect(filtrar(lista, 'sale').map((m) => m.centimos)).toEqual([800, 2500, 1000]);
  expect(filtrar(lista, 'revisar').map((m) => m.centimos)).toEqual([2500]);
});

test('agruparPorDia pone hoy, ayer y la fecha, con sus totales', () => {
  const dias = agruparPorDia(lista, hoy);
  expect(dias.map((d) => d.titulo)).toEqual(['HOY', 'AYER, LUNES', expect.stringMatching(/^MARTES,? 24 DE NOVIEMBRE$/)]);
  expect(dias[0]).toMatchObject({ entradas: 1500, salidas: 800 });
  expect(dias[1]).toMatchObject({ entradas: 0, salidas: 2500 });
});

test('nombreDeMovimiento prefiere comercio, luego persona y nota', () => {
  expect(nombreDeMovimiento(mov({ comercio: 'Tambo', contraparte: 'Carla' }))).toBe('Tambo');
  expect(nombreDeMovimiento(mov({ contraparte: 'Carla', nota: 'x' }))).toBe('Carla');
  expect(nombreDeMovimiento(mov({ nota: 'Menú' }))).toBe('Menú');
  expect(nombreDeMovimiento(mov({ categoria: 'Pasajes' }))).toBe('Pasajes');
  expect(nombreDeMovimiento(mov({ comercio: 'Tambo', por_revisar: 1 }))).toBe('Tambo');
});

test('agruparPorDia agrega el año si no es el actual', () => {
  const [dia] = agruparPorDia([mov({ fecha: new Date(2025, 10, 24, 8).toISOString() })], hoy);
  expect(dia.titulo).toMatch(/2025/);
});

test('origenDeMovimiento saca el banco o la app de la huella', () => {
  expect(origenDeMovimiento(mov({ huella: 'gmail.notificacionesbcp.com.pe:abc' }))).toBe('BCP');
  expect(origenDeMovimiento(mov({ huella: 'gmail.yape.com.pe:abc' }))).toBe('Yape');
  expect(origenDeMovimiento(mov({ huella: 'gmail.scotiabank.com.pe:abc' }))).toBe('Scotiabank');
  expect(origenDeMovimiento(mov({ huella: 'gmail.bn.com.pe:abc' }))).toBe('Banco de la Nación');
  expect(origenDeMovimiento(mov({ huella: 'com.bcp.innovacxion.yapeapp:abc' }))).toBe('Yape');
  expect(origenDeMovimiento(mov({ huella: 'pe.com.interbank.mobilebanking:abc' }))).toBe('Interbank');
  // correos de antes del 12/12 y lo anotado a mano: el método
  expect(origenDeMovimiento(mov({ huella: 'gmail:abc', metodo: 'plin' }))).toBe('Plin');
  expect(origenDeMovimiento(mov({ huella: null, metodo: 'efectivo', origen: 'frase' }))).toBe('Efectivo');
  expect(origenDeMovimiento(mov({ huella: 'v1:importado', metodo: 'otro' }))).toBe('Otro');
});

test('con fecha, solo lo de hoy muestra la hora', () => {
  const detalle = (fecha: Date, conFecha = true) => detalleDeMovimiento(mov({ fecha: fecha.toISOString() }), conFecha, hoy);
  expect(detalle(new Date(2026, 11, 1, 13))).toMatch(/^Otros · 1:00/);
  expect(detalle(new Date(2026, 10, 30, 23, 59))).toBe('Otros · ayer');
  expect(detalle(new Date(2026, 10, 28, 18))).toMatch(/^Otros · 28 nov/);
  // agrupada por día, la fecha ya está en el título
  expect(detalle(new Date(2026, 10, 28, 18), false)).toMatch(/^Otros · 6:00/);
});
