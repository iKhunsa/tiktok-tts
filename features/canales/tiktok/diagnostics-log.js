'use strict';

// Puente diagnostico del cliente TikTok -> logs. Solo observa: no toca estados
// ni temporizadores. Los eventos `diag_*` no llevan canal ni supervisorId
// (contienen el nombre del streamer); se correlacionan por un diagId aleatorio.

const crypto = require('crypto');

const SOURCE = 'canales/tiktok/diagnostics-log.js';
const EVENT_BY_TYPE = {
  resumen: 'canales.tiktok.diag_resumen',
  anomalia: 'canales.tiktok.diag_anomalia',
  final: 'canales.tiktok.diag_final',
};

/**
 * Engancha el 'diag' de una conexion y devuelve `flush(motivoFin)`, que debe
 * llamarse ANTES de removeAllListeners/disconnect. Con un cliente sin
 * diagnostico (apagado o version vieja) no hace nada.
 */
function attachDiagnosticsLog(conn, logger) {
  const diagId = crypto.randomBytes(4).toString('hex');
  let flushed = false;

  function write(type, data) {
    const event = EVENT_BY_TYPE[type];
    if (event) logger.log('info', 'canales', SOURCE, event, `Diagnostico TikTok (${type})`, { diagId, ...data });
  }

  conn.on('diag', (report) => {
    try { write(report.tipo, report.datos); } catch (_) { /* nunca afecta a la conexion */ }
  });

  return function flush(motivoFin = 'cierre') {
    if (flushed) return;
    try {
      const snapshot = conn.getDiagnostics && conn.getDiagnostics();
      // Los intentos que nunca conectaron ya quedan en intento_fallido.
      if (!snapshot || !snapshot.conectado) return;
      flushed = true;
      write('final', { motivoFin, ...snapshot });
    } catch (_) { /* nunca afecta a la conexion */ }
  };
}

module.exports = { attachDiagnosticsLog };
