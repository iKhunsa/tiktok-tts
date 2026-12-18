'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('../../core/atomic-write');

// Cola de eventos con respaldo en disco. Si el servidor de telemetria esta
// caido, los eventos no se pierden: quedan en un archivo del directorio de
// datos y se reenvian en el siguiente arranque. Acotada para que un servidor
// caido durante semanas no engorde el disco del usuario.
//
// Cada evento lleva `id` (UUID, nace con el evento y no cambia en reintentos ni
// reinicios: es el event_id que viaja al servidor) y `sid` (la sesion que lo
// genero). Los eventos de una cola antigua, sin `sid`, se envian con la sesion actual.

const MAX_QUEUED = 500;

class Buffer {
  constructor(dataDir, logger) {
    this.file = path.join(dataDir, 'telemetry-queue.json');
    this.items = [];
    this.logger = logger;
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(this.file)) return;
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(parsed)) {
        this.items = parsed
          .filter((item) => item && typeof item === 'object')
          .slice(-MAX_QUEUED)
          .map((item) => (item.id ? item : { ...item, id: crypto.randomUUID() }));
      }
    } catch (error) {
      // Archivo corrupto: se descarta. La telemetria nunca debe romper la app.
      this.items = [];
      this.logger.log(
        'warn', 'telemetria', 'telemetria/buffer.js#load', 'telemetria.buffer.corrupto',
        `Cola de telemetria corrupta, se descarta: ${error.message}`, { path: this.file, error: error.message }
      );
    }
  }

  persist() {
    try {
      atomicWriteFileSync(this.file, JSON.stringify(this.items));
    } catch (error) {
      this.logger.log(
        'warn', 'telemetria', 'telemetria/buffer.js#persist', 'telemetria.buffer.persistencia_fallida',
        `No se pudo persistir la cola de telemetria: ${error.message}`, { path: this.file, error: error.message }
      );
    }
  }

  push(item) {
    if (!item.id) item.id = crypto.randomUUID();
    this.items.push(item);
    // Al desbordar se tiran los MAS VIEJOS: lo reciente describe mejor el
    // estado actual del usuario.
    if (this.items.length > MAX_QUEUED) this.items = this.items.slice(-MAX_QUEUED);
  }

  // Siguiente lote: hasta `max` eventos de UNA sola sesion (la del evento mas
  // antiguo), para que cada uno viaje con su session_id original.
  takeBatch(max) {
    if (!this.items.length) return null;
    const sessionId = this.items[0].sid || null;
    const events = [];
    for (const item of this.items) {
      if ((item.sid || null) !== sessionId) continue;
      events.push(item);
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

  get size() {
    return this.items.length;
  }
}

module.exports = { Buffer, MAX_QUEUED };
