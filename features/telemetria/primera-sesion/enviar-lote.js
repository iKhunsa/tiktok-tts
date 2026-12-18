'use strict';

const { isRetryableStatus, retryAfterMs, pauseMs } = require('../reintento');

// POST /api/first-session (solo token, sin firma). Misma base que /api/ingest.
const firstSessionUrl = (url) => url.replace(/\/api\/ingest\/?$/, '') + '/api/first-session';

/**
 * Envia un lote de eventos de primera sesion y devuelve el desenlace:
 *   'entregado'   guardado: se pueden borrar.
 *   'terminada'   el servidor dice accept:false: esta instalacion no admite mas datos (definitivo).
 *   'descartar'   lote invalido (400): reintentar no lo arregla.
 *   { reintentar: ms }  429 / 5xx / red / auth: se conserva y se espera.
 */
async function enviarLote({ url, token, cuerpo, fetchImpl = fetch, fallos = 1 }) {
  let res;
  try {
    res = await fetchImpl(firstSessionUrl(url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Ingest-Token': token } : {}) },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(8000),
    });
  } catch (_) {
    return { reintentar: pauseMs(fallos, null) };
  }
  if (res.ok) {
    const cuerpoRespuesta = await res.json().catch(() => ({}));
    return cuerpoRespuesta && cuerpoRespuesta.accept === false ? 'terminada' : 'entregado';
  }
  if (res.status === 400) return 'descartar';
  if (isRetryableStatus(res.status) || res.status === 401 || res.status === 403) {
    return { reintentar: pauseMs(fallos, retryAfterMs(res.headers.get('retry-after'))) };
  }
  return 'descartar'; // otro 4xx
}

module.exports = { enviarLote, firstSessionUrl };
