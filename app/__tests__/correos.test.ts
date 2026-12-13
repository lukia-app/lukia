import { busqueda, gmailEnPausaHasta, leerCorreos, paraOtraPersona, permitirCorreos, remitenteDeBanco } from '../src/datos/correos';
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
jest.mock('../src/datos/db', () => ({ inicioDelMes: (h: Date, m = 0) => new Date(h.getFullYear(), h.getMonth() + m, 1), CLAVE_ANALISIS: 'correos:analisis', CLAVE_CORREOS: 'leer:correos', CLAVE_CORREOS_VISTOS: 'correos:vistos', CLAVE_GMAIL_PAUSA: 'correos:pausa', guardarAvisos: jest.fn((l: unknown[]) => l.length) }));

// una prueba que deja a Gmail en pausa no frena a las demás
beforeEach(() => mockKv.delete('correos:pausa'));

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
  // la primera vez lee desde el mes pasado; después, solo los últimos días
  expect(decodeURIComponent(urls[0])).toContain(' after:');
  expect(mockKv.get('correos:analisis')).toBe('si');
  const guardados = jest.mocked(guardarAvisos).mock.calls[0][0];
  expect(guardados.map((g) => [g.leido.tipo, g.aviso.hora])).toEqual([['gasto', 1000], ['ingreso', 2000], ['gasto', 5000]]);
  expect(guardados[2].leido).toMatchObject({ centimos: 100, metodo: 'yape', contraparte: 'Ana Pér' });
  expect(guardados[2].aviso.texto).toContain('Número de operación');

  // la segunda vez solo se pide la lista: cada correo se baja una sola vez
  urls.length = 0;
  expect(await leerCorreos()).toBe(0);
  expect(urls).toHaveLength(1);
  expect(decodeURIComponent(urls[0])).toContain('newer_than:3d');
});

test('el primer análisis empieza el día 1 del mes pasado, también en enero', () => {
  expect(busqueda(true, new Date(2026, 11, 12))).toMatch(/ after:2026\/11\/01$/);
  expect(busqueda(true, new Date(2027, 0, 5))).toMatch(/ after:2026\/12\/01$/);
});

test('el primer análisis pasa las páginas de Gmail', async () => {
  mockKv.delete('correos:analisis');
  mockKv.delete('correos:vistos');
  const urls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    const pagina = url.includes('pageToken=p2') ? { messages: [{ id: 'y' }] } : { messages: [{ id: 'x' }], nextPageToken: 'p2' };
    return { ok: true, json: async () => (url.includes('?maxResults') ? pagina : { payload: { headers: [] }, snippet: '', internalDate: '1' }) };
  }) as never;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await leerCorreos();
  expect(urls.filter((u) => u.includes('?maxResults'))).toHaveLength(2);
  expect(JSON.parse(mockKv.get('correos:vistos')!)).toEqual(['x', 'y']);
});

test('sin permiso no llama a Gmail', async () => {
  mockKv.set('leer:correos', 'no');
  globalThis.fetch = jest.fn() as never;
  expect(await leerCorreos()).toBe(0);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

test('solo cuenta el dominio real del remitente, no el nombre', () => {
  expect(remitenteDeBanco('BCP <notificaciones@notificacionesbcp.com.pe>')).toBe('notificacionesbcp.com.pe');
  expect(remitenteDeBanco('bancadigital@scotiabank.com.pe')).toBe('scotiabank.com.pe');
  expect(remitenteDeBanco('BCP Notificaciones <bcp@gmail.com>')).toBeNull();
  expect(remitenteDeBanco('x <a@scotiabank.com.pe.evil.com>')).toBeNull();
  expect(remitenteDeBanco('x <a@falsobcp.com.pe>')).toBeNull();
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

test('si Gmail frena un correo por ir rápido, lo reintenta en vez de perder todo el análisis', async () => {
  mockKv.delete('correos:analisis');
  mockKv.delete('correos:vistos');
  mockKv.set('leer:correos', 'si'); // una prueba de arriba lo apaga
  let frenado = false;
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.includes('?maxResults')) return { ok: true, json: async () => ({ messages: [{ id: 'z' }] }) };
    if (!frenado) return (frenado = true), { ok: false, status: 403 };
    return { ok: true, json: async () => ({ payload: { headers: [] }, snippet: '', internalDate: '1' }) };
  }) as never;
  await leerCorreos();
  expect(mockKv.get('correos:analisis')).toBe('si');
});

test('si Gmail corta a la mitad, guarda lo leído y la próxima vez sigue con el resto', async () => {
  mockKv.set('leer:correos', 'si');
  mockKv.delete('correos:analisis');
  mockKv.delete('correos:vistos');
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const pedidos: string[] = [];
  let cortado = false;
  const correo = { payload: { headers: [{ name: 'From', value: 'BCP <n@notificacionesbcp.com.pe>' }] }, snippet: 'Realizaste un consumo de S/ 5.00 con tu Tarjeta en TAMBO', internalDate: '9' };
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.includes('?maxResults')) return { ok: true, json: async () => ({ messages: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] }) };
    const id = url.split('/').pop()!.split('?')[0];
    pedidos.push(id);
    if (id === 'a3' && !cortado && (cortado = true))
      return { ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: 'insufficientPermissions' }] } }) };
    return { ok: true, json: async () => correo };
  }) as never;
  jest.mocked(guardarAvisos).mockClear();
  await expect(leerCorreos()).rejects.toThrow('insufficientPermissions');
  expect(jest.mocked(guardarAvisos).mock.calls[0][0]).toHaveLength(2); // a1 y a2 se guardaron
  expect(mockKv.get('correos:analisis')).toBeUndefined();
  pedidos.length = 0;
  await leerCorreos();
  expect(pedidos).toEqual(['a3']); // solo baja lo que faltaba
  expect(mockKv.get('correos:analisis')).toBe('si');
});

const frenado = (hasta: string) => ({
  ok: false,
  status: 403,
  json: async () => ({ error: { message: `User-rate limit exceeded.  Retry after ${hasta}`, errors: [{ reason: 'rateLimitExceeded' }] } }),
});

test('si Gmail pide esperar, guarda lo leído, no insiste y no lo vuelve a llamar antes de esa hora', async () => {
  mockKv.set('leer:correos', 'si');
  mockKv.delete('correos:analisis');
  mockKv.delete('correos:vistos');
  const pedidos: string[] = [];
  const correo = { payload: { headers: [{ name: 'From', value: 'BCP <n@notificacionesbcp.com.pe>' }] }, snippet: 'Realizaste un consumo de S/ 5.00 con tu Tarjeta en TAMBO', internalDate: '9' };
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.includes('?maxResults')) return { ok: true, json: async () => ({ messages: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] }) };
    const id = url.split('/').pop()!.split('?')[0];
    pedidos.push(id);
    return id === 'a3' ? frenado('2099-01-01T00:00:00.000Z') : { ok: true, json: async () => correo };
  }) as never;
  jest.mocked(guardarAvisos).mockClear();
  await expect(leerCorreos()).resolves.toBe(2); // a1 y a2 quedan anotados
  expect(pedidos.filter((id) => id === 'a3')).toHaveLength(1); // con hora no reintenta
  expect(gmailEnPausaHasta()?.toISOString()).toBe('2099-01-01T00:00:00.000Z');
  expect(mockKv.get('correos:analisis')).toBeUndefined(); // falta a3: sigue después

  jest.mocked(globalThis.fetch).mockClear();
  await expect(leerCorreos()).resolves.toBe(0);
  expect(globalThis.fetch).not.toHaveBeenCalled();
  mockKv.delete('correos:pausa');
});

test('si Gmail frena desde la lista, no es un error: queda en pausa', async () => {
  mockKv.set('leer:correos', 'si');
  globalThis.fetch = jest.fn(async () => frenado('2099-01-01T00:00:00.000Z')) as never;
  await expect(leerCorreos()).resolves.toBe(0);
  expect(gmailEnPausaHasta()).not.toBeNull();
  expect(gmailEnPausaHasta(Date.parse('2099-01-02T00:00:00Z'))).toBeNull(); // pasada la hora, vuelve a leer
  mockKv.delete('correos:pausa');
});
