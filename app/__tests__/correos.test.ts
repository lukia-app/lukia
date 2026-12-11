import { leerCorreos, paraOtraPersona, permitirCorreos, remitenteDeBanco } from '../src/datos/correos';
import { configurarGoogle } from '../src/sesion';
import { guardarAvisos } from '../src/datos/db';

const mockKv = new Map<string, string>([['leer:correos', 'si']]);
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, digestStringAsync: async (_: string, t: string) => `h:${t.length}` }));
const mockSignIn = jest.fn();
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    getCurrentUser: () => ({ user: { givenName: 'Ana' } }),
    getTokens: async () => ({ accessToken: 'tk', idToken: '' }),
    signIn: () => mockSignIn(),
  },
  isSuccessResponse: (r: { type?: string } | null) => r?.type === 'success',
}));
jest.mock('../src/sesion', () => ({ api: jest.fn(), configurarGoogle: jest.fn() }));
jest.mock('../src/datos/db', () => ({ CLAVE_CORREOS: 'leer:correos', CLAVE_CORREOS_VISTOS: 'correos:vistos', guardarAvisos: jest.fn((l: unknown[]) => l.length) }));

const base64url = (texto: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(texto))).replace(/\+/g, '-').replace(/\//g, '_');

test('lee solo los correos de los bancos y guarda los que tienen monto, del más viejo al más nuevo', async () => {
  const respuestas: Record<string, object> = {
    lista: { messages: [{ id: 'b' }, { id: 'a' }, { id: 'falso' }, { id: 'c' }, { id: 'promo' }, { id: 'tsana' }, { id: 'envio' }, { id: 'otra' }] },
    b: { payload: { headers: [{ name: 'From', value: 'Banca Digital <bancadigital@scotiabank.com.pe>' }] }, snippet: 'Hola ANA, Esta es la constancia de la transferencia que has recibido: Monto recibido: S/ 1.00', internalDate: '2000' },
    a: { payload: { headers: [{ name: 'From', value: 'BCP <notificaciones@notificacionesbcp.com.pe>' }] }, snippet: 'Realizaste un consumo de S/ 1.00 con tu Tarjeta de D&eacute;bito BCP en PLIN-ANA', internalDate: '1000' },
    falso: { payload: { headers: [{ name: 'From', value: 'BCP Notificaciones <bcp.pagos@gmail.com>' }] }, snippet: 'Realizaste un consumo de S/ 500.00', internalDate: '1500' },
    c: { payload: { headers: [{ name: 'From', value: 'BCP <info@bcp.com.pe>' }] }, snippet: 'Tu estado de cuenta ya está listo', internalDate: '3000' },
    promo: { payload: { headers: [{ name: 'From', value: 'BCP <info@bcp.com.pe>' }] }, snippet: 'Hola Ana, Tu Préstamo Personal BCP ahora tiene un monto mayor disponible. Tienes un monto pre aprobado de: S/ 3000', internalDate: '3500' },
    tsana: { payload: { headers: [{ name: 'From', value: 'BCP <info@bcp.com.pe>' }] }, snippet: 'Hola Ana, ¿sabías que desde S/ 9.90 al mes tienes acceso a consultas virtuales con expertos sin cita previa?', internalDate: '3700' },
    // el resumen se corta antes del monto: se lee el cuerpo (HTML en base64url, con tildes)
    envio: {
      payload: {
        headers: [{ name: 'From', value: 'Scotiabank <bancadigital@scotiabank.com.pe>' }], mimeType: 'multipart/alternative',
        parts: [{ mimeType: 'text/html', body: { data: base64url('<p>Hola Ana,</p><style>p{}</style><b>N&uacute;mero de operación</b> 1<br>Monto enviado: S/ 1.00<br>Destino: Yape<br>Enviado a: Ana Pér***') } }],
      },
      snippet: 'Hola Ana, Esta es la constancia de tu transferencia Plin: Monto enviado:', internalDate: '5000',
    },
    otra: { payload: { headers: [{ name: 'From', value: 'BCP <notificaciones@notificacionesbcp.com.pe>' }] }, snippet: 'Hola Doris, Realizaste un consumo de S/ 9.90 con tu Tarjeta en TIENDA', internalDate: '4000' },
  };
  const urls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    const id = url.includes('?maxResults') ? 'lista' : url.split('/').pop()!.split('?')[0];
    return { ok: true, json: async () => respuestas[id] };
  }) as never;

  expect(await leerCorreos()).toBe(3);
  expect(decodeURIComponent(urls[0])).toContain('from:(bcp OR yape OR scotiabank');
  const guardados = jest.mocked(guardarAvisos).mock.calls[0][0];
  expect(guardados.map((g) => [g.leido.tipo, g.aviso.hora])).toEqual([['gasto', 1000], ['ingreso', 2000], ['gasto', 5000]]);
  expect(guardados[2].leido).toMatchObject({ centimos: 100, metodo: 'yape', contraparte: 'Ana Pér' });
  expect(guardados[2].aviso.texto).toContain('Número de operación');

  // la segunda vez solo se pide la lista: cada correo se baja una sola vez
  urls.length = 0;
  expect(await leerCorreos()).toBe(0);
  expect(urls).toHaveLength(1);
});

test('sin permiso no llama a Gmail', async () => {
  mockKv.set('leer:correos', 'no');
  globalThis.fetch = jest.fn() as never;
  expect(await leerCorreos()).toBe(0);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

test('solo cuenta el dominio real del remitente, no el nombre', () => {
  expect(remitenteDeBanco('BCP <notificaciones@notificacionesbcp.com.pe>')).toBe(true);
  expect(remitenteDeBanco('bancadigital@scotiabank.com.pe')).toBe(true);
  expect(remitenteDeBanco('BCP Notificaciones <bcp@gmail.com>')).toBe(false);
  expect(remitenteDeBanco('x <a@scotiabank.com.pe.evil.com>')).toBe(false);
  expect(remitenteDeBanco('x <a@falsobcp.com.pe>')).toBe(false);
});

test('permitirCorreos deja Gmail en la configuración de Google solo si Gmail responde', async () => {
  globalThis.fetch = jest.fn(async () => ({ ok: true, json: async () => ({}) })) as never;
  mockSignIn.mockResolvedValueOnce({ type: 'success', data: {} });
  expect(await permitirCorreos()).toBe(true);
  expect(mockKv.get('leer:correos')).toBe('si');
  expect(jest.mocked(configurarGoogle).mock.calls).toEqual([[true]]);

  jest.mocked(configurarGoogle).mockClear();
  mockSignIn.mockResolvedValueOnce({ type: 'cancelled', data: null });
  expect(await permitirCorreos()).toBe(false);
  expect(mockKv.get('leer:correos')).toBe('no');
  expect(jest.mocked(configurarGoogle).mock.calls).toEqual([[true], [false]]);

  // entró a Google pero sin dar el permiso de Gmail: Gmail responde 403
  jest.mocked(configurarGoogle).mockClear();
  globalThis.fetch = jest.fn(async () => ({ ok: false, status: 403 })) as never;
  mockSignIn.mockResolvedValueOnce({ type: 'success', data: {} });
  expect(await permitirCorreos()).toBe(false);
  expect(mockKv.get('leer:correos')).toBe('no');
});

test('paraOtraPersona compara el saludo con tu nombre, sin tildes', () => {
  expect(paraOtraPersona('Hola Doris, realizaste un consumo', 'SEBASTIAN')).toBe(true);
  expect(paraOtraPersona('Hola Sebastián, realizaste un consumo', 'SEBASTIAN')).toBe(false);
  expect(paraOtraPersona('Estimada ANA: tu constancia', 'ANA')).toBe(false);
  expect(paraOtraPersona('Realizaste un consumo', 'ANA')).toBe(false);
  expect(paraOtraPersona('Hola Doris', null)).toBe(false);
});
