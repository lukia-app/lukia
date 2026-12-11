import { categorizarComercios, procesarAvisos } from '../src/datos/avisos';
import { comerciosPorRevisar, guardarAvisos, ponerCategoriaDeComercio } from '../src/datos/db';
import { api } from '../src/sesion';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { getCurrentUser: () => null } }));
const mockCola: string[] = [];
jest.mock('../modules/lukia-notificaciones', () => ({
  __esModule: true,
  default: { ponerApps: jest.fn(), vaciarCola: () => mockCola.splice(0) },
}));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, digestStringAsync: async (_: string, t: string) => t }));
jest.mock('../src/sesion', () => ({ api: jest.fn() }));
jest.mock('../src/datos/db', () => ({
  CLAVE_COMERCIOS: 'ia:comercios',
  comerciosPorRevisar: jest.fn(),
  ponerCategoriaDeComercio: jest.fn(() => 2),
  guardarAvisos: jest.fn(),
}));

test('pregunta una sola vez por comercio y solo pone las categorías que llegaron', async () => {
  jest.mocked(comerciosPorRevisar).mockReturnValue(['TAMBO', 'XYZ SAC']);
  jest.mocked(api).mockResolvedValue({ categorias: ['Comida y menú', null] });
  expect(await categorizarComercios()).toBe(2);
  expect(api).toHaveBeenCalledWith('POST', '/ia/categorizar', { comercios: ['TAMBO', 'XYZ SAC'] });
  expect(ponerCategoriaDeComercio).toHaveBeenCalledTimes(1);
  expect(ponerCategoriaDeComercio).toHaveBeenCalledWith('TAMBO', 'Comida y menú');

  // la segunda vez ya no hay nada nuevo que preguntar
  expect(await categorizarComercios()).toBe(0);
  expect(api).toHaveBeenCalledTimes(1);
});

test('de la cola solo pasan los pagos claros: un anuncio con monto se descarta', async () => {
  const linea = (texto: string) => JSON.stringify({ app: 'com.bcp.innovacxion.yapeapp', titulo: 'Yape', texto, hora: 1 });
  mockCola.push(linea('Yapea S/ 50 en tiendas y participa en el sorteo'), linea('Juan Perez te envió un pago por S/ 10'));
  jest.mocked(guardarAvisos).mockReturnValue(1);
  expect(await procesarAvisos()).toBe(1);
  const [listos] = jest.mocked(guardarAvisos).mock.calls[0];
  expect(listos.map((l: { aviso: { texto: string } }) => l.aviso.texto)).toEqual(['Juan Perez te envió un pago por S/ 10']);
});
