'use strict';

const fs = require('fs');
const path = require('path');

const IDIOMAS = ['es', 'en', 'pt', 'it', 'fr', 'de', 'ru', 'zh', 'ja', 'ko'];

// Los idiomas viajan con la UI: <resources>/public/locales empaquetado, interfaz/dist/locales en dev. Se
// resuelve al usarlo (no al cargar el modulo) porque main.js fija RESOURCE_BASE al arrancar.
function rutaDeLocales(base) {
  return path.join(require('../core/static-root').staticRoot(base), 'locales');
}

// Antes de abrir la ventana principal solo se conoce el idioma del sistema (el elegido en la app vive en el renderer).
function idiomaDe(locale) {
  const base = String(locale || '').toLowerCase().split('-')[0];
  return IDIOMAS.includes(base) ? base : 'en';
}

const mb = (bytes) => `${Math.round(bytes / 1048576)} MB`;

/** Textos de la ventana de actualizacion, tomados de los mismos locales de la app (update.arranque.*). */
function cargarTextos(app, rutaLocales = rutaDeLocales()) {
  let a = {};
  try { a = JSON.parse(fs.readFileSync(path.join(rutaLocales, `${idiomaDe(app.getLocale())}.json`), 'utf8')).update.arranque || {}; } catch (_) { /* sin locale: textos vacios, la ventana sigue funcionando */ }
  return {
    titulo: (version) => (a.titulo || '').replace('{version}', version),
    descargando: (hecho, total, porcentaje) => `${(a.descargando || '').replace('{hecho}', mb(hecho)).replace('{total}', mb(total))} · ${porcentaje} %`,
    preparando: a.preparando || '',
  };
}

module.exports = { cargarTextos, idiomaDe, rutaDeLocales };
