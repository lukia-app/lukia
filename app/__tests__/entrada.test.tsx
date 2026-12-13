import { render } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import Entrada from '../src/app/index';
import { yaConoceALukia } from '../src/lukia';
import { haySesion } from '../src/sesion';

const mockRedirect = jest.fn((_: { href: string }) => null);
jest.mock('expo-router', () => ({ Redirect: (p: { href: string }) => mockRedirect(p) }));
jest.mock('../src/sesion', () => ({ haySesion: jest.fn() }));
jest.mock('../src/lukia', () => ({ yaConoceALukia: jest.fn() }));
jest.mock('../modules/lukia-notificaciones', () => null); // la versión de GitHub, sin lector de avisos
jest.mock('../src/datos/db', () => ({ CLAVE_CONSTANCIAS: 'constancias:vistas' }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: jest.fn() } }));

test.each([
  [false, null, false, '/bienvenida'],
  [true, null, false, '/activar'], // salió de la guía con el botón atrás: vuelve a verla
  [true, 'si', false, '/lukia?inicio=1'],
  [true, 'si', true, '/(tabs)'],
])('con sesión %p, guía %p y Lukia conocida %p va a %p', async (sesion, guia, conocida, destino) => {
  jest.mocked(haySesion).mockReturnValue(sesion);
  jest.mocked(Storage.getItemSync).mockReturnValue(guia);
  jest.mocked(yaConoceALukia).mockReturnValue(conocida);
  await render(<Entrada />);
  expect(mockRedirect).toHaveBeenLastCalledWith({ href: destino });
});
