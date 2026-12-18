'use strict';

// Credencial de ingesta verificada: solo se firma con un secreto que el servidor
// confirma, un 401 no descarta eventos y la cola esta acotada.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { loadOrCreateSecret, registerSecret } = require('../features/telemetria/credential');
const { Transport } = require('../features/telemetria/transport');
const { Buffer: EventBuffer, MAX_QUEUED } = require('../features/telemetria/buffer');

const SECRET = 'a'.repeat(64);

function silentLogger() {
  const lines = [];
  return { lines, log: (level, _d, _w, event) => lines.push({ level, event }) };
}

// Servidor falso: `handler(req, body)` -> [status, json]. Cuenta las peticiones.
async function fakeServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ url: req.url, headers: req.headers, body });
      const [status, json] = handler(req, body, requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/api/ingest`, requests, close: () => server.close() };
}

function makeTransport(url, { secret = null, credentialReady, onCredentialRejected, items = 2 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx-'));
  const logger = silentLogger();
  const buffer = new EventBuffer(dir, logger);
  for (let i = 0; i < items; i++) buffer.push({ connector: 'app', name: `e${i}`, ts: new Date().toISOString(), props: {} });
  const identity = { machineId: 'm1', sessionId: 's1', os: {}, ingestSecret: secret };
  const transport = new Transport({ url, token: 'tok', buffer, identity, logger, credentialReady, onCredentialRejected });
  return { transport, buffer, identity, logger };
}

test('registerSecret distingue verified, mismatch, unverified y error', async () => {
  const cases = [
    [200, { ok: true, status: 'registered' }, 'verified'],
    [200, { ok: true, status: 'already_registered' }, 'verified'],
    [200, { ok: true }, 'verified'],
    [409, { error: 'machine_id ya registrado', status: 'mismatch' }, 'mismatch'],
    [409, { error: 'machine_id ya registrado' }, 'unverified'], // servidor antiguo
    [500, { error: 'x' }, 'error'],
  ];
  for (const [status, body, expected] of cases) {
    const srv = await fakeServer(() => [status, body]);
    try {
      const got = await registerSecret({ url: srv.url, token: 't', machineId: 'm', secret: SECRET, logger: silentLogger() });
      assert.equal(got, expected, `HTTP ${status} ${JSON.stringify(body)}`);
    } finally { srv.close(); }
  }
  const sinRed = await registerSecret({ url: 'http://127.0.0.1:1/api/ingest', token: 't', machineId: 'm', secret: SECRET, logger: silentLogger() });
  assert.equal(sinRed, 'error');
});

test('loadOrCreateSecret devuelve null si el secreto no puede quedar en disco', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cred-')), 'es-un-archivo');
  fs.writeFileSync(file, 'x');
  assert.equal(loadOrCreateSecret(file), null);
});

test('un secreto valido existente se conserva (usuarios estables no se resetean)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cred-'));
  fs.writeFileSync(path.join(dir, 'ingest-credential.json'), JSON.stringify({ secret: SECRET }));
  assert.equal(loadOrCreateSecret(dir), SECRET);
});

test('el primer envio espera a la verificacion y ya va firmado', async () => {
  const srv = await fakeServer(() => [202, { ok: true }]);
  try {
    const t = makeTransport(srv.url);
    const pending = new Promise((resolve) => setTimeout(() => { t.identity.ingestSecret = SECRET; resolve(); }, 60));
    t.transport.credentialReady = () => pending;
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.ok(srv.requests[0].headers['x-ingest-signature'], 'la firma estaba lista antes del primer envio');
    assert.equal(t.buffer.size, 0);
  } finally { srv.close(); }
});

test('sin credencial verificada se envia solo con el token compartido', async () => {
  const srv = await fakeServer(() => [202, { ok: true }]);
  try {
    const t = makeTransport(srv.url, { secret: null });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests[0].headers['x-ingest-signature'], undefined);
    assert.equal(srv.requests[0].headers['x-ingest-token'], 'tok');
  } finally { srv.close(); }
});

test('401 con firma: se deja de firmar y el mismo lote se reenvia sin perder eventos', async () => {
  const srv = await fakeServer((req) => (req.headers['x-ingest-signature'] ? [401, { error: 'Unauthorized' }] : [202, { ok: true }]));
  try {
    let rejected = 0;
    const t = makeTransport(srv.url, { secret: SECRET, onCredentialRejected: () => { rejected++; t.identity.ingestSecret = null; } });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(rejected, 1);
    assert.equal(t.buffer.size, 0, 'entregado');
    assert.equal(srv.requests.length, 2, 'un intento firmado y uno sin firma');
    assert.deepEqual(srv.requests[0].body.events, srv.requests[1].body.events, 'mismo lote, sin duplicar ni mezclar');
  } finally { srv.close(); }
});

test('401 tambien con token: se conservan los eventos, se pausa y no se martillea al servidor', async () => {
  const srv = await fakeServer(() => [401, { error: 'Unauthorized' }]);
  try {
    const t = makeTransport(srv.url, { secret: null, items: 3 });
    assert.equal(await t.transport.flush({ retries: 0 }), false);
    assert.equal(t.buffer.size, 3, 'nada descartado');
    assert.ok(t.logger.lines.some((l) => l.event === 'telemetria.envio.no_autorizado'));
    const hits = srv.requests.length;
    assert.equal(await t.transport.flush({ retries: 0 }), false);
    assert.equal(srv.requests.length, hits, 'en pausa: ni una peticion mas');
    t.transport.pausedUntil = 0; // pasa la pausa
    srv.close();
  } finally { srv.close(); }
});

test('tras la pausa los eventos conservados se entregan una sola vez', async () => {
  let authorized = false;
  const accepted = []; // lo que el servidor realmente acepto
  const srv = await fakeServer((req, body) => {
    if (!authorized) return [401, { error: 'Unauthorized' }];
    accepted.push(...body.events.map((e) => e.name));
    return [202, { ok: true }];
  });
  try {
    const t = makeTransport(srv.url, { secret: null, items: 3 });
    assert.equal(await t.transport.flush({ retries: 0 }), false);
    assert.deepEqual(accepted, [], 'rechazado: nada procesado, asi que reenviar no duplica');
    authorized = true;
    t.transport.pausedUntil = 0;
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(t.buffer.size, 0);
    assert.deepEqual(accepted, ['e0', 'e1', 'e2']);
  } finally { srv.close(); }
});

test('la cola retenida por un 401 sobrevive a un reinicio y se entrega una sola vez', async () => {
  let authorized = false;
  const accepted = [];
  const srv = await fakeServer((req, body) => {
    if (!authorized) return [401, { error: 'Unauthorized' }];
    accepted.push(...body.events.map((e) => e.name));
    return [202, { ok: true }];
  });
  try {
    const first = makeTransport(srv.url, { secret: null, items: 3 });
    assert.equal(await first.transport.flush({ retries: 0 }), false);
    // Cierre brusco: no hubo shutdown() ni persist() explicito, solo el flush fallido.
    const dataDir = path.dirname(first.buffer.file);
    const restarted = new EventBuffer(dataDir, silentLogger());
    assert.equal(restarted.size, 3, 'los eventos retenidos estaban en disco');

    authorized = true;
    const identity = { machineId: 'm1', sessionId: 's2', os: {}, ingestSecret: null };
    const transport = new Transport({ url: srv.url, token: 'tok', buffer: restarted, identity, logger: silentLogger() });
    assert.equal(await transport.flush({ retries: 0 }), true);
    assert.deepEqual(accepted, ['e0', 'e1', 'e2'], 'una sola vez, en orden');
    assert.equal(new EventBuffer(dataDir, silentLogger()).size, 0, 'cola vacia tambien en disco');
  } finally { srv.close(); }
});

test('otros 4xx (payload invalido) siguen descartando el lote: reintentar no lo arregla', async () => {
  const srv = await fakeServer(() => [400, { error: 'invalido' }]);
  try {
    const t = makeTransport(srv.url, { secret: null });
    assert.equal(await t.transport.flush({ retries: 0 }), true);
    assert.equal(t.buffer.size, 0);
  } finally { srv.close(); }
});

test('la cola de reintento esta acotada: al desbordar se descartan los mas viejos', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q-'));
  const buffer = new EventBuffer(dir, silentLogger());
  for (let i = 0; i < MAX_QUEUED + 50; i++) buffer.push({ n: i });
  assert.equal(buffer.size, MAX_QUEUED);
  assert.equal(buffer.take(1)[0].n, 50);
});
