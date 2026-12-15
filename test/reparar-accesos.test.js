'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { repararAccesos } = require('../electron-shell/reparar-accesos');

function entorno() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'accesos-'));
  const creados = [];
  const app = { getPath: (n) => path.join(raiz, n) };
  const shell = { writeShortcutLink: (ruta) => { creados.push(ruta); fs.writeFileSync(ruta, ''); return true; } };
  const logger = { log() {} };
  return { app, shell, logger, creados, raiz };
}

test('si falta el acceso de Inicio recrea Inicio y escritorio', () => {
  const e = entorno();
  const r = repararAccesos({ ...e, plataforma: 'win32' });
  assert.equal(r.length, 2);
  assert.ok(r.every((ruta) => fs.existsSync(ruta)));
});

test('si Inicio existe no toca nada (respeta que borres el del escritorio)', () => {
  const e = entorno();
  repararAccesos({ ...e, plataforma: 'win32' });
  fs.unlinkSync(e.creados[1]);
  e.creados.length = 0;
  assert.deepEqual(repararAccesos({ ...e, plataforma: 'win32' }), []);
  assert.equal(e.creados.length, 0);
});

test('fuera de Windows no hace nada', () => {
  assert.deepEqual(repararAccesos({ ...entorno(), plataforma: 'linux' }), []);
});
