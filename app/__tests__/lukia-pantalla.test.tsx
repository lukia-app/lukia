import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import Lukia from '../src/app/lukia';
import { borrarChat, cambiarDeChat, guardarChat, guardarModelo, leerModelo, marcarConocida } from '../src/lukia';
import { api, ErrorServidor } from '../src/sesion';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: jest.fn() }));
const mockOyentes: Record<string, (e: unknown) => void> = {};
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: { requestPermissionsAsync: jest.fn(), start: jest.fn(), stop: jest.fn(), abort: jest.fn() },
  useSpeechRecognitionEvent: (nombre: string, fn: (e: unknown) => void) => {
    mockOyentes[nombre] = fn;
  },
}));
jest.mock('../src/sesion', () => ({
  api: jest.fn(),
  ErrorServidor: class extends Error {
    status: number;
    motivo?: string;
    constructor(codigo: number, _ruta?: string, motivo?: string) {
      super();
      this.status = codigo;
      this.motivo = motivo;
    }
  },
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => ({
    canceled: false,
    assets: [{ uri: 'file:///estado.pdf', name: 'estado.pdf', mimeType: 'application/pdf', size: 1000 }],
  }),
}));
jest.mock('expo-file-system', () => ({ File: class { base64 = async () => 'UERG' } }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(async () => []) }));
jest.mock('../src/lukia', () => {
  let n = 0;
  return {
    ...jest.requireActual('../src/lukia'),
    contextoDeHoy: () => 'DATOS DE PRUEBA',
    leerChat: () => [],
    guardarChat: jest.fn(),
    leerChats: () => [
      { id: 'c1', titulo: 'Mi plan laptop', fecha: '2026-12-10T15:00:00.000Z', mensajes: [{ id: 'v1', rol: 'u', texto: 'Mi plan laptop 🙂' }] },
    ],
    cambiarDeChat: jest.fn((ch: { mensajes: unknown[] } | null) => ch?.mensajes ?? []),
    borrarChat: jest.fn(),
    marcarConocida: jest.fn(),
    leerModelo: jest.fn(() => null),
    guardarModelo: jest.fn(),
    // como la de verdad, pero sin guardar: el plan va en el mensaje si Lukia lo mandó
    respuestaDeLukia: jest.fn((texto: string, acciones: { tipo: string }[]) => {
      const plan = acciones.find((a) => a.tipo === 'plan');
      return { id: `r${++n}`, rol: 'l', texto, ...(plan && { plan: { id: `p${n}`, ...plan } }) };
    }),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

async function escribir(texto: string) {
  await fireEvent.changeText(screen.getByLabelText('Escríbele a Lukia'), texto);
  await fireEvent.press(screen.getByLabelText('Enviar'));
}

test('saluda sola, manda la conversación con el resumen y muestra el plan', async () => {
  jest.mocked(api).mockResolvedValue({
    texto: 'Te armé un plan',
    acciones: [{ tipo: 'plan', nombre: 'Laptop', meta: 120_000, semanal: 4000, recorte: null }],
  });
  await render(<Lukia />);
  expect(screen.getByText(/Soy Lukia/)).toBeTruthy();

  await escribir('ármame un plan');
  expect(api).toHaveBeenCalledWith(
    'POST',
    '/ia/chat',
    {
      mensajes: [expect.objectContaining({ rol: 'l' }), { rol: 'u', texto: 'ármame un plan' }],
      contexto: 'DATOS DE PRUEBA',
      version: 3,
    },
    35_000,
  );
  expect(screen.getByText('ármame un plan')).toBeTruthy();
  expect(screen.getByText('Te armé un plan')).toBeTruthy();
  expect(screen.getByText(/juntas S\/ 1,200.00 en 30 semanas \(unos 7 meses\)/)).toBeTruthy();
  // se guarda una vez por vuelta, con la respuesta
  expect(guardarChat).toHaveBeenCalledTimes(1);
  expect(jest.mocked(guardarChat).mock.calls[0][0]).toHaveLength(3);
});

test('si se pasa del tope del día, lo dice sin perder lo escrito', async () => {
  jest.mocked(api).mockRejectedValue(new ErrorServidor(429, '/ia/chat'));
  await render(<Lukia />);
  await escribir('hola');
  expect(screen.getByText(/Mañana seguimos/)).toBeTruthy();
  expect(screen.getByText('hola')).toBeTruthy();
});

test.each([
  [new ErrorServidor(503, '/ia/chat'), /no pudo responder/],
  [new TypeError('Network request failed'), /No hay conexión/],
  [Object.assign(new Error('tarde'), { name: 'TimeoutError' }), /No hay conexión/],
  [new SyntaxError('JSON roto'), /Algo falló/],
])('cada falla tiene su aviso (%s)', async (falla, aviso) => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.mocked(api).mockRejectedValue(falla);
  await render(<Lukia />);
  await escribir('hola');
  expect(screen.getByText(aviso)).toBeTruthy();
});

test('la primera vez se puede saltar, y cuando Lukia arma el plan aparece "Ir a la app"', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ inicio: '1' });
  jest.mocked(api).mockResolvedValueOnce({ texto: 'Anotado', acciones: [{ tipo: 'perfil', ingreso: 60_000 }] });
  jest.mocked(api).mockResolvedValueOnce({
    texto: 'Ya tengo todo: aquí está tu plan',
    acciones: [{ tipo: 'plan', nombre: 'Laptop', meta: 300_000, semanal: 5000, recorte: null }],
  });
  await render(<Lukia />);
  await escribir('me dan 600 al mes');
  expect(screen.queryByText('Ir a la app')).toBeNull();
  expect(jest.mocked(api).mock.calls[0][2]).toMatchObject({ contexto: 'DATOS DE PRUEBA' });
  await escribir('para una laptop de 3000');
  await fireEvent.press(screen.getByText('Ir a la app'));
  expect(router.replace).toHaveBeenCalledWith('/(tabs)');
  expect(marcarConocida).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Saltar'));
  expect(marcarConocida).toHaveBeenCalledTimes(2);
});

test('modo conversación: Lukia responde en voz alta y vuelve a escuchar', async () => {
  jest.mocked(api).mockResolvedValue({ texto: 'Gastas más en comida', acciones: [] });
  jest.mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([
    { identifier: 'es-us-x-sfb-local', name: 'es-us-x-sfb-local', language: 'es-US', quality: 'Default' },
    { identifier: 'es-us-x-esd-network', name: 'es-us-x-esd-network', language: 'es-US', quality: 'Default' },
  ] as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Conversar con Lukia en voz alta'));
  expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Toca el micrófono para hablarme')).toBeTruthy();

  mockOyentes.result({ results: [{ transcript: 'en qué gasto más' }] });
  mockOyentes.end({});
  await screen.findByText('Gastas más en comida');
  expect(Speech.speak).toHaveBeenCalledWith('Gastas más en comida', expect.objectContaining({ language: 'es-US', voice: 'es-us-x-esd-network' }));
  // al terminar de hablar, escucha otra vez
  await jest.mocked(Speech.speak).mock.calls[0][1]!.onDone!();
  expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledTimes(2);

  await fireEvent.press(screen.getByLabelText('Terminar la conversación por voz'));
  expect(ExpoSpeechRecognitionModule.abort).toHaveBeenCalled();
  expect(Speech.stop).toHaveBeenCalled();
  expect(screen.getByLabelText('Escríbele a Lukia')).toBeTruthy();
});

test('un dictado larguísimo se corta al tope del servidor', async () => {
  jest.mocked(api).mockResolvedValue({ texto: 'Ok', acciones: [] });
  jest.mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Hablarle a Lukia'));
  mockOyentes.result({ results: [{ transcript: 'a'.repeat(700) }] });
  mockOyentes.end({});
  await screen.findByText('Ok');
  const { mensajes } = jest.mocked(api).mock.calls[0][2] as { mensajes: { texto: string }[] };
  expect(mensajes.at(-1)!.texto).toHaveLength(600);
});

test('hablarle: pide el micrófono y manda lo dictado al terminar', async () => {
  jest.mocked(api).mockResolvedValue({ texto: 'Te escuché', acciones: [] });
  jest.mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Hablarle a Lukia'));
  expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledWith({ lang: 'es-PE', interimResults: true });

  await fireEvent(screen.getByLabelText('Escríbele a Lukia'), 'focus'); // fuerza un render
  mockOyentes.result({ results: [{ transcript: 'cuanto gaste hoy' }] });
  mockOyentes.end({});
  expect(await screen.findByText('Te escuché')).toBeTruthy();
  expect(jest.mocked(api).mock.calls[0][2]).toMatchObject({ mensajes: expect.arrayContaining([{ rol: 'u', texto: 'cuanto gaste hoy' }]) });
});

test('sin permiso del micrófono explica cómo darlo', async () => {
  jest.mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync).mockResolvedValue({ granted: false } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Hablarle a Lukia'));
  expect(screen.getByText(/dale permiso al micrófono/)).toBeTruthy();
  expect(ExpoSpeechRecognitionModule.start).not.toHaveBeenCalled();
});

test('un PDF con clave: la pide, lo abre y Lukia lo comenta con el texto del archivo', async () => {
  jest.mocked(api)
    .mockRejectedValueOnce(new ErrorServidor(422, '/ia/archivo', 'clave'))
    .mockResolvedValueOnce({ texto: 'CONSUMO TAMBO 25.50' })
    .mockResolvedValueOnce({ texto: 'Veo un consumo en Tambo', acciones: [] });
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Mandarle un archivo a Lukia (PDF o foto)'));
  expect(await screen.findByText(/estado.pdf tiene clave/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Clave del PDF'), '12345678');
  await fireEvent.press(screen.getByText('Abrir'));
  expect(await screen.findByText('Veo un consumo en Tambo')).toBeTruthy();
  expect(api).toHaveBeenNthCalledWith(2, 'POST', '/ia/archivo', { tipo: 'pdf', datos: 'UERG', clave: '12345678' }, 60_000);
  const [, , cuerpo] = jest.mocked(api).mock.calls[2];
  expect(cuerpo).toMatchObject({ archivo: 'CONSUMO TAMBO 25.50' });
  expect(screen.getByText('📎 estado.pdf')).toBeTruthy();
  expect(screen.queryByLabelText('Clave del PDF')).toBeNull();
});

test('Chats: el menú abre el historial, un chat anterior y uno nuevo; borrar es manteniendo presionado', async () => {
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText(/^Chats/));
  await fireEvent.press(screen.getByText('Mi plan laptop'));
  expect(cambiarDeChat).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  // en el chat (y como título del abierto en el menú, que se cierra animado)
  expect(screen.getAllByText('Mi plan laptop 🙂').length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByLabelText(/^Chats/));
  await fireEvent.press(screen.getByText('Nuevo chat'));
  expect(cambiarDeChat).toHaveBeenLastCalledWith(null);
  expect(screen.getByText('¡Hola de nuevo! ¿En qué te ayudo?')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(/^Chats/));
  await fireEvent(screen.getByHintText('Mantén presionado para borrarlo'), 'longPress');
  expect(screen.getByText('¿Seguro que quieres borrar este chat?')).toBeTruthy();
  expect(borrarChat).not.toHaveBeenCalled(); // falta confirmar
  await fireEvent.press(screen.getByText('Sí, borrar'));
  expect(borrarChat).toHaveBeenCalledWith('c1');
  expect(guardarChat).not.toHaveBeenCalled();
});

test('la barra de memoria avisa cuando el chat ya es largo', async () => {
  await render(<Lukia />);
  expect(screen.getByLabelText('Memoria de Lukia en este chat')).toBeTruthy();
  expect(screen.queryByText(/Este chat ya es largo/)).toBeNull();
  expect(screen.getByText('3%')).toBeTruthy(); // el saludo: 1 de 40
  for (let i = 0; i < 20; i++) {
    jest.mocked(api).mockResolvedValueOnce({ texto: `ok ${i}`, acciones: [] });
    await escribir(`hola ${i}`);
  }
  // 1 saludo + 40 mensajes: la lista no los dibuja todos, así que se mira la barra
  expect(api).toHaveBeenCalledTimes(20);
  expect(await screen.findByText(/Este chat ya es largo/)).toBeTruthy();
  expect(screen.getByText('100%')).toBeTruthy();
});

test('en la primera conversación no hay botón de chats', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ inicio: '1' });
  await render(<Lukia />);
  expect(screen.queryByLabelText(/^Chats/)).toBeNull();
});

test('mientras escucha, el menú de chats no se abre', async () => {
  jest.mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Hablarle a Lukia'));
  await act(async () => mockOyentes.start({}));
  expect(screen.getByLabelText(/^Chats/)).toBeDisabled();
});

async function pedirDeepSeek(codigo: string) {
  await fireEvent.press(screen.getByLabelText('Modelo: gratis. Cambiar'));
  await fireEvent.press(screen.getByText('DeepSeek Flash'));
  await fireEvent.changeText(screen.getByLabelText('Código de acceso'), codigo);
  await fireEvent.press(screen.getByText('Desbloquear'));
}

test('DeepSeek pide el código y, con el correcto, el chat lo usa', async () => {
  jest.mocked(api).mockResolvedValueOnce(undefined);
  await render(<Lukia />);
  await pedirDeepSeek(' codigo-secreto ');
  expect(api).toHaveBeenCalledWith('POST', '/ia/desbloquear', { codigo: 'codigo-secreto' });
  expect(guardarModelo).toHaveBeenCalledWith('deepseek');
  expect(screen.getByLabelText('Modelo: DeepSeek. Cambiar')).toBeTruthy();

  jest.mocked(api).mockResolvedValueOnce({ texto: 'Hola', acciones: [] });
  await escribir('hola');
  expect(api).toHaveBeenLastCalledWith('POST', '/ia/chat', expect.objectContaining({ modelo: 'deepseek' }), 35_000);
});

test.each([
  [403, /Ese código no es/],
  [429, /Probaste muchas veces hoy/],
  [503, /DeepSeek no está disponible/],
])('un código que no abre (%s) avisa y sigue el gratis', async (estado, aviso) => {
  jest.mocked(api).mockRejectedValueOnce(new ErrorServidor(estado, '/ia/desbloquear'));
  await render(<Lukia />);
  await pedirDeepSeek('otro');
  expect(screen.getByText(aviso)).toBeTruthy();
  expect(guardarModelo).not.toHaveBeenCalled();
});

test('elegir el gratis con el candado cerrado no guarda nada', async () => {
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText('Modelo: gratis. Cambiar'));
  await fireEvent.press(screen.getByText(/Sin costo/));
  expect(guardarModelo).not.toHaveBeenCalled();
  expect(api).not.toHaveBeenCalled();
});

test('si el equipo cambió el código, el chat vuelve al gratis y lo dice', async () => {
  jest.mocked(leerModelo).mockReturnValueOnce('deepseek');
  jest.mocked(api).mockRejectedValueOnce(new ErrorServidor(403, '/ia/chat'));
  await render(<Lukia />);
  await escribir('hola');
  expect(screen.getByText(/El código de DeepSeek cambió/)).toBeTruthy();
  expect(guardarModelo).toHaveBeenCalledWith(null);
  expect(screen.getByLabelText('Modelo: gratis. Cambiar')).toBeTruthy();
});
