'use strict';

const fs = require('fs');
const path = require('path');
const { app, shell } = require('electron');
const { staticRoot } = require('../core/static-root');
const { resolveCollision } = require('./portal-view/downloads');

const CARPETA = path.join('img', 'eventos', 'winter', 'wallpapers');
const NOMBRE_VALIDO = /^winter-[1-5]\.jpg$/; // lista cerrada: el renderer nunca elige una ruta

/** Premio wallpaper de la Mystery Ball: copia la imagen a Descargas y abre la carpeta con el archivo seleccionado. */
function guardarWallpaper(nombre, logger) {
  if (!NOMBRE_VALIDO.test(nombre)) return { ok: false };
  try {
    const destino = resolveCollision(path.join(app.getPath('downloads'), `TikLiveTTS-${nombre}`));
    fs.copyFileSync(path.join(staticRoot(), CARPETA, nombre), destino);
    shell.showItemInFolder(destino);
    return { ok: true, archivo: path.basename(destino) };
  } catch (error) {
    logger?.log('warn', 'electron-shell', 'guardar-wallpaper', 'temporada.wallpaper.fallo', 'No se pudo guardar el wallpaper', { error: error.message });
    return { ok: false };
  }
}

module.exports = { guardarWallpaper };
