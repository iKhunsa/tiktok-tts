'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/** La carpeta Descargas real (puede estar movida); fuera de Electron, la del perfil. */
function carpetaDescargas() {
  const { app } = require('electron'); // en Node puro devuelve un texto: app queda undefined
  return app ? app.getPath('downloads') : path.join(os.homedir(), 'Downloads');
}

/** Deja una copia del log de sesion en Descargas. Devuelve el nombre del archivo, o null si no se pudo. */
function copiarLogADescargas(logger, destino) {
  try {
    const origen = logger.getSessionLogPath();
    const nombre = `TikLiveTTS-${path.basename(origen)}`;
    fs.copyFileSync(origen, path.join(destino || carpetaDescargas(), nombre));
    return nombre;
  } catch (error) {
    logger.log(
      'warn', 'reporte-bug', 'reporte-bug/copiar-log-descargas.js#copiarLogADescargas', 'reporte_bug.copia_log_fallida',
      `No se pudo copiar el log a Descargas: ${error.message}`, { error: error.message }
    );
    return null;
  }
}

module.exports = { copiarLogADescargas };
