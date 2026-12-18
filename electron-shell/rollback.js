'use strict';

const { listarReleases, compararVersiones } = require('./github-releases');
const { descargarInstalador, ejecutarInstalador } = require('./instalar-version');
const { rolDeSesion } = require('./rol-de-sesion');
const { tagsPermitidos } = require('./tags-permitidos');
const crypto = require('crypto');
const { leerEstado, guardarEstado } = require('./estado-actualizacion');
const { canalDeVersion } = require('./canal-de-version');

async function listarVersionesAnteriores(app) {
  const releases = await listarReleases();
  const actual = app.getVersion();
  return releases
    .filter((r) => compararVersiones(r.version, actual) < 0)
    .sort((a, b) => compararVersiones(b.version, a.version));
}

// Tras volver atras, la actualizacion automatica no debe reinstalar enseguida lo que el usuario acaba de
// dejar: se fija hasta la version mas nueva que su rol ve ahora; una posterior si se instala sola.
function fijarVersionDejada(app, bus, releases) {
  const permitidas = tagsPermitidos(rolDeSesion(bus));
  const masNueva = releases.filter((r) => permitidas.includes(r.tag)).sort((a, b) => compararVersiones(b.version, a.version))[0];
  const carpeta = app.getPath('userData');
  guardarEstado(carpeta, { ...leerEstado(carpeta), omitirHasta: masNueva ? masNueva.version : app.getVersion() });
}

async function rollbackAVersion(app, version, onProgress, bus) {
  const releases = await listarReleases();
  const objetivo = releases.find((r) => r.version === version && compararVersiones(r.version, app.getVersion()) < 0);
  if (!objetivo) throw new Error('version_no_encontrada');

  const destino = await descargarInstalador(app, objetivo.asset, onProgress);
  if (bus) {
    fijarVersionDejada(app, bus, releases);
    // Volver atras no es un intento de actualizacion (la version baja): se anota como un evento propio.
    // La app se cierra enseguida, y su cierre normal envia la cola.
    bus.emit('update:rolled-back', {
      attempt_id: crypto.randomUUID(), from: app.getVersion(), to: objetivo.version,
      channel: canalDeVersion(objetivo.version), mode: 'rollback', at: new Date().toISOString(),
    });
  }
  // Mismo motivo que en updater.js#installUpdate: no se espera al instalador
  // (necesita que soltemos el .exe) y no hace falta `app.relaunch()` -- el
  // instalador se reabre solo con `--force-run` (ver instalar-version.js).
  ejecutarInstalador(destino);
  app.quit();
}

module.exports = { listarVersionesAnteriores, rollbackAVersion };
