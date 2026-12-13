// Uso: node prueba.mjs
import assert from 'node:assert/strict';
import { mesEn, soles, TOPE } from './cuentas.js';

const pasos = Array.from({ length: 101 }, (_, i) => mesEn(i / 100));
assert.equal(soles(8), 'S/\u00a08.00');
assert.equal(pasos[0].estado, 'entra');
assert.ok(pasos[0].alcanza);
assert.equal(pasos[100].estado, 'sale');
assert.ok(!pasos[100].alcanza && pasos[100].hasta < 31);
assert.deepEqual([...new Set(pasos.map((m) => m.estado))], ['entra', 'aviso', 'sale']); // en orden y sin saltos
for (const m of pasos) {
  assert.ok(m.tengo > 0);
  assert.equal(m.estado === 'sale', m.gastado > TOPE);
}
console.log('cuentas: bien');
