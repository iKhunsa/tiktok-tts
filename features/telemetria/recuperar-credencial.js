'use strict';

// Recuperacion autorizada de la credencial de ingesta (contrato: POST
// /api/ingest/recover). Soporte emite un codigo de un solo uso ligado a esta
// instalacion; la app genera un secreto NUEVO, lo deja en disco como pendiente y
// pide al servidor que rote. El secreto viejo sigue valido hasta que el servidor
// confirma la rotacion.
//
// Nunca se registra ni se devuelve el codigo ni el secreto: los logs y el
// resultado solo llevan el nombre del desenlace y el estado HTTP.

const crypto = require('crypto');
const fs = require('fs');
const {
  registerSecret, recoverUrl, readSecret, persistSecret, secretFile, pendingFile,
} = require('./credential');

const CODE_RE = /^[0-9a-f]{32}$/;

// Acepta el codigo pegado con espacios, guiones o mayusculas.
function normalizeCode(raw) {
  return String(raw == null ? '' : raw).toLowerCase().replace(/[\s-]/g, '');
}

function readPending(dataDir) {
  return readSecret(pendingFile(dataDir));
}

function discardPending(dataDir) {
  try { fs.rmSync(pendingFile(dataDir), { force: true }); } catch (_) { /* sin permisos: se reintenta */ }
}

// El pendiente pasa a ser el secreto vigente. Si no se puede escribir el vigente
// el pendiente se conserva (es el que el servidor ya tiene) y se reintenta al arrancar.
function promotePending(dataDir, secret) {
  if (!persistSecret(secretFile(dataDir), secret)) return false;
  discardPending(dataDir);
  return true;
}

// Un pendiente que el servidor ya tiene (la rotacion ocurrio aunque no llegara la
// respuesta). Devuelve el secreto vigente o null.
async function resolvePending({ url, token, machineId, dataDir, logger }) {
  const pending = readPending(dataDir);
  if (!pending) return null;
  const status = await registerSecret({ url, token, machineId, secret: pending, logger });
  if (status !== 'verified') return null;
  promotePending(dataDir, pending);
  return pending;
}

async function postRecover({ url, token, machineId, code, secret, fetchImpl }) {
  return fetchImpl(recoverUrl(url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Ingest-Token': token } : {}) },
    body: JSON.stringify({ machine_id: machineId, code, secret }),
    signal: AbortSignal.timeout(10000),
  });
}

// Devuelve { result, secret? }. `secret` solo acompana a 'recovered' y lo usa el
// runtime para empezar a firmar; nunca sale del proceso principal.
//   recovered | invalid_format | invalid_code | unauthorized | rate_limited |
//   network_error | no_persist
async function recoverCredential({ url, token, machineId, dataDir, code: rawCode, logger, fetchImpl = fetch }) {
  const code = normalizeCode(rawCode);
  if (!CODE_RE.test(code)) return { result: 'invalid_format' };

  let secret = readPending(dataDir);
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    if (!persistSecret(pendingFile(dataDir), secret)) return { result: 'no_persist' };
  }

  const finish = () => {
    promotePending(dataDir, secret); // si falla, el pendiente queda y se promueve al arrancar
    return { result: 'recovered', secret };
  };
  // Sin respuesta clara el servidor pudo haber rotado igualmente: /register con el
  // secreto nuevo lo aclara ("already_registered" = ya roto).
  const rotated = async () => (await registerSecret({ url, token, machineId, secret, logger })) === 'verified';

  let res;
  try {
    res = await postRecover({ url, token, machineId, code, secret, fetchImpl });
  } catch (error) {
    logger.log('warn', 'telemetria', 'telemetria/recuperar-credencial.js#recoverCredential',
      'telemetria.recuperacion.sin_respuesta', 'La recuperacion de la credencial no obtuvo respuesta del servidor',
      { error: error.name });
    return (await rotated()) ? finish() : { result: 'network_error' };
  }

  const outcome = async () => {
    if (res.ok) return 'recovered';
    if (res.status === 400) return 'invalid_format';
    if (res.status === 401) return 'unauthorized';
    if (res.status === 429) return 'rate_limited';
    // 403 puede ser un codigo ya consumido por un intento cuya respuesta se perdio.
    if (res.status === 403) return (await rotated()) ? 'recovered' : 'invalid_code';
    return (await rotated()) ? 'recovered' : 'network_error';
  };
  const result = await outcome();
  logger.log('info', 'telemetria', 'telemetria/recuperar-credencial.js#recoverCredential',
    'telemetria.recuperacion.resultado', `Recuperacion de credencial: ${result}`, { result, statusHttp: res.status });

  if (result === 'recovered') return finish();
  // El codigo se rechazo: el secreto pendiente ya no sirve. Con red caida se conserva para reintentar.
  if (result !== 'network_error') discardPending(dataDir);
  return { result };
}

module.exports = { recoverCredential, resolvePending, normalizeCode, readPending, discardPending, promotePending };
