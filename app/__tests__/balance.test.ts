import { crc32, filasDelBalance, htmlDelBalance, xlsx, type Balance } from '../src/balance';

/* eslint-disable @typescript-eslint/no-require-imports -- el proyecto no trae los tipos de node */
const { execFileSync } = require('child_process') as { execFileSync: (c: string, a: string[]) => { toString(): string } };
const { mkdtempSync, writeFileSync } = require('fs') as { mkdtempSync: (p: string) => string; writeFileSync: (p: string, d: Uint8Array) => void };
const { tmpdir } = require('os') as { tmpdir: () => string };
const { join } = require('path') as { join: (...p: string[]) => string };
/* eslint-enable @typescript-eslint/no-require-imports */

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('../src/datos/db', () => ({}));

const balance: Balance = {
  titulo: 'diciembre de 2026',
  entradas: 60_000,
  salidas: 25_050,
  categorias: [{ categoria: 'Comida y menú', centimos: 25_050 }],
  filas: [
    { fecha: '01/12/2026', detalle: 'Mesada', categoria: 'Mesada o propina', centimos: 60_000 },
    { fecha: '02/12/2026', detalle: 'TAMBO <&>', categoria: 'Comida y menú', centimos: -25_050 },
  ],
};

test('crc32 da el valor conocido', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

test('el Excel es un zip válido con la hoja y los montos como números', () => {
  const dir = mkdtempSync(join(tmpdir(), 'balance-'));
  const ruta = join(dir, 'b.xlsx');
  writeFileSync(ruta, xlsx(filasDelBalance(balance)));
  // python trae un lector de zip estricto (revisa el crc de cada archivo)
  const salida = execFileSync('python3', ['-I', '-c', `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
print(z.read('xl/worksheets/sheet1.xml').decode())`, ruta]).toString();
  expect(salida).toContain('<c><v>-250.5</v></c>');
  expect(salida).toContain('TAMBO &lt;&amp;&gt;');
});

test('la página escapa el texto y muestra entradas, salidas y lo que quedó', () => {
  const html = htmlDelBalance(balance);
  expect(html).toContain('Balance de diciembre de 2026');
  expect(html).toContain('TAMBO &lt;&amp;&gt;');
  expect(html).toContain('+ S/ 349.50');
});
