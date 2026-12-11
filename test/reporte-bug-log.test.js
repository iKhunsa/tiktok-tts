'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { copiarLogADescargas } = require('../features/reporte-bug/copiar-log-descargas');

test('copia el log de sesion a la carpeta destino y devuelve null si no existe', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reporte-'));
  const origen = path.join(dir, 'sesion.log');
  fs.writeFileSync(origen, 'linea');
  const logger = { getSessionLogPath: () => origen, log() {} };
  assert.equal(copiarLogADescargas(logger, dir), 'TikLiveTTS-sesion.log');
  assert.equal(fs.readFileSync(path.join(dir, 'TikLiveTTS-sesion.log'), 'utf8'), 'linea');
  fs.rmSync(origen);
  assert.equal(copiarLogADescargas(logger, dir), null);
  fs.rmSync(dir, { recursive: true, force: true });
});
