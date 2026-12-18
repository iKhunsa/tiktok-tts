'use strict';

const crypto = require('crypto');
const { compararVersiones } = require('./github-releases');
const { canalDeVersion } = require('./canal-de-version');
const { leerEstado, actualizarEstado } = require('./estado-actualizacion');

// Un "intento" es el recorrido de UNA version nueva: desde que se detecta hasta que queda instalada,
// falla o se cancela. Su id (UUID v4) viaja en cada evento de actualizacion y sobrevive a reinicios,
// que es lo que permite medir el embudo real y no contar la misma version una vez por arranque.
// Se guarda en update-state.json: { id, from, to, channel, mode, instalando, pendientes }.

const CADUCIDAD_MS = 30 * 24 * 60 * 60 * 1000; // un intento que nadie termino en un mes se olvida

const MODOS = ['auto_launch', 'manual_banner', 'rollback'];

function props(intento) {
  return { attempt_id: intento.id, from: intento.from, to: intento.to, channel: intento.channel, mode: intento.mode };
}

// Abre el intento de `to` o reutiliza el que ya estaba abierto para esa misma version.
// `nuevo` dice si acaba de nacer: `available` se anuncia una vez por intento, no en cada arranque.
function abrirIntento(carpeta, { from, to, mode, ahora = Date.now(), nuevoId = crypto.randomUUID }) {
  const actual = leerEstado(carpeta).intento;
  if (actual && actual.to === to && actual.from === from && ahora - actual.abiertoEn < CADUCIDAD_MS) return { intento: actual, nuevo: false };
  const intento = {
    id: nuevoId(), from, to, channel: canalDeVersion(to), mode: MODOS.includes(mode) ? mode : 'manual_banner',
    abiertoEn: ahora, instalando: false, pendientes: [],
  };
  actualizarEstado(carpeta, { intento });
  return { intento, nuevo: true };
}

// update:download-started, update:first-run-ok... (el conector de telemetria los escucha en el bus).
const eventoDeBus = (nombre) => `update:${String(nombre).replace(/_/g, '-')}`;

function emitirEventos(bus, eventos) {
  for (const { nombre, payload } of eventos) bus.emit(eventoDeBus(nombre), payload);
}

// El instalador se va a lanzar: a partir de aqui, si al arrancar seguimos en la version vieja, fallo.
// `pendientes` son los eventos que se emitieron antes de cerrar la app, que no tuvo telemetria para enviarlos.
function marcarInstalando(carpeta, pendientes = []) {
  const intento = leerEstado(carpeta).intento;
  if (!intento) return;
  actualizarEstado(carpeta, { intento: { ...intento, instalando: true, pendientes } });
}

function cerrarIntento(carpeta) {
  actualizarEstado(carpeta, { intento: null });
}

/**
 * Primer arranque tras lanzar un instalador: decide como acabo el intento y que eventos hay que emitir
 * (los pendientes del arranque anterior con su fecha original, mas installed o failed).
 * Devuelve { eventos: [{ nombre, payload }], primerArranque: intento|null }.
 */
function reconciliarIntento(carpeta, versionActual, ahora = Date.now()) {
  const intento = leerEstado(carpeta).intento;
  if (!intento) return { eventos: [], primerArranque: null };
  if (ahora - intento.abiertoEn >= CADUCIDAD_MS) { cerrarIntento(carpeta); return { eventos: [], primerArranque: null }; }

  const pendientes = (intento.pendientes || []).map(({ nombre, payload }) => ({ nombre, payload }));
  if (compararVersiones(versionActual, intento.to) >= 0) {
    cerrarIntento(carpeta);
    return { eventos: [...pendientes, { nombre: 'installed', payload: { ...props(intento), at: new Date(ahora).toISOString() } }], primerArranque: intento };
  }
  if (intento.instalando) {
    cerrarIntento(carpeta);
    const payload = { ...props(intento), cause: 'installer_no_update', at: new Date(ahora).toISOString() };
    return { eventos: [...pendientes, { nombre: 'failed', payload }], primerArranque: null };
  }
  return { eventos: [], primerArranque: null }; // sigue abierto: el banner o la proxima ventana lo retoman
}

module.exports = { abrirIntento, marcarInstalando, cerrarIntento, reconciliarIntento, emitirEventos, eventoDeBus, props, MODOS };
