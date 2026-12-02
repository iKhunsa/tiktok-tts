'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tiktokConnectErrorMessage } = require('../features/canales/tiktok/tiktok-connect-error-message');
const { esErrorConexionEsperado } = require('../electron-shell/glitchtip');

const fallo = (tiktokStatusCode) => ({ code: 'LIVE_STATUS_UNKNOWN', tiktokStatusCode });
const entrada = (data) => ({ event: 'canales.conexion.fallida', data: { error: 'sin datos', ...data } });

test('30003: el usuario ve "no esta en vivo" y no se reporta como issue', () => {
  assert.equal(tiktokConnectErrorMessage(fallo(30003)).errorKey, 'errors.tiktokEsperandoProximoLive');
  assert.equal(esErrorConexionEsperado(entrada(fallo(30003))), true);
});

test('otros codigos de TikTok siguen siendo estado desconocido y se reportan', () => {
  assert.equal(tiktokConnectErrorMessage(fallo(4003098)).errorKey, 'errors.tiktokEstadoDesconocido');
  assert.equal(esErrorConexionEsperado(entrada(fallo(4003098))), false);
});
