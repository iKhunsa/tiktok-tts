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
//   409            solo se descarta si el servidor dice que la sesion es de otra
//                  maquina (code); cualquier otro 409 se conserva y se limita por intentos.
//   400            payload invalido: se descarta.
//   otros 4xx      reintentar no lo arregla: se descarta.
// Todo lo que se descarta se cuenta por causa en Buffer.stats.
// Entrega "al menos una vez": cada evento lleva un event_id estable, pero la
// deduplicacion depende del servidor.

const crypto = require('crypto');
const { isRetryableStatus, retryAfterMs, pauseMs } = require('./reintento');

const BATCH_SIZE = 50;
const RETRY_DELAYS = [1000, 4000, 15000];
const AUTH_PAUSE_MS = 5 * 60 * 1000;
// Codigo del cuerpo de un 409 de /ingest que significa "este session_id es de otra maquina".
const SESSION_CONFLICT_CODE = 'session_owned_by_other_machine';
// Codigo del 401 cuando la firma es valida pero X-Ingest-Ts cae fuera de la ventana del servidor.
const STALE_TIMESTAMP_CODE = 'stale_timestamp';
// Un desfase mayor que esto no es un reloj desajustado: se ignora y no se corrige.
const MAX_CLOCK_OFFSET_MS = 30 * 24 * 60 * 60 * 1000;
// Un 409 sin significado conocido se reintenta pocas veces: un lote que nunca
// se acepta no puede bloquear la cola para siempre.
const MAX_UNKNOWN_CONFLICTS = 5;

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
    this.lastSuccessAt = 0;
    this.lastFailure = null; // { kind: 'auth' | 'retry' | 'network', at }
    // Diferencia entre el reloj del servidor y el de este equipo, aprendida de un
    // 401 stale_timestamp. Solo vive en esta sesion y solo afecta a X-Ingest-Ts.
    this.clockOffsetMs = 0;
  }

  // Estado resumido para la pantalla de diagnostico (sin datos de usuario).
  //   ok | idle (aun no se envio nada) | retrying | offline | unauthorized
  connectionState(now = Date.now()) {
    const failure = this.lastFailure;
    if (failure && failure.at >= this.lastSuccessAt) {
      if (failure.kind === 'auth') return 'unauthorized';
      return failure.kind === 'network' ? 'offline' : 'retrying';
    }
    return this.lastSuccessAt ? 'ok' : 'idle';
  }

  markFailure(kind) {
    this.lastFailure = { kind, at: Date.now() };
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
        const ids = batch.events.map((event) => event.id);
        if (outcome === 'delivered') this.buffer.remove(ids);
        else this.buffer.discard(ids, outcome.slice('discard:'.length));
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
      const ts = (Date.now() + this.clockOffsetMs).toString();
      const nonce = crypto.randomBytes(8).toString('hex');
      headers['X-Ingest-Signature'] = crypto.createHmac('sha256', ingestSecret)
        .update(`${machineId}.${sessionId}.${ts}.${nonce}`).digest('hex');
      headers['X-Ingest-Ts'] = ts;
      headers['X-Ingest-Nonce'] = nonce;
    }
    return headers;
  }

  // Un 401 por timestamp caducado (code stale_timestamp) es un reloj desajustado, no
  // una credencial mala: se corrige el desfase con la hora del servidor y se vuelve
  // a firmar UNA vez. Nunca se reenvia sin firma (equivaldria a aceptar el timestamp
  // caducado con solo el token). Otro 401/403 con firma puede ser una credencial
  // desincronizada: se deja de firmar y se reenvia el lote con el token compartido.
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
    if (!first.signed || (first.res.status !== 401 && first.res.status !== 403)) return first.res;

    const { stale, serverTime } = await this.readStaleTimestamp(first.res);
    if (serverTime !== null) {
      this.clockOffsetMs = serverTime - Date.now();
      this.log('warn', 'telemetria.envio.reloj_desfasado',
        `El reloj de este equipo esta desfasado ${Math.round(this.clockOffsetMs / 1000)} s respecto al servidor: se corrige la firma y se reintenta una vez`,
        { desfaseSegundos: Math.round(this.clockOffsetMs / 1000) });
      return (await attempt()).res;
    }
    if (stale) return first.res; // desfase absurdo o sin hora: ni se corrige ni se reenvia sin firma

    this.onCredentialRejected();
    return (await attempt()).res;
  }

  // { stale, serverTime }: stale = el 401 es por timestamp caducado; serverTime = la hora
  // del servidor (epoch ms) si ademas el desfase es creible, si no null.
  async readStaleTimestamp(res) {
    const body = await res.clone().json().catch(() => null);
    if (!body || body.code !== STALE_TIMESTAMP_CODE) return { stale: false, serverTime: null };
    const serverTime = Number(body.server_time);
    const creible = Number.isFinite(serverTime) && Math.abs(serverTime - Date.now()) <= MAX_CLOCK_OFFSET_MS;
    return { stale: true, serverTime: creible ? serverTime : null };
  }

  log(level, event, message, data) {
    this.logger.log(level, 'telemetria', 'telemetria/transport.js#send', event, message, data);
  }

  pauseAndRetry(res, reason) {
    this.failures += 1;
    const waitMs = pauseMs(this.failures, retryAfterMs(res.headers.get('retry-after')));
    this.pausedUntil = Date.now() + waitMs;
    this.markFailure('retry');
    this.log('warn', 'telemetria.envio.reintento',
      `Servidor de telemetria no pudo atender el batch: ${reason}. Se conservan los eventos; proximo intento en ${Math.round(waitMs / 1000)} s`,
      { statusHttp: res.status, esperaMs: waitMs, fallosSeguidos: this.failures });
    return 'retry';
  }

  // 409 de /ingest: depende de lo que el servidor diga que significa.
  async conflictOutcome(res, batch) {
    const body = await res.json().catch(() => ({}));
    const count = batch.events.length;
    if (body && body.code === SESSION_CONFLICT_CODE) {
      this.log('warn', 'telemetria.envio.sesion_ajena', 'El servidor indica que la sesion pertenece a otra maquina: se descarta el lote',
        { statusHttp: 409, count, code: SESSION_CONFLICT_CODE });
      return 'discard:httpPermanent';
    }
    // Causa tal como la declara el servidor (texto corto de error o codigo), para poder diagnosticarla.
    const cause = String((body && (body.code || body.error)) || 'sin_detalle').slice(0, 100);
    const tries = this.buffer.bumpTries(batch.events.map((event) => event.id));
    if (tries >= MAX_UNKNOWN_CONFLICTS) {
      this.log('warn', 'telemetria.envio.conflicto_desconocido',
        `409 sin significado conocido tras ${tries} intentos: se descartan ${count} evento(s) no entregados. Causa: ${cause}`,
        { statusHttp: 409, intentos: tries, count, cause });
      return 'discard:other';
    }
    return this.pauseAndRetry(res, `409 sin significado conocido (${cause}), intento ${tries}/${MAX_UNKNOWN_CONFLICTS}`);
  }

  // Devuelve 'delivered' | 'split' | 'retry' | 'discard:<causa>'. Lanza solo en respuestas raras (3xx).
  async outcomeOf(res, batch) {
    const count = batch.events.length;

    // 401/403: el servidor no acepto la autenticacion, no el contenido. Rechaza
    // antes de procesar, asi que reintentar no duplica.
    if (res.status === 401 || res.status === 403) {
      this.pausedUntil = Date.now() + AUTH_PAUSE_MS;
      this.markFailure('auth');
      this.log('warn', 'telemetria.envio.no_autorizado',
        `Servidor de telemetria no acepto la autenticacion: HTTP ${res.status}. Se conservan los eventos y se reintenta mas tarde`,
        { statusHttp: res.status });
      return 'retry';
    }

    if (isRetryableStatus(res.status)) return this.pauseAndRetry(res, `HTTP ${res.status}`);

    if (res.status === 409) return this.conflictOutcome(res, batch);

    if (res.status === 413) {
      if (count > 1) {
        this.batchLimit = Math.ceil(count / 2);
        this.log('warn', 'telemetria.envio.lote_partido', `Lote demasiado grande (${count} eventos): se parte`, { count });
        return 'split';
      }
      this.log('warn', 'telemetria.envio.evento_descartado', 'Un evento no cabe en el limite del servidor y se descarta', { statusHttp: 413 });
      return 'discard:oversize';
    }

    // Otro 4xx = el servidor rechaza este payload: reintentarlo no lo arregla.
    if (res.status >= 400 && res.status < 500) {
      const bodyPreview = await res.text().then((t) => t.slice(0, 300)).catch(() => '');
      this.log('warn', 'telemetria.envio.rechazado', `Servidor de telemetria rechazo el batch: HTTP ${res.status}`,
        { statusHttp: res.status, bodyPreview });
      return res.status === 400 ? 'discard:invalid' : 'discard:httpPermanent';
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`); // 3xx y similares: se trata como fallo de red

    this.failures = 0;
    this.lastSuccessAt = Date.now();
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
        if (attempt === retries) { this.markFailure('network'); return 'retry'; }
        const wait = Math.min(RETRY_DELAYS[attempt], Math.max(0, deadline - Date.now()));
        if (wait <= 0) return 'retry';
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    return 'retry';
  }
}

module.exports = { Transport, BATCH_SIZE };
