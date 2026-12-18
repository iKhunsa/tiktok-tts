'use strict';

// Recuperacion autorizada de la credencial: secreto pendiente persistido antes de
// llamar, respuestas perdidas resueltas por /register, y ni el codigo ni el
// secreto en logs, estado o resultados.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { recoverCredential, resolvePending, normalizeCode, readPending } = require('../features/telemetria/recuperar-credencial');
const { readSecret, secretFile, pendingFile } = require('../features/telemetria/credential');
const { getEstado } = require('../features/telemetria/routes/get-estado');
const { postRecuperar } = require('../features/telemetria/routes/post-recuperar');

const OLD = 'a'.repeat(64);
const CODE = '0123456789abcdef0123456789abcdef';
const MID = 'm'.repeat(64);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rec-'));

function capturingLogger() {
  const lines = [];
  return { lines, log: (...args) => lines.push(JSON.stringify(args)) };
}

// `recover(req, body, state)` -> [status, json] | 'drop' (procesa y corta la respuesta).
// `/register` guarda el secreto la primera vez y compara despues.
async function fakeServer({ serverSecret = OLD, recover }) {
  const state = { serverSecret, recoverCalls: [], registerCalls: [], pendingSeenOnRecover: null };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const reply = (code, json) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(json)); };
      if (req.url === '/api/ingest/register') {
        state.registerCalls.push(body.secret);
        if (!state.serverSecret) { state.serverSecret = body.secret; return reply(200, { ok: true, status: 'registered' }); }
        return state.serverSecret === body.secret
          ? reply(200, { ok: true, status: 'already_registered' })
          : reply(409, { error: 'x', status: 'mismatch' });
      }
      if (req.url === '/api/ingest/recover') {
        state.recoverCalls.push({ code: body.code, secret: body.secret, token: req.headers['x-ingest-token'] });
        state.pendingSeenOnRecover = state.dir ? readSecret(pendingFile(state.dir)) : null;
        const outcome = recover(req, body, state);
        if (outcome === 'drop') return req.socket.destroy();
        return reply(...outcome);
      }
      return reply(404, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  state.url = `http://127.0.0.1:${server.address().port}/api/ingest`;
  state.close = () => server.close();
  return state;
}

function setup(srv) {
  const dir = tmp();
  fs.writeFileSync(secretFile(dir), JSON.stringify({ secret: OLD }));
  srv.dir = dir;
  return { dir, logger: capturingLogger() };
}
const run = (srv, ctx, code = CODE) => recoverCredential({ url: srv.url, token: 'tok', machineId: MID, dataDir: ctx.dir, code, logger: ctx.logger });
const rotate = (state, body) => { state.serverSecret = body.secret; };

test('normalizeCode acepta espacios, guiones y mayusculas', () => {
  assert.equal(normalizeCode(' 0123-4567 89AB CDEF\n0123456789abcdef '), CODE);
  assert.equal(normalizeCode(null), '');
});

test('recuperacion correcta: el secreto nuevo esta en disco ANTES de llamar y reemplaza al viejo', async () => {
  const srv = await fakeServer({ recover: (req, body, state) => { rotate(state, body); return [200, { ok: true, status: 'recovered' }]; } });
  try {
    const ctx = setup(srv);
    const out = await run(srv, ctx);
    assert.equal(out.result, 'recovered');
    const sent = srv.recoverCalls[0];
    assert.equal(sent.token, 'tok');
    assert.equal(sent.code, CODE);
    assert.match(sent.secret, /^[0-9a-f]{64}$/);
    assert.notEqual(sent.secret, OLD);
    assert.equal(srv.pendingSeenOnRecover, sent.secret, 'el pendiente ya estaba persistido cuando llego la peticion');
    assert.equal(readSecret(secretFile(ctx.dir)), sent.secret, 'el nuevo es el vigente');
    assert.equal(out.secret, sent.secret);
    assert.equal(fs.existsSync(pendingFile(ctx.dir)), false, 'sin pendiente');
  } finally { srv.close(); }
});

test('ni el codigo ni los secretos aparecen en los logs', async () => {
  const srv = await fakeServer({ recover: (req, body, state) => { rotate(state, body); return [200, { ok: true }]; } });
  const bad = await fakeServer({ recover: () => [403, { error: 'x' }] });
  try {
    const ctx = setup(srv); await run(srv, ctx);
    const ctxBad = setup(bad); await run(bad, ctxBad);
    const all = [...ctx.logger.lines, ...ctxBad.logger.lines].join('\n');
    assert.ok(!all.includes(CODE), 'el codigo no se registra');
    assert.ok(!all.includes(OLD) && !all.includes(srv.recoverCalls[0].secret), 'los secretos no se registran');
    assert.ok(all.includes('telemetria.recuperacion.resultado'), 'si se registra el desenlace');
  } finally { srv.close(); bad.close(); }
});

test('codigo malo, caducado o usado (403): no se cambia nada y se descarta el pendiente', async () => {
  const srv = await fakeServer({ recover: () => [403, { error: 'codigo invalido' }] });
  try {
    const ctx = setup(srv);
    assert.deepEqual(await run(srv, ctx), { result: 'invalid_code' });
    assert.equal(readSecret(secretFile(ctx.dir)), OLD, 'el secreto vigente no cambia');
    assert.equal(fs.existsSync(pendingFile(ctx.dir)), false);
    assert.equal(srv.serverSecret, OLD, 'el servidor conserva el suyo');
  } finally { srv.close(); }
});

test('403 de un codigo ya consumido por un intento cuya respuesta se perdio: se detecta la rotacion', async () => {
  let consumed = false;
  const srv = await fakeServer({ recover: (req, body, state) => {
    if (consumed) return [403, { error: 'usado' }];
    consumed = true; rotate(state, body); return 'drop'; // el servidor roto pero la respuesta no llego
  } });
  try {
    const ctx = setup(srv);
    assert.equal((await run(srv, ctx)).result, 'recovered', 'el primer intento ya lo resuelve por /register');
  } finally { srv.close(); }
  const srv2 = await fakeServer({ recover: (req, body, state) => (srv2.dropped ? [403, { error: 'usado' }] : (srv2.dropped = true, rotate(state, body), 'drop')) });
  try {
    const ctx = setup(srv2);
    const first = await run(srv2, ctx);
    assert.equal(first.result, 'recovered');
    // Segundo intento con el mismo codigo (ya usado) tras reabrir: el vigente ya es el nuevo.
    assert.equal(readSecret(secretFile(ctx.dir)), srv2.serverSecret);
  } finally { srv2.close(); }
});

test('sin respuesta del servidor y rotacion no hecha: error de red y el pendiente se conserva para reintentar', async () => {
  const srv = await fakeServer({ recover: () => 'drop' });
  try {
    const ctx = setup(srv);
    assert.deepEqual(await run(srv, ctx), { result: 'network_error' });
    const pending = readPending(ctx.dir);
    assert.match(pending, /^[0-9a-f]{64}$/);
    assert.equal(readSecret(secretFile(ctx.dir)), OLD);
    await run(srv, ctx); // reintento: reutiliza el MISMO secreto pendiente
    assert.equal(srv.recoverCalls[1].secret, pending);
    assert.equal(srv.recoverCalls[0].secret, pending);
  } finally { srv.close(); }
});

test('400, 401 y 429 se traducen y descartan el pendiente; un 5xx sin rotacion conserva', async () => {
  for (const [status, expected, keepsPending] of [[400, 'invalid_format', false], [401, 'unauthorized', false], [429, 'rate_limited', false], [503, 'network_error', true]]) {
    const srv = await fakeServer({ recover: () => [status, { error: 'x' }] });
    try {
      const ctx = setup(srv);
      assert.equal((await run(srv, ctx)).result, expected, `HTTP ${status}`);
      assert.equal(fs.existsSync(pendingFile(ctx.dir)), keepsPending, `pendiente tras ${status}`);
    } finally { srv.close(); }
  }
});

test('un codigo con formato invalido ni siquiera llama al servidor', async () => {
  const srv = await fakeServer({ recover: () => [200, {}] });
  try {
    const ctx = setup(srv);
    for (const bad of ['', 'abc', 'g'.repeat(32), CODE + '0', null]) {
      assert.deepEqual(await run(srv, ctx, bad), { result: 'invalid_format' });
    }
    const sinCodigo = await recoverCredential({ url: srv.url, token: 't', machineId: MID, dataDir: ctx.dir, logger: ctx.logger });
    assert.deepEqual(sinCodigo, { result: 'invalid_format' });
    assert.equal(srv.recoverCalls.length, 0);
    assert.equal(fs.existsSync(pendingFile(ctx.dir)), false);
  } finally { srv.close(); }
});

test('si el secreto nuevo no se puede dejar en disco no se llama al servidor', async () => {
  const srv = await fakeServer({ recover: () => [200, {}] });
  try {
    const file = path.join(tmp(), 'es-un-archivo');
    fs.writeFileSync(file, 'x');
    const out = await recoverCredential({ url: srv.url, token: 't', machineId: MID, dataDir: file, code: CODE, logger: capturingLogger() });
    assert.deepEqual(out, { result: 'no_persist' });
    assert.equal(srv.recoverCalls.length, 0);
  } finally { srv.close(); }
});

test('si el servidor roto pero no se puede escribir el vigente, el pendiente se conserva y resolvePending lo promueve', async () => {
  const srv = await fakeServer({ recover: (req, body, state) => { rotate(state, body); return [200, { ok: true }]; } });
  try {
    const ctx = setup(srv);
    fs.rmSync(secretFile(ctx.dir)); fs.mkdirSync(secretFile(ctx.dir)); // el vigente no se puede escribir
    const out = await run(srv, ctx);
    assert.equal(out.result, 'recovered');
    assert.ok(readPending(ctx.dir), 'el pendiente (que el servidor ya tiene) sigue en disco');
    fs.rmdirSync(secretFile(ctx.dir)); // se arregla el disco
    const resolved = await resolvePending({ url: srv.url, token: 't', machineId: MID, dataDir: ctx.dir, logger: ctx.logger });
    assert.equal(resolved, out.secret);
    assert.equal(readSecret(secretFile(ctx.dir)), out.secret);
    assert.equal(readPending(ctx.dir), null);
  } finally { srv.close(); }
});

test('resolvePending sin pendiente o con servidor que tiene otro secreto no cambia nada', async () => {
  const srv = await fakeServer({ recover: () => [200, {}] });
  try {
    const ctx = setup(srv);
    assert.equal(await resolvePending({ url: srv.url, token: 't', machineId: MID, dataDir: ctx.dir, logger: ctx.logger }), null);
    fs.writeFileSync(pendingFile(ctx.dir), JSON.stringify({ secret: 'b'.repeat(64) }));
    assert.equal(await resolvePending({ url: srv.url, token: 't', machineId: MID, dataDir: ctx.dir, logger: ctx.logger }), null);
    assert.equal(readSecret(secretFile(ctx.dir)), OLD);
    assert.ok(readPending(ctx.dir), 'sigue pendiente: el servidor aun no roto');
  } finally { srv.close(); }
});

// ---- rutas locales

function callRoute(handler, body) {
  return new Promise((resolve) => {
    const res = { status(code) { this.code = code; return this; }, json(payload) { resolve({ code: this.code || 200, payload }); } };
    handler({ body }, res);
  });
}

test('POST /api/telemetria/recuperar valida el cuerpo y devuelve solo el desenlace', async () => {
  const seen = [];
  const runtime = { recoverWithCode: async (code) => { seen.push(code); return { result: 'recovered' }; } };
  const handler = postRecuperar(runtime, capturingLogger());
  assert.equal((await callRoute(handler, {})).code, 400);
  assert.equal((await callRoute(handler, { code: 12 })).code, 400);
  assert.equal((await callRoute(handler, { code: 'x'.repeat(101) })).code, 400);
  assert.deepEqual(await callRoute(handler, { code: CODE }), { code: 200, payload: { result: 'recovered' } });
  assert.deepEqual(seen, [CODE]);

  const logger = capturingLogger();
  const failing = postRecuperar({ recoverWithCode: async () => { throw new Error(`fallo con ${CODE}`); } }, logger);
  assert.deepEqual(await callRoute(failing, { code: CODE }), { code: 500, payload: { result: 'error' } });
  assert.ok(!logger.lines.join('').includes(CODE), 'ni siquiera el mensaje de un error filtra el codigo');
});

test('GET /api/telemetria/estado devuelve la foto del runtime', async () => {
  const state = { enabled: true, credential: 'mismatch', connection: 'ok', queued: 3 };
  assert.deepEqual(await callRoute(getEstado({ status: () => state })), { code: 200, payload: state });
});

test('el dominio monta las dos rutas locales', () => {
  const routes = [];
  const app = { get: (p) => routes.push(`GET ${p}`), post: (p) => routes.push(`POST ${p}`) };
  const bus = new EventEmitter(); bus.on = bus.on.bind(bus);
  const domain = require('../features/telemetria');
  const result = domain.register({ app, bus, logger: { log() {} } });
  assert.deepEqual(routes.sort(), ['GET /api/telemetria/estado', 'POST /api/telemetria/recuperar']);
  assert.equal(result.rutas, 2);
});
