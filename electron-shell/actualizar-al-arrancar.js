'use strict';

const { listarReleases, compararVersiones } = require('./github-releases');
const { descargarInstalador, ejecutarInstalador } = require('./instalar-version');
const { rolDeSesion } = require('./rol-de-sesion');
const { tagsPermitidos } = require('./tags-permitidos');
const { decidirActualizacion, reconciliarEstado } = require('./decidir-actualizacion');
const { leerEstado, guardarEstado, actualizarEstado } = require('./estado-actualizacion');
const { abrirIntento, marcarInstalando, cerrarIntento, emitirEventos, props } = require('./intento-actualizacion');
const { causaDeError } = require('./causa-de-error');
const { cargarTextos } = require('./textos-actualizando');
const { limpiarInstaladores } = require('./limpiar-instaladores');

// Candado: el usuario normal NO recibe este flujo hasta que se decida abrirlo (basta con anadir 'user' aqui).
const ROLES_CON_ACTUALIZACION_AUTOMATICA = ['beta', 'admin'];
const ESPERA_RELEASES_MS = 4000; // GitHub lento o sin internet: se abre la app normal
const ESTANCAMIENTO_MS = 30000; // descarga sin recibir datos: se abre la app normal
const ESPERA_INSTALADOR_MS = 1200; // deja que el instalador abra su ventana antes de cerrar la nuestra

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function conTope(promesa, ms) {
  let temporizador;
  const tope = new Promise((_, reject) => { temporizador = setTimeout(() => reject(new Error('GitHub no respondio a tiempo')), ms); });
  return Promise.race([promesa, tope]).finally(() => clearTimeout(temporizador));
}

const masNuevaPermitida = (releases, rol) => releases
  .filter((r) => tagsPermitidos(rol).includes(r.tag))
  .sort((a, b) => compararVersiones(b.version, a.version))[0] || null;

/**
 * Primer paso del arranque: si hay una version nueva para el rol de la cuenta (estable; los testers
 * tambien beta/alpha), sin preguntar, la descarga (ventana "Instalando nueva
 * version vX") y lanza el instalador. Devuelve 'instalando' (la app debe terminar de cerrarse) o
 * 'continuar' (sin novedades, o algo fallo: se abre la app normal y se reintenta en el siguiente arranque).
 * `alError(mensaje)` avisa de un fallo (descarga, o instalador del arranque anterior que no actualizo): como la
 * telemetria aun no arranco, quien llama lo guarda y lo emite despues.
 */
async function actualizarAlArrancar({ app, bus, logger, iconPath, alError = () => {}, deps = {} }) {
  if (!app.isPackaged) return 'continuar';
  const rol = rolDeSesion(bus);
  if (!ROLES_CON_ACTUALIZACION_AUTOMATICA.includes(rol)) return 'continuar'; // sin red, sin archivos: nada cambia
  const d = {
    listarReleases, descargarInstalador, ejecutarInstalador, esperarInstalador: () => esperar(ESPERA_INSTALADOR_MS),
    abrirVentana: (opciones) => require('./ventana-actualizando').abrirVentanaActualizando(opciones),
    salir: () => app.exit(0), ahora: Date.now, ...deps,
  };

  const carpeta = app.getPath('userData');
  const previo = leerEstado(carpeta);
  const estado = reconciliarEstado(previo, app.getVersion(), d.ahora());
  guardarEstado(carpeta, estado);
  if (previo.intentando && estado.fallos > previo.fallos) alError(`el instalador de v${previo.intentando} no actualizo la app`);
  limpiarInstaladores(app); // los instaladores de versiones que ya no hacen falta ocupaban ~350 MB cada uno

  let release;
  try {
    release = masNuevaPermitida(await conTope(d.listarReleases(), ESPERA_RELEASES_MS), rol);
  } catch (err) {
    logger.log('debug', 'electron-shell', 'electron-shell/actualizar-al-arrancar.js#consulta', 'electron_shell.updater.arranque_sin_consulta',
      `No se pudo consultar GitHub al arrancar: ${err.message}`, { error: err.message });
    return 'continuar';
  }

  const decision = decidirActualizacion({ release, versionActual: app.getVersion(), estado, ahora: d.ahora() });
  if (!decision.instalar) return 'continuar';

  // Intento de esta version: sus eventos van al bus (la telemetria los guarda hasta arrancar) y, como
  // la app se va a cerrar para instalar, tambien a `pendientes` del estado: el arranque siguiente los envia.
  const { intento, nuevo } = abrirIntento(carpeta, { from: app.getVersion(), to: release.version, mode: 'auto_launch', ahora: d.ahora() });
  const eventos = [];
  const emitir = (nombre, extra = {}) => {
    const evento = { nombre, payload: { ...props(intento), ...extra, at: new Date(d.ahora()).toISOString() } };
    eventos.push(evento);
    emitirEventos(bus, [evento]);
  };
  const fallar = (err, causa) => {
    emitir('failed', { cause: causa || causaDeError(err) });
    cerrarIntento(carpeta);
    actualizarEstado(carpeta, { fallos: estado.fallos + 1, ultimoFallo: d.ahora(), intentando: null });
    alError(`fallo la descarga de v${release.version}: ${err.message}`);
    logger.log('warn', 'electron-shell', 'electron-shell/actualizar-al-arrancar.js#descarga', 'electron_shell.updater.arranque_fallido',
      `Fallo la actualizacion al arrancar (v${release.version}): ${err.message}`, { error: err.message, version: release.version });
  };

  if (nuevo) emitir('available');
  const textos = cargarTextos(app);
  const ventana = d.abrirVentana({ iconPath, titulo: textos.titulo(release.version) });
  let destino;
  try {
    emitir('download-started');
    destino = await d.descargarInstalador(app, release.asset, (p) => {
      ventana.pintar({ detalle: textos.descargando(p.transferido, p.total, p.percent), porcentaje: p.percent });
    }, undefined, { estancamientoMs: ESTANCAMIENTO_MS });
    emitir('downloaded');
    ventana.pintar({ detalle: textos.preparando, indeterminada: true });
  } catch (err) {
    ventana.cerrar();
    fallar(err);
    return 'continuar';
  }

  try {
    actualizarEstado(carpeta, { intentando: release.version });
    emitir('install-started');
    marcarInstalando(carpeta, eventos); // la app se cierra: estos eventos salen en el proximo arranque
    d.ejecutarInstalador(destino, { silencioso: false });
  } catch (err) {
    ventana.cerrar();
    fallar(err, 'installer_launch');
    return 'continuar';
  }

  await d.esperarInstalador();
  ventana.cerrar();
  d.salir();
  return 'instalando';
}

module.exports = { actualizarAlArrancar };
