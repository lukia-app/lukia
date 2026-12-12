import { fireEvent, render, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import Lukia from "../src/app/lukia";
import { guardarChat, marcarConocida } from "../src/lukia";
import { leerSaldo } from "../src/datos/db";
import { api, ErrorServidor } from "../src/sesion";

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));
const mockOyentes: Record<string, (e: unknown) => void> = {};
jest.mock("expo-speech-recognition", () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
  },
  useSpeechRecognitionEvent: (nombre: string, fn: (e: unknown) => void) => {
    mockOyentes[nombre] = fn;
  },
}));
jest.mock("../src/sesion", () => ({
  api: jest.fn(),
  ErrorServidor: class extends Error {
    status: number;
    constructor(codigo: number) {
      super();
      this.status = codigo;
    }
  },
}));
jest.mock("../src/datos/db", () => ({
  ...jest.requireActual("../src/datos/db"),
  leerSaldo: jest.fn(() => null),
}));
jest.mock("../src/lukia", () => {
  let perfil = {};
  return {
    ...jest.requireActual("../src/lukia"),
    contextoDeHoy: () => "DATOS DE PRUEBA",
    leerChat: () => [],
    guardarChat: jest.fn(),
    leerPerfil: () => perfil,
    marcarConocida: jest.fn(),
    respuestaDeLukia: jest.fn((texto, acciones) => {
      if (acciones.length) perfil = { ingreso: 60_000 };
      return {
        id: "r",
        rol: "l",
        texto,
        plan: {
          id: "p",
          nombre: "Laptop",
          meta: 120_000,
          semanal: 4000,
          recorte: null,
        },
      };
    }),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLocalSearchParams).mockReturnValue({});
});

async function escribir(texto: string) {
  await fireEvent.changeText(screen.getByLabelText("Escríbele a Lukia"), texto);
  await fireEvent.press(screen.getByLabelText("Enviar"));
}

test("saluda sola, manda la conversación con el resumen y muestra el plan", async () => {
  jest
    .mocked(api)
    .mockResolvedValue({ texto: "Te armé un plan", acciones: [] });
  await render(<Lukia />);
  expect(screen.getByText(/Soy Lukia/)).toBeTruthy();

  await escribir("ármame un plan");
  expect(api).toHaveBeenCalledWith(
    "POST",
    "/ia/chat",
    {
      mensajes: [
        expect.objectContaining({ rol: "l" }),
        { rol: "u", texto: "ármame un plan" },
      ],
      contexto: "DATOS DE PRUEBA",
    },
    30_000,
  );
  expect(screen.getByText("ármame un plan")).toBeTruthy();
  expect(screen.getByText("Te armé un plan")).toBeTruthy();
  expect(screen.getByText(/30 semanas/)).toBeTruthy();
  // se guarda una vez por vuelta, con la respuesta
  expect(guardarChat).toHaveBeenCalledTimes(1);
  expect(jest.mocked(guardarChat).mock.calls[0][0]).toHaveLength(3);
});

test("si se pasa del tope del día, lo dice sin perder lo escrito", async () => {
  jest.mocked(api).mockRejectedValue(new ErrorServidor(429, "/ia/chat"));
  await render(<Lukia />);
  await escribir("hola");
  expect(screen.getByText(/Mañana seguimos/)).toBeTruthy();
  expect(screen.getByText("hola")).toBeTruthy();
});

test.each([
  [new ErrorServidor(503, "/ia/chat"), /no pudo responder/],
  [new TypeError("Network request failed"), /No hay conexión/],
  [
    Object.assign(new Error("tarde"), { name: "TimeoutError" }),
    /No hay conexión/,
  ],
  [new SyntaxError("JSON roto"), /Algo falló/],
])("cada falla tiene su aviso (%s)", async (falla, aviso) => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(api).mockRejectedValue(falla);
  await render(<Lukia />);
  await escribir("hola");
  expect(screen.getByText(aviso)).toBeTruthy();
});

test('la primera vez se puede saltar, y tras dar datos aparece "Listo"', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ inicio: "1" });
  jest.mocked(api).mockResolvedValue({
    texto: "Anotado",
    acciones: [{ tipo: "perfil", ingreso: 60_000 }],
  });
  await render(<Lukia />);
  expect(screen.queryByText("Listo, ir al inicio")).toBeNull();
  await escribir("me dan 600 al mes");
  await fireEvent.press(screen.getByText("Listo, ir al inicio"));
  expect(router.replace).toHaveBeenCalledWith("/(tabs)");
  expect(marcarConocida).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText("Saltar"));
  expect(marcarConocida).toHaveBeenCalledTimes(2);
});

test("la primera vez, decir solo la plata de hoy ya deja ir al inicio", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ inicio: "1" });
  jest
    .mocked(leerSaldo)
    .mockReturnValue({ centimos: 30_000, fecha: "2026-12-12T10:00:00.000Z" });
  await render(<Lukia />);
  expect(screen.getByText("Listo, ir al inicio")).toBeTruthy();
});

test("un dictado larguísimo se corta al tope del servidor", async () => {
  jest.mocked(api).mockResolvedValue({ texto: "Ok", acciones: [] });
  await render(<Lukia />);
  mockOyentes.result({ results: [{ transcript: "a".repeat(700) }] });
  mockOyentes.end({});
  await screen.findByText("Ok");
  const { mensajes } = jest.mocked(api).mock.calls[0][2] as {
    mensajes: { texto: string }[];
  };
  expect(mensajes.at(-1)!.texto).toHaveLength(600);
});

test("hablarle: pide el micrófono y manda lo dictado al terminar", async () => {
  jest.mocked(api).mockResolvedValue({ texto: "Te escuché", acciones: [] });
  jest
    .mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync)
    .mockResolvedValue({ granted: true } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText("Hablarle a Lukia"));
  expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledWith({
    lang: "es-PE",
    interimResults: true,
  });

  await fireEvent(screen.getByLabelText("Escríbele a Lukia"), "focus"); // fuerza un render
  mockOyentes.result({ results: [{ transcript: "cuanto gaste hoy" }] });
  mockOyentes.end({});
  expect(await screen.findByText("Te escuché")).toBeTruthy();
  expect(jest.mocked(api).mock.calls[0][2]).toMatchObject({
    mensajes: expect.arrayContaining([{ rol: "u", texto: "cuanto gaste hoy" }]),
  });
});

test("sin permiso del micrófono explica cómo darlo", async () => {
  jest
    .mocked(ExpoSpeechRecognitionModule.requestPermissionsAsync)
    .mockResolvedValue({ granted: false } as never);
  await render(<Lukia />);
  await fireEvent.press(screen.getByLabelText("Hablarle a Lukia"));
  expect(screen.getByText(/dale permiso al micrófono/)).toBeTruthy();
  expect(ExpoSpeechRecognitionModule.start).not.toHaveBeenCalled();
});
