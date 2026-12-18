'use strict';

const fs = require('fs');
const path = require('path');
const { compararVersiones } = require('./github-releases');

const INSTALADOR = /^TikLiveTTS-Setup-(.+?)\.exe(\.part)?$/;

/**
 * Borra de la carpeta temporal los instaladores (y descargas a medias) de versiones que ya no hacen falta:
 * las iguales o anteriores a la que corre ahora. Los de una version mas nueva se conservan (se pueden reanudar).
 * Best-effort: un archivo en uso o sin permisos simplemente se queda.
 */
function limpiarInstaladores(app) {
  const carpeta = app.getPath('temp');
  const actual = app.getVersion();
  let borrados = 0;
  let nombres = [];
  try { nombres = fs.readdirSync(carpeta); } catch (_) { return 0; }
  for (const nombre of nombres) {
    const m = INSTALADOR.exec(nombre);
    if (!m || compararVersiones(m[1], actual) > 0) continue;
    try { fs.unlinkSync(path.join(carpeta, nombre)); borrados += 1; } catch (_) { /* en uso o sin permisos */ }
  }
  return borrados;
}

module.exports = { limpiarInstaladores };
