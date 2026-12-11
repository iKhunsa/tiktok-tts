'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

function freshTemporada() {
  delete require.cache[require.resolve('../features/temporada/index.js')];
  for (const m of ['plataformas-activas', 'stream-session', 'season-id']) {
    delete require.cache[require.resolve(`../features/temporada/${m}`)];
  }
  delete require.cache[require.resolve('../core/contracts/temporada.js')];
  return {
    temporada: require('../features/temporada/index.js'),
    contrato: require('../core/contracts/temporada.js'),
  };
}

function makeHarness() {
  const listeners = {};
  const bus = {
    emit(event, payload) { (listeners[event] || []).forEach((fn) => fn(payload)); },
    on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); },
  };
  const rutas = {};
  const app = { post(path, ...handlers) { rutas[path] = handlers[handlers.length - 1]; } };
  const logger = { log() {} };
  return { bus, app, logger, rutas };
}

function stubCheckFollow(verificarFollowTiktok) {
  const p = require.resolve('../electron-shell/verificar-follow-tiktok');
  require.cache[p] = { id: p, filename: p, loaded: true, exports: { verificarFollowTiktok } };
}

function fakeReqRes() {
  let json = null;
  let status = 200;
  const res = { json(b) { json = b; }, status(s) { status = s; return res; } };
  return { res, leer: () => ({ status, json }) };
}

test('canal:estado lista-canales con 2 plataformas reporta multistream (delta 1)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger } = makeHarness();
  temporada.register({ app, bus, logger });

  bus.emit('canal:estado', { state: 'lista-canales', tiktok: ['c1'], twitch: ['c2'], youtube: [], kick: [] });

  const multistream = llamadas.filter((l) => l.objetivoTipo === 'multistream');
  assert.equal(multistream.length, 1);
  assert.deepEqual(multistream[0], { seasonId: 'winter-2026', objetivoTipo: 'multistream', delta: 1 });
  temporada.shutdown();
});

test('canal:estado con 1 plataforma, tras 2 min, reporta stream_seconds acumulado', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger } = makeHarness();
  temporada.register({ app, bus, logger });

  bus.emit('canal:estado', { state: 'lista-canales', tiktok: ['c1'], twitch: [], youtube: [], kick: [] });
  t.mock.timers.tick(2 * 60 * 1000);

  const stream = llamadas.filter((l) => l.objetivoTipo === 'stream_seconds');
  assert.equal(stream.length, 2);
  assert.ok(stream.every((l) => l.delta === 60 && l.seasonId === 'winter-2026'));
  temporada.shutdown();
});

test('eventos de canal:estado que no son lista-canales se ignoran', () => {
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarProgreso = async () => { llamado = true; };
  const { bus, app, logger } = makeHarness();
  temporada.register({ app, bus, logger });

  bus.emit('canal:estado', { state: 'conectando', platform: 'tiktok' });
  assert.equal(llamado, false);
  temporada.shutdown();
});

test('musica:pista-reproduciendo CON requestedBy reporta canciones_chat', async () => {
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger } = makeHarness();
  temporada.register({ app, bus, logger });

  bus.emit('musica:pista-reproduciendo', { track: { title: 'x', requestedBy: 'fulanito' } });
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(llamadas.length, 1);
  assert.deepEqual(llamadas[0], { seasonId: 'winter-2026', objetivoTipo: 'canciones_chat', delta: 1 });
  temporada.shutdown();
});

test('musica:pista-reproduciendo SIN requestedBy (playlist automatica) no reporta nada', async () => {
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarProgreso = async () => { llamado = true; };
  const { bus, app, logger } = makeHarness();
  temporada.register({ app, bus, logger });

  bus.emit('musica:pista-reproduciendo', { track: { title: 'x', requestedBy: null } });
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(llamado, false);
  temporada.shutdown();
});

test('POST /api/temporada/overlay-usado reporta progreso-distinto con el skin recibido', async () => {
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarValorDistinto = async (p) => { llamadas.push(p); };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/overlay-usado']({ body: { skin: 'chat-neon' } }, res);
  await new Promise((r) => setTimeout(r, 0));

  assert.deepEqual(leer(), { status: 200, json: { ok: true } });
  assert.deepEqual(llamadas, [{ seasonId: 'winter-2026', objetivoTipo: 'overlays_distintos', valor: 'chat-neon' }]);
  temporada.shutdown();
});

test('POST /api/temporada/overlay-usado sin skin -> 400, no llama al contrato', async () => {
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarValorDistinto = async () => { llamado = true; };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/overlay-usado']({ body: {} }, res);

  assert.equal(leer().status, 400);
  assert.equal(llamado, false);
  temporada.shutdown();
});

test('POST /api/temporada/mision-click con sub_youtube reporta delta 1, sin verificar nada', async () => {
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/mision-click']({ body: { objetivoTipo: 'sub_youtube' } }, res);
  await new Promise((r) => setTimeout(r, 0));

  assert.deepEqual(leer(), { status: 200, json: { ok: true } });
  assert.deepEqual(llamadas, [{ seasonId: 'winter-2026', objetivoTipo: 'sub_youtube', delta: 1 }]);
  temporada.shutdown();
});

test('POST /api/temporada/mision-click con join_discord reporta delta 1', async () => {
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res } = fakeReqRes();
  await rutas['/api/temporada/mision-click']({ body: { objetivoTipo: 'join_discord' } }, res);
  await new Promise((r) => setTimeout(r, 0));

  assert.deepEqual(llamadas, [{ seasonId: 'winter-2026', objetivoTipo: 'join_discord', delta: 1 }]);
  temporada.shutdown();
});

test('POST /api/temporada/mision-click con un objetivoTipo que no es honor-system -> 400, no llama al contrato', async () => {
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarProgreso = async () => { llamado = true; };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/mision-click']({ body: { objetivoTipo: 'multistream' } }, res);

  assert.equal(leer().status, 400);
  assert.equal(llamado, false);
  temporada.shutdown();
});

test('POST /api/temporada/verificar-tiktok: si el chequeo confirma que sigue, reporta follow_tiktok y responde completada:true', async () => {
  stubCheckFollow(async () => true);
  const { temporada, contrato } = freshTemporada();
  const llamadas = [];
  contrato.reportarProgreso = async (p) => { llamadas.push(p); };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/verificar-tiktok']({ body: {} }, res);

  assert.deepEqual(leer(), { status: 200, json: { completada: true } });
  assert.deepEqual(llamadas, [{ seasonId: 'winter-2026', objetivoTipo: 'follow_tiktok', delta: 1 }]);
  temporada.shutdown();
});

test('POST /api/temporada/verificar-tiktok: si NO confirma que sigue, no reporta nada y responde completada:false', async () => {
  stubCheckFollow(async () => false);
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarProgreso = async () => { llamado = true; };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/verificar-tiktok']({ body: {} }, res);

  assert.deepEqual(leer(), { status: 200, json: { completada: false } });
  assert.equal(llamado, false);
  temporada.shutdown();
});

test('POST /api/temporada/verificar-tiktok: si el chequeo tira (ej. Electron no disponible), no rompe la respuesta', async () => {
  stubCheckFollow(async () => { throw new Error('no se pudo abrir la ventana'); });
  const { temporada, contrato } = freshTemporada();
  let llamado = false;
  contrato.reportarProgreso = async () => { llamado = true; };
  const { bus, app, logger, rutas } = makeHarness();
  temporada.register({ app, bus, logger });

  const { res, leer } = fakeReqRes();
  await rutas['/api/temporada/verificar-tiktok']({ body: {} }, res);

  assert.deepEqual(leer(), { status: 200, json: { completada: false } });
  assert.equal(llamado, false);
  temporada.shutdown();
});
