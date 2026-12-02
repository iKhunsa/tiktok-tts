'use strict';

// Feature flag del diagnostico de conexion TikTok, con muestreo por instalacion.
// Prioridad: env TIKTOK_DIAG=1|0 > DATA_BASE/tiktok-diagnostics.json
// ({ "enabled": bool, "percent": 0-100 }) > porcentaje por defecto.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DATA_BASE } = require('../../../core/paths');
const { version } = require('../../../package.json');

const OVERRIDE_FILE = 'tiktok-diagnostics.json';
// Semilla propia y aleatoria: solo decide el grupo de muestreo, nunca se envia.
const SEED_FILE = 'tiktok-diagnostics-id';

/** Versiones preliminares (alpha/beta) miden todas; las estables, ninguna. */
function defaultPercent(appVersion) {
  return appVersion.includes('-') ? 100 : 0;
}

function readOverride(dataDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, OVERRIDE_FILE), 'utf8')) || {};
  } catch (_) {
    return {};
  }
}

function installationSeed(dataDir) {
  const file = path.join(dataDir, SEED_FILE);
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch (_) {
    const seed = crypto.randomUUID();
    fs.writeFileSync(file, seed);
    return seed;
  }
}

/** 0..99 estable para una misma semilla. */
function bucketOf(seed) {
  return crypto.createHash('sha256').update(seed).digest().readUInt32BE(0) % 100;
}

function resolveDiagnosticsFlag({ env = process.env, dataDir = DATA_BASE, appVersion = version } = {}) {
  if (env.TIKTOK_DIAG === '1') return true;
  if (env.TIKTOK_DIAG === '0') return false;
  const override = readOverride(dataDir);
  if (typeof override.enabled === 'boolean') return override.enabled;
  const percent = Number.isFinite(override.percent) ? override.percent : defaultPercent(appVersion);
  if (percent <= 0) return false;
  if (percent >= 100) return true;
  try {
    return bucketOf(installationSeed(dataDir)) < percent;
  } catch (_) {
    return false; // sin semilla persistente no hay muestreo estable
  }
}

let cached = null;
function isDiagnosticsEnabled() {
  if (cached === null) cached = resolveDiagnosticsFlag();
  return cached;
}

module.exports = { isDiagnosticsEnabled, resolveDiagnosticsFlag, bucketOf };
