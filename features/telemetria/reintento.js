'use strict';

// Cuanto esperar antes de volver a enviar tras un fallo recuperable del
// servidor (408, 429, 5xx). Funciones puras: el transporte solo las consulta.

const BACKOFF_BASE_MS = 30 * 1000;
const BACKOFF_MAX_MS = 10 * 60 * 1000;
// Tope a lo que el servidor puede pedir esperar: un Retry-After absurdo no
// debe silenciar la telemetria horas (la cola esta acotada y se reintenta al reiniciar).
const RETRY_AFTER_MAX_MS = 30 * 60 * 1000;

function isRetryableStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

// Retry-After puede ser segundos ("120") o una fecha HTTP. Devuelve ms o null.
function retryAfterMs(value, now = Date.now()) {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim();
  const ms = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now;
  if (!Number.isFinite(ms)) return null;
  return Math.min(Math.max(ms, 0), RETRY_AFTER_MAX_MS);
}

// Backoff exponencial con jitter (±20 %) segun los fallos seguidos.
function backoffMs(failures, random = Math.random) {
  const base = Math.min(BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1), BACKOFF_MAX_MS);
  return Math.round(base * (0.8 + 0.4 * random()));
}

// Se espera lo mayor entre lo que pide el servidor y el backoff propio.
function pauseMs(failures, retryAfter, random = Math.random) {
  return Math.max(backoffMs(failures, random), retryAfter || 0);
}

module.exports = { isRetryableStatus, retryAfterMs, backoffMs, pauseMs, BACKOFF_MAX_MS, RETRY_AFTER_MAX_MS };
