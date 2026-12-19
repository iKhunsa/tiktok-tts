'use strict';

const { MAX_RECONNECT_ATTEMPTS } = require('./state/channel-maps');
const { reconnectDelayMs } = require('./reconnect-delay');

function cancelReconnect(timers, channel) {
  clearTimeout(timers.get(channel));
  timers.delete(channel);
}

/**
 * Reconexion con backoff comun a Twitch, YouTube y Kick. Un corte breve se
 * recupera solo: cada intento fallido es un aviso, y es error (issue en
 * telemetria) una unica vez, al agotar los reintentos rapidos.
 */
function scheduleBackoffReconnect({ bus, logger }, { platform, channel, attempt, reason, wanted, timers, connect }) {
  if (!wanted.has(channel)) return;
  const nextAttempt = attempt + 1;
  const delayMs = reconnectDelayMs(attempt);
  const origin = `canales/${platform}/connect-${platform}.js#scheduleReconnect`;
  logger.log(
    'warn', 'canales', origin, `canales.${platform}.reconectando`,
    `Reconectando ${platform} ${channel}, intento ${nextAttempt}${reason ? ` (motivo: ${reason})` : ''}`,
    { channel, intento: nextAttempt, delayMs, motivo: reason }
  );
  bus.emit('canal:estado', { platform, channel, state: 'reconectando', attempt: nextAttempt, delayMs });

  timers.set(channel, setTimeout(() => {
    timers.delete(channel);
    connect(nextAttempt).catch((error) => {
      const exhausted = nextAttempt === MAX_RECONNECT_ATTEMPTS;
      logger.log(
        exhausted ? 'error' : 'warn', 'canales', origin,
        `canales.${platform}.${exhausted ? 'reconexion_fallida' : 'reintento_fallido'}`,
        `Fallo la reconexion de ${platform} ${channel}: ${error.message}`,
        { channel, intento: nextAttempt, error: error.message, stack: error.stack }
      );
      scheduleBackoffReconnect({ bus, logger }, { platform, channel, attempt: nextAttempt, reason, wanted, timers, connect });
    });
  }, delayMs));
}

module.exports = { scheduleBackoffReconnect, cancelReconnect };
