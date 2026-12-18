'use strict';

const fs = require('fs');
const path = require('path');

const VACIO = { fallos: 0, ultimoFallo: 0, intentando: null, omitirHasta: null, intento: null };

const archivo = (carpeta) => path.join(carpeta, 'update-state.json');

function leerEstado(carpeta) {
  try { return { ...VACIO, ...JSON.parse(fs.readFileSync(archivo(carpeta), 'utf8')) }; } catch (_) { return { ...VACIO }; }
}

// Best-effort: perder este archivo solo significa reintentar en el siguiente arranque.
function guardarEstado(carpeta, estado) {
  try { fs.writeFileSync(archivo(carpeta), JSON.stringify(estado)); } catch (_) { /* disco lleno o sin permisos */ }
}

// Lee el estado FRESCO y le aplica cambios: varios flujos (arranque, banner, rollback) comparten el
// archivo y ninguno debe pisar con una copia vieja lo que otro guardo entre medias.
function actualizarEstado(carpeta, cambios) {
  const estado = { ...leerEstado(carpeta), ...cambios };
  guardarEstado(carpeta, estado);
  return estado;
}

module.exports = { leerEstado, guardarEstado, actualizarEstado };
