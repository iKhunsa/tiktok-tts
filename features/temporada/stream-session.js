'use strict';

const TICK_MS = 60 * 1000;
// Mismo criterio que promo/session-scheduler.js: una reconexion corta
// (flapping) no corta la racha de stream_seconds ni reactiva el aviso de
// multistream -- recien si la ventana de gracia se cumple sin que vuelva
// ninguna plataforma, se considera terminado el directo.
const STOP_GRACE_MS = 5 * 60 * 1000;

/**
 * Arranca/para un contador de "segundos transmitidos" (M04/M05) y dispara
 * `onMultistream()` una sola vez por sesion en cuanto hay 2+ plataformas
 * conectadas a la vez (M07). Logica pura, sin bus ni Electron -- la conecta
 * index.js escuchando canal:estado.
 */
function crearSesionDeStream({ onTick, onMultistream, tickMs = TICK_MS, graceMs = STOP_GRACE_MS }) {
  let tickTimer = null;
  let stopGraceTimer = null;
  let multistreamAvisado = false;

  function actualizar(activas) {
    if (activas.length >= 2 && !multistreamAvisado) {
      multistreamAvisado = true;
      onMultistream();
    }

    if (activas.length > 0) {
      if (stopGraceTimer) { clearTimeout(stopGraceTimer); stopGraceTimer = null; }
      if (!tickTimer) {
        tickTimer = setInterval(() => onTick(Math.round(tickMs / 1000)), tickMs);
        if (tickTimer.unref) tickTimer.unref();
      }
    } else if (!stopGraceTimer) {
      stopGraceTimer = setTimeout(() => {
        stopGraceTimer = null;
        if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
        multistreamAvisado = false; // directo nuevo, se puede volver a avisar
      }, graceMs);
      if (stopGraceTimer.unref) stopGraceTimer.unref();
    }
  }

  function detener() {
    if (tickTimer) clearInterval(tickTimer);
    if (stopGraceTimer) clearTimeout(stopGraceTimer);
    tickTimer = null;
    stopGraceTimer = null;
    multistreamAvisado = false;
  }

  return { actualizar, detener };
}

module.exports = { crearSesionDeStream, TICK_MS, STOP_GRACE_MS };
