'use strict';

// Envio de batches al servidor de telemetria. Reglas de oro: nunca lanzar
// hacia arriba y nunca bloquear a la app. Si el servidor no responde, los
// eventos se quedan en la cola y se reintentan.
//
// Que hace con cada respuesta:
//   2xx            entregado: se borra de la cola.
//   401 / 403      autenticacion: se conserva y se pausa (5 min).
//   408 / 429 / 5xx recuperable: se conserva y se pausa segun Retry-After y backoff.
//   413            se parte el lote; un solo evento que no cabe se descarta.
//   otros 4xx      el payload es invalido, reintentar no lo arregla: se descarta.
// Entrega "al menos una vez": cada evento lleva un event_id estable, pero la
// deduplicacion depende del servidor.

const crypto = require('crypto');
const { isRetryableStatus, retryAfterMs, pauseMs } = require('./reintento');

const BATCH_SIZE = 50;
const RETRY_DELAYS = [1000, 4000, 15000];
const AUTH_PAUSE_MS = 5 * 60 * 1000;

// Forma en la que un evento de la cola viaja al servidor.
function toWireEvent({ id, connector, name, ts, props }) {
  return { event_id: id, connector, name, ts, props };
}

class Transport {
  constructor({
    url, token, buffer, identity, appVersion, getAccountId, onDirectives, logger,
    credentialReady, onCredentialRejected,
  }) {
    this.url = url;
    this.token = token;
    this.buffer = buffer;
    this.identity = identity;
    this.appVersion = appVersion;
    // Funcion, no un valor fijo: la cuenta puede cambiar (login/logout) entre
    // un batch y el siguiente, a diferencia de machineId/sessionId.
    this.getAccountId = getAccountId || (() => null);
    this.onDirectives = onDirectives || (() => {});
    this.logger = logger;
    // Promesa en curso de la verificacion de la credencial (o null): el primer
    // envio espera a saber si puede firmar. Nunca bloquea mas que el plazo del flush.
    this.credentialReady = credentialReady || (() => null);
    this.onCredentialRejected = onCredentialRejected || (() => {});
    this.sending = false;
    this.pausedUntil = 0;
    this.failures = 0; // fallos recuperables seguidos, para el backoff
    this.batchLimit = BATCH_SIZE;
  }

  async waitForCredential(deadline) {
    const pending = this.credentialReady();
    if (!pending) return;
    const remaining = Math.max(0, deadline - Date.now());
    await Promise.race([pending.catch(() => {}), new Promise((r) => setTimeout(r, remaining))]);
  }

  async flush({ timeoutMs = 10000, retries = RETRY_DELAYS.length } = {}) {
    if (this.sending || !this.buffer.size) return true;
    if (Date.now() < this.pausedUntil) return false;
    this.sending = true;
    const deadline = Date.now() + timeoutMs;

    try {
      await this.waitForCredential(deadline);
      while (this.buffer.size && Date.now() < deadline) {
        const batch = this.buffer.takeBatch(this.batchLimit);
        const outcome = await this.send(batch, deadline, retries);
        if (outcome === 'split') continue;
        if (outcome === 'retry') return false;
        this.buffer.remove(batch.events.map((event) => event.id)); // entregado o descartado
      }
      return true;
    } finally {
      this.sending = false;
      this.batchLimit = BATCH_SIZE;
      // Lo que no se pudo enviar queda en disco: sobrevive a un cierre brusco o a
      // reiniciar la app (la cola ya esta acotada en Buffer).
      if (this.buffer.size) this.buffer.persist();
    }
  }

  // X-Ingest-Token siempre; la firma HMAC por instalacion se suma solo cuando
  // el servidor confirmo la credencial (identity.ingestSecret, BE-027). La firma
  // cubre el session_id del lote, que es el del cuerpo.
  headers(sessionId = this.identity.sessionId) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['X-Ingest-Token'] = this.token;
    const { ingestSecret, machineId } = this.identity;
    if (ingestSecret) {
      const ts = Date.now().toString();
      const nonce = crypto.randomBytes(8).toString('hex');
      headers['X-Ingest-Signature'] = crypto.createHmac('sha256', ingestSecret)
        .update(`${machineId}.${sessionId}.${ts}.${nonce}`).digest('hex');
      headers['X-Ingest-Ts'] = ts;
      headers['X-Ingest-Nonce'] = nonce;
    }
    return headers;
  }

  // Un 401/403 con firma puede ser solo una credencial desincronizada: se deja
  // de firmar y se reenvia ese mismo lote con el token compartido.
  async post(batch, remaining) {
    const sessionId = batch.sessionId || this.identity.sessionId;
    const attempt = async () => {
      const headers = this.headers(sessionId);
      const res = await fetch(this.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          schema: 2,
          machine_id: this.identity.machineId,
          session_id: sessionId,
          account_id: this.getAccountId(),
          app_version: this.appVersion,
          os: this.identity.os,
          events: batch.events.map(toWireEvent),
        }),
        signal: AbortSignal.timeout(Math.min(remaining, 8000)),
      });
      return { res, signed: Boolean(headers['X-Ingest-Signature']) };
    };

    const first = await attempt();
    if ((first.res.status === 401 || first.res.status === 403) && first.signed) {
      this.onCredentialRejected();
      return (await attempt()).res;
    }
    return first.res;
  }

  log(level, event, message, data) {
    this.logger.log(level, 'telemetria', 'telemetria/transport.js#send', event, message, data);
  }

  // Devuelve 'delivered' | 'discarded' | 'split' | 'retry'. No lanza.
  async outcomeOf(res, batch) {
    const count = batch.events.length;

    // 401/403: el servidor no acepto la autenticacion, no el contenido. Rechaza
    // antes de procesar, asi que reintentar no duplica.
    if (res.status === 401 || res.status === 403) {
      this.pausedUntil = Date.now() + AUTH_PAUSE_MS;
      this.log('warn', 'telemetria.envio.no_autorizado',
        `Servidor de telemetria no acepto la autenticacion: HTTP ${res.status}. Se conservan los eventos y se reintenta mas tarde`,
        { statusHttp: res.status });
      return 'retry';
    }

    if (isRetryableStatus(res.status)) {
      this.failures += 1;
      const waitMs = pauseMs(this.failures, retryAfterMs(res.headers.get('retry-after')));
      this.pausedUntil = Date.now() + waitMs;
      this.log('warn', 'telemetria.envio.reintento',
        `Servidor de telemetria no pudo atender el batch: HTTP ${res.status}. Se conservan los eventos; proximo intento en ${Math.round(waitMs / 1000)} s`,
        { statusHttp: res.status, esperaMs: waitMs, fallosSeguidos: this.failures });
      return 'retry';
    }

    if (res.status === 413) {
      if (count > 1) {
        this.batchLimit = Math.ceil(count / 2);
        this.log('warn', 'telemetria.envio.lote_partido', `Lote demasiado grande (${count} eventos): se parte`, { count });
        return 'split';
      }
      this.log('warn', 'telemetria.envio.evento_descartado', 'Un evento no cabe en el limite del servidor y se descarta', { statusHttp: 413 });
      return 'discarded';
    }

    // Otro 4xx = el servidor rechaza este payload: reintentarlo no lo arregla.
    if (res.status >= 400 && res.status < 500) {
      const bodyPreview = await res.text().then((t) => t.slice(0, 300)).catch(() => '');
      this.log('warn', 'telemetria.envio.rechazado', `Servidor de telemetria rechazo el batch: HTTP ${res.status}`,
        { statusHttp: res.status, bodyPreview });
      return 'discarded';
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`); // 3xx y similares: se trata como fallo de red

    this.failures = 0;
    try {
      const body = await res.json();
      if (body && body.directives) this.onDirectives(body.directives);
    } catch (_) { /* respuesta sin cuerpo util */ }
    this.log('debug', 'telemetria.envio.exitoso', `Batch de telemetria enviado (${count} evento(s))`, { count });
    return 'delivered';
  }

  async send(batch, deadline, retries) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return 'retry';

      try {
        return await this.outcomeOf(await this.post(batch, remaining), batch);
      } catch (error) {
        this.log('warn', 'telemetria.envio.fallido',
          `Intento ${attempt + 1}/${retries + 1} de envio de telemetria fallo: ${error.message}`,
          { intentoNumero: attempt + 1, retriesTotal: retries + 1, error: error.message, stack: error.stack });
        if (attempt === retries) return 'retry';
        const wait = Math.min(RETRY_DELAYS[attempt], Math.max(0, deadline - Date.now()));
        if (wait <= 0) return 'retry';
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    return 'retry';
  }
}

module.exports = { Transport, BATCH_SIZE };
