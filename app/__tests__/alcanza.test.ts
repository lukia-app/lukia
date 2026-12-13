import { calcularAlcance, type DatosAlcanza } from '../src/alcanza';

// 9 de diciembre: faltan 22 días para fin de mes
const hoy = new Date(2026, 11, 9, 15);
const datos = (cambios: Partial<DatosAlcanza>): DatosAlcanza => ({
  hoy, gastoReciente: 0, primerMovimiento: new Date(2026, 9, 1), mes: { entradas: 0, salidas: 0 }, saldo: null, ...cambios,
});

test('ritmo: promedio de los últimos 14 días', () => {
  const r = calcularAlcance(datos({ gastoReciente: 28_000 }));
  expect(r.ritmo).toBe(2000);
  expect(r.diasQueFaltan).toBe(22);
});

test('ritmo: si hay menos historia, divide entre los días que hay', () => {
  expect(calcularAlcance(datos({ gastoReciente: 6000, primerMovimiento: new Date(2026, 11, 7, 23) })).ritmo).toBe(2000);
  // primer día de uso: lo de hoy es el ritmo
  expect(calcularAlcance(datos({ gastoReciente: 1500, primerMovimiento: new Date(2026, 11, 9, 8) })).ritmo).toBe(1500);
});

test('sin saldo: te sobra', () => {
  const r = calcularAlcance(datos({ gastoReciente: 14_000, mes: { entradas: 60_000, salidas: 34_000 } }));
  // 600 − 340 − 10 × 22 = 40
  expect(r.sobrante).toBe(4000);
  expect(r.estado).toBe('bien');
  expect(r.mensaje).toBe('Vas bien: te sobrarían S/ 40.00 a fin de mes.');
});

test('sin saldo: te falta', () => {
  const r = calcularAlcance(datos({ gastoReciente: 28_000, mes: { entradas: 30_000, salidas: 20_000 } }));
  expect(r.sobrante).toBe(-34_000);
  expect(r.estado).toBe('ojo');
  expect(r.mensaje).toBe('A este ritmo te faltarían S/ 340.00 para fin de mes.');
});

test('sin gastos el ritmo es 0', () => {
  const r = calcularAlcance(datos({ mes: { entradas: 5000, salidas: 0 } }));
  expect(r.ritmo).toBe(0);
  expect(r.sobrante).toBe(5000);
});

test('sin movimientos ni saldo: empezando', () => {
  const r = calcularAlcance(datos({ primerMovimiento: null }));
  expect(r.estado).toBe('empezando');
  expect(r.ritmo).toBe(0);
});

test('con saldo: el día en que te quedas sin plata', () => {
  // saldo de hoy = 200 + 50 − 30 = 220; a 20 por día dura 11 días → 20 de diciembre
  const r = calcularAlcance(datos({ gastoReciente: 28_000, saldo: { centimos: 20_000, entradas: 5000, salidas: 3000 } }));
  expect(r.saldoHoy).toBe(22_000);
  expect(r.sinPlata).toEqual(new Date(2026, 11, 20));
  expect(r.estado).toBe('ojo');
  expect(r.mensaje).toBe('A este ritmo te quedas sin plata el día 20.');
});

test('con saldo: el día sin plata cae en otro mes', () => {
  const r = calcularAlcance(datos({ gastoReciente: 14_000, saldo: { centimos: 40_000, entradas: 0, salidas: 0 } }));
  expect(r.sinPlata).toEqual(new Date(2027, 0, 18));
  expect(r.estado).toBe('bien');
  expect(r.mensaje).toBe('Vas bien: a este ritmo tu plata te dura hasta el 18 de enero.');
});

test('con saldo menor que el ritmo: sin plata hoy', () => {
  const r = calcularAlcance(datos({ gastoReciente: 28_000, saldo: { centimos: 1000, entradas: 0, salidas: 0 } }));
  expect(r.sinPlata).toEqual(new Date(2026, 11, 9));
  expect(r.mensaje).toBe('A este ritmo te quedas sin plata hoy.');
});

test('con saldo negativo o en cero', () => {
  const r = calcularAlcance(datos({ gastoReciente: 28_000, saldo: { centimos: 1000, entradas: 0, salidas: 2500 } }));
  expect(r.saldoHoy).toBe(-1500);
  expect(r.estado).toBe('ojo');
  expect(r.mensaje).toMatch(/ya no te queda plata/);
});

test('con saldo y sin gastos no se divide entre 0', () => {
  const r = calcularAlcance(datos({ primerMovimiento: null, saldo: { centimos: 10_000, entradas: 0, salidas: 0 } }));
  expect(r.sinPlata).toBeNull();
  expect(r.estado).toBe('bien');
  expect(r.mensaje).toBe('Vas bien: tienes S/ 100.00 y estos días no gastaste.');
});

test('con saldo justo hasta fin de mes también va bien, igual que sin saldo', () => {
  // ritmo 20 por día y faltan 22 días: 440 alcanzan justo
  const r = calcularAlcance(datos({ gastoReciente: 28_000, saldo: { centimos: 44_000, entradas: 0, salidas: 0 } }));
  expect(r.estado).toBe('bien');
});

test('sin saldo ni ingresos no alarma: pide el saldo', () => {
  const r = calcularAlcance(datos({ gastoReciente: 1550, mes: { entradas: 0, salidas: 1550 } }));
  expect(r.estado).toBe('empezando');
  expect(r.sobrante).toBeNull();
  expect(r.mensaje).toBe('Para saber si te alcanza, dime cuánta plata tienes hoy.');
});
