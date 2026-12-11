'use strict';

const { tiktokSessionPartition } = require('./tiktok-session-partition');

const CHANNEL_URL = 'https://www.tiktok.com/@tiklivetts';

// Script corrido DENTRO de la pagina de TikTok (webContents.executeJavaScript).
// OJO: selector sin confirmar contra una sesion real -- es el unico punto a
// ajustar si TikTok cambia el markup del boton de seguir, o si el selector
// esta directamente mal (nunca lo pude probar con una cuenta real). Ante
// cualquier duda devuelve null, y checkFollowTikTok lo trata como "no se
// pudo confirmar" (nunca completa la mision sola por las dudas, al reves
// de M02/M03 que son honor system a proposito).
const CHECK_SCRIPT = `(function () {
  var boton = document.querySelector('[data-e2e="follow-button"]');
  if (!boton) return null;
  var texto = (boton.textContent || '').trim().toLowerCase();
  if (/siguiendo|following/.test(texto)) return true;
  if (/seguir|follow/.test(texto)) return false;
  return null;
})();`;

/**
 * Abre una ventana VISIBLE sobre la particion de TikTok de la cuenta activa
 * de la app (misma que usa el login/el live, ver tiktok-session-partition.js)
 * con el perfil oficial de TikLiveTTS. Si el usuario no esta logueado,
 * TikTok lo manda solo a /login DENTRO de esta misma ventana -- no hace
 * falta logica de login aparte, el regreso al perfil dispara el chequeo
 * igual. Nunca rechaza: null/false/cierre manual de la ventana = no
 * completada (fail-closed: a diferencia de M02/M03, aca SI importa no
 * regalar la mision si no se pudo confirmar nada).
 *
 * `BrowserWindow`/`session` son inyectables para testear sin Electron real.
 */
function checkFollowTikTok({ partition = tiktokSessionPartition(), BrowserWindow, session } = {}) {
  const electron = BrowserWindow && session ? { BrowserWindow, session } : require('electron');
  return new Promise((resolve) => {
    const ses = electron.session.fromPartition(partition);
    const win = new electron.BrowserWindow({
      width: 480, height: 760, title: 'TikTok', autoHideMenuBar: true, webPreferences: { session: ses },
    });
    let done = false;
    const finish = (siguiendo) => {
      if (done) return;
      done = true;
      if (!win.isDestroyed()) win.destroy();
      resolve(siguiendo === true);
    };
    win.webContents.on('did-finish-load', () => {
      if (!win.webContents.getURL().includes('tiktok.com/@tiklivetts')) return; // redirigido a /login: esperar a que vuelva solo
      win.webContents.executeJavaScript(CHECK_SCRIPT).then((siguiendo) => {
        if (siguiendo !== null) finish(siguiendo);
      }).catch(() => {});
    });
    win.on('closed', () => finish(false));
    win.loadURL(CHANNEL_URL).catch(() => finish(false));
  });
}

module.exports = { checkFollowTikTok, CHECK_SCRIPT, CHANNEL_URL };
