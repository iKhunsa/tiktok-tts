'use strict';

// Salud de la cola: descartes contados por causa, evento sobredimensionado,
// significado del 409, persistencia con retardo y pruebas de volumen.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { Buffer: EventBuffer, MAX_QUEUED, MAX_EVENT_BYTES, BATCH_MAX_BYTES } = require('../features/telemetria/buffer');
const { Transport } = require('../features/telemetria/transport');
const queueHealthConnector = require('../features/telemetria/connectors/queue-health');
const { sanitizeWords } = require('../features/telemetria/blocked-words/sanitize');

const logger = { log() {} };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sc-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (name, extra = {}) => ({ connector: 'app', name, ts: new Date().toISOString(), props: {}, sid: 'S', ...extra });

async function fakeServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ body, bytes: Buffer.byteLength(raw) });
      const [status, json, headers] = handler(req, body, Buffer.byteLength(raw), requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json', ...(headers || {}) });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/api/ingest`, requests, close: () => server.close() };
}

function transportFor(url, buffer) {
  return new Transport({ url, token: 't', buffer, identity: { machineId: 'm1', sessionId: 'S', os: {} }, logger });
}

// ---- contadores por causa

test('desborde, no serializable y sobredimensionado se cuentan por separado', () => {
  const buffer = new EventBuffer(tmp(), logger);
  for (let i = 0; i < MAX_QUEUED + 7; i++) buffer.push(ev(`e${i}`));
  const circular = ev('circular'); circular.props.self = circular;
  assert.equal(buffer.push(circular), false);
  assert.equal(buffer.push(ev('enorme', { props: { x: 'a'.repeat(MAX_EVENT_BYTES) } })), false);
  assert.deepEqual(buffer.stats, { overflow: 7, httpPermanent: 0, invalid: 1, oversize: 1, other: 0 });
  assert.equal(buffer.size, MAX_QUEUED);
});

test('un evento rechazado al encolar no entra ni toca la cola', () => {
  const buffer = new EventBuffer(tmp(), logger);
  buffer.push(ev('ok'));
  buffer.push(ev('enorme', { props: { x: 'a'.repeat(MAX_EVENT_BYTES) } }));
  assert.deepEqual(buffer.items.map((e) => e.name), ['ok']);
});

test('el mayor evento legitimo (snapshot de 500 palabras de 40 caracteres) cabe con margen', () => {
  const words = sanitizeWords(Array.from({ length: 800 }, (_, i) => `palabra${String(i).padStart(3, '0')}${'x'.repeat(30)}`));
  assert.equal(words.length, 500);
  const buffer = new EventBuffer(tmp(), logger);
  assert.equal(buffer.push(ev('blocked_words_snapshot', { connector: 'moderation', props: { words } })), true);
  const bytes = Buffer.byteLength(JSON.stringify(buffer.items[0]));
  assert.ok(bytes < MAX_EVENT_BYTES * 0.75, `${bytes} bytes frente a ${MAX_EVENT_BYTES}`);
});

// ---- un unico evento mayor que el maximo del servidor

test('un evento enorme heredado de una cola antigua se descarta solo, sin perder a sus vecinos', async () => {
  const dir = tmp();
  const huge = { ...ev('enorme'), id: '00000000-0000-4000-8000-000000000001', props: { x: 'a'.repeat(100 * 1024) } };
  fs.writeFileSync(path.join(dir, 'telemetry-queue.json'), JSON.stringify([ev('e0'), huge, ev('e1')]));
  const buffer = new EventBuffer(dir, logger);
  const accepted = [];
  const srv = await fakeServer((req, body, bytes) => {
    if (bytes > 64 * 1024) return [413, { error: 'grande' }];
    accepted.push(...body.events.map((e) => e.name));
    return [202, {}];
  });
  try {
    assert.equal(await transportFor(srv.url, buffer).flush({ retries: 0 }), true);
    assert.deepEqual(accepted, ['e0', 'e1']);
    assert.equal(buffer.stats.oversize, 1);
    assert.equal(buffer.size, 0);
    assert.ok(srv.requests.every((r) => r.bytes <= 64 * 1024 || r.body.events.length === 1), 'el enorme viajo solo');
  } finally { srv.close(); }
});

test('el lote se acota en bytes por debajo del limite del servidor', async () => {
  const buffer = new EventBuffer(tmp(), logger);
  for (let i = 0; i < 40; i++) buffer.push(ev(`g${i}`, { props: { x: 'a'.repeat(5000) } })); // ~200 KB en total
  const srv = await fakeServer(() => [202, {}]);
  try {
    assert.equal(await transportFor(srv.url, buffer).flush({ retries: 0 }), true);
    assert.ok(srv.requests.length > 3, `${srv.requests.length} lotes`);
    assert.ok(srv.requests.every((r) => r.bytes <= 64 * 1024), 'ningun lote supera 64 KiB');
    assert.ok(BATCH_MAX_BYTES < 64 * 1024);
  } finally { srv.close(); }
});

// ---- 400 / otros 4xx

test('400 cuenta como payload invalido y otros 4xx como error HTTP permanente', async () => {
  for (const [status, cause] of [[400, 'invalid'], [404, 'httpPermanent'], [422, 'httpPermanent']]) {
    const buffer = new EventBuffer(tmp(), logger);
    buffer.push(ev('a')); buffer.push(ev('b'));
    const srv = await fakeServer(() => [status, { error: 'x' }]);
    try {
      assert.equal(await transportFor(srv.url, buffer).flush({ retries: 0 }), true);
      assert.equal(buffer.stats[cause], 2, `HTTP ${status}`);
      assert.equal(buffer.size, 0);
    } finally { srv.close(); }
  }
});

// ---- 409: se distingue por significado

test('409 con code de sesion ajena se descarta y se cuenta como permanente', async () => {
  const buffer = new EventBuffer(tmp(), logger);
  buffer.push(ev('a'));
  const srv = await fakeServer(() => [409, { error: 'x', code: 'session_owned_by_other_machine' }]);
  try {
    assert.equal(await transportFor(srv.url, buffer).flush({ retries: 0 }), true);
    assert.equal(buffer.stats.httpPermanent, 1);
    assert.equal(buffer.size, 0);
  } finally { srv.close(); }
});

test('409 sin significado conocido se conserva con backoff y solo se descarta tras 5 intentos', async () => {
  const buffer = new EventBuffer(tmp(), logger);
  buffer.push(ev('a'));
  const srv = await fakeServer(() => [409, { error: 'otra cosa' }]);
  try {
    const transport = transportFor(srv.url, buffer);
    for (let attempt = 1; attempt <= 4; attempt++) {
      assert.equal(await transport.flush({ retries: 0 }), false, `intento ${attempt}`);
      assert.equal(buffer.size, 1, 'conservado');
      assert.ok(transport.pausedUntil > Date.now(), 'con pausa');
      transport.pausedUntil = 0;
    }
    assert.equal(await transport.flush({ retries: 0 }), true, 'el quinto intento lo descarta');
    assert.equal(buffer.size, 0);
    assert.deepEqual([buffer.stats.other, buffer.stats.httpPermanent], [1, 0]);
  } finally { srv.close(); }
});

// ---- persistencia con retardo

test('un evento llega a disco a los pocos segundos sin esperar a un envio ni al cierre', async () => {
  const dir = tmp();
  const buffer = new EventBuffer(dir, logger, { persistDelayMs: 20 });
  buffer.push(ev('a'));
  assert.equal(fs.existsSync(path.join(dir, 'telemetry-queue.json')), false, 'todavia no');
  await sleep(120);
  assert.deepEqual(new EventBuffer(dir, logger).items.map((e) => e.name), ['a'], 'ya esta en disco');
});

test('muchos eventos seguidos comparten una sola escritura', async () => {
  const buffer = new EventBuffer(tmp(), logger, { persistDelayMs: 30 });
  for (let i = 0; i < 1000; i++) buffer.push(ev(`e${i}`));
  await sleep(150);
  assert.equal(buffer.persistCount, 1);
});

// ---- volumen

test('volumen: 10 000 eventos nunca superan la cola ni el disco previstos', (t) => {
  const dir = tmp();
  const buffer = new EventBuffer(dir, logger, { persistDelayMs: 1e9 });
  const typical = () => ev('spoken', { connector: 'tts', props: { reason: 'spam', lang: 'es', count: 12 } });
  for (let i = 0; i < 10000; i++) buffer.push(typical());
  assert.equal(buffer.size, MAX_QUEUED);
  assert.equal(buffer.stats.overflow, 10000 - MAX_QUEUED);

  const started = process.hrtime.bigint();
  buffer.persist();
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  const bytes = fs.statSync(path.join(dir, 'telemetry-queue.json')).size;
  t.diagnostic(`${MAX_QUEUED} eventos tipicos: ${bytes} bytes en disco, persist ${ms.toFixed(1)} ms, ${(bytes / MAX_QUEUED).toFixed(0)} B/evento`);
  assert.ok(bytes < 600 * 1024, `${bytes} bytes`);
  // Medido ~2 ms en reposo; el tope es holgado a proposito para no fallar con la maquina cargada.
  assert.ok(ms < 3000, `${ms} ms`);
  t.diagnostic(`peor caso teorico del tope: ${MAX_QUEUED} x ${MAX_EVENT_BYTES} B = ${(MAX_QUEUED * MAX_EVENT_BYTES / 1048576).toFixed(1)} MiB`);
});

// ---- queue_health

test('health devuelve solo numeros y el conector lo envia en cada latido', () => {
  const buffer = new EventBuffer(tmp(), logger, { persistDelayMs: 1e9 });
  buffer.push(ev('a', { ts: new Date(Date.now() - 90000).toISOString() }));
  buffer.discard([], 'overflow');
  const health = buffer.health();
  assert.deepEqual(Object.keys(health).sort(), [
    'dropped_http_permanent', 'dropped_invalid', 'dropped_other', 'dropped_overflow', 'dropped_oversize', 'oldest_age_s', 'queued',
  ]);
  assert.ok(Object.values(health).every(Number.isInteger));
  assert.ok(health.oldest_age_s >= 90 && health.oldest_age_s < 95);

  const bus = new EventEmitter();
  const tracked = [];
  queueHealthConnector.attach(bus, (c, n, p) => tracked.push([c, n, p]), { queueHealth: () => health });
  bus.emit('telemetry:heartbeat');
  assert.deepEqual(tracked, [['telemetry', 'queue_health', health]]);

  const sinRuntime = [];
  const bus2 = new EventEmitter();
  queueHealthConnector.attach(bus2, (...a) => sinRuntime.push(a), { queueHealth: () => null });
  bus2.emit('telemetry:heartbeat');
  assert.equal(sinRuntime.length, 0, 'sin telemetria inicializada no emite');
});
