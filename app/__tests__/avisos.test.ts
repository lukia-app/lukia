import { APPS, avisoDeLectura, categoriaDeAviso, leerAviso, textoDeHuella, type Aviso } from '../src/avisos';

const [yape, bcp] = APPS.map((a) => a.paquete);
const aviso = (app: string, titulo: string, texto: string): Aviso => ({ app, titulo, texto, hora: Date.UTC(2026, 11, 9, 15, 30, 20) });

// Lector genérico: textos con la forma típica de los avisos (se cambian por los reales cuando se tengan)
test('un consumo con tarjeta sale con el comercio', () => {
  expect(leerAviso(aviso(bcp, 'Consumo', 'Realizaste un consumo de S/ 25.50 en TAMBO SAN ISIDRO.'))).toEqual({
    tipo: 'gasto', centimos: 2550, metodo: 'tarjeta', comercio: 'TAMBO SAN ISIDRO', contraparte: null, dudoso: false,
  });
});

test('un yapeo recibido es ingreso, con la persona solo en el celular', () => {
  const l = leerAviso(aviso(yape, 'Yape', 'Juan Perez te envió un pago por S/ 10'));
  expect(l).toMatchObject({ tipo: 'ingreso', centimos: 1000, metodo: 'yape', contraparte: 'Juan Perez', dudoso: false });
});

test('un yapeo enviado es gasto a una persona', () => {
  const l = leerAviso(aviso(bcp, 'Yape', 'Yapeaste S/ 1,250.00 a Maria Lopez'));
  expect(l).toMatchObject({ tipo: 'gasto', centimos: 125000, metodo: 'yape', contraparte: 'Maria Lopez' });
});

test('sin monto en soles no hay nada que anotar', () => {
  expect(leerAviso(aviso(bcp, 'Operación en curso.', 'Hemos generado y autocompletado la clave'))).toBeNull();
  expect(leerAviso(aviso(bcp, 'Consumo', 'Realizaste un consumo de US$ 10.00 en STEAM'))).toBeNull();
});

test('si no dice si entró o salió, queda dudoso', () => {
  expect(leerAviso(aviso(bcp, 'BCP', 'Movimiento de S/ 5.00'))).toMatchObject({ tipo: 'gasto', dudoso: true });
});

test('categoría: comercio conocido, persona recordada y lo que hay que revisar', () => {
  const base = { tipo: 'gasto' as const, centimos: 100, metodo: 'tarjeta' as const, comercio: null, contraparte: null, dudoso: false };
  expect(categoriaDeAviso({ ...base, comercio: 'TAMBO SAN ISIDRO' }, null)).toEqual({ categoria: 'Comida y menú', porRevisar: false });
  expect(categoriaDeAviso({ ...base, comercio: 'XYZ SAC' }, null)).toEqual({ categoria: 'Otros', porRevisar: true });
  expect(categoriaDeAviso({ ...base, contraparte: 'Ana' }, null)).toEqual({ categoria: 'Yape a personas', porRevisar: false });
  expect(categoriaDeAviso({ ...base, tipo: 'ingreso', contraparte: 'Ana' }, null)).toEqual({ categoria: 'Otros ingresos', porRevisar: true });
  expect(categoriaDeAviso({ ...base, tipo: 'ingreso', contraparte: 'Ana' }, 'Mesada o propina')).toEqual({
    categoria: 'Mesada o propina', porRevisar: false,
  });
});

test('la huella junta el mismo aviso aunque cambien espacios o tildes, pero no otro minuto', () => {
  const a = aviso(yape, 'Yape', 'Te envió  un pago por S/ 10');
  const b = { ...a, texto: 'Te envio un pago por S/ 10', hora: a.hora + 30_000 };
  expect(textoDeHuella(a, 1000)).toBe(textoDeHuella({ ...b, hora: a.hora + 5_000 }, 1000));
  expect(textoDeHuella(a, 1000)).not.toBe(textoDeHuella({ ...b, hora: a.hora + 60_000 }, 1000));
});

test('el aviso de Inicio sale si la lectura está apagada o lleva días sin leer', () => {
  const ahora = Date.UTC(2026, 11, 9);
  expect(avisoDeLectura(false, 0, ahora)).toMatch(/apagada/);
  expect(avisoDeLectura(true, 0, ahora)).toBeNull(); // todavía no llegó ninguno
  expect(avisoDeLectura(true, ahora - 2 * 86_400_000, ahora)).toBeNull();
  expect(avisoDeLectura(true, ahora - 3 * 86_400_000, ahora)).toMatch(/hace 3 días/);
});

// Textos reales de correos (09/12/2026), con el nombre cambiado; así llegan en el resumen de Gmail
test('correo de BCP: consumo con débito pagando un Plin a una persona', () => {
  const texto =
    'Hola Ana Maria, Realizaste un consumo de S/ 1.00 con tu Tarjeta de Débito BCP en PLIN-JUAN PEREZ GO. Por tu seguridad, te enviamos los datos de tu operación. Monto Total del consumo S/ 1.00';
  expect(leerAviso(aviso('gmail', '', texto))).toEqual({
    tipo: 'gasto', centimos: 100, metodo: 'plin', comercio: null, contraparte: 'JUAN PEREZ GO', dudoso: false,
  });
});

test('correo de BCP: consumo en un comercio', () => {
  const texto = 'Hola Ana, Realizaste un consumo de S/ 20.00 con tu Tarjeta de Débito BCP en TAMBO LA MARINA. Por tu seguridad';
  expect(leerAviso(aviso('gmail', '', texto))).toMatchObject({ tipo: 'gasto', centimos: 2000, metodo: 'tarjeta', comercio: 'TAMBO LA MARINA' });
});

test('correo de Scotiabank: transferencia recibida', () => {
  const texto =
    'Hola ANA, Esta es la constancia de la transferencia que has recibido: ---------------------------------------------- Monto recibido: S/ 20.00 Destino: Cuenta Digital Scotiabank *** ***0549 Fecha y hora: 09/12/2026 a las 09:44:44';
  expect(leerAviso(aviso('gmail', '', texto))).toMatchObject({ tipo: 'ingreso', centimos: 2000, dudoso: false });
});

test('correo de Yape: yapeo hecho', () => {
  const texto = 'Por tu seguridad, te notificamos que realizaste un yapeo ¡Acabas de yapear exitosamente! Monto de yapeo S/ 240.00';
  expect(leerAviso(aviso('gmail', '', texto))).toMatchObject({ tipo: 'gasto', centimos: 24000, metodo: 'yape', dudoso: false });
});
