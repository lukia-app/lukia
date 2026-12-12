import { render } from '@testing-library/react-native';
import Entrada from '../src/app/index';
import { yaConoceALukia } from '../src/lukia';
import { haySesion } from '../src/sesion';

const mockRedirect = jest.fn((_: { href: string }) => null);
jest.mock('expo-router', () => ({ Redirect: (p: { href: string }) => mockRedirect(p) }));
jest.mock('../src/sesion', () => ({ haySesion: jest.fn() }));
jest.mock('../src/lukia', () => ({ yaConoceALukia: jest.fn() }));

test.each([
  [false, false, '/bienvenida'],
  [true, false, '/lukia?inicio=1'],
  [true, true, '/(tabs)'],
])('con sesión %p y Lukia conocida %p va a %p', async (sesion, conocida, destino) => {
  jest.mocked(haySesion).mockReturnValue(sesion);
  jest.mocked(yaConoceALukia).mockReturnValue(conocida);
  await render(<Entrada />);
  expect(mockRedirect).toHaveBeenLastCalledWith({ href: destino });
});
