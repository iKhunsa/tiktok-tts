'use strict';

// Arranque real de telemetria con la recuperacion: estado visible para Ajustes,
// recuperar con el codigo de soporte y completar solo una recuperacion interrumpida.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { readSecret, secretFile, pendingFile } = require('../features/telemetria/credential');

const RUNTIME = require.resolve('../features/telemetria/runtime');
const CODE = 'fedcba9876543210fedcba9876543210';
const LOCAL = 'a'.repeat(64);
const SERVER_OLD = 'b'.repeat(64);

async function server({ serverSecret, validCode = CODE }) {
  const state = { serverSecret, ingest: [] };
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const reply = (c, j) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
      if (req.url === '/api/ingest/register') {
        if (!state.serverSecret) { state.serverSecret = body.secret; return reply(200, { ok: true, status: 'registered' }); }
        return state.serverSecret === body.secret ? reply(200, { ok: true, status: 'already_registered' }) : reply(409, { status: 'mismatch' });
      }
      if (req.url === '/api/ingest/recover') {
        if (body.code !== validCode) return reply(403, { error: 'x' });
        state.serverSecret = body.secret; return reply(200, { ok: true, status: 'recovered' });
      }
      state.ingest.push({ signed: Boolean(req.headers['x-ingest-signature']), events: (body.events || []).length });
      reply(202, { ok: true });
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  state.url = `http://127.0.0.1:${srv.address().port}/api/ingest`;
  state.close = () => srv.close();
  return state;
}

function start(srv, dataDir) {
  delete require.cache[RUNTIME];
  const runtime = require(RUNTIME);
  const lines = [];
  const logger = { log: (...args) => lines.push(JSON.stringify(args)) };
  assert.equal(runtime.init({ url: srv.url, token: 'tok', appVersion: '1.0.0', dataDir, bus: new EventEmitter(), logger }), true);
  return { runtime, lines };
}

const dirWith = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-'));
  for (const [file, secret] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), JSON.stringify({ secret }));
  return dir;
};

test('desincronizada: Ajustes ve mismatch, recupera con el codigo y vuelve a firmar', async () => {
  const srv = await server({ serverSecret: SERVER_OLD });
  try {
    const dir = dirWith({ 'ingest-credential.json': LOCAL });
    const { runtime, lines } = start(srv, dir);
    await runtime.flush({ retries: 0 });
    assert.equal(srv.ingest.at(-1).signed, false, 'sin firma mientras no esta verificada');

    const before = runtime.status();
    assert.equal(before.enabled, true);
    assert.equal(before.credential, 'mismatch');
    assert.match(before.machineId, /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(before).includes(LOCAL), 'el estado no incluye secretos');

    assert.deepEqual(await runtime.recoverWithCode('00000000000000000000000000000000'), { result: 'invalid_code' });
    assert.equal(runtime.status().credential, 'mismatch', 'un codigo malo no cambia nada');

    assert.deepEqual(await runtime.recoverWithCode(CODE.toUpperCase()), { result: 'recovered' });
    const after = runtime.status();
    assert.equal(after.credential, 'verified');
    assert.equal(after.recovering, false);
    assert.notEqual(readSecret(secretFile(dir)), LOCAL);
    assert.equal(readSecret(secretFile(dir)), srv.serverSecret, 'el vigente local es el que tiene el servidor');
    assert.equal(fs.existsSync(pendingFile(dir)), false);

    runtime.track('app', 'probe', {});
    assert.equal(await runtime.flush({ retries: 0 }), true);
    assert.equal(srv.ingest.at(-1).signed, true, 'ahora firma con el secreto nuevo');
    const all = lines.join('\n');
    assert.ok(!all.includes(CODE) && !all.includes(LOCAL) && !all.includes(srv.serverSecret), 'nada sensible en los logs');
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('una recuperacion interrumpida (el servidor ya roto) se completa sola al arrancar', async () => {
  const PENDING = 'c'.repeat(64);
  const srv = await server({ serverSecret: PENDING }); // el servidor tiene el nuevo; la app no llego a promoverlo
  try {
    const dir = dirWith({ 'ingest-credential.json': LOCAL, 'ingest-credential.pending.json': PENDING });
    const { runtime } = start(srv, dir);
    await runtime.flush({ retries: 0 });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(runtime.status().credential, 'verified');
    assert.equal(readSecret(secretFile(dir)), PENDING);
    assert.equal(fs.existsSync(pendingFile(dir)), false);
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('sin telemetria inicializada el estado dice enabled:false y recuperar no hace nada', async () => {
  delete require.cache[RUNTIME];
  const runtime = require(RUNTIME);
  assert.deepEqual(runtime.status(), { enabled: false });
  assert.deepEqual(await runtime.recoverWithCode(CODE), { result: 'disabled' });
});

test('dos recuperaciones a la vez: la segunda recibe busy', async () => {
  const srv = await server({ serverSecret: SERVER_OLD });
  try {
    const { runtime } = start(srv, dirWith({ 'ingest-credential.json': LOCAL }));
    const [a, b] = await Promise.all([runtime.recoverWithCode(CODE), runtime.recoverWithCode(CODE)]);
    assert.deepEqual([a.result, b.result].sort(), ['busy', 'recovered']);
    await runtime.shutdown({ timeoutMs: 500 });
  } finally { srv.close(); }
});

test('el estado de conexion cambia entre idle, ok y unauthorized', async () => {
  let status = 202;
  const srv = await server({ serverSecret: null });
  srv.close();
  const custom = http.createServer((req, res) => {
    req.on('data', () => {}); req.on('end', () => {
      const code = req.url.endsWith('/register') ? 200 : status;
      res.writeHead(code, { 'Content-Type': 'application/json' }); res.end('{"ok":true,"status":"registered"}');
    });
  });
  await new Promise((r) => custom.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${custom.address().port}/api/ingest`;
  try {
    delete require.cache[RUNTIME];
    const runtime = require(RUNTIME);
    runtime.init({ url, token: 't', appVersion: '1', dataDir: dirWith({}), bus: new EventEmitter(), logger: { log() {} } });
    assert.equal(runtime.status().connection, 'idle');
    await runtime.flush({ retries: 0 });
    assert.equal(runtime.status().connection, 'ok');
    status = 401; runtime.track('app', 'x', {});
    await runtime.flush({ retries: 0 });
    assert.equal(runtime.status().connection, 'unauthorized');
    await runtime.shutdown({ timeoutMs: 300 });
  } finally { custom.close(); }
});
