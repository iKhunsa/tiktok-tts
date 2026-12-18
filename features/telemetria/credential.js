'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('../../core/atomic-write');

// Credencial propia por instalacion (BE-027): un secreto local con el que se
// firma cada batch (HMAC). El secreto lo genera el cliente y se registra en el
// servidor con el token compartido. El registro se comprueba: solo se firma con
// un secreto que el servidor confirma que es el suyo.

const FILE_NAME = 'ingest-credential.json';
const PENDING_FILE_NAME = 'ingest-credential.pending.json';

const secretFile = (dataDir) => path.join(dataDir, FILE_NAME);
const pendingFile = (dataDir) => path.join(dataDir, PENDING_FILE_NAME);

function readSecret(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && typeof parsed.secret === 'string' && /^[0-9a-f]{64}$/.test(parsed.secret)) return parsed.secret;
  } catch (_) { /* inexistente o corrupto */ }
  return null;
}

// true solo si el secreto quedo realmente en disco: registrar uno que se
// perderia al cerrar la app crearia justo la desincronizacion que se evita.
function persistSecret(file, secret) {
  try {
    atomicWriteFileSync(file, JSON.stringify({ secret }));
  } catch (_) { return false; }
  return readSecret(file) === secret;
}

// Devuelve null si el secreto no se pudo dejar en disco.
function loadOrCreateSecret(dataDir) {
  const file = secretFile(dataDir);
  const existing = readSecret(file);
  if (existing) return existing;

  const secret = crypto.randomBytes(32).toString('hex');
  return persistSecret(file, secret) ? secret : null;
}

// Misma URL de ingesta con un segmento colgando: .../api/ingest -> .../api/ingest/register
// (el backend expone POST /api/ingest/register y /api/ingest/recover, no /api/register).
function ingestSubUrl(url, segment) {
  return url.replace(/\/+$/, '') + '/' + segment;
}

const registerUrl = (url) => ingestSubUrl(url, 'register');
const recoverUrl = (url) => ingestSubUrl(url, 'recover');

// 'verified'   el servidor tiene este secreto (recien registrado o ya era el mismo).
// 'mismatch'   el servidor tiene otro: no se firma; hace falta recuperacion administrativa.
// 'unverified' un servidor antiguo responde 409 igual si es el mismo secreto o uno distinto: no se puede saber.
// 'error'      no se pudo hablar con el servidor; se reintenta mas tarde.
async function registerSecret({ url, token, machineId, secret, logger }) {
  try {
    const res = await fetch(registerUrl(url), {
      method: 'POST',
      headers: token
        ? { 'Content-Type': 'application/json', 'X-Ingest-Token': token }
        : { 'Content-Type': 'application/json' },
      body: JSON.stringify({ machine_id: machineId, secret }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return 'verified';
    if (res.status === 409) {
      const body = await res.json().catch(() => ({}));
      return body.status === 'mismatch' ? 'mismatch' : 'unverified';
    }
    throw new Error(`HTTP ${res.status}`);
  } catch (error) {
    logger.log(
      'warn', 'telemetria', 'telemetria/credential.js#registerSecret', 'telemetria.credencial.registro_fallido',
      `No se pudo registrar la credencial de ingesta: ${error.message}`, { error: error.message }
    );
    return 'error';
  }
}

module.exports = {
  loadOrCreateSecret, registerSecret, registerUrl, recoverUrl,
  readSecret, persistSecret, secretFile, pendingFile,
};
