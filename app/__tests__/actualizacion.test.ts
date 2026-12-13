import { Platform } from 'react-native';
import { buscarActualizacion, esMasNueva } from '../src/actualizacion';

jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.9' }));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-intent-launcher', () => ({}));

test.each([
  ['1.0.10', '1.0.9', true],
  ['v1.0.10', '1.0.9', true],
  ['2.0.0', '1.9.9', true],
  ['1.0.9', '1.0.9', false],
  ['v1.0.9', '1.0.9', false],
  ['1.0.8', '1.0.9', false],
  ['1.0', '1.0.9', false],
  ['v1.0.10-beta', '1.0.9', false],
  ['', '1.0.9', false],
  ['1.0.10', 'abc', false],
])('%s es más nueva que %s: %s', (remota, local, esperado) => {
  expect(esMasNueva(remota, local)).toBe(esperado);
});

const APK = 'https://github.com/lukia-app/lukia/releases/download/v1.0.10/lukia.apk';
const respuesta = (ok: boolean, datos: object = {}) => jest.fn(async () => ({ ok, json: async () => datos })) as never;

beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

test('versión nueva con APK: devuelve versión, notas y enlace', async () => {
  globalThis.fetch = respuesta(true, {
    tag_name: 'v1.0.10', body: 'Arreglos', assets: [{ name: 'otro.zip' }, { name: 'lukia.apk', browser_download_url: APK }],
  });
  expect(await buscarActualizacion()).toEqual({ version: '1.0.10', notas: 'Arreglos', apk: APK });
});

test('sin APK subido, misma versión, error o sin internet: nada', async () => {
  globalThis.fetch = respuesta(true, { tag_name: 'v1.0.10', assets: [] });
  expect(await buscarActualizacion()).toBeNull();
  globalThis.fetch = respuesta(true, { tag_name: 'v1.0.9', assets: [{ name: 'lukia.apk', browser_download_url: APK }] });
  expect(await buscarActualizacion()).toBeNull();
  globalThis.fetch = respuesta(false); // 403 por límite de GitHub
  expect(await buscarActualizacion()).toBeNull();
  globalThis.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); }) as never;
  expect(await buscarActualizacion()).toBeNull();
});

test('un enlace que no es una descarga de LukIA en GitHub no se ofrece', async () => {
  for (const url of ['https://evil.example/lukia.apk', 'http://github.com/lukia-app/lukia/releases/download/v1.0.10/lukia.apk', 'intent://x']) {
    globalThis.fetch = respuesta(true, { tag_name: 'v1.0.10', assets: [{ name: 'lukia.apk', browser_download_url: url }] });
    expect(await buscarActualizacion()).toBeNull();
  }
});

test('fuera de Android no consulta', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  globalThis.fetch = jest.fn() as never;
  expect(await buscarActualizacion()).toBeNull();
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
