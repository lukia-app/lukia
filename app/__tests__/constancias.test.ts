import { categoriaDeConstancia, enRenglones, leerConstancia, textoDeHuellaConstancia } from '../src/constancias';

// Datos inventados con la forma de las constancias; el orden es el que da el lector de imágenes
const ahora = new Date(2026, 11, 12, 18, 0);
const leer = (texto: string) => leerConstancia(texto, ahora);

const YAPE = `10:41
¡Yapeaste!
S/ 20
Rosa Quispe M.
12 dic. 2026 | 10:35 a. m.
CÓDIGO DE SEGURIDAD 1 2 3
DATOS DE LA TRANSACCIÓN
Nro. de celular *** *** 123
Destino Plin
Nro. de operación 01234567`;

test('constancia de Yape: monto, persona, hora del pago (no la del reloj) y operación', () => {
  expect(leer(YAPE)).toEqual({
    tipo: 'gasto', centimos: 2000, metodo: 'yape', contraparte: 'Rosa Quispe M.',
    fecha: new Date(2026, 11, 12, 10, 35), operacion: '01234567',
  });
});

test('transferencia de banco con etiquetas en el mismo renglón, saldo y comisión', () => {
  const r = leer(`Transferencia exitosa
Saldo disponible S/ 900.00
Monto S/ 1,250.50
Comisión S/ 0.00
Enviado a: Luis Alberto Ríos
Sábado, 05 de diciembre de 2026 - 08:15 p.m.
Número de operación: 998877`);
  expect(r).toMatchObject({ tipo: 'gasto', centimos: 125050, metodo: 'otro', contraparte: 'Luis Alberto Ríos', operacion: '998877' });
  expect(r.fecha).toEqual(new Date(2026, 11, 5, 20, 15));
});

test('Plin con etiquetas y valores en renglones separados', () => {
  expect(leer('Plin enviado\nSaldo\nS/ 300.00\nImporte\nS/ 7.50\nEnviado a\nCarla Díaz\n10/12/2026 07:05')).toMatchObject({
    tipo: 'gasto', centimos: 750, metodo: 'plin', contraparte: 'Carla Díaz', fecha: new Date(2026, 11, 10, 7, 5),
  });
});

test('lo que te yapearon es ingreso', () => {
  expect(leer('¡Te yapearon!\nS/ 15.00\nPedro Salas\n11 dic. 2026 - 01:20 pm')).toMatchObject({
    tipo: 'ingreso', centimos: 1500, contraparte: 'Pedro Salas', fecha: new Date(2026, 11, 11, 13, 20),
  });
});

test('lo que no se lee queda en null, sin inventar', () => {
  expect(leer('')).toMatchObject({ centimos: null, contraparte: null, fecha: null, operacion: null });
  expect(leer('Foto de un gato').centimos).toBeNull();
  expect(leer('Saldo disponible\nS/ 300.00').centimos).toBeNull();
  expect(leer('S/ 5\n31/02/2026 10:00').fecha).toBeNull();
  expect(leer('S/ 5\n20/12/2026 10:00').fecha).toBeNull(); // del futuro
  expect(leer('S/ 5\nDestino Yape').contraparte).toBeNull();
});

test('sin hora: la de ahora si es hoy, mediodía si fue otro día', () => {
  expect(leer('S/ 5\n12/12/2026').fecha).toEqual(ahora);
  expect(leer('S/ 5\n10/12/2026').fecha).toEqual(new Date(2026, 11, 10, 12));
});

test('junta en un renglón lo que está a la misma altura', () => {
  expect(
    enRenglones([
      { texto: 'S/ 20.00', x: 600, y: 102, alto: 40 },
      { texto: 'Yape', x: 10, y: 20, alto: 40 },
      { texto: 'Monto', x: 10, y: 100, alto: 40 },
      { texto: 'Total', x: 10, y: 150, alto: 40 },
    ]),
  ).toBe('Yape\nMonto S/ 20.00\nTotal');
});

test('la huella sale de la operación; sin ella, de todo el texto', () => {
  const huella = (t: string) => textoDeHuellaConstancia(leer(t), t);
  expect(huella(YAPE)).toBe(huella(YAPE.replace('10:41', '10:59'))); // otra captura de la misma constancia
  expect(huella('S/ 5\nAna')).not.toBe(huella('S/ 5\nEva'));
});

test('categoría: la recordada de la persona solo si sirve para ese tipo', () => {
  const gasto = leer(YAPE);
  expect(categoriaDeConstancia(gasto, null)).toEqual({ categoria: 'Yape a personas', porRevisar: false });
  expect(categoriaDeConstancia(gasto, 'Salidas')).toEqual({ categoria: 'Salidas', porRevisar: false });
  expect(categoriaDeConstancia({ ...gasto, tipo: 'ingreso' }, 'Salidas')).toEqual({ categoria: 'Otros ingresos', porRevisar: true });
});
