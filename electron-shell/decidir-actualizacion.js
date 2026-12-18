'use strict';

const { compararVersiones } = require('./github-releases');

const MAX_FALLOS = 2;
const PAUSA_MS = 24 * 60 * 60 * 1000;

/**
 * ¿Hay que instalar una version nueva en este arranque? `release` es la mas nueva que el rol de la
 * cuenta puede ver (estable para todos; beta/alpha tambien para testers). Tras MAX_FALLOS seguidos se pausa 24 h.
 */
function decidirActualizacion({ release, versionActual, estado, ahora }) {
  if (!release) return { instalar: false, motivo: 'sin_release' };
  if (compararVersiones(release.version, versionActual) <= 0) return { instalar: false, motivo: 'al_dia' };
  // El usuario volvio a una version anterior a proposito: no se reinstala lo que acaba de dejar.
  if (estado.omitirHasta && compararVersiones(release.version, estado.omitirHasta) <= 0) return { instalar: false, motivo: 'fijada' };
  if (estado.fallos >= MAX_FALLOS && ahora - estado.ultimoFallo < PAUSA_MS) return { instalar: false, motivo: 'pausa' };
  return { instalar: true, motivo: 'nueva' };
}

/**
 * `intentando` es la version cuyo instalador se lanzo en el arranque anterior. Si ya corremos esa
 * version, se instalo bien; si seguimos en la vieja, el instalador fallo y cuenta como fallo.
 */
function reconciliarEstado(estado, versionActual, ahora) {
  if (!estado.intentando) return estado;
  if (compararVersiones(versionActual, estado.intentando) >= 0) return { ...estado, fallos: 0, ultimoFallo: 0, intentando: null };
  return { ...estado, fallos: estado.fallos + 1, ultimoFallo: ahora, intentando: null };
}

module.exports = { decidirActualizacion, reconciliarEstado, MAX_FALLOS, PAUSA_MS };
