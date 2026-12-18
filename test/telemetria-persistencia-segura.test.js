'use strict';

// La cola sobrevive a escrituras interrumpidas y archivos corruptos; un 409
// desconocido no descarta en silencio; el desfase de reloj no toca las fechas
// originales de los eventos.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { Buffer: EventBuffer } = require('../features/telemetria/buffer');
const { Transport } = require('../features/telemetria/transport');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ps-'));
const queueFile = (dir) => path.join(dir, 'telemetry-queue.json');
const corruptFile = (dir) => path.join(dir, 'telemetry-queue.corrupt.json');
const ev = (name, extra = {}) => ({ connector: 'app', name, ts: '2026-12-01T10:00:00.000Z', props: {}, sid: 'S', ...extra });

function capturingLogger() {
  const entries = [];
  return { entries, log: (level, domain, where, event, message, data) => entries.push({ level, event, message, data }) };
}

// ---- archivos corruptos

for (const [nombre, contenido, motivo] of [
  ['JSON truncado (escritura cortada)', '[{"connector":"app","name":"a","ts":"2026', 'json_invalido'],
  ['basura binaria', '\u0000\u0000��', 'json_invalido'],
  ['vacio', '', 'json_invalido'],
  ['JSON valido pero no es una lista', '{"hola":"mundo"}', 'no_es_una_lista'],
]) {
  test(`archivo corrupto (${nombre}): se aparta, se registra y la cola sigue funcionando`, () => {
    const dir = tmp();
    fs.writeFileSync(queueFile(dir), contenido);
    const logger = capturingLogger();
    const buffer = new EventBuffer(dir, logger, { persistDelayMs: 1e9 });

    assert.equal(buffer.size, 0);
    assert.equal(fs.readFileSync(corruptFile(dir), 'utf8'), contenido, 'el original queda apartado para diagnosticar');
    assert.equal(fs.existsSync(queueFile(dir)), false, 'no se vuelve a leer en cada arranque');
    const log = logger.entries.find((e) => e.event === 'telemetria.buffer.corrupto');
    assert.ok(log, 'se registra');
    assert.equal(log.data.reason, motivo);

    buffer.push(ev('nuevo'));
    buffer.persist();
    assert.deepEqual(new EventBuffer(dir, capturingLogger()).items.map((e) => e.name), ['nuevo'], 'vuelve a guardar normal');
  });
}

test('items sueltos invalidos dentro de una lista valida se omiten y se cuentan', () => {
  const dir = tmp();
  fs.writeFileSync(queueFile(dir), JSON.stringify([ev('a'), null, 'texto', 7, [1], ev('b')]));
  const buffer = new EventBuffer(dir, capturingLogger(), { persistDelayMs: 1e9 });
  assert.deepEqual(buffer.items.map((e) => e.name), ['a', 'b']);
  assert.equal(buffer.stats.invalid, 4);
  assert.equal(fs.existsSync(corruptFile(dir)), false, 'la lista sigue siendo buena: no se aparta');
});

// ---- escritura interrumpida

test('escritura interrumpida (queda el .tmp): el archivo real esta intacto y el .tmp se limpia', () => {
  const dir = tmp();
  fs.writeFileSync(queueFile(dir), JSON.stringify([ev('a'), ev('b')]));
  fs.writeFileSync(`${queueFile(dir)}.tmp`, '[{"connector":"app","na'); // se corto entre escribir y renombrar
  const buffer = new EventBuffer(dir, capturingLogger(), { persistDelayMs: 1e9 });
  assert.deepEqual(buffer.items.map((e) => e.name), ['a', 'b']);
  assert.equal(fs.existsSync(`${queueFile(dir)}.tmp`), false);
  assert.equal(fs.existsSync(corruptFile(dir)), false);
});

test('si el guardado falla no se pierde la cola en memoria ni se lanza', () => {
  const dir = tmp();
  const logger = capturingLogger();
  const buffer = new EventBuffer(dir, logger, { persistDelayMs: 1e9 });
  fs.mkdirSync(queueFile(dir)); // ahora no se puede renombrar sobre un directorio
  buffer.push(ev('a'));
  assert.doesNotThrow(() => buffer.persist());
  assert.deepEqual(buffer.items.map((e) => e.name), ['a'], 'sigue en memoria');
  assert.ok(logger.entries.some((e) => e.event === 'telemetria.buffer.persistencia_fallida'));
});

test('el archivo guardado siempre es una lista valida aunque se guarde muchas veces seguidas', () => {
  const dir = tmp();
  const buffer = new EventBuffer(dir, capturingLogger(), { persistDelayMs: 1e9 });
  for (let i = 0; i < 200; i++) { buffer.push(ev(`e${i}`)); buffer.persist(); JSON.parse(fs.readFileSync(queueFile(dir), 'utf8')); }
  assert.equal(new EventBuffer(dir, capturingLogger()).size, 200);
});

// ---- 409 desconocido y fechas originales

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

test('409 desconocido: cada reintento y el descarte final quedan registrados con su causa y la cantidad', async () => {
  const dir = tmp();
  const logger = capturingLogger();
  const buffer = new EventBuffer(dir, logger, { persistDelayMs: 1e9 });
  buffer.push(ev('a')); buffer.push(ev('b')); buffer.push(ev('c'));
  const srv = await fakeServer(() => [409, { error: 'conflicto raro' }]);
  try {
    const transport = new Transport({ url: srv.url, token: 't', buffer, identity: { machineId: 'm1', sessionId: 'S', os: {} }, logger });
    for (let i = 0; i < 4; i++) { assert.equal(await transport.flush({ retries: 0 }), false); transport.pausedUntil = 0; }
    assert.equal(buffer.size, 3, 'hasta el 4 intento no se descarta nada');
    assert.equal(await transport.flush({ retries: 0 }), true);

    assert.equal(buffer.size, 0);
    assert.equal(buffer.stats.other, 3, 'los 3 eventos no entregados quedan contados');
    const retries = logger.entries.filter((e) => e.event === 'telemetria.envio.reintento');
    assert.equal(retries.length, 4);
    assert.ok(retries.every((e) => e.message.includes('conflicto raro')), 'cada reintento dice la causa');
    const descarte = logger.entries.find((e) => e.event === 'telemetria.envio.conflicto_desconocido');
    assert.ok(descarte, 'el descarte no es silencioso');
    assert.equal(descarte.data.count, 3);
    assert.equal(descarte.data.cause, 'conflicto raro');
    assert.equal(buffer.health().dropped_other, 3, 'y llega a queue_health');
  } finally { srv.close(); }
});

test('el desfase de reloj solo cambia X-Ingest-Ts: las fechas originales de los eventos no se tocan', async () => {
  const buffer = new EventBuffer(tmp(), capturingLogger(), { persistDelayMs: 1e9 });
  buffer.push(ev('a', { ts: '2026-12-01T10:00:00.000Z' }));
  buffer.push(ev('b', { ts: '2026-12-01T10:05:30.123Z' }));
  const skew = 3 * 60 * 60 * 1000;
  const srv = await fakeServer((req) => {
    const serverNow = Date.now() + skew;
    return Math.abs(Number(req.headers['x-ingest-ts']) - serverNow) <= 5 * 60 * 1000
      ? [202, {}] : [401, { error: 'Unauthorized', code: 'stale_timestamp', server_time: serverNow }];
  });
  try {
    const transport = new Transport({ url: srv.url, token: 't', buffer, identity: { machineId: 'm1', sessionId: 'S', os: {}, ingestSecret: 'a'.repeat(64) }, logger: capturingLogger() });
    assert.equal(await transport.flush({ retries: 0 }), true);
    assert.equal(srv.requests.length, 2);
    for (const request of srv.requests) {
      assert.deepEqual(request.body.events.map((e) => e.ts), ['2026-12-01T10:00:00.000Z', '2026-12-01T10:05:30.123Z']);
    }
    assert.notEqual(srv.requests[0].headers['x-ingest-ts'], srv.requests[1].headers['x-ingest-ts'], 'solo cambia la marca de la firma');
  } finally { srv.close(); }
});
