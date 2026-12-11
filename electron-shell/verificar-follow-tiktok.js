'use strict';

const { BrowserWindow, session } = require('electron');
const { tiktokSessionPartition } = require('../features/canales/tiktok/tiktok-session-partition');

const PERFIL = 'https://www.tiktok.com/@tiklivetts';
const INTERVALO_MS = 3000;

// `relation` viene en los datos de la propia pagina (0 = no lo sigue), asi no depende del idioma del boton.
// `alCargar` es lo que trajo la pagina; `ahora` la vuelve a pedir para ver un follow hecho sin recargar.
// `boton` solo se registra: es el diagnostico mientras se confirma el comportamiento con una cuenta real.
const LEER_PERFIL = `(async () => {
  const relacion = (doc) => {
    const datos = doc.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
    return datos ? JSON.parse(datos.textContent).__DEFAULT_SCOPE__['webapp.user-detail']?.userInfo?.user?.relation ?? null : null;
  };
  const html = await fetch(location.pathname, { credentials: 'include' }).then((r) => r.text());
  const boton = document.querySelector('[data-e2e="follow-button"]');
  return {
    ruta: location.pathname,
    alCargar: relacion(document),
    ahora: relacion(new DOMParser().parseFromString(html, 'text/html')),
    boton: boton && { texto: boton.innerText, etiqueta: boton.getAttribute('aria-label') },
  };
})()`;

const loSigue = (lectura) => lectura?.ruta === '/@tiklivetts' && (lectura.alCargar > 0 || lectura.ahora > 0);

/** Abre el perfil y resuelve true en cuanto la cuenta lo sigue, o false si se cierra la ventana antes. */
function esperarFollow(partition, logger) {
  const win = new BrowserWindow({
    width: 1000, height: 760, title: 'TikTok', autoHideMenuBar: true,
    webPreferences: { session: session.fromPartition(partition) },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(PERFIL).catch(() => { /* la ventana queda abierta: se puede recargar o cerrar */ });

  return new Promise((resolve) => {
    let ultima = '';
    const timer = setInterval(async () => {
      // Mientras navega no hay pagina que leer: se reintenta en el siguiente turno.
      const lectura = await win.webContents.executeJavaScript(LEER_PERFIL).catch(() => null);
      if (!lectura || win.isDestroyed()) return;
      const texto = JSON.stringify(lectura);
      if (texto !== ultima) {
        ultima = texto;
        logger.log('info', 'temporada', 'verificar-follow-tiktok.js', 'temporada.follow.lectura', `Perfil TikTok: ${texto}`, lectura);
      }
      if (loSigue(lectura)) {
        resolve(true);
        win.destroy();
      }
    }, INTERVALO_MS);
    win.on('closed', () => {
      clearInterval(timer);
      resolve(false);
    });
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
