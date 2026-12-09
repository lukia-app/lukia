import { categorizarComercios } from '../src/datos/avisos';
import { comerciosPorRevisar, ponerCategoriaDeComercio } from '../src/datos/db';
import { api } from '../src/sesion';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { getCurrentUser: () => null } }));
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
