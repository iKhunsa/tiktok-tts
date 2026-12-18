'use strict';

const fs = require('fs');
const path = require('path');
const { atomicWriteFileSync } = require('../../../core/atomic-write');

// Estado de la telemetria de primera sesion (primeras 24 h de una instalacion NUEVA). Vive en los datos de
// instalacion: la fecha de instalacion, cuantas sesiones van, el contador `seq`, los pasos ya enviados y los
// eventos que aun no llegaron al servidor. Perderlo solo significa dejar de reportar esta instalacion.

const FILE = 'first-session-state.json';
const VENTANA_MS = 24 * 60 * 60 * 1000; // el servidor solo guarda las primeras 24 h
const MAX_PENDIENTES = 100;

const archivo = (dataDir) => path.join(dataDir, FILE);

const vacio = (ahora, appVersion) => ({
  v: 1, installedAt: ahora, firstVersion: appVersion, sessions: 0, seq: 0, done: false, motivo: null, pasos: {}, pendientes: [],
});

function leer(dataDir) {
  try {
    const estado = JSON.parse(fs.readFileSync(archivo(dataDir), 'utf8'));
    return estado && estado.v === 1 && Number.isFinite(estado.installedAt) ? estado : null;
  } catch (_) { return null; }
}

function guardar(dataDir, estado) {
  try { atomicWriteFileSync(archivo(dataDir), JSON.stringify(estado)); } catch (_) { /* best-effort */ }
}

/**
 * Estado de esta sesion. `usoPrevio` = la instalacion ya habia usado la telemetria antes de esta funcion
 * (existia su credencial): no es nueva, se marca terminada y no se envia nada. El servidor la rechazaria igual.
 * Cada llamada cuenta una sesion. Pasadas las 24 h tambien termina.
 */
function iniciarEstado(dataDir, { ahora = Date.now(), appVersion, usoPrevio }) {
  let estado = leer(dataDir);
  if (!estado) {
    estado = vacio(ahora, appVersion);
    if (usoPrevio) Object.assign(estado, { done: true, motivo: 'existente' });
  }
  if (!estado.done && ahora - estado.installedAt >= VENTANA_MS) Object.assign(estado, { done: true, motivo: 'expirada', pendientes: [] });
  if (!estado.done) estado.sessions += 1;
  guardar(dataDir, estado);
  return estado;
}

module.exports = { iniciarEstado, guardar, leer, VENTANA_MS, MAX_PENDIENTES, FILE };
