'use strict';

// 401 stale_timestamp: el cliente corrige su desfase con la hora del servidor, vuelve a
// firmar y reintenta UNA vez. Nunca reenvia sin firma (seria aceptar un timestamp
// caducado con solo el token). Un 401 sin ese codigo sigue el camino de siempre.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { Transport } = require('../features/telemetria/transport');
const { Buffer: EventBuffer } = require('../features/telemetria/buffer');

const WINDOW_MS = 5 * 60 * 1000;
const logger = { log() {} };

async function fakeServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ headers: req.headers, body });
      const [status, json] = handler(req, requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/api/ingest`, requests, close: () => server.close() };
}

function setup(url, events = 2) {
  const buffer = new EventBuffer(fs.mkdtempSync(path.join(os.tmpdir(), 'dr-')), logger);
  for (let i = 0; i < events; i++) buffer.push({ connector: 'app', name: `e${i}`, ts: new Date().toISOString(), props: {}, sid: 'S' });
  const identity = { machineId: 'm1', sessionId: 'S', os: {}, ingestSecret: 'a'.repeat(64) };
  const rejected = [];
  const transport = new Transport({ url, token: 't', buffer, identity, logger, onCredentialRejected: () => { rejected.push(1); identity.ingestSecret = null; } }); // igual que runtime.js
  return { buffer, transport, rejected };
}

const stale = (serverTime) => [401, { error: 'Unauthorized', code: 'stale_timestamp', server_time: serverTime }];
const signed = (req) => Boolean(req.headers['x-ingest-signature']);

test('reloj adelantado: corrige el desfase, vuelve a firmar con nonce nuevo y entrega a la segunda', async () => {
  const skew = 60 * 60 * 1000; // el reloj del servidor va una hora por delante
  const srv = await fakeServer((req) => {
    const serverNow = Date.now() + skew;
    return Math.abs(Number(req.headers['x-ingest-ts']) - serverNow) <= WINDOW_MS ? [202, { ok: true }] : stale(serverNow);
  });
  try {
    const t = setup(srv.url);
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests.length, 2, 'un intento y un unico reintento');
    assert.ok(srv.requests.every(signed), 'nunca se reenvia sin firma');
    assert.notEqual(srv.requests[0].headers['x-ingest-nonce'], srv.requests[1].headers['x-ingest-nonce'], 'firma nueva');
    assert.ok(Math.abs(Number(srv.requests[1].headers['x-ingest-ts']) - (Date.now() + skew)) < 5000, 'ts corregido');
    assert.equal(t.rejected.length, 0, 'no se trata como credencial rechazada');
    assert.equal(t.buffer.size, 0);

    t.buffer.push({ connector: 'app', name: 'otro', ts: new Date().toISOString(), props: {}, sid: 'S' });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests.length, 3, 'el desfase aprendido se reutiliza: sin otro 401');
  } finally { srv.close(); }
});

test('reloj atrasado tambien se corrige', async () => {
  const srv = await fakeServer((req) => {
    const serverNow = Date.now() - 2 * 60 * 60 * 1000;
    return Math.abs(Number(req.headers['x-ingest-ts']) - serverNow) <= WINDOW_MS ? [202, {}] : stale(serverNow);
  });
  try {
    const t = setup(srv.url, 1);
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests.length, 2);
    assert.ok(t.transport.clockOffsetMs < -60 * 60 * 1000);
  } finally { srv.close(); }
});

test('si el segundo intento tambien falla: solo un reintento, jamas sin firma, se conservan los eventos', async () => {
  const srv = await fakeServer(() => stale(Date.now() + 3600000));
  try {
    const t = setup(srv.url);
    assert.equal(await t.transport.flush({ retries: 0 }), false);
    assert.equal(srv.requests.length, 2, 'una vez, no un bucle');
    assert.ok(srv.requests.every(signed));
    assert.equal(t.buffer.size, 2, 'conservados');
    assert.ok(t.transport.pausedUntil > Date.now(), 'pausa con backoff');
    assert.equal(t.transport.connectionState(), 'unauthorized');
    assert.equal(t.rejected.length, 0);
  } finally { srv.close(); }
});

test('un server_time absurdo o ausente no se aplica ni se reenvia sin firma', async () => {
  for (const serverTime of [Date.parse('2100-01-01'), undefined, 'mañana', null]) {
    const srv = await fakeServer(() => stale(serverTime));
    try {
      const t = setup(srv.url, 1);
      assert.equal(await t.transport.flush({ retries: 0 }), false, String(serverTime));
      assert.equal(srv.requests.length, 1, 'sin reintento porque no hay hora creible');
      assert.equal(signed(srv.requests[0]), true);
      assert.equal(t.transport.clockOffsetMs, 0);
      assert.equal(t.buffer.size, 1);
    } finally { srv.close(); }
  }
});

test('un 401 sin el codigo de timestamp sigue como antes: deja de firmar y reenvia con el token', async () => {
  const srv = await fakeServer((req) => (signed(req) ? [401, { error: 'Unauthorized' }] : [202, { ok: true }]));
  try {
    const t = setup(srv.url);
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.deepEqual(srv.requests.map(signed), [true, false]);
    assert.equal(t.rejected.length, 1);
    assert.equal(t.transport.clockOffsetMs, 0);
  } finally { srv.close(); }
});

test('el desfase no se persiste: un transporte nuevo empieza sin correccion', () => {
  const t = setup('http://127.0.0.1:1/api/ingest');
  assert.equal(t.transport.clockOffsetMs, 0);
});
