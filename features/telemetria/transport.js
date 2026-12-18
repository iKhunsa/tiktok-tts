'use strict';

// Envio de batches al servidor de telemetria. Reglas de oro: nunca lanzar
// hacia arriba y nunca bloquear a la app. Si el servidor no responde, los
// eventos se quedan en la cola y se reintentan.

const crypto = require('crypto');

const BATCH_SIZE = 50;
const RETRY_DELAYS = [1000, 4000, 15000];
const AUTH_PAUSE_MS = 5 * 60 * 1000;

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
        const events = this.buffer.take(BATCH_SIZE);
        const sent = await this.send(events, deadline, retries);
        if (!sent) return false;
        this.buffer.drop(events.length);
      }
      return true;
    } finally {
      this.sending = false;
      // Lo que no se pudo enviar queda en disco: sobrevive a un cierre brusco o a
      // reiniciar la app (la cola ya esta acotada en Buffer).
      if (this.buffer.size) this.buffer.persist();
    }
  }

  // X-Ingest-Token siempre; la firma HMAC por instalacion se suma solo cuando
  // el servidor confirmo la credencial (identity.ingestSecret, BE-027).
  headers() {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['X-Ingest-Token'] = this.token;
    const { ingestSecret, machineId, sessionId } = this.identity;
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
  async post(events, remaining) {
    const attempt = async () => {
      const headers = this.headers();
      const res = await fetch(this.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          schema: 2,
          machine_id: this.identity.machineId,
          session_id: this.identity.sessionId,
          account_id: this.getAccountId(),
          app_version: this.appVersion,
          os: this.identity.os,
          events,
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

  async send(events, deadline, retries) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return false;

      try {
        const res = await this.post(events, remaining);

        // 401/403: el servidor no acepto la autenticacion, no el contenido.
        // Los eventos se conservan (la cola esta acotada) y se pausa el envio;
        // el servidor rechaza antes de procesar, asi que reintentar no duplica.
        if (res.status === 401 || res.status === 403) {
          this.pausedUntil = Date.now() + AUTH_PAUSE_MS;
          this.logger.log(
            'warn', 'telemetria', 'telemetria/transport.js#send', 'telemetria.envio.no_autorizado',
            `Servidor de telemetria no acepto la autenticacion: HTTP ${res.status}. Se conservan los eventos y se reintenta mas tarde`,
            { statusHttp: res.status }
          );
          return false;
        }

        // 4xx = el servidor rechaza este payload — fixea el punto mas ciego
        // de la auditoria: antes esto se trataba como exito silencioso.
        if (res.status >= 400 && res.status < 500) {
          const bodyPreview = await res.text().then((t) => t.slice(0, 300)).catch(() => '');
          this.logger.log(
            'warn', 'telemetria', 'telemetria/transport.js#send', 'telemetria.envio.rechazado',
            `Servidor de telemetria rechazo el batch: HTTP ${res.status}`, { statusHttp: res.status, bodyPreview }
          );
          return true; // consumido: reintentarlo no lo arregla
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        try {
          const body = await res.json();
          if (body && body.directives) this.onDirectives(body.directives);
        } catch (_) { /* respuesta sin cuerpo util */ }

        this.logger.log(
          'debug', 'telemetria', 'telemetria/transport.js#send', 'telemetria.envio.exitoso',
          `Batch de telemetria enviado (${events.length} evento(s))`, { count: events.length }
        );
        return true;
      } catch (error) {
        this.logger.log(
          'warn', 'telemetria', 'telemetria/transport.js#send', 'telemetria.envio.fallido',
          `Intento ${attempt + 1}/${retries + 1} de envio de telemetria fallo: ${error.message}`,
          { intentoNumero: attempt + 1, retriesTotal: retries + 1, error: error.message, stack: error.stack }
        );
        if (attempt === retries) return false;
        const wait = Math.min(RETRY_DELAYS[attempt], Math.max(0, deadline - Date.now()));
        if (wait <= 0) return false;
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    return false;
  }
}

module.exports = { Transport, BATCH_SIZE };
