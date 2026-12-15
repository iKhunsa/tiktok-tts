'use strict';

/** Cuenta TikLiveTTS con sesion iniciada (via el contrato 'auth:get' del bus); sin sesion: campos vacios. */
function cuentaActual(bus) {
  let sesion = null;
  try { bus.emit('auth:get', (s) => { sesion = s; }); } catch (_) { /* sin bus: sin cuenta */ }
  return {
    id: sesion?.user?.id || 'anonymous',
    plan: sesion?.plan || '',
  };
}

module.exports = { cuentaActual };
