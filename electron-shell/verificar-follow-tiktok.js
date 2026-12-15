const { BrowserWindow, session } = require('electron');
const { tiktokSessionPartition } = require('../features/canales/tiktok/tiktok-session-partition');
const { PERFIL_RUTA, esPerfilDelCanal, loSigue, esFollowExitoso } = require('../features/temporada/follow-tiktok');

const PERFIL = `https://www.tiktok.com${PERFIL_RUTA}`;
const INTERVALO_MS = 2000;
const ESPERA_MAXIMA_MS = 10 * 60 * 1000;
const LECTURAS_SIN_DATO_PARA_ACEPTAR = 2;
const URLS_FOLLOW = ['*://*.tiktok.com/api/commit/follow/user/*'];

// `boton` solo se registra: diagnostico mientras se confirma el comportamiento con cuentas reales.
const LEER_PERFIL = `(() => {
  const datos = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
  const usuario = datos ? JSON.parse(datos.textContent).__DEFAULT_SCOPE__['webapp.user-detail']?.userInfo?.user : null;
  const boton = document.querySelector('[data-e2e="follow-button"]');
  return {
    ruta: location.pathname,
    userId: usuario?.id ?? null,
    relacion: usuario?.relation ?? null,
    boton: boton && { texto: boton.innerText, etiqueta: boton.getAttribute('aria-label') },
  };
})()`;

function abrirVentanaPerfil(partition) {
  const win = new BrowserWindow({
    width: 1000, height: 760, title: 'TikTok', autoHideMenuBar: true,
    webPreferences: { session: session.fromPartition(partition) },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(PERFIL).catch(() => { /* la ventana queda abierta: se puede recargar o cerrar */ });
  return win;
}

/**
 * Abre el perfil y resuelve true en cuanto la cuenta lo sigue, o false si se cierra la ventana (o se agota la espera).
 * Dos señales: al abrir, si ya lo seguia (`relacion`); y la llamada de red que ejecuta el follow, que se confirma
 * recargando la pagina para leer la relacion real. Si tras recargar TikTok no entrega el dato, vale la llamada de red.
 */
function esperarFollow(partition, logger) {
  const win = abrirVentanaPerfil(partition);
  const sesionTiktok = win.webContents.session;

  return new Promise((resolve) => {
    let ultima = '';
    let userId = null;
    let lecturasTrasFollow = null; // null = aun no se vio el follow por red
    let terminado = false;

    const terminar = (resultado) => {
      if (terminado) return;
      terminado = true;
      clearInterval(timer);
      clearTimeout(limite);
      sesionTiktok.webRequest.onCompleted(null);
      if (!win.isDestroyed()) win.destroy();
      resolve(resultado);
    };

    sesionTiktok.webRequest.onCompleted({ urls: URLS_FOLLOW }, (detalles) => {
      logger.log('info', 'temporada', 'verificar-follow-tiktok.js', 'temporada.follow.red', `Follow por red: ${detalles.statusCode}`, { url: detalles.url, statusCode: detalles.statusCode });
      if (lecturasTrasFollow !== null || !esFollowExitoso(detalles, userId)) return;
      lecturasTrasFollow = 0;
      if (!win.isDestroyed()) win.webContents.reload();
    });

    const revisar = async () => {
      // Mientras navega no hay pagina que leer: se reintenta en el siguiente turno.
      const lectura = await win.webContents.executeJavaScript(LEER_PERFIL).catch(() => null);
      if (terminado || !lectura || win.isDestroyed()) return;
      if (esPerfilDelCanal(lectura)) userId = lectura.userId ?? userId;
      const texto = JSON.stringify(lectura);
      if (texto !== ultima) {
        ultima = texto;
        logger.log('info', 'temporada', 'verificar-follow-tiktok.js', 'temporada.follow.lectura', `Perfil TikTok: ${texto}`, lectura);
      }
      if (lecturasTrasFollow !== null && esPerfilDelCanal(lectura)) lecturasTrasFollow += 1;
      const sinDato = lecturasTrasFollow >= LECTURAS_SIN_DATO_PARA_ACEPTAR && lectura.relacion === null;
      if (loSigue(lectura) || sinDato) terminar(true);
    };

    const timer = setInterval(revisar, INTERVALO_MS);
    const limite = setTimeout(() => terminar(false), ESPERA_MAXIMA_MS);
    win.on('closed', () => terminar(false));
  });
}

let enCurso = null;

/** Mision M01 de Winter Season: inicia sesion en TikTok si hace falta y comprueba que se siga a @tiklivetts. */
function verificarFollowTiktok(logger) {
  const verificar = async () => {
    const { hasTikTokSession, openTikTokLoginWindow } = require('@tiklivetts/tiktok-live-client');
    const partition = tiktokSessionPartition();
    if (!await hasTikTokSession(partition)) {
      const { loggedIn } = await openTikTokLoginWindow({ partition });
      if (!loggedIn) return false;
    }
    return esperarFollow(partition, logger);
  };
  enCurso ??= verificar().finally(() => { enCurso = null; });
  return enCurso;
}

module.exports = { verificarFollowTiktok };
