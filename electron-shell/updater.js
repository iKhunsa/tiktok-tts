'use strict';

const { listarReleases, compararVersiones } = require('./github-releases');
const { descargarInstalador, ejecutarInstalador } = require('./instalar-version');
const { rolDeSesion } = require('./rol-de-sesion');
const { tagsPermitidos } = require('./tags-permitidos');
const { abrirIntento, marcarInstalando, cerrarIntento, props } = require('./intento-actualizacion');
const { causaDeError } = require('./causa-de-error');

// Logica propia en vez del mecanismo de "canales" de electron-updater: ese
// solo deja mirar UN canal fijo (latest.yml/beta.yml/...) a la vez, y acá
// necesitamos que el admin vea estable+beta+alpha sumados, el beta tester
// estable+beta, y el usuario normal solo estable — sin que subir una build
// alpha obligue a publicar tambien una beta o una estable.
// Busca, entre los releases reales de GitHub, el mas nuevo que el rol de
// esta cuenta puede ver y que ademas sea mas nuevo que la version actual.
async function buscarDisponible(bus, versionActual) {
  const permitidos = tagsPermitidos(rolDeSesion(bus));
  const releases = await listarReleases();
  const candidatas = releases
    .filter((r) => permitidos.includes(r.tag))
    .sort((a, b) => compararVersiones(b.version, a.version));
  const mejor = candidatas[0];
  if (mejor && compararVersiones(mejor.version, versionActual) > 0) return mejor;
  return null;
}

let _app = null;
let _bus = null;
let _logger = null;
let _getMainWindow = null;
let _getTray = null;
let _buildTrayMenu = null;
let _onPendingVersion = null;
let _disponible = null; // release encontrado, esperando confirmacion de descarga
let _abortController = null; // descarga en curso, para poder cancelarla
let _pendiente = null; // { destino, version } del instalador ya descargado

function sendUpdate(data) {
  const win = _getMainWindow && _getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send('update-event', data);
}

// Intento (version nueva de principio a fin) del flujo del banner. Sus eventos viajan por el bus; la
// telemetria los traduce a updates.* (features/telemetria/connectors/updates.js).
function intentoDe(version) {
  return abrirIntento(_app.getPath('userData'), { from: _app.getVersion(), to: version, mode: 'manual_banner' });
}

function emitirIntento(evento, intento, extra = {}) {
  _bus.emit(evento, { ...props(intento), ...extra, at: new Date().toISOString() });
}

// Solo BUSCA y avisa si hay algo nuevo -- nunca descarga sola. Bajar el
// instalador es una accion explicita del usuario (confirmarDescarga), tanto
// desde el chequeo automatico al arrancar como desde "Buscar actualizaciones".
async function chequear() {
  _bus.emit('update:check');
  sendUpdate({ type: 'checking' });

  let disponible;
  try {
    disponible = await buscarDisponible(_bus, _app.getVersion());
  } catch (err) {
    _bus.emit('update:error', { message: err.message });
    sendUpdate({ type: 'error', message: err.message });
    _logger.log(
      'warn', 'electron-shell', 'electron-shell/updater.js#chequear', 'electron_shell.updater.chequeo_fallido',
      `Fallo el chequeo de actualizaciones: ${err.message}`, { error: err.message }
    );
    return;
  }

  if (!disponible) { _disponible = null; sendUpdate({ type: 'not-available' }); return; }

  _disponible = disponible;
  const prerelease = disponible.tag !== null;
  const { intento, nuevo } = intentoDe(disponible.version);
  if (nuevo) emitirIntento('update:available', intento); // una vez por intento, no en cada arranque
  sendUpdate({ type: 'available', version: disponible.version, prerelease });
}

// El usuario confirmo "Descargar" en el modal -- recien ahi se baja el
// instalador de verdad.
async function confirmarDescarga() {
  if (!_disponible) return;
  const disponible = _disponible;
  const prerelease = disponible.tag !== null;

  const { intento } = intentoDe(disponible.version);
  emitirIntento('update:download-started', intento);
  _abortController = new AbortController();
  try {
    const destino = await descargarInstalador(_app, disponible.asset, (p) => {
      sendUpdate({ type: 'progress', version: disponible.version, percent: p.percent, transferred: p.transferido, total: p.total, bytesPerSecond: 0 });
    }, _abortController.signal);
    _abortController = null;
    _pendiente = { destino, version: disponible.version };
    _onPendingVersion(disponible.version);
    emitirIntento('update:downloaded', intento);

    // Reconstruye el menu de tray con el atajo de instalar — funciona
    // incluso si el preload/banner no esta disponible.
    const tray = _getTray();
    if (tray) tray.setContextMenu(_buildTrayMenu(disponible.version));

    sendUpdate({ type: 'ready', version: disponible.version, prerelease });
  } catch (err) {
    _abortController = null;
    if (err.name === 'AbortError') {
      emitirIntento('update:cancelled', intento, { cause: 'user_cancel' });
      cerrarIntento(_app.getPath('userData'));
      sendUpdate({ type: 'cancelled' });
      return;
    }
    const cause = causaDeError(err);
    emitirIntento('update:failed', intento, { cause });
    cerrarIntento(_app.getPath('userData'));
    _bus.emit('update:error', { ...props(intento), cause, message: err.message });
    sendUpdate({ type: 'error', message: err.message });
    _logger.log(
      'error', 'electron-shell', 'electron-shell/updater.js#confirmarDescarga', 'electron_shell.updater.error',
      `Error del auto-updater: ${err.message}`, { error: err.message, stack: err.stack }
    );
  }
}

function cancelarDescarga() {
  if (_abortController) _abortController.abort();
}

function setupAutoUpdater({ app, bus, logger, getMainWindow, getTray, buildTrayMenu, onPendingVersion }) {
  _app = app;
  _bus = bus;
  _logger = logger;
  _getMainWindow = getMainWindow;
  _getTray = getTray;
  _buildTrayMenu = buildTrayMenu;
  _onPendingVersion = onPendingVersion;

  // La actualizacion normal ocurre al abrir la app, sin preguntar (actualizar-al-arrancar.js). Este chequeo
  // es la salida de emergencia: si ese flujo no pudo instalar (fallo, pausa de 24 h), aqui se le pregunta al usuario.
  chequear().catch((err) => logger.log(
    'warn', 'electron-shell', 'electron-shell/updater.js#setupAutoUpdater', 'electron_shell.updater.chequeo_fallido',
    `Fallo el chequeo de actualizaciones: ${err.message}`, { error: err.message }
  ));
}

// Chequeo manual (botón "Buscar actualizaciones" de la UI) — mismo flujo que
// el automatico del arranque, re-evaluando el rol de cuenta por si cambio.
// Sin empaquetar no hubo setupAutoUpdater: se contesta a quien pregunto.
async function checkForUpdates(solicitante) {
  if (_bus) return chequear();
  solicitante.send('update-event', { type: 'not-available' });
}

// Silencioso + `--force-run` (ver instalar-version.js): el instalador
// reemplaza el .exe que esta corriendo ahora mismo, asi que no se puede
// esperar a que termine antes de cerrar — hay que soltar el archivo YA.
// `app.quit()` (no `app.relaunch()+app.exit()`: el instalador se relanza
// solo con `--force-run`, y relanzar desde aca competiria por el mismo
// archivo que el instalador todavia esta reemplazando).
async function installUpdate() {
  if (!_pendiente) return;
  const { intento } = intentoDe(_pendiente.version);
  sendUpdate({ type: 'installing', version: _pendiente.version });
  try {
    emitirIntento('update:install-started', intento);
    marcarInstalando(_app.getPath('userData')); // si al abrir seguimos en la version vieja, el instalador fallo
    ejecutarInstalador(_pendiente.destino);
  } catch (err) {
    emitirIntento('update:failed', intento, { cause: 'installer_launch' });
    cerrarIntento(_app.getPath('userData'));
    sendUpdate({ type: 'error', message: err.message });
    _logger.log(
      'error', 'electron-shell', 'electron-shell/updater.js#installUpdate', 'electron_shell.updater.instalacion_fallida',
      `Fallo al instalar la actualizacion: ${err.message}`, { error: err.message, stack: err.stack }
    );
    return;
  }
  _app.quit();
}

module.exports = { setupAutoUpdater, checkForUpdates, confirmarDescarga, cancelarDescarga, installUpdate };
