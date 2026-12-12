import { render, screen } from '@testing-library/react-native';
import Activar from '../src/app/activar';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// La versión de GitHub se compila sin el lector de avisos: el módulo nativo no existe
jest.mock('../src/datos/avisos', () => ({ avisarAppsAlLector: jest.fn() }));
jest.mock('../src/datos/correos', () => ({ permitirCorreos: jest.fn() }));
jest.mock('../src/datos/sync', () => ({ sincronizar: jest.fn() }));
jest.mock('../modules/lukia-notificaciones', () => ({ __esModule: true, default: null }));

test('sin el lector de avisos, la activación empieza en el paso de Gmail', async () => {
  await render(<Activar />);
  expect(screen.getByText('Lo que pagas tú')).toBeTruthy();
  expect(screen.queryByText('Deja que LukIA anote por ti')).toBeNull();
});
