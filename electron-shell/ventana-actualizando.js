'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow } = require('electron');

/** Ventana sin marco de "Instalando nueva version vX": va antes de la ventana principal. Devuelve { pintar, cerrar }. */
function abrirVentanaActualizando({ iconPath, titulo }) {
  const win = new BrowserWindow({
    width: 460, height: 230, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    center: true, show: false, backgroundColor: '#141414', icon: iconPath, title: 'TikLiveTTS',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const url = pathToFileURL(path.join(__dirname, 'actualizando.html'));
  url.searchParams.set('icono', pathToFileURL(iconPath).href);
  win.loadURL(url.href).then(() => {
    if (win.isDestroyed()) return;
    win.webContents.executeJavaScript(`document.getElementById('titulo').textContent = ${JSON.stringify(titulo)}`).catch(() => {});
    win.show();
  });
  return {
    pintar: (datos) => { if (!win.isDestroyed()) win.webContents.executeJavaScript(`window.pintar(${JSON.stringify(datos)})`).catch(() => {}); },
    cerrar: () => { if (!win.isDestroyed()) win.destroy(); },
  };
}

module.exports = { abrirVentanaActualizando };
