'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clasificar, esRuido } = require('../electron-shell/glitchtip-clasificar');

const log = (event, error, extra = {}, level = 'error') => ({
  event, level, domain: event.split('.')[0], message: `fallo — ${error}`, data: { error, ...extra },
});
const titulo = (e) => { const i = clasificar(e); return `${i.nombre}: ${i.mensaje}`; };

test('titulos legibles por plataforma y causa', () => {
  assert.equal(
    titulo(log('canales.conexion.fallida', "ERR_ABORTED (-3) loading 'https://www.tiktok.com/@ana/live'", { platform: 'tiktok' })),
    'TikTok · Conectar: la página del live no cargó (ERR_ABORTED)'
  );
  assert.equal(titulo(log('canales.youtube.error', 'Request failed with status code 503', {}, 'warn')),
    'YouTube · Chat: el servicio respondió con error (503)');
  assert.equal(titulo(log('canales.youtube.error', 'Parse Error: Header overflow', {}, 'warn')),
    'YouTube · Chat: cabeceras demasiado grandes');
});

test('la misma causa en dos canales cae en el mismo issue; causas distintas no', () => {
  const huella = (error) => clasificar(log('canales.conexion.fallida', error, { platform: 'tiktok' })).fingerprint.join('|');
  assert.equal(huella('No se pudo comprobar si ana esta en vivo (empty_body)'), huella('No se pudo comprobar si juan esta en vivo (empty_body)'));
  assert.notEqual(huella('No se pudo comprobar si ana esta en vivo (empty_body)'), huella("ERR_ABORTED (-3) loading 'x'"));
  const codigo = (tiktokStatusCode) => clasificar(log('canales.conexion.fallida', 'tiktok_status_code', { platform: 'tiktok', tiktokStatusCode })).causa;
  assert.notEqual(codigo(4003098), codigo(4003110));
});

test('causa desconocida: muestra su texto sin nombres, URLs ni rutas', () => {
  const { mensaje } = clasificar({ event: 'sonido.musica.otro_fallo', level: 'error', domain: 'sonido', message: 'No se pudo abrir la pista para pepito: ver https://x.test/a', data: {} });
  assert.doesNotMatch(mensaje, /pepito|x\.test/);
  assert.match(mensaje, /No se pudo abrir la pista/);
});

test('ruido: canal inexistente o red del usuario no son issue; nuestro servidor caido si', () => {
  assert.equal(esRuido(log('canales.conexion.fallida', 'Kick: el canal "x" no existe', { platform: 'kick' })), true);
  assert.equal(esRuido(log('canales.kick.reconexion_fallida', 'getaddrinfo ENOTFOUND kick.com')), true);
  assert.equal(esRuido(log('auth.servicio.error', 'getaddrinfo ENOTFOUND cuentas.tiklivetts.es', {}, 'warn')), false);
  assert.equal(esRuido(log('canales.youtube.error', 'Request failed with status code 503', {}, 'warn')), false);
});

test('gravedad: un crash es P1', () => {
  assert.equal(clasificar(log('core.boundary.excepcion_capturada', 'read ECONNRESET')).gravedad, 'P1');
});

test('sin data.error, el nombre del canal no entra en el titulo', () => {
  const estancado = (channel) => clasificar({
    event: 'canales.youtube.otro_aviso', level: 'warn', domain: 'canales',
    message: `YouTube ${channel} dejo de responder`, data: { channel },
  }).fingerprint.join('|');
  assert.equal(estancado('@ana'), estancado('@juan'));
});
