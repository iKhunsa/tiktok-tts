'use strict';

// Arranque real de telemetria (runtime.init) contra un servidor falso con el
// contrato nuevo de /register: instalacion nueva, estable existente, reinstalada
// con secreto distinto y servidor antiguo.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const RUNTIME = require.resolve('../features/telemetria/runtime');
const SECRET = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

// serverSecret: lo que el servidor tiene guardado (null = nada). legacy = servidor antiguo.
async function server({ serverSecret = null, legacy = false } = {}) {
  const state = { serverSecret, ingest: [] };
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const reply = (code, json) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(json)); };
      if (req.url === '/api/ingest/register') {
        if (!state.serverSecret) { state.serverSecret = body.secret; return reply(200, { ok: true, status: 'registered' }); }
        if (!legacy && state.serverSecret === body.secret) return reply(200, { ok: true, status: 'already_registered' });
        return reply(409, legacy ? { error: 'machine_id ya registrado' } : { error: 'machine_id ya registrado', status: 'mismatch' });
      }
      state.ingest.push({ headers: req.headers, events: body.events });
      reply(202, { ok: true });
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  state.url = `http://127.0.0.1:${srv.address().port}/api/ingest`;
  state.close = () => srv.close();
  return state;
}

async function start(srv, { existingSecret } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-'));
  if (existingSecret) fs.writeFileSync(path.join(dataDir, 'ingest-credential.json'), JSON.stringify({ secret: existingSecret }));
  delete require.cache[RUNTIME];
  const runtime = require(RUNTIME);
  const logs = [];
  const logger = { log: (level, _d, _w, event) => logs.push(event) };
  const bus = new EventEmitter();
  assert.equal(runtime.init({ url: srv.url, token: 'tok', appVersion: '1.0.0', dataDir, bus, logger }), true);
  return { runtime, logs };
}

test('instalacion nueva: registra, espera la confirmacion y el primer envio ya va firmado', async () => {
  const srv = await server();
  try {
    const { runtime } = await start(srv);
    assert.equal(await runtime.flush({ retries: 0 }), true);
    assert.ok(srv.serverSecret, 'el servidor quedo con el secreto');
    assert.ok(srv.ingest[0].headers['x-ingest-signature']);
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('estable existente con su secreto ya registrado: se conserva y firma (409 antiguo ya no es un "ok" ciego)', async () => {
  const srv = await server({ serverSecret: SECRET });
  try {
    const { runtime } = await start(srv, { existingSecret: SECRET });
    assert.equal(await runtime.flush({ retries: 0 }), true);
    assert.equal(srv.serverSecret, SECRET, 'no se resetea');
    assert.ok(srv.ingest[0].headers['x-ingest-signature']);
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('reinstalacion con otro secreto: se detecta, no se firma y no se pierde ningun evento', async () => {
  const srv = await server({ serverSecret: OTHER });
  try {
    const { runtime, logs } = await start(srv, { existingSecret: SECRET });
    assert.equal(await runtime.flush({ retries: 0 }), true);
    assert.equal(srv.serverSecret, OTHER, 'el servidor no se sobrescribe');
    assert.equal(srv.ingest[0].headers['x-ingest-signature'], undefined, 'sin firma');
    assert.ok(srv.ingest[0].events.length > 0, 'los eventos llegaron por el token');
    assert.ok(logs.includes('telemetria.credencial.desincronizada'));
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('servidor antiguo (409 sin status): no se puede verificar, se envia sin firma', async () => {
  const srv = await server({ serverSecret: SECRET, legacy: true });
  try {
    const { runtime } = await start(srv, { existingSecret: SECRET });
    assert.equal(await runtime.flush({ retries: 0 }), true);
    assert.equal(srv.ingest[0].headers['x-ingest-signature'], undefined);
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});
