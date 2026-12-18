'use strict';

const fs = require('fs');
const path = require('path');

const VACIO = { fallos: 0, ultimoFallo: 0, intentando: null, omitirHasta: null };

const archivo = (carpeta) => path.join(carpeta, 'update-state.json');

function leerEstado(carpeta) {
  try { return { ...VACIO, ...JSON.parse(fs.readFileSync(archivo(carpeta), 'utf8')) }; } catch (_) { return { ...VACIO }; }
}

// Best-effort: perder este archivo solo significa reintentar en el siguiente arranque.
function guardarEstado(carpeta, estado) {
  try { fs.writeFileSync(archivo(carpeta), JSON.stringify(estado)); } catch (_) { /* disco lleno o sin permisos */ }
}

module.exports = { leerEstado, guardarEstado };
