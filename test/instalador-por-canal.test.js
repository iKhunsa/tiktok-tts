'use strict';

// Candado: el instalador "un clic" (con ventana de progreso) solo se construye en alpha/beta.
// Una estable debe salir con el instalador asistido de siempre, aunque main tenga el cambio.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const leer = (...partes) => fs.readFileSync(path.join(__dirname, '..', ...partes), 'utf8');

test('package.json: el instalador por defecto sigue siendo el asistido', () => {
  assert.equal(JSON.parse(leer('package.json')).build.nsis.oneClick, false);
});

test('CI: el "un clic" solo se activa para tags alpha/beta', () => {
  const flujo = leer('.github', 'workflows', 'release.yml');
  const linea = flujo.split('\n').find((l) => l.includes('nsis.oneClick=true'));
  assert.ok(linea, 'el workflow debe activar oneClick para prereleases');
  const patron = new RegExp(/-match '([^']+)'/.exec(linea)[1]);
  assert.ok(patron.test('v1.13.1-alpha.1') && patron.test('v1.13.1-beta.2'));
  assert.equal(patron.test('v1.13.1'), false);
  assert.equal(flujo.split('nsis.oneClick=true').length - 1, 1, 'una sola activacion, solo para prereleases');
});
