'use strict';

const { compararVersiones } = require('./github-releases');

const MAX_FALLOS = 2;
const PAUSA_MS = 24 * 60 * 60 * 1000;

/**
 * ¿Hay que instalar una version nueva en este arranque? Solo usuarios de rol 'user' y releases
 * estables: beta/alpha siguen preguntando desde updater.js. Tras MAX_FALLOS seguidos se pausa 24 h.
 */
function decidirActualizacion({ rol, release, versionActual, estado, ahora }) {
  if (rol !== 'user') return { instalar: false, motivo: 'rol' };
  if (!release || release.tag !== null) return { instalar: false, motivo: 'sin_estable' };
  if (compararVersiones(release.version, versionActual) <= 0) return { instalar: false, motivo: 'al_dia' };
  if (estado.fallos >= MAX_FALLOS && ahora - estado.ultimoFallo < PAUSA_MS) return { instalar: false, motivo: 'pausa' };
  return { instalar: true, motivo: 'nueva' };
}

/**
 * `intentando` es la version cuyo instalador se lanzo en el arranque anterior. Si ya corremos esa
 * version, se instalo bien; si seguimos en la vieja, el instalador fallo y cuenta como fallo.
 */
function reconciliarEstado(estado, versionActual, ahora) {
  if (!estado.intentando) return estado;
  if (compararVersiones(versionActual, estado.intentando) >= 0) return { fallos: 0, ultimoFallo: 0, intentando: null };
  return { fallos: estado.fallos + 1, ultimoFallo: ahora, intentando: null };
}

module.exports = { decidirActualizacion, reconciliarEstado, MAX_FALLOS, PAUSA_MS };
