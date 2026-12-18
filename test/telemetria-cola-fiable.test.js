'use strict';

// Cola fiable: reintentos con Retry-After/backoff, sesion original por evento,
// event_id estable, borrado por id y contadores con dimensiones. Entrega "al
// menos una vez": aqui no se prueba (ni se promete) deduplicacion en servidor.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { isRetryableStatus, retryAfterMs, backoffMs, pauseMs, BACKOFF_MAX_MS, RETRY_AFTER_MAX_MS } = require('../features/telemetria/reintento');
const { Transport } = require('../features/telemetria/transport');
const { Buffer: EventBuffer, MAX_QUEUED } = require('../features/telemetria/buffer');
const counters = require('../features/telemetria/connectors/counters');
const settings = require('../features/telemetria/connectors/settings');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const S1 = crypto.randomUUID();
const S2 = crypto.randomUUID();
const CURRENT = crypto.randomUUID();
const logger = { log() {} };

async function fakeServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ headers: req.headers, body });
      const [status, json, headers] = handler(req, body, requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json', ...(headers || {}) });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/api/ingest`, requests, close: () => server.close() };
}

function setup(url, { secret = null, events = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-'));
  const buffer = new EventBuffer(dir, logger);
  for (const e of events) buffer.push({ connector: 'app', ts: new Date().toISOString(), props: {}, ...e });
  const identity = { machineId: 'm1', sessionId: CURRENT, os: {}, ingestSecret: secret };
  const transport = new Transport({ url, token: 'tok', buffer, identity, logger });
  return { dir, buffer, identity, transport };
}
const names = (n, sid) => Array.from({ length: n }, (_, i) => ({ name: `e${i}`, sid }));

// ---- reintento.js (puro)

test('retryAfterMs entiende segundos y fecha HTTP, ignora basura y acota', () => {
  assert.equal(retryAfterMs('120'), 120000);
  assert.equal(retryAfterMs('0'), 0);
  assert.equal(retryAfterMs(null), null);
  assert.equal(retryAfterMs('manana'), null);
  assert.equal(retryAfterMs('999999999'), RETRY_AFTER_MAX_MS);
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(retryAfterMs('Fri, 18 Dec 2026 12:01:00 GMT', now), 60000);
  assert.equal(retryAfterMs('Fri, 18 Dec 2026 11:00:00 GMT', now), 0, 'fecha pasada: sin espera');
});

test('backoff crece, tiene jitter acotado y tope; la pausa respeta el Retry-After', () => {
  const mid = () => 0.5; // sin jitter
  assert.deepEqual([1, 2, 3, 4].map((n) => backoffMs(n, mid)), [30000, 60000, 120000, 240000]);
  assert.equal(backoffMs(50, mid), BACKOFF_MAX_MS);
  assert.ok(backoffMs(1, () => 0) >= 24000 && backoffMs(1, () => 1) <= 36000);
  assert.equal(pauseMs(1, 300000, mid), 300000, 'el servidor pide mas que el backoff');
  assert.equal(pauseMs(3, 1000, mid), 120000, 'el backoff propio pesa mas');
  assert.equal(pauseMs(1, null, mid), 30000);
  assert.deepEqual([408, 429, 500, 503, 599].map(isRetryableStatus), [true, true, true, true, true]);
  assert.deepEqual([200, 400, 401, 404, 413].map(isRetryableStatus), [false, false, false, false, false]);
});

// ---- A-02: 408 / 429 / 5xx

for (const status of [408, 429, 500, 503]) {
  test(`HTTP ${status}: se conservan los eventos, se pausa y se entregan despues`, async () => {
    let healthy = false;
    const accepted = [];
    const srv = await fakeServer((req, body) => {
      if (!healthy) return [status, { error: 'x' }, status === 429 ? { 'Retry-After': '120' } : {}];
      accepted.push(...body.events.map((e) => e.name));
      return [202, { ok: true }];
    });
    try {
      const t = setup(srv.url, { events: names(3, CURRENT) });
      assert.equal(await t.transport.flush({ retries: 0 }), false);
      assert.equal(t.buffer.size, 3, 'nada descartado');
      assert.ok(t.transport.pausedUntil - Date.now() >= (status === 429 ? 119000 : 23000), 'pausa segun Retry-After o backoff');
      assert.equal(new EventBuffer(t.dir, logger).size, 3, 'persistidos en disco');

      const hits = srv.requests.length;
      assert.equal(await t.transport.flush({ retries: 0 }), false);
      assert.equal(srv.requests.length, hits, 'en pausa: ni una peticion mas');

      healthy = true;
      t.transport.pausedUntil = 0;
      assert.equal(await t.transport.flush({ retries: 0 }), true);
      assert.deepEqual(accepted, ['e0', 'e1', 'e2']);
      assert.equal(t.transport.failures, 0, 'el exito reinicia el backoff');
    } finally { srv.close(); }
  });
}

test('fallos seguidos alargan la pausa (backoff creciente)', async () => {
  const srv = await fakeServer(() => [503, {}]);
  try {
    const t = setup(srv.url, { events: names(1, CURRENT) });
    await t.transport.flush({ retries: 0 });
    const first = t.transport.pausedUntil - Date.now();
    t.transport.pausedUntil = 0;
    await t.transport.flush({ retries: 0 });
    t.transport.pausedUntil = 0;
    await t.transport.flush({ retries: 0 });
    const third = t.transport.pausedUntil - Date.now();
    assert.equal(t.transport.failures, 3);
    assert.ok(third > first * 2, `${third} deberia superar el doble de ${first}`);
  } finally { srv.close(); }
});

test('413 parte el lote hasta que cabe; un evento que no cabe se descarta', async () => {
  const accepted = [];
  const srv = await fakeServer((req, body) => {
    if (body.events.length > 3) return [413, { error: 'grande' }];
    if (body.events.some((e) => e.name === 'enorme')) return [413, { error: 'grande' }];
    accepted.push(...body.events.map((e) => e.name));
    return [202, { ok: true }];
  });
  try {
    const t = setup(srv.url, { events: [...names(8, CURRENT), { name: 'enorme', sid: CURRENT }] });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.deepEqual(accepted.sort(), names(8).map((e) => e.name).sort(), 'los 8 se entregan una vez; el enorme no');
    assert.equal(t.buffer.size, 0);
  } finally { srv.close(); }
});

// ---- A-04: sesion original por evento

test('los lotes se agrupan por sesion y cada uno viaja (y se firma) con la suya', async () => {
  const secret = 'a'.repeat(64);
  const srv = await fakeServer(() => [202, { ok: true }]);
  try {
    const events = [
      { name: 'a1', sid: S1 }, { name: 'a2', sid: S1 }, { name: 'b1', sid: S2 },
      { name: 'a3', sid: S1 }, { name: 'c1', sid: CURRENT },
    ];
    const t = setup(srv.url, { secret, events });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.deepEqual(srv.requests.map((r) => [r.body.session_id, r.body.events.map((e) => e.name)]), [
      [S1, ['a1', 'a2', 'a3']], [S2, ['b1']], [CURRENT, ['c1']],
    ]);
    for (const r of srv.requests) {
      const expected = crypto.createHmac('sha256', secret)
        .update(`m1.${r.body.session_id}.${r.headers['x-ingest-ts']}.${r.headers['x-ingest-nonce']}`).digest('hex');
      assert.equal(r.headers['x-ingest-signature'], expected, 'la firma cubre el session_id del lote');
    }
  } finally { srv.close(); }
});

test('cola antigua (sin id ni sesion): se carga, recibe id y se envia con la sesion actual', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-'));
  fs.writeFileSync(path.join(dir, 'telemetry-queue.json'), JSON.stringify([
    { connector: 'app', name: 'viejo1', ts: new Date().toISOString(), props: {} },
    'basura', null,
    { connector: 'app', name: 'viejo2', ts: new Date().toISOString(), props: {} },
  ]));
  const buffer = new EventBuffer(dir, logger);
  assert.equal(buffer.size, 2);
  assert.ok(buffer.items.every((e) => UUID.test(e.id)));
  const srv = await fakeServer(() => [202, {}]);
  try {
    const transport = new Transport({ url: srv.url, token: 't', buffer, identity: { machineId: 'm1', sessionId: CURRENT, os: {} }, logger });
    assert.equal(await transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests[0].body.session_id, CURRENT);
  } finally { srv.close(); }
});

// ---- A-15: event_id estable

test('event_id es UUID, unico y no cambia entre reintentos ni reinicios', async () => {
  let healthy = false;
  const seen = [];
  const srv = await fakeServer((req, body) => {
    seen.push(body.events.map((e) => e.event_id));
    return healthy ? [202, {}] : [503, {}];
  });
  try {
    const t = setup(srv.url, { events: names(4, CURRENT) });
    await t.transport.flush({ retries: 0 });
    const firstTry = seen[0];
    assert.ok(firstTry.every((id) => UUID.test(id)));
    assert.equal(new Set(firstTry).size, 4, 'unicos');

    // Reinicio: otra instancia lee la cola del disco.
    healthy = true;
    const restarted = new EventBuffer(t.dir, logger);
    const transport = new Transport({ url: srv.url, token: 't', buffer: restarted, identity: { machineId: 'm1', sessionId: crypto.randomUUID(), os: {} }, logger });
    assert.equal(await transport.flush({ retries: 0 }), true);
    assert.deepEqual(seen[seen.length - 1], firstTry, 'mismos event_id tras reiniciar');
  } finally { srv.close(); }
});

// ---- A-16: borrado por id con desbordamiento concurrente

test('si la cola desborda mientras se envia, solo se borran los eventos entregados', async () => {
  let first = true;
  const accepted = [];
  let t;
  const srv = await fakeServer((req, body) => {
    if (first) { // mientras este lote esta "en vuelo" entran mas eventos de los que caben y desbordan la cola
      first = false;
      for (let i = 0; i < MAX_QUEUED + 100; i++) t.buffer.push({ connector: 'app', name: `n${i}`, ts: new Date().toISOString(), props: {}, sid: CURRENT });
    }
    accepted.push(...body.events.map((e) => e.name));
    return [202, {}];
  });
  try {
    t = setup(srv.url, { events: names(2, CURRENT) });
    assert.equal(await t.transport.flush({ retries: 0, timeoutMs: 20000 }), true);
    const newest = Array.from({ length: MAX_QUEUED }, (_, i) => `n${100 + i}`);
    assert.deepEqual(accepted.filter((n) => n.startsWith('n')), newest, 'ningun evento nuevo perdido por un borrado por posicion');
    assert.equal(t.buffer.size, 0);
  } finally { srv.close(); }
});

// ---- A-12: contadores por dimension

function fakeBus() {
  const bus = new EventEmitter();
  const tracked = [];
  const track = (connector, name, props) => tracked.push({ connector, name, props });
  counters.attach(bus, track);
  return { bus, tracked };
}
const logEntry = (bus, motivo, voice) => bus.emit('log:entry', { event: 'moderacion.filtro.mensaje_bloqueado', data: { motivo, voice } });

test('cada motivo e idioma tiene su propio contador', () => {
  const { bus, tracked } = fakeBus();
  logEntry(bus, 'spam', 'es'); logEntry(bus, 'spam', 'es'); logEntry(bus, 'largo', 'es'); logEntry(bus, 'spam', 'en');
  bus.emit('tts:skipped');
  bus.emit('telemetry:heartbeat');
  const byKey = Object.fromEntries(tracked.map((e) => [`${e.name}:${e.props.reason || '-'}:${e.props.lang || '-'}`, e.props.count]));
  assert.deepEqual(byKey, {
    'message_filtered:spam:es': 2, 'message_filtered:largo:es': 1, 'message_filtered:spam:en': 1, 'skipped:-:-': 1,
  });
  bus.emit('telemetry:heartbeat');
  assert.equal(tracked.length, 4, 'tras el volcado se reinician');
});

test('las combinaciones distintas estan acotadas y no guardan texto largo', () => {
  const { bus, tracked } = fakeBus();
  for (let i = 0; i < 300; i++) logEntry(bus, `motivo-${i}`, 'es');
  logEntry(bus, 'x'.repeat(500), 'es');
  bus.emit('telemetry:heartbeat');
  assert.ok(tracked.length <= 201, `${tracked.length} contadores`);
  assert.ok(tracked.some((e) => e.props.reason === 'other'));
  assert.ok(tracked.every((e) => !e.props.reason || e.props.reason.length <= 40));
  assert.equal(tracked.reduce((n, e) => n + e.props.count, 0), 301, 'no se pierde ninguna cuenta');
});

// ---- A-06: settings.snapshot tras inicializar

test('settings.snapshot espera a telemetry:ready y se emite una sola vez', () => {
  const bus = new EventEmitter();
  bus.on('config:get', (cb) => cb({ ttsVoiceLang: 'es', musicEnabled: true }));
  const tracked = [];
  settings.attach(bus, (c, n, p) => tracked.push([c, n, p]));
  assert.equal(tracked.length, 0, 'al engancharse (antes de init) no emite');
  bus.emit('telemetry:ready');
  bus.emit('telemetry:ready');
  assert.equal(tracked.length, 1);
  assert.deepEqual([tracked[0][0], tracked[0][1], tracked[0][2].tts_lang, tracked[0][2].music_enabled], ['settings', 'snapshot', 'es', true]);
});

test('sin config disponible no emite nada ni lanza', () => {
  const bus = new EventEmitter();
  const tracked = [];
  settings.attach(bus, (...a) => tracked.push(a));
  assert.doesNotThrow(() => bus.emit('telemetry:ready'));
  assert.equal(tracked.length, 0);
});
