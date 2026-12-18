'use strict';

const { reconciliarIntento, emitirEventos, props } = require('./intento-actualizacion');

const PRIMER_USO_MS = 60 * 1000;

/**
 * Cierra el intento de actualizacion del arranque anterior: emite sus eventos pendientes (con su fecha
 * original) y `installed` o `failed`. Si quedo instalada, anuncia `first_run_ok` cuando la app lleva
 * 60 s abierta, que es lo que distingue "se instalo" de "se instalo y arranca". El bus guarda los
 * eventos hasta que la telemetria arranque; si no hay Terminos aceptados no salen del equipo.
 */
function cerrarIntentoPrevio({ app, bus, ahora = Date.now, esperar = setTimeout }) {
  const { eventos, primerArranque } = reconciliarIntento(app.getPath('userData'), app.getVersion(), ahora());
  emitirEventos(bus, eventos);
  if (!primerArranque) return;
  const temporizador = esperar(() => emitirEventos(bus, [{
    nombre: 'first_run_ok', payload: { ...props(primerArranque), at: new Date(ahora()).toISOString() },
  }]), PRIMER_USO_MS);
  if (temporizador && temporizador.unref) temporizador.unref();
}

module.exports = { cerrarIntentoPrevio, PRIMER_USO_MS };
