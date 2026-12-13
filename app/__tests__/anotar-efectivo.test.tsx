import { fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard } from 'react-native';
import { router } from 'expo-router';
import AnotarEfectivo from '../src/app/anotar-efectivo';
import { guardarMovimiento } from '../src/datos/db';
import { sincronizar } from '../src/datos/sync';
import { api } from '../src/sesion';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null } }));
jest.mock('../src/datos/db', () => ({ guardarMovimiento: jest.fn(), totalesDelMes: () => ({ entradas: 0, salidas: 0 }) }));
jest.mock('../src/datos/sync', () => ({ sincronizar: jest.fn() }));
jest.mock('../src/sesion', () => ({ api: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

async function escribir(frase: string) {
  await render(<AnotarEfectivo />);
  await fireEvent.changeText(screen.getByLabelText('¿Qué pagaste o te dieron?'), frase);
  await fireEvent.press(screen.getByText('Siguiente'));
}

test('frase segura: vista previa sin servidor y Guardar guarda y sincroniza', async () => {
  const cerrarTeclado = jest.spyOn(Keyboard, 'dismiss');
  await escribir('menú 8 lucas');
  expect(cerrarTeclado).toHaveBeenCalled(); // el teclado no tapa Guardar
  expect(api).not.toHaveBeenCalled();
  expect(screen.getByText('− S/ 8.00')).toBeTruthy();
  expect(screen.getByText('Menú · Efectivo · hoy')).toBeTruthy();

  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarMovimiento).toHaveBeenCalledWith({
    tipo: 'gasto', centimos: 800, categoria: 'Comida y menú', metodo: 'efectivo', nota: 'Menú', por_revisar: 0,
    origen: 'frase', comercio: null, contraparte: null,
  });
  expect(sincronizar).toHaveBeenCalled();
  expect(router.back).toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Guardar')); // doble toque
  expect(guardarMovimiento).toHaveBeenCalledTimes(1);
});

test('frase dudosa: usa lo que responde la IA', async () => {
  jest.mocked(api).mockResolvedValue({ tipo: 'gasto', centimos: null, categoria: 'Salud', metodo: 'efectivo', nota: 'Dentista' });
  await escribir('gasté 40 en el dr');
  expect(api).toHaveBeenCalledWith('POST', '/ia/interpretar', { texto: 'gasté 40 en el dr' });
  expect(await screen.findByText('− S/ 40.00')).toBeTruthy(); // la IA no dio monto: se usa el del lector

  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarMovimiento).toHaveBeenCalledWith(expect.objectContaining({ centimos: 4000, categoria: 'Salud', por_revisar: 0 }));
});

test('sin monto: pide escribirlo y ni pregunta a la IA', async () => {
  for (const raro of ['almuerzo con los patas', '!?', '🙂🙂🙂', '<b>hola</b>', "'; DROP TABLE x;--"]) {
    await escribir(raro);
    expect(await screen.findByText('No entendí, escribe cuánto fue.')).toBeTruthy();
    expect(screen.queryByText('Guardar')).toBeNull();
  }
  expect(api).not.toHaveBeenCalled();
});

test('dos montos distintos: la IA elige; si no responde, pide el monto', async () => {
  jest.mocked(api).mockRejectedValue(new Error('503'));
  await escribir('menú 8 y pasaje 2');
  expect(api).toHaveBeenCalled();
  expect(await screen.findByText('No entendí, escribe cuánto fue.')).toBeTruthy();
});

test('con monto y sin IA: queda en Otros por revisar hasta elegir categoría', async () => {
  jest.mocked(api).mockRejectedValue(new Error('503'));
  await escribir('gasté 20');
  expect(await screen.findByText(/No pude ordenarlo/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Ingreso'));
  await fireEvent.press(screen.getByText('Cachuelo o trabajo'));
  await fireEvent.press(screen.getByText('Guardar'));
  expect(guardarMovimiento).toHaveBeenCalledWith(
    expect.objectContaining({ tipo: 'ingreso', centimos: 2000, categoria: 'Cachuelo o trabajo', por_revisar: 0 }),
  );
});

test('Corregir vuelve a la frase sin guardar', async () => {
  await escribir('pasaje 2');
  await fireEvent.press(screen.getByText('Corregir'));
  expect(screen.queryByText('Guardar')).toBeNull();
  expect(screen.getByText('Siguiente')).toBeTruthy();
  expect(guardarMovimiento).not.toHaveBeenCalled();
});
