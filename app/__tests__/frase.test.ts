import { leerFrase } from '../src/frase';

// [frase, céntimos, categoría, seguro]
const GASTOS: [string, number | null, string | null, boolean][] = [
  ['menu 8 lucas efectivo', 800, 'Comida y menú', true],
  ['Menú 8 soles', 800, 'Comida y menú', true],
  ['pasaje 1.50', 150, 'Pasajes', true],
  ['pasaje 1,50', 150, 'Pasajes', true],
  ['luca y media chifa', 150, 'Comida y menú', true],
  ['dos lucas y media de galletas', 250, 'Comida y menú', true],
  ['8 con 50 copias', 850, 'Universidad', true],
  ['ocho con cincuenta de impresiones', 850, 'Universidad', true],
  ['s/ 12 almuerzo', 1200, 'Comida y menú', true],
  ['S/. 12.50 almuerzo', 1250, 'Comida y menú', true],
  ['almuerzo S/12', 1200, 'Comida y menú', true],
  ['combi 2 soles', 200, 'Pasajes', true],
  ['taxi 15', 1500, 'Pasajes', true],
  ['uber 18.90', 1890, 'Pasajes', true],
  ['metropolitano 3.20', 320, 'Pasajes', true],
  ['metro 25', 2500, 'Comida y menú', true],
  ['compras en plaza vea 40', 4000, 'Comida y menú', true],
  ['veinticinco lucas recarga', 2500, 'Celular e internet', true],
  ['treinta y cinco soles de internet', 3500, 'Celular e internet', true],
  ['un sol de pan', 100, 'Comida y menú', true],
  ['doscientos soles de matrícula', 20000, 'Universidad', true],
  ['ciento treinta y cinco de pasajes', 13500, 'Pasajes', true],
  ['matrícula dos mil quinientos', 250000, 'Universidad', true],
  ['mil doscientos cincuenta de matrícula', 125000, 'Universidad', true],
  ['una gaseosa 3 soles', 300, 'Comida y menú', true],
  ['cine 15 mangos', 1500, 'Salidas', true],
  ['chelas 20', 2000, 'Salidas', true],
  ['zapatillas 120', 12000, 'Compras', true],
  ['pastillas en inkafarma 9.50', 950, 'Salud', true],
  ['matrícula 350', 35000, 'Universidad', true],
  ['libro 45.', 4500, 'Universidad', true],
  ['salchipapa 7', 700, 'Comida y menú', true],
  ['8lucas menu', 800, 'Comida y menú', true],
  ['almuerzo con los patas', null, 'Comida y menú', false],
  ['menu 8 y pasaje 2', null, 'Comida y menú', false],
  ['gasté 20', 2000, null, false],
  ['dos menus 16 soles', null, 'Comida y menú', false],
  ['pasaje al metro 2', 200, 'Pasajes', false], // dos categorías: mejor que lo vea la IA
  ['', null, null, false],
];

test.each(GASTOS)('%s', (frase, centimos, categoria, seguro) => {
  const r = leerFrase(frase);
  expect(r).toMatchObject({ tipo: 'gasto', centimos, categoria, seguro });
});

test.each([
  ['me dieron 50 de propina', 5000, 'Mesada o propina'],
  ['cien soles de mesada', 10000, 'Mesada o propina'],
  ['me pagaron 80 por el cachuelo', 8000, 'Cachuelo o trabajo'],
  ['vendí mi polo 30', 3000, 'Cachuelo o trabajo'],
  ['cobré 200', 20000, 'Cachuelo o trabajo'],
  ['me devolvieron 10', 1000, 'Me devolvieron'],
  ['sueldo 500', 50000, 'Cachuelo o trabajo'],
  ['propinas 20', 2000, 'Mesada o propina'],
])('ingreso: %s', (frase, centimos, categoria) => {
  expect(leerFrase(frase)).toMatchObject({ tipo: 'ingreso', centimos, categoria, seguro: true });
});

test('recibí sin categoría no es seguro', () => {
  expect(leerFrase('recibí 40')).toMatchObject({ tipo: 'ingreso', centimos: 4000, categoria: null, seguro: false });
});

test('palabras como "constructor" no son montos', () => {
  expect(leerFrase('le di 50 al constructor').centimos).toBe(5000);
});

test('"pago" solo no lo vuelve ingreso', () => {
  expect(leerFrase('pago de la matrícula 350')).toMatchObject({ tipo: 'gasto', categoria: 'Universidad' });
});

test('método de pago', () => {
  expect(leerFrase('yapeé 15 al tambo')).toMatchObject({ metodo: 'yape', centimos: 1500, categoria: 'Comida y menú' });
  expect(leerFrase('me yapearon 20')).toMatchObject({ metodo: 'yape', tipo: 'ingreso' });
  expect(leerFrase('plin 10 menu').metodo).toBe('plin');
  expect(leerFrase('ripley 99 con tarjeta').metodo).toBe('tarjeta');
  expect(leerFrase('menu 8').metodo).toBe('efectivo');
});

test('la nota es la palabra que dio la categoría, como se escribió', () => {
  expect(leerFrase('menú 8').nota).toBe('Menú');
  expect(leerFrase('8 en plaza vea').nota).toBe('Plaza vea');
  expect(leerFrase('gasté 8').nota).toBeNull();
});

test('palabras de número sueltas o al revés no se suman mal', () => {
  expect(leerFrase('cinco cuatro pasaje').centimos).toBeNull(); // dos montos: que lo vea la IA
  expect(leerFrase('novecientos mil mil soles').centimos).toBeNull(); // pasa el tope
});
