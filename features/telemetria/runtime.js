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
const fs = require('fs');
const { loadOrCreateSecret, registerSecret, secretFile } = require('./credential');
const { crearPrimeraSesion, NOOP: PRIMERA_SESION_INERTE } = require('./primera-sesion/crear-primera-sesion');
const { recoverCredential, resolvePending } = require('./recuperar-credencial');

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
  // checking | verified | mismatch | unverified | error | rejected | no_local_secret
  credentialState: 'checking',
  recovering: false,
  firstSession: PRIMERA_SESION_INERTE,
};

// Eventos que ocurren antes de init() (el actualizador de arranque, por ejemplo) se
// guardan en memoria, acotados, y entran en la cola al inicializar. Si la telemetria
// nunca se inicializa (sin Terminos aceptados) no salen de aqui.
const MAX_PREINIT = 200;
const preInit = [];
const MAX_TS_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// `ts` opcional: un evento reemitido tras un reinicio conserva la fecha en que ocurrio.
function eventTs(ts) {
  const at = ts ? Date.parse(ts) : NaN;
  const valid = Number.isFinite(at) && at <= Date.now() + 5 * 60 * 1000 && Date.now() - at <= MAX_TS_AGE_MS;
  return new Date(valid ? at : Date.now()).toISOString();
}

function track(connector, name, props = {}, { ts } = {}) {
  const event = { connector, name, ts: eventTs(ts), props };
  if (!runtime.enabled) {
    if (preInit.length < MAX_PREINIT) preInit.push(event);
    return;
  }
  runtime.buffer.push({ ...event, sid: runtime.identity.sessionId });
}

function creatorCache() {
  return runtime.creators;
}

// Metricas de la cola (null si la telemetria no esta inicializada).
function queueHealth() {
  return runtime.buffer ? runtime.buffer.health() : null;
}

// Paso del embudo de las primeras 24 h de una instalacion nueva. Inerte si no es nueva.
function registrarPrimeraSesion(nombre, props) {
  runtime.firstSession.registrar(nombre, props);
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

async function verifyCredential() {
  const { url, token, dataDir } = runtime.credential;
  const { machineId: machine } = runtime.identity;

  // Una recuperacion interrumpida (cierre, corte de red) puede haber rotado ya
  // el secreto en el servidor: el pendiente manda.
  const resolved = await resolvePending({ url, token, machineId: machine, dataDir, logger: runtime.logger });
  if (resolved) runtime.credential.secret = resolved;

  const { secret } = runtime.credential;
  const status = await registerSecret({ url, token, machineId: machine, secret, logger: runtime.logger });
  runtime.identity.ingestSecret = status === 'verified' ? secret : null;
  runtime.credentialState = status;
  if (status === 'verified') runtime.mismatchLogged = false;
  if (status === 'mismatch' && !runtime.mismatchLogged) {
    runtime.mismatchLogged = true;
    runtime.logger.log(
      'warn', 'telemetria', 'telemetria/runtime.js#ensureCredential', 'telemetria.credencial.desincronizada',
      'El servidor tiene otra credencial para esta instalacion: se envia sin firma hasta resincronizarla',
      { machineId: machine }
    );
  }
}

// Registra/verifica el secreto local. Una sola comprobacion a la vez; se repite
// en cada latido mientras no este verificada (p. ej. tras una recuperacion
// o si el servidor estaba caido).
function ensureCredential() {
  if (runtime.credentialCheck) return runtime.credentialCheck;
  if (runtime.recovering) return null;
  if (!runtime.credential || !runtime.credential.secret) {
    runtime.credentialState = 'no_local_secret';
    return null;
  }
  runtime.credentialState = 'checking';
  runtime.credentialCheck = verifyCredential()
    .catch(() => { runtime.credentialState = 'error'; })
    .finally(() => { runtime.credentialCheck = null; });
  return runtime.credentialCheck;
}

// Recuperacion autorizada con el codigo que da soporte. Devuelve solo el nombre
// del desenlace: el secreto nuevo no sale de este modulo.
async function recoverWithCode(code) {
  if (!runtime.enabled) return { result: 'disabled' };
  if (runtime.recovering) return { result: 'busy' };
  runtime.recovering = true;
  try {
    if (runtime.credentialCheck) await runtime.credentialCheck;
    const { url, token, dataDir } = runtime.credential;
    const outcome = await recoverCredential({
      url, token, machineId: runtime.identity.machineId, dataDir, code, logger: runtime.logger,
    });
    if (outcome.result === 'recovered') {
      runtime.credential.secret = outcome.secret;
      runtime.identity.ingestSecret = outcome.secret;
      runtime.credentialState = 'verified';
      runtime.mismatchLogged = false;
      runtime.transport.pausedUntil = 0;
      flush();
    }
    return { result: outcome.result };
  } finally {
    runtime.recovering = false;
  }
}

// Foto para la pantalla de diagnostico. Sin secretos ni codigos.
function status() {
  if (!runtime.enabled) return { enabled: false };
  return {
    enabled: true,
    machineId: runtime.identity.machineId,
    credential: runtime.credentialState,
    recovering: runtime.recovering,
    connection: runtime.transport.connectionState(),
    lastSuccessAt: runtime.transport.lastSuccessAt || null,
    queued: runtime.buffer.size,
  };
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
    // La credencial nace en el primer init: si ya existia, la instalacion no es nueva (primera sesion).
    const usoPrevio = fs.existsSync(secretFile(dataDir));
    runtime.credential = { secret: loadOrCreateSecret(dataDir), url, token, dataDir };
    runtime.firstSession = crearPrimeraSesion({ dataDir, url, token, identity: runtime.identity, appVersion, usoPrevio, logger });
    runtime.buffer = new Buffer(dataDir, logger);
    runtime.creators = new CreatorCache(creatorDataDir, logger);
    runtime.transport = new Transport({
      url, token, buffer: runtime.buffer, identity: runtime.identity, appVersion,
      getAccountId, onDirectives: handleDirectives, logger,
      credentialReady: () => runtime.credentialCheck,
      onCredentialRejected: () => { runtime.identity.ingestSecret = null; runtime.credentialState = 'rejected'; },
    });
    runtime.enabled = true;
    for (const event of preInit.splice(0)) runtime.buffer.push({ ...event, sid: runtime.identity.sessionId });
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
  registrarPrimeraSesion('app.first_open');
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
  await Promise.race([runtime.firstSession.enviar().catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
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
  registrarPrimeraSesion,
  status,
  recoverWithCode,
  sessionMinutes,
  switchCreatorDataDir,
  setAccountId,
  getAccountId,
  get enabled() { return runtime.enabled; },
  get identity() { return runtime.identity; },
};
