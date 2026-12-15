'use strict';

// Si una actualizacion se corta a medias (el instalador copia los archivos pero muere antes de crear los accesos),
// la app queda sin icono en Inicio. Al arrancar, la app lo recrea sola. El del escritorio solo se repone cuando
// tambien falta el de Inicio (se rompio la instalacion): quien lo borro a proposito no lo ve reaparecer.

const fs = require('fs');
const path = require('path');

const NOMBRE = 'TikLiveTTS.lnk';

function enlace(shell, ruta, exe) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  return shell.writeShortcutLink(ruta, 'create', { target: exe, cwd: path.dirname(exe), icon: exe, iconIndex: 0, description: 'TikLiveTTS' });
}

/** @returns {string[]} los accesos que recreo */
function repararAccesos({ app, shell, logger, plataforma = process.platform }) {
  if (plataforma !== 'win32') return [];
  const exe = process.execPath;
  const inicio = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', NOMBRE);
  if (fs.existsSync(inicio)) return [];
  const repuestos = [inicio];
  try {
    enlace(shell, inicio, exe);
    const escritorio = path.join(app.getPath('desktop'), NOMBRE);
    if (!fs.existsSync(escritorio)) { enlace(shell, escritorio, exe); repuestos.push(escritorio); }
    logger.log('info', 'electron-shell', 'electron-shell/reparar-accesos.js#repararAccesos', 'electron_shell.accesos.repuestos', 'Faltaban los accesos directos: recreados', { repuestos });
    return repuestos;
  } catch (err) {
    logger.log('warn', 'electron-shell', 'electron-shell/reparar-accesos.js#repararAccesos', 'electron_shell.accesos.fallo', `No se pudieron recrear los accesos: ${err.message}`, { error: err.message });
    return [];
  }
}

module.exports = { repararAccesos };
