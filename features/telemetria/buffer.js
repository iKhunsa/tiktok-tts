'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Buffer: NodeBuffer } = require('buffer');
const { atomicWriteFileSync } = require('../../core/atomic-write');

// Cola de eventos con respaldo en disco. Si el servidor de telemetria esta
// caido, los eventos no se pierden: quedan en un archivo del directorio de
// datos y se reenvian en el siguiente arranque. Acotada para que un servidor
// caido durante semanas no engorde el disco del usuario.
//
// Cada evento lleva `id` (UUID, nace con el evento y no cambia en reintentos ni
// reinicios: es el event_id que viaja al servidor) y `sid` (la sesion que lo
// genero). Los eventos de una cola antigua, sin `sid`, se envian con la sesion actual.
//
// Todo lo que sale de la cola sin entregarse se cuenta por causa (`stats`), para
// poder medir cuantos datos se pierden y por que.

// 2000 eventos tipicos pesan ~436 KiB y se escriben en ~2 ms (medido); son varias
// horas sin conexion con un directo intenso. El peor caso teorico (todos del
// tamano maximo) se acota con MAX_EVENT_BYTES.
const MAX_QUEUED = 2000;
// Un evento serializado no puede pasar de aqui: el servidor limita el lote a 64 KiB
// y el mayor evento legitimo (snapshot de 500 palabras de 40 caracteres) ronda 22 KB.
const MAX_EVENT_BYTES = 40 * 1024;
// Tope de bytes por lote, bajo el limite del servidor, para no depender del 413.
const BATCH_MAX_BYTES = 48 * 1024;
// La cola se escribe a disco a los pocos segundos de cambiar, no solo al enviar
// o cerrar: un cierre brusco pierde como mucho este margen.
const PERSIST_DELAY_MS = 2000;

const DROP_CAUSES = ['overflow', 'httpPermanent', 'invalid', 'oversize', 'other'];

const sizeOf = (item) => NodeBuffer.byteLength(JSON.stringify(item));

class Buffer {
  constructor(dataDir, logger, { persistDelayMs = PERSIST_DELAY_MS } = {}) {
    this.file = path.join(dataDir, 'telemetry-queue.json');
    this.items = [];
    this.logger = logger;
    this.persistDelayMs = persistDelayMs;
    this.timer = null;
    this.persistCount = 0;
    this.stats = Object.fromEntries(DROP_CAUSES.map((cause) => [cause, 0]));
    this.load();
  }

  // Un archivo corrupto (corte de luz, disco, edicion manual) no se pierde en
  // silencio ni se vuelve a leer en cada arranque: se aparta a un archivo aparte
  // para poder inspeccionarlo y la cola empieza vacia. Solo se conserva el ultimo.
  quarantine(reason, detail) {
    const aside = path.join(path.dirname(this.file), 'telemetry-queue.corrupt.json');
    try {
      fs.renameSync(this.file, aside);
    } catch (_) { /* si no se puede apartar, se sobrescribira en el siguiente guardado */ }
    this.items = [];
    this.logger.log(
      'warn', 'telemetria', 'telemetria/buffer.js#load', 'telemetria.buffer.corrupto',
      `Cola de telemetria corrupta (${reason}), se aparta y se empieza vacia: ${detail}`, { path: this.file, reason, detail }
    );
  }

  load() {
    // Un .tmp suelto es una escritura interrumpida: el archivo real sigue intacto.
    try { fs.rmSync(`${this.file}.tmp`, { force: true }); } catch (_) { /* sin permisos: no importa */ }
    let parsed;
    try {
      if (!fs.existsSync(this.file)) return;
      parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch (error) {
      this.quarantine('json_invalido', error.message);
      return;
    }
    if (!Array.isArray(parsed)) {
      this.quarantine('no_es_una_lista', typeof parsed);
      return;
    }
    const valid = parsed.filter((item) => item && typeof item === 'object' && !Array.isArray(item));
    this.stats.invalid += parsed.length - valid.length;
    this.stats.overflow += Math.max(0, valid.length - MAX_QUEUED);
    this.items = valid
      .slice(-MAX_QUEUED)
      .map((item) => (item.id ? item : { ...item, id: crypto.randomUUID() }));
  }

  persist() {
    clearTimeout(this.timer);
    this.timer = null;
    this.persistCount += 1;
    try {
      atomicWriteFileSync(this.file, JSON.stringify(this.items));
    } catch (error) {
      this.logger.log(
        'warn', 'telemetria', 'telemetria/buffer.js#persist', 'telemetria.buffer.persistencia_fallida',
        `No se pudo persistir la cola de telemetria: ${error.message}`, { path: this.file, error: error.message }
      );
    }
  }

  // Varios cambios seguidos comparten una sola escritura.
  schedulePersist() {
    if (this.timer) return;
    this.timer = setTimeout(() => this.persist(), this.persistDelayMs);
    if (this.timer.unref) this.timer.unref();
  }

  // Devuelve false si el evento se rechaza (no serializable o mayor que el maximo).
  push(item) {
    let size;
    try {
      size = sizeOf(item);
    } catch (_) {
      this.stats.invalid += 1;
      return false;
    }
    if (size > MAX_EVENT_BYTES) {
      this.stats.oversize += 1;
      this.logger.log(
        'warn', 'telemetria', 'telemetria/buffer.js#push', 'telemetria.buffer.evento_demasiado_grande',
        `Evento descartado: ${size} bytes (maximo ${MAX_EVENT_BYTES})`, { connector: item.connector, name: item.name, bytes: size }
      );
      return false;
    }

    if (!item.id) item.id = crypto.randomUUID();
    this.items.push(item);
    // Al desbordar se tiran los MAS VIEJOS: lo reciente describe mejor el
    // estado actual del usuario.
    if (this.items.length > MAX_QUEUED) {
      this.stats.overflow += this.items.length - MAX_QUEUED;
      this.items = this.items.slice(-MAX_QUEUED);
    }
    this.schedulePersist();
    return true;
  }

  // Siguiente lote: hasta `max` eventos y `maxBytes` bytes de UNA sola sesion (la
  // del evento mas antiguo), para que cada uno viaje con su session_id original.
  // Siempre incluye al menos un evento.
  takeBatch(max, maxBytes = BATCH_MAX_BYTES) {
    if (!this.items.length) return null;
    const sessionId = this.items[0].sid || null;
    const events = [];
    let bytes = 0;
    for (const item of this.items) {
      if ((item.sid || null) !== sessionId) continue;
      const size = sizeOf(item);
      if (events.length && bytes + size > maxBytes) break;
      events.push(item);
      bytes += size;
      if (events.length >= max) break;
    }
    return { sessionId, events };
  }

  // Borra por identificador, no por posicion: si la cola desbordo mientras se
  // enviaba, solo se quitan los eventos que de verdad se entregaron o descartaron.
  remove(ids) {
    const gone = new Set(ids);
    this.items = this.items.filter((item) => !gone.has(item.id));
    this.persist();
  }

  // Quita eventos que no se entregaron y los cuenta por causa.
  discard(ids, cause) {
    const before = this.items.length;
    this.remove(ids);
    this.stats[DROP_CAUSES.includes(cause) ? cause : 'other'] += before - this.items.length;
  }

  // Anota un intento fallido sin respuesta clara; devuelve el mayor numero de intentos del lote.
  bumpTries(ids) {
    const wanted = new Set(ids);
    let max = 0;
    for (const item of this.items) {
      if (!wanted.has(item.id)) continue;
      item.tries = (item.tries || 0) + 1;
      max = Math.max(max, item.tries);
    }
    this.schedulePersist();
    return max;
  }

  // Solo numeros (sin contenido): se envia como evento telemetry.queue_health.
  health(now = Date.now()) {
    const oldest = this.items.length ? Date.parse(this.items[0].ts) : NaN;
    return {
      queued: this.items.length,
      oldest_age_s: Number.isFinite(oldest) ? Math.max(0, Math.round((now - oldest) / 1000)) : 0,
      dropped_overflow: this.stats.overflow,
      dropped_http_permanent: this.stats.httpPermanent,
      dropped_invalid: this.stats.invalid,
      dropped_oversize: this.stats.oversize,
      dropped_other: this.stats.other,
    };
  }

  get size() {
    return this.items.length;
  }
}

module.exports = { Buffer, MAX_QUEUED, MAX_EVENT_BYTES, BATCH_MAX_BYTES, PERSIST_DELAY_MS };
