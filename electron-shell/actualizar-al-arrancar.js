'use strict';

const { listarReleases, compararVersiones } = require('./github-releases');
const { descargarInstalador, ejecutarInstalador } = require('./instalar-version');
const { rolDeSesion } = require('./rol-de-sesion');
const { decidirActualizacion, reconciliarEstado } = require('./decidir-actualizacion');
const { leerEstado, guardarEstado } = require('./estado-actualizacion');
const { cargarTextos } = require('./textos-actualizando');

const ESPERA_RELEASES_MS = 4000; // GitHub lento o sin internet: se abre la app normal
const ESTANCAMIENTO_MS = 30000; // descarga sin recibir datos: se abre la app normal
const ESPERA_INSTALADOR_MS = 1200; // deja que el instalador abra su ventana antes de cerrar la nuestra

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function conTope(promesa, ms) {
  let temporizador;
  const tope = new Promise((_, reject) => { temporizador = setTimeout(() => reject(new Error('GitHub no respondio a tiempo')), ms); });
  return Promise.race([promesa, tope]).finally(() => clearTimeout(temporizador));
}

const estableMasNueva = (releases) => releases
  .filter((r) => r.tag === null)
  .sort((a, b) => compararVersiones(b.version, a.version))[0] || null;

/**
 * Primer paso del arranque: si hay una version estable nueva, la descarga (ventana "Instalando nueva
 * version vX") y lanza el instalador. Devuelve 'instalando' (la app debe terminar de cerrarse) o
 * 'continuar' (sin novedades, o algo fallo: se abre la app normal y se reintenta en el siguiente arranque).
 */
async function actualizarAlArrancar({ app, bus, logger, iconPath, deps = {} }) {
  if (!app.isPackaged) return 'continuar';
  const d = {
    listarReleases, descargarInstalador, ejecutarInstalador, esperarInstalador: () => esperar(ESPERA_INSTALADOR_MS),
    abrirVentana: (opciones) => require('./ventana-actualizando').abrirVentanaActualizando(opciones),
    salir: () => app.exit(0), ahora: Date.now, ...deps,
  };

  const carpeta = app.getPath('userData');
  const estado = reconciliarEstado(leerEstado(carpeta), app.getVersion(), d.ahora());
  guardarEstado(carpeta, estado);

  let release;
  try {
    release = estableMasNueva(await conTope(d.listarReleases(), ESPERA_RELEASES_MS));
  } catch (err) {
    logger.log('debug', 'electron-shell', 'electron-shell/actualizar-al-arrancar.js#consulta', 'electron_shell.updater.arranque_sin_consulta',
      `No se pudo consultar GitHub al arrancar: ${err.message}`, { error: err.message });
    return 'continuar';
  }

  const decision = decidirActualizacion({ rol: rolDeSesion(bus), release, versionActual: app.getVersion(), estado, ahora: d.ahora() });
  if (!decision.instalar) return 'continuar';

  const textos = cargarTextos(app);
  const ventana = d.abrirVentana({ iconPath, titulo: textos.titulo(release.version) });
  try {
    const destino = await d.descargarInstalador(app, release.asset, (p) => {
      ventana.pintar({ detalle: textos.descargando(p.transferido, p.total, p.percent), porcentaje: p.percent });
    }, undefined, { estancamientoMs: ESTANCAMIENTO_MS });
    ventana.pintar({ detalle: textos.preparando, indeterminada: true });
    guardarEstado(carpeta, { ...estado, intentando: release.version });
    d.ejecutarInstalador(destino, { silencioso: false });
  } catch (err) {
    ventana.cerrar();
    guardarEstado(carpeta, { fallos: estado.fallos + 1, ultimoFallo: d.ahora(), intentando: null });
    logger.log('warn', 'electron-shell', 'electron-shell/actualizar-al-arrancar.js#descarga', 'electron_shell.updater.arranque_fallido',
      `Fallo la actualizacion al arrancar (v${release.version}): ${err.message}`, { error: err.message, version: release.version });
    return 'continuar';
  }

  await d.esperarInstalador();
  ventana.cerrar();
  d.salir();
  return 'instalando';
}

module.exports = { actualizarAlArrancar };
