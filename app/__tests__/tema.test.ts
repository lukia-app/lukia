import { temaGuardado } from '../src/tema';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (k: string) => mockKv.get(k) ?? null, setItemSync: (k: string, v: string) => mockKv.set(k, v) },
}));

test('sin nada elegido el tema es claro; lo elegido se respeta', () => {
  expect(temaGuardado()).toBe('claro');
  mockKv.set('tema', 'sistema');
  expect(temaGuardado()).toBe('sistema');
  mockKv.set('tema', 'oscuro');
  expect(temaGuardado()).toBe('oscuro');
});
