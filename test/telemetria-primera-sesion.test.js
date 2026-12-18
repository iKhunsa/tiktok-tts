'use strict';

// A-10: primera sesion y activacion. Solo una instalacion NUEVA reporta, solo 24 h, solo codigos;
// las instalaciones existentes se marcan como "no nuevas" sin enviar nada.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { iniciarEstado, leer, VENTANA_MS, FILE } = require('../features/telemetria/primera-sesion/estado');
const { crearPrimeraSesion, MAX_REPETIBLES_POR_SESION } = require('../features/telemetria/primera-sesion/crear-primera-sesion');
const { firstSessionUrl } = require('../features/telemetria/primera-sesion/enviar-lote');
const conector = require('../features/telemetria/connectors/primera-sesion');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ps10-'));
const logger = { log() {} };
const identity = { machineId: 'a'.repeat(64), sessionId: '11111111-1111-4111-8111-111111111111', os: { release: '10.0.26200', locale: 'es-ES' } };

async function fakeServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ url: req.url, headers: req.headers, body });
      const [status, json, headers] = handler(req, body, requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json', ...(headers || {}) });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/api/ingest`, requests, close: () => server.close() };
}

// Reloj controlable y sin esperas reales
function entorno(dir, extra = {}) {
  const reloj = { t: Date.UTC(2026, 11, 18, 10, 0, 0) };
  const pendientesDeTimer = [];
  const opciones = {
    dataDir: dir, url: 'http://127.0.0.1:1/api/ingest', token: 'tok', identity, appVersion: '1.13.1', usoPrevio: false, logger,
    ahora: () => reloj.t, esperar: (fn) => { pendientesDeTimer.push(fn); return null; }, ...extra,
  };
  return { reloj, opciones, correrTimers: async () => { for (const fn of pendientesDeTimer.splice(0)) await fn(); } };
}

// ---- estado

test('instalacion nueva: empieza, cuenta sesiones y las recuerda entre arranques', () => {
  const dir = tmp();
  const t0 = 1e12;
  const a = iniciarEstado(dir, { ahora: t0, appVersion: '1.13.1', usoPrevio: false });
  assert.deepEqual([a.done, a.sessions, a.firstVersion, a.installedAt], [false, 1, '1.13.1', t0]);
  const b = iniciarEstado(dir, { ahora: t0 + 3600000, appVersion: '1.13.2', usoPrevio: false });
  assert.deepEqual([b.sessions, b.firstVersion, b.installedAt], [2, '1.13.1', t0], 'la version y la fecha de instalacion no cambian');
});

test('instalacion existente (ya habia credencial): se marca terminada, sin pendientes ni envios', async () => {
  const dir = tmp();
  const e = entorno(dir, { usoPrevio: true });
  const srv = await fakeServer(() => [200, { ok: true, accept: true }]);
  try {
    const sesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    assert.equal(sesion.activa, false);
    sesion.registrar('app.first_open');
    sesion.registrar('connect.success', { platform: 'tiktok' });
    await e.correrTimers(); await sesion.enviar();
    assert.equal(srv.requests.length, 0, 'ni una peticion');
    assert.deepEqual([leer(dir).done, leer(dir).motivo, leer(dir).pendientes], [true, 'existente', []]);
    assert.equal(crearPrimeraSesion({ ...e.opciones, url: srv.url, usoPrevio: false }).activa, false, 'sigue terminada aunque ahora diga que no hay uso previo');
  } finally { srv.close(); }
});

test('pasadas 24 h desde la instalacion termina y descarta lo pendiente', () => {
  const dir = tmp();
  const t0 = 1e12;
  iniciarEstado(dir, { ahora: t0, appVersion: '1', usoPrevio: false });
  const tarde = iniciarEstado(dir, { ahora: t0 + VENTANA_MS + 1, appVersion: '1', usoPrevio: false });
  assert.deepEqual([tarde.done, tarde.motivo], [true, 'expirada']);
});

// ---- registrar y enviar

test('cada paso unico se anota una sola vez en toda la vida; los repetibles tienen tope por sesion', async () => {
  const dir = tmp(); const e = entorno(dir);
  const sesion = crearPrimeraSesion(e.opciones);
  for (let i = 0; i < 5; i++) sesion.registrar('chat.first_message');
  for (let i = 0; i < MAX_REPETIBLES_POR_SESION + 15; i++) sesion.registrar('session.heartbeat');
  const nombres = sesion.estado.pendientes.map((x) => x.name);
  assert.equal(nombres.filter((n) => n === 'chat.first_message').length, 1);
  assert.equal(nombres.filter((n) => n === 'session.heartbeat').length, MAX_REPETIBLES_POR_SESION);
  const reabierta = crearPrimeraSesion({ ...e.opciones, identity: { ...identity, sessionId: '22222222-2222-4222-8222-222222222222' } });
  reabierta.registrar('chat.first_message');
  assert.equal(reabierta.estado.pendientes.filter((x) => x.name === 'chat.first_message').length, 1, 'tras reiniciar no se repite');
});

test('el primer paso a los 0 ms tampoco se repite (0 es un valor valido)', () => {
  const dir = tmp(); const e = entorno(dir);
  const sesion = crearPrimeraSesion(e.opciones);
  sesion.registrar('app.first_open'); sesion.registrar('app.first_open');
  assert.equal(sesion.estado.pendientes.length, 1);
  assert.equal(sesion.estado.pendientes[0].ms_since_install, 0);
});

test('el lote lleva todo lo que pide el servidor y viaja solo con el token (sin firma)', async () => {
  const dir = tmp(); const e = entorno(dir);
  const srv = await fakeServer(() => [200, { ok: true, accept: true }]);
  try {
    const sesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    sesion.registrar('app.first_open'); e.reloj.t += 4000; sesion.registrar('connect.attempt', { platform: 'tiktok' });
    await e.correrTimers();
    const { url, headers, body } = srv.requests[0];
    assert.equal(url, '/api/first-session');
    assert.equal(headers['x-ingest-token'], 'tok');
    assert.equal(headers['x-ingest-signature'], undefined);
    assert.deepEqual([body.machine_id, body.session_id, body.session_number, body.app_version, body.first_installed_version], [identity.machineId, identity.sessionId, 1, '1.13.1', '1.13.1']);
    assert.deepEqual(body.os, { release: '10.0.26200', locale: 'es-ES' });
    assert.deepEqual(body.events.map((x) => [x.name, x.seq, x.ms_since_install, x.props]), [['app.first_open', 1, 0, {}], ['connect.attempt', 2, 4000, { platform: 'tiktok' }]]);
    assert.ok(body.events.every((x) => UUID.test(x.event_id) && /^\d{4}-\d{2}-\d{2}T/.test(x.ts)));
    assert.equal(new Set(body.events.map((x) => x.event_id)).size, 2);
    assert.deepEqual(leer(dir).pendientes, [], 'entregado: nada pendiente');
  } finally { srv.close(); }
});

test('accept:false es definitivo: se persiste, se vacia lo pendiente y no se vuelve a enviar', async () => {
  const dir = tmp(); const e = entorno(dir);
  const srv = await fakeServer(() => [200, { ok: true, accept: false }]);
  try {
    const sesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    sesion.registrar('app.first_open'); await e.correrTimers();
    assert.deepEqual([leer(dir).done, leer(dir).motivo, leer(dir).pendientes], [true, 'servidor', []]);
    sesion.registrar('connect.success', { platform: 'kick' }); await e.correrTimers();
    const otraSesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    otraSesion.registrar('chat.first_message'); await e.correrTimers();
    assert.equal(srv.requests.length, 1, 'una sola peticion en toda la vida');
  } finally { srv.close(); }
});

test('429/5xx/red: se conservan, se espera y se entregan una sola vez; sobreviven a un reinicio', async () => {
  const dir = tmp(); const e = entorno(dir);
  let sano = false;
  const srv = await fakeServer(() => (sano ? [200, { ok: true, accept: true }] : [503, { error: 'x' }, { 'Retry-After': '120' }]));
  try {
    const sesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    sesion.registrar('app.first_open'); await e.correrTimers();
    assert.equal(sesion.estado.pendientes.length, 1);
    const antes = srv.requests.length;
    await sesion.enviar();
    assert.equal(srv.requests.length, antes, 'en pausa: ni una peticion mas');

    sano = true; e.reloj.t += 3 * 60 * 1000; // pasa la pausa (Retry-After 120 s)
    const reiniciada = crearPrimeraSesion({ ...e.opciones, url: srv.url, identity: { ...identity, sessionId: '33333333-3333-4333-8333-333333333333' } });
    assert.equal(reiniciada.estado.pendientes.length, 1, 'persistidos en disco');
    await reiniciada.enviar();
    assert.deepEqual(leer(dir).pendientes, []);
    const entregados = srv.requests.filter((r) => r.body.events).at(-1).body.events;
    assert.equal(entregados[0].name, 'app.first_open');
  } finally { srv.close(); }

  const caida = tmp(); const e2 = entorno(caida);
  const sesion2 = crearPrimeraSesion({ ...e2.opciones, url: 'http://127.0.0.1:1/api/ingest' });
  sesion2.registrar('app.first_open'); await e2.correrTimers();
  assert.equal(sesion2.estado.pendientes.length, 1, 'sin red no se pierde nada');
});

test('un lote invalido (400) se descarta para no reintentarlo siempre', async () => {
  const dir = tmp(); const e = entorno(dir);
  const srv = await fakeServer(() => [400, { error: 'x' }]);
  try {
    const sesion = crearPrimeraSesion({ ...e.opciones, url: srv.url });
    sesion.registrar('app.first_open'); await e.correrTimers();
    assert.deepEqual(leer(dir).pendientes, []);
    assert.equal(leer(dir).done, false, 'la instalacion sigue siendo valida');
  } finally { srv.close(); }
});

test('lo pendiente esta acotado y la URL cuelga de la misma base que /api/ingest', () => {
  assert.equal(firstSessionUrl('https://t.example.com/api/ingest'), 'https://t.example.com/api/first-session');
  assert.equal(firstSessionUrl('https://t.example.com/api/ingest/'), 'https://t.example.com/api/first-session');
  const dir = tmp(); const e = entorno(dir);
  const sesion = crearPrimeraSesion(e.opciones);
  for (let i = 0; i < 400; i++) sesion.registrar(`paso.n${i}`);
  assert.ok(sesion.estado.pendientes.length <= 100);
  assert.ok(fs.statSync(path.join(dir, FILE)).size < 100 * 1024);
});

// ---- conector

function bancoDeBus() {
  const bus = new EventEmitter();
  const vistos = [];
  conector.attach(bus, () => {}, { registrarPrimeraSesion: (n, p) => vistos.push([n, p]) });
  return { bus, vistos };
}

test('el conector traduce el bus a los pasos de "Nuevos" y solo con codigos', () => {
  const { bus, vistos } = bancoDeBus();
  bus.emit('ui:view-opened', 'chat');
  bus.emit('ui:onboarding-shown', 'welcome');
  bus.emit('auth:actualizado', { signedIn: false, plan: 'free' });
  bus.emit('auth:actualizado', { signedIn: true, plan: 'pro' });
  bus.emit('canal:enviado', { platform: 'twitch' });
  bus.emit('canal:enviado', { platform: 'inventada' });
  bus.emit('canal:estado', { platform: 'tiktok', channel: 'una_persona', state: 'conectando' });
  bus.emit('canal:estado', { platform: 'tiktok', channel: 'una_persona', state: 'conectado' });
  bus.emit('canal:estado', { platform: 'kick', channel: 'x', state: 'auth-requerida' });
  bus.emit('canal:estado', { platform: 'obs', state: 'conectado' });
  bus.emit('chat:mensaje-recibido', { user: 'alguien', text: 'hola secreto' });
  bus.emit('log:entry', { event: 'sonido.tts.hablado', data: { texto: 'hola' } });
  bus.emit('log:entry', { event: 'sonido.tts.rate_limitado' });
  bus.emit('telemetry:heartbeat');

  assert.deepEqual(vistos, [
    ['onboarding.shown', { screen: 'chat' }],
    ['account.completed', { screen: 'chat' }],
    ['channel.submitted', { platform: 'twitch', screen: 'chat' }],
    ['connect.attempt', { platform: 'tiktok', screen: 'chat' }],
    ['connect.success', { platform: 'tiktok', screen: 'chat' }],
    ['connect.failed', { platform: 'kick', reason: 'auth', screen: 'chat' }],
    ['chat.first_message', { screen: 'chat' }],
    ['tts.first_spoken', { screen: 'chat' }],
    ['tts.failed', { reason: 'rate_limited', screen: 'chat' }],
    ['session.heartbeat', { screen: 'chat' }],
  ]);
  const todo = JSON.stringify(vistos);
  for (const prohibido of ['una_persona', 'alguien', 'hola', 'secreto', 'pro', 'free']) assert.ok(!todo.includes(prohibido), `no debe filtrar "${prohibido}"`);
});

test('una vista con formato raro no se usa como pantalla', () => {
  const { bus, vistos } = bancoDeBus();
  bus.emit('ui:view-opened', 'C:\\ruta\\secreta con espacios');
  bus.emit('ui:onboarding-shown');
  assert.deepEqual(vistos, [['onboarding.shown', {}]]);
});

// ---- arranque real

const RUNTIME = require.resolve('../features/telemetria/runtime');

async function arrancar({ credencialPrevia }) {
  const dir = tmp();
  if (credencialPrevia) fs.writeFileSync(path.join(dir, 'ingest-credential.json'), JSON.stringify({ secret: 'a'.repeat(64) }));
  const srv = await fakeServer((req) => (req.url === '/api/first-session' ? [200, { ok: true, accept: true }] : req.url.endsWith('/register') ? [200, { ok: true, status: 'registered' }] : [202, { ok: true }]));
  delete require.cache[RUNTIME];
  const runtime = require(RUNTIME);
  assert.equal(runtime.init({ url: srv.url, token: 't', appVersion: '1.13.1', dataDir: dir, bus: new EventEmitter(), logger }), true);
  await runtime.shutdown({ timeoutMs: 1500 }); // el cierre envia lo pendiente
  srv.close();
  return { dir, peticiones: srv.requests };
}

test('arranque de una instalacion nueva: app.first_open llega a /api/first-session', async () => {
  const { dir, peticiones } = await arrancar({ credencialPrevia: false });
  const primera = peticiones.filter((r) => r.url === '/api/first-session');
  assert.equal(primera.length, 1);
  assert.deepEqual(primera[0].body.events.map((x) => x.name), ['app.first_open']);
  assert.equal(leer(dir).done, false);
});

test('arranque de una instalacion que ya usaba telemetria: no se envia nada a /api/first-session', async () => {
  const { dir, peticiones } = await arrancar({ credencialPrevia: true });
  assert.equal(peticiones.filter((r) => r.url === '/api/first-session').length, 0);
  assert.deepEqual([leer(dir).done, leer(dir).motivo], [true, 'existente']);
});
