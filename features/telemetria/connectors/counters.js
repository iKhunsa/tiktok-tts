'use strict';

// Eventos de alta frecuencia: TTS, musica, moderacion. No se manda uno por
// mensaje — se acumulan en contadores y se vuelcan en cada latido (5 min).
//
// El backend viejo escuchaba nombres de evento propios del bus de telemetria
// (tts:spoken, music:request, etc.) que server.js emitia a mano en cada
// call-site. En el rebuild, cada dominio ya loguea su propio evento de
// negocio (sonido.tts.hablado, moderacion.filtro.mensaje_bloqueado, etc.)
// via core/logger.js, que ahora espeja TODO log al bus como 'log:entry'
// (Fase 12). Este conector escucha ESE espejo y filtra por nombre de evento
// en vez de pedirle a cada dominio anterior que emita ademas un evento de
// telemetria dedicado.
//
// tts:skipped / tts:queue-overflow siguen llegando literal desde el
// renderer via IPC (electron-shell/ipc-bridge.js, misma lista blanca que el
// backend viejo) — no pasan por core/logger.js porque nacen en el cliente.
//
// Reduccion documentada respecto al backend viejo: soundpad:triggered,
// music:skip, music:playlist-play, moderation:user-muted/banned y
// tts-skipped-nonfollower no tienen un log de negocio equivalente todavia
// en las fases ya construidas — quedan fuera de este conector hasta que se
// agregue el log correspondiente en su dominio.
const LOG_ENTRY_COUNTED = [
  // [event de core/logger.js,                  conector,     nombre]
  ['sonido.tts.hablado', 'tts', 'spoken'],
  ['sonido.tts.rate_limitado', 'tts', 'rate_limited'],
  // Tarea 09 (respuesta_pequena 100%): Google rate-limitea devolviendo 200 +
  // body vacio, es esperado y no se toca retry/backoff. Contados para medir
  // la tasa real de fallo por-request en produccion (# empty_response /
  // # spoken+empty_response), sin loguear texto ni PII.
  ['sonido.tts.respuesta_pequena', 'tts', 'empty_response'],
  ['sonido.tts.backoff_activo', 'tts', 'backoff_active'],
  ['sonido.musica.solicitud_recibida', 'music', 'request'],
  ['moderacion.filtro.mensaje_bloqueado', 'moderation', 'message_filtered'],
  ['moderacion.filtro.palabra_bloqueada', 'moderation', 'word_blocked'],
  ['moderacion.rust.bloqueado', 'moderation', 'rust_blocked'],
  ['moderacion.rust.revision', 'moderation', 'rust_review'],
  ['moderacion.rust.fallo_evaluacion', 'moderation', 'rust_error'],
];

const BUS_COUNTED = [
  ['tts:skipped', 'tts', 'skipped'],
  ['tts:queue-overflow', 'tts', 'queue_overflow'],
];

// Tope de combinaciones distintas por latido: reason/lang vienen de datos
// del usuario y no deben hacer crecer la memoria sin limite.
const MAX_COUNTERS = 200;
const MAX_DIM_LENGTH = 40;

function dimension(value) {
  return typeof value === 'string' && value ? value.slice(0, MAX_DIM_LENGTH) : '';
}

function attach(bus, track) {
  // clave "conector.nombre|reason|lang" -> { connector, name, reason, lang, count }.
  // Cada combinacion tiene su propio contador: antes se mezclaban y el evento
  // enviado llevaba el motivo/idioma del ultimo.
  const counters = new Map();

  const bump = (connector, name, dims = {}) => {
    let reason = dimension(dims.reason);
    let lang = dimension(dims.lang);
    let key = `${connector}.${name}|${reason}|${lang}`;
    if (!counters.has(key) && counters.size >= MAX_COUNTERS) {
      reason = 'other';
      lang = '';
      key = `${connector}.${name}|${reason}|${lang}`;
    }
    const entry = counters.get(key) || { connector, name, reason, lang, count: 0 };
    entry.count++;
    counters.set(key, entry);
  };

  bus.on('log:entry', (logEntry) => {
    if (!logEntry) return;
    const match = LOG_ENTRY_COUNTED.find(([event]) => event === logEntry.event);
    if (!match) return;
    const [, connector, name] = match;
    const data = logEntry.data || {};
    bump(connector, name, { reason: data.motivo, lang: data.voice });
  });

  for (const [event, connector, name] of BUS_COUNTED) {
    bus.on(event, (props) => bump(connector, name, props && typeof props === 'object' ? props : {}));
  }

  bus.on('telemetry:heartbeat', () => {
    for (const { connector, name, reason, lang, count } of counters.values()) {
      track(connector, name, { ...(reason && { reason }), ...(lang && { lang }), count });
    }
    counters.clear();
  });
}

module.exports = { name: 'counters', attach };
