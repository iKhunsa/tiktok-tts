'use strict';

// Instrumentacion diagnostica de TikTok: flag, puente a logs, senales del equipo
// y NO REGRESION (con diagnostico el supervisor hace exactamente lo mismo).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('node:events');
const { setImmediate } = require('node:timers');
const { resolveDiagnosticsFlag, bucketOf } = require('../features/canales/tiktok/diagnostics-flag');
const { attachDiagnosticsLog } = require('../features/canales/tiktok/diagnostics-log');
const { startHostSignals } = require('../electron-shell/host-signals');
const { createStubLogger } = require('./helpers/stub-logger');
const { createChannelState } = require('../features/canales/state/channel-maps');

const TTLC_PATH = require.resolve('@tiklivetts/tiktok-live-client');
const CTC_PATH = require.resolve('../features/canales/tiktok/connect-tiktok-channel');
const FLAG_PATH = require.resolve('../features/canales/tiktok/diagnostics-flag');

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'diag-'));

test('flag: env, archivo y version', () => {
  const dir = tempDir();
  const flag = (env, appVersion = '1.0.0') => resolveDiagnosticsFlag({ env, dataDir: dir, appVersion });
  assert.equal(flag({}), false);
  assert.equal(flag({}, '1.0.0-alpha.1'), true);
  assert.equal(flag({ TIKTOK_DIAG: '1' }), true);
  fs.writeFileSync(path.join(dir, 'tiktok-diagnostics.json'), '{"enabled":false}');
  assert.equal(flag({}, '1.0.0-alpha.1'), false);
  assert.equal(flag({ TIKTOK_DIAG: '1' }), true);
});

test('flag: muestreo estable por instalacion', () => {
  const dir = tempDir();
  const withPercent = (percent) => {
    fs.writeFileSync(path.join(dir, 'tiktok-diagnostics.json'), JSON.stringify({ percent }));
    return resolveDiagnosticsFlag({ env: {}, dataDir: dir, appVersion: '1.0.0' });
  };
  const first = withPercent(50);
  assert.equal(withPercent(50), first);
  const bucket = bucketOf(fs.readFileSync(path.join(dir, 'tiktok-diagnostics-id'), 'utf8'));
  assert.equal(first, bucket < 50);
  assert.equal(withPercent(0), false);
  assert.equal(withPercent(100), true);
});

test('puente: un solo final, solo si conecto, sin canal', () => {
  const logger = createStubLogger();
  const conn = new EventEmitter();
  let snapshot = { conectado: false };
  conn.getDiagnostics = () => snapshot;
  const flush = attachDiagnosticsLog(conn, logger);
  flush();
  assert.equal(logger.entries.length, 0);
  conn.emit('diag', { tipo: 'resumen', datos: { nChat: 1 } });
  snapshot = { conectado: true, nChat: 2 };
  flush('stream_end');
  flush('cierre');
  assert.deepEqual(logger.entries.map((e) => [e.level, e.event]), [
    ['info', 'canales.tiktok.diag_resumen'],
    ['info', 'canales.tiktok.diag_final'],
  ]);
  assert.equal(logger.entries[1].data.motivoFin, 'stream_end');
  assert.equal(logger.entries[0].data.diagId, logger.entries[1].data.diagId);
  assert.ok(logger.entries.every((e) => !('channel' in e.data)));
});

test('puente: un cliente sin diagnostico o que falla no rompe nada', () => {
  const logger = createStubLogger();
  attachDiagnosticsLog(new EventEmitter(), logger)();
  const broken = new EventEmitter();
  broken.getDiagnostics = () => { throw new Error('x'); };
  assert.doesNotThrow(() => attachDiagnosticsLog(broken, logger)());
  assert.doesNotThrow(() => broken.emit('diag', null));
});

test('equipo: suspension, red y proceso caido; stop los retira', async () => {
  const logger = createStubLogger();
  const app = new EventEmitter();
  const powerMonitor = new EventEmitter();
  let online = true;
  const stop = startHostSignals({ app, powerMonitor, net: { isOnline: () => online }, logger, pollMs: 5 });
  powerMonitor.emit('suspend');
  powerMonitor.emit('resume');
  app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 139 });
  online = false;
  await new Promise((resolve) => setTimeout(resolve, 40));
  stop();
  powerMonitor.emit('suspend');
  assert.deepEqual(logger.entries.map((e) => e.data.estado), ['suspension', 'reanudacion', 'proceso_caido', 'sin_red']);
  assert.equal(logger.entries[2].data.codigo, 139);
});

test('equipo: el tope es por estado, una racha de suspensiones no oculta un proceso caido', () => {
  const logger = createStubLogger();
  const app = new EventEmitter();
  const powerMonitor = new EventEmitter();
  const stop = startHostSignals({ app, powerMonitor, net: { isOnline: () => true }, logger });
  for (let i = 0; i < 60; i += 1) powerMonitor.emit('suspend');
  app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed' });
  stop();
  assert.equal(logger.entries.length, 51);
  assert.equal(logger.entries.at(-1).data.estado, 'proceso_caido');
});

/** Corre un guion del supervisor y devuelve todo lo observable, sin lo de diagnostico. */
async function runScenario(diagnosticsOn) {
  const previous = { client: require.cache[TTLC_PATH], flag: require.cache[FLAG_PATH] };
  const instances = [];
  class FakeClient extends EventEmitter {
    constructor(_username, options) { super(); this.options = options; instances.push(this); }
    async connect() { return { roomInfo: null }; }
    getDiagnostics() { return this.options.diagnostics ? { conectado: true } : null; }
    disconnect() {}
  }
  require.cache[TTLC_PATH] = { id: TTLC_PATH, filename: TTLC_PATH, loaded: true, exports: { TikTokLiveClient: FakeClient } };
  require.cache[FLAG_PATH] = { id: FLAG_PATH, filename: FLAG_PATH, loaded: true, exports: { isDiagnosticsEnabled: () => diagnosticsOn } };
  delete require.cache[CTC_PATH];
  try {
    const { connectTiktokChannel, teardownConn } = require(CTC_PATH);
    const state = createChannelState();
    const logger = createStubLogger();
    const bus = new EventEmitter();
    const published = [];
    for (const name of ['canal:estado', 'ws:broadcast']) bus.on(name, (p) => published.push(p.state || p.status));
    await connectTiktokChannel({ state, bus, logger }, 'ana');
    if (diagnosticsOn) instances[0].emit('diag', { tipo: 'anomalia', datos: { motivo: 'ws_cerrado' } });
    instances[0].emit('streamEnd');
    await new Promise((resolve) => setImmediate(resolve));
    const entry = state.tiktokChannels.get('ana');
    const result = {
      published,
      techState: entry.techState,
      clients: instances.length,
      watchdogs: [...state.channelWatchdogTimers.keys()],
      events: logger.entries.map((e) => `${e.level}:${e.event}`).filter((e) => !e.includes('.diag_')),
      diag: logger.entries.filter((e) => e.event.includes('.diag_')).map((e) => e.data.motivoFin || e.data.motivo),
    };
    teardownConn(entry);
    for (const timer of state.channelWatchdogTimers.values()) clearTimeout(timer);
    return result;
  } finally {
    for (const [file, cached] of [[TTLC_PATH, previous.client], [FLAG_PATH, previous.flag]]) {
      if (cached) require.cache[file] = cached; else delete require.cache[file];
    }
    delete require.cache[CTC_PATH];
  }
}

test('no regresion: mismas transiciones con y sin diagnostico', async () => {
  const { diag: off, ...without } = await runScenario(false);
  const { diag: on, ...withDiag } = await runScenario(true);
  assert.deepEqual(withDiag, without);
  assert.deepEqual(off, []);
  assert.deepEqual(on, ['ws_cerrado', 'stream_end']);
});

test('glitchtip: solo el diagnostico se trata como tal', () => {
  const Module = require('module');
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? { app: {} } : load(request, ...rest));
  try {
    const { esEventoDiagnostico } = require('../electron-shell/glitchtip');
    assert.equal(esEventoDiagnostico('canales.tiktok.diag_resumen'), true);
    assert.equal(esEventoDiagnostico('electron_shell.equipo.estado'), true);
    assert.equal(esEventoDiagnostico('canales.tiktok.conectado'), false);
  } finally {
    Module._load = load;
  }
});
