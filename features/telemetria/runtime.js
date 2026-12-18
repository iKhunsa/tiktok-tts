'use strict';

// Runtime de telemetria: init()/track()/flush()/shutdown(). Separado de
// index.js (que es el registro del dominio y engancha los conectores al
// bus) porque init() necesita datos que solo /electron-shell tiene
// (app.getVersion(), app.getPath('userData')) — se llama desde ahi, no
// desde register().
const { machineId, sessionId, osInfo } = require('./identity');
const { Buffer } = require('./buffer');
const { Transport } = require('./transport');
const { CreatorCache } = require('./creator-cache');
const { loadOrCreateSecret, registerSecret } = require('./credential');

const HEARTBEAT_MS = 5 * 60 * 1000;

const runtime = {
  enabled: false,
  startedAt: Date.now(),
  buffer: null,
  transport: null,
  creators: null,
  heartbeatTimer: null,
  flushTimer: null,
  identity: null,
  platformsUsed: new Set(),
  bus: null,
  logger: null,
  // user.id real de servicio-cuentas (no el machineId anonimo de abajo).
  // Aparte de `identity` (que es fija por proceso) porque esto cambia en
  // caliente con el login/logout — se puede setear antes de init() (el
  // listener de auth/index.js en /telemetria se engancha temprano, igual que
  // el resto de conectores) y Transport la lee fresca en cada envio.
  accountId: null,
  // Credencial por instalacion: `secret` es el local; solo pasa a
  // identity.ingestSecret (y se firma con el) cuando el servidor lo confirma.
  credential: null,
  credentialCheck: null,
  mismatchLogged: false,
};

function track(connector, name, props = {}) {
  if (!runtime.enabled) return;
  runtime.buffer.push({ connector, name, ts: new Date().toISOString(), props, sid: runtime.identity.sessionId });
}

function creatorCache() {
  return runtime.creators;
}

// Metricas de la cola (null si la telemetria no esta inicializada).
function queueHealth() {
  return runtime.buffer ? runtime.buffer.health() : null;
}

function platformsUsed() {
  return [...runtime.platformsUsed];
}

function markPlatform(platform) {
  if (platform) runtime.platformsUsed.add(platform);
}

// 'anonymous' (convencion de core/account-data-path.js) equivale a sin sesion.
function setAccountId(id) {
  runtime.accountId = id && id !== 'anonymous' ? String(id) : null;
}

function getAccountId() {
  return runtime.accountId;
}

function sessionMinutes() {
  return Math.round((Date.now() - runtime.startedAt) / 60000);
}

function handleDirectives(directives) {
  if (!directives || !Array.isArray(directives.re_resolve)) return;
  for (const { platform, username } of directives.re_resolve) {
    if (platform && username) runtime.creators.forceReResolve(platform, username);
  }
}

// Registra/verifica el secreto local. Una sola comprobacion a la vez; se repite
// en cada latido mientras no este verificada (p. ej. tras una recuperacion
// administrativa o si el servidor estaba caido).
function ensureCredential() {
  if (runtime.credentialCheck) return runtime.credentialCheck;
  const { secret, url, token } = runtime.credential || {};
  if (!secret) return null;
  runtime.credentialCheck = registerSecret({
    url, token, machineId: runtime.identity.machineId, secret, logger: runtime.logger,
  }).then((status) => {
    runtime.identity.ingestSecret = status === 'verified' ? secret : null;
    if (status === 'verified') runtime.mismatchLogged = false;
    if (status === 'mismatch' && !runtime.mismatchLogged) {
      runtime.mismatchLogged = true;
      runtime.logger.log(
        'warn', 'telemetria', 'telemetria/runtime.js#ensureCredential', 'telemetria.credencial.desincronizada',
        'El servidor tiene otra credencial para esta instalacion: se envia sin firma hasta resincronizarla',
        { machineId: runtime.identity.machineId }
      );
    }
  }).catch(() => {}).finally(() => { runtime.credentialCheck = null; });
  return runtime.credentialCheck;
}

function flush(options) {
  if (!runtime.enabled) return Promise.resolve(true);
  return runtime.transport.flush(options).catch(() => false);
}

function init({ url, token, appVersion, dataDir, creatorDataDir = dataDir, bus, logger }) {
  if (runtime.enabled) return true;
  if (!url) return false; // sin servidor configurado: telemetria desactivada

  runtime.bus = bus;
  runtime.logger = logger;

  try {
    runtime.identity = { machineId: machineId(), sessionId: sessionId(), os: osInfo() };
    runtime.credential = { secret: loadOrCreateSecret(dataDir), url, token };
    runtime.buffer = new Buffer(dataDir, logger);
    runtime.creators = new CreatorCache(creatorDataDir, logger);
    runtime.transport = new Transport({
      url, token, buffer: runtime.buffer, identity: runtime.identity, appVersion,
      getAccountId, onDirectives: handleDirectives, logger,
      credentialReady: () => runtime.credentialCheck,
      onCredentialRejected: () => { runtime.identity.ingestSecret = null; },
    });
    runtime.enabled = true;
    // Hasta que el servidor confirme el secreto se envia solo con el token
    // compartido; el primer flush espera a esta comprobacion.
    ensureCredential();
  } catch (error) {
    logger.log(
      'error', 'telemetria', 'telemetria/runtime.js#init', 'telemetria.init.fallido',
      `No se pudo inicializar telemetria: ${error.message}`, { error: error.message, stack: error.stack }
    );
    return false;
  }

  track('app', 'startup', { locale: runtime.identity.os.locale });
  bus.emit('telemetry:ready'); // conectores con trabajo diferido (blocked-words) arrancan aqui

  runtime.heartbeatTimer = setInterval(() => {
    bus.emit('telemetry:heartbeat');
    track('app', 'heartbeat', {});
    if (!runtime.identity.ingestSecret) ensureCredential();
    flush();
  }, HEARTBEAT_MS);
  if (runtime.heartbeatTimer.unref) runtime.heartbeatTimer.unref();

  // Un envio temprano para que la instalacion aparezca en el panel enseguida.
  runtime.flushTimer = setTimeout(flush, 15000);
  if (runtime.flushTimer.unref) runtime.flushTimer.unref();

  return true;
}

function switchCreatorDataDir(dataDir) {
  if (!runtime.enabled) return;
  runtime.creators = new CreatorCache(dataDir, runtime.logger);
}

async function shutdown({ timeoutMs = 1500 } = {}) {
  if (!runtime.enabled) return;

  clearInterval(runtime.heartbeatTimer);
  clearTimeout(runtime.flushTimer);

  runtime.bus.emit('telemetry:shutdown'); // platforms.js -> app/live_stopped si seguia en vivo
  runtime.bus.emit('telemetry:heartbeat');
  track('app', 'shutdown', { duration_minutes: sessionMinutes(), platforms_used: platformsUsed() });

  await flush({ timeoutMs, retries: 0 });
  runtime.buffer.persist();
}

module.exports = {
  init,
  track,
  flush,
  shutdown,
  creatorCache,
  markPlatform,
  platformsUsed,
  queueHealth,
  sessionMinutes,
  switchCreatorDataDir,
  setAccountId,
  getAccountId,
  get enabled() { return runtime.enabled; },
  get identity() { return runtime.identity; },
};
