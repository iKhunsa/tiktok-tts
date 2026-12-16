'use strict';

const test = require('node:test');
const assert = require('node:assert');

test('progresoMeta: fraccion, porcentaje entero, restante y cumplida', async () => {
  const { progresoMeta } = await import('../interfaz/compartido/calcular-meta.js');

  assert.deepStrictEqual(progresoMeta(250, 1000), { fraccion: 0.25, porcentaje: 25, restante: 750, cumplida: false });
  assert.strictEqual(progresoMeta(996, 1000).porcentaje, 99, '99,6 % no se redondea a 100 sin cumplir la meta');
  assert.deepStrictEqual(progresoMeta(1000, 1000), { fraccion: 1, porcentaje: 100, restante: 0, cumplida: true });
  assert.deepStrictEqual(progresoMeta(1500, 1000), { fraccion: 1, porcentaje: 100, restante: 0, cumplida: true });
});

test('progresoMeta: meta invalida o recaudado raro no rompe nada', async () => {
  const { progresoMeta } = await import('../interfaz/compartido/calcular-meta.js');

  for (const meta of [0, -5, NaN, undefined]) {
    assert.deepStrictEqual(progresoMeta(50, meta), { fraccion: 0, porcentaje: 0, restante: 0, cumplida: false });
  }
  assert.strictEqual(progresoMeta(-20, 100).fraccion, 0);
  assert.strictEqual(progresoMeta('abc', 100).fraccion, 0);
});
