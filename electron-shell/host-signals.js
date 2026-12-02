'use strict';

// Diagnostico del equipo para distinguir un silencio de TikTok de una
// suspension, un corte de red o un proceso caido. Solo registra.

const SOURCE = 'electron-shell/host-signals.js';
const NETWORK_POLL_MS = 5000;
const MAX_EVENTS_PER_SESSION = 50;

function startHostSignals({ app, powerMonitor, net, logger, pollMs = NETWORK_POLL_MS }) {
  let sent = 0;
  let online = net.isOnline();
  let suspendedAt = null;

  function record(estado, data = {}) {
    if (sent >= MAX_EVENTS_PER_SESSION) return;
    sent += 1;
    logger.log('info', 'electron-shell', SOURCE, 'electron_shell.equipo.estado', `Equipo: ${estado}`, { estado, ...data });
  }

  const onSuspend = () => {
    suspendedAt = Date.now();
    record('suspension');
  };
  const onResume = () => {
    const segundos = suspendedAt === null ? -1 : Math.round((Date.now() - suspendedAt) / 1000);
    suspendedAt = null;
    record('reanudacion', { segundos, online: net.isOnline() });
  };
  const onChildGone = (_event, details) => {
    record('proceso_caido', { tipo: String(details.type), motivo: String(details.reason) });
  };

  powerMonitor.on('suspend', onSuspend);
  powerMonitor.on('resume', onResume);
  app.on('child-process-gone', onChildGone);

  // isOnline() es local: no hace ninguna peticion.
  const timer = setInterval(() => {
    const current = net.isOnline();
    if (current === online) return;
    online = current;
    record(current ? 'con_red' : 'sin_red');
  }, pollMs);
  if (timer.unref) timer.unref();

  return function stop() {
    clearInterval(timer);
    powerMonitor.removeListener('suspend', onSuspend);
    powerMonitor.removeListener('resume', onResume);
    app.removeListener('child-process-gone', onChildGone);
  };
}

module.exports = { startHostSignals };
