'use strict';

const path = require('path');
const http = require('http');
const fs = require('fs');
const { app, BrowserWindow } = require('electron');
const { openExternalSafe } = require('./open-external');
const { TITLEBAR_WINDOW_OPTIONS } = require('./titlebar');

// Lazy: el servidor publica el puerto elegido en process.env.PORT al arrancar (core/http-server.js).
const puertoActual = () => process.env.PORT || 3000;

function isAppUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname) && parsed.port === String(puertoActual());
  } catch (_) {
    return false;
  }
}

// Checkout de Polar (sandbox.polar.sh, buy.polar.sh, polar.sh, etc.) -> se
// abre en una ventana Electron propia en vez de mandarlo al navegador del
// sistema, para que el pago se sienta parte de la app.
function isPolarUrl(url) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === 'polar.sh' || hostname.endsWith('.polar.sh'));
  } catch (_) {
    return false;
  }
}

// Ventana de una temporada (Winter Season...): del tamano de la ventana de la app cuando no esta maximizada, centrada
// y con la barra de titulo propia (los botones nativos quedan sobre el cielo de la escena).
function opcionesVentanaTemporada(win, iconPath) {
  const { width, height } = win.getNormalBounds();
  return {
    width,
    height,
    minWidth: 900,
    minHeight: 600,
    center: true,
    title: 'TikLiveTTS',
    icon: iconPath,
    backgroundColor: '#060b1d',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 36 }, // sin bloque sobre la escena
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      preload: path.join(__dirname, '..', 'preload.js'),
    },
  };
}

function waitForServer(cb, onFailure, attempts = 0) {
  http.get(`http://127.0.0.1:${puertoActual()}/api/status`, (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => {
      try {
        const data = JSON.parse(body);
        if (res.statusCode === 200 && data.app === 'tiktok-tts') {
          cb();
          return;
        }
      } catch (_) { /* respuesta invalida, reintentar */ }
      retryWaitForServer(cb, onFailure, attempts);
    });
  }).on('error', () => {
    retryWaitForServer(cb, onFailure, attempts);
  });
}

function retryWaitForServer(cb, onFailure, attempts) {
  if (attempts < 30) {
    setTimeout(() => waitForServer(cb, onFailure, attempts + 1), 200);
  } else if (onFailure) {
    onFailure();
  }
}

// Solo en desarrollo: recarga la ventana cuando `vite build --watch` regenera interfaz/dist.
function watchFront(win) {
  // Se vigila interfaz/ (no dist/): Vite vacia dist al arrancar y el watcher sobre dist se perderia.
  const raiz = path.join(__dirname, '..', 'interfaz');
  let timer;
  try {
    const watcher = fs.watch(raiz, { recursive: true }, (_, archivo) => {
      if (!archivo || !archivo.replaceAll('\\', '/').startsWith('dist/')) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!win.isDestroyed()) win.webContents.reloadIgnoringCache(); }, 300);
    });
    win.on('closed', () => watcher.close());
  } catch { /* interfaz/ siempre existe; por si el SO no soporta recursive */ }
}

// Ventana de pago de Polar. Sin preload: es la pagina de un tercero, no expone el puente IPC de la app (electronAPI).
function opcionesVentanaPago(iconPath) {
  return {
    action: 'allow',
    overrideBrowserWindowOptions: {
      width: 900,
      height: 720,
      minWidth: 700,
      minHeight: 600,
      icon: iconPath,
      autoHideMenuBar: true,
      title: 'TikLiveTTS — Pago',
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true },
    },
  };
}

// Al llegar a la pagina de exito la cierra sola (el usuario ya vio "pago recibido"), y al cerrarse -por exito o porque el
// usuario la cerro sin pagar- avisa por el bus para que features/auth/ refresque la sesion ya, sin esperar el ciclo de 10 min.
function vigilarVentanaPago(childWindow, bus) {
  childWindow.webContents.on('did-navigate', (_event, navUrl) => {
    if (!navUrl.includes('/checkout/ok')) return;
    setTimeout(() => { if (!childWindow.isDestroyed()) childWindow.close(); }, 1500);
  });
  if (bus) childWindow.on('closed', () => bus.emit('auth:forzar-refresh'));
}

// La ventana de una temporada abre el pago de Polar (Coin Bank) con la misma politica que la principal: el pago en su ventana
// propia y cualquier otro enlace (YouTube, Discord de las misiones) en el navegador del sistema.
function manejarVentanasDePago(webContents, { iconPath, bus }) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isPolarUrl(url)) return opcionesVentanaPago(iconPath);
    openExternalSafe(url);
    return { action: 'deny' };
  });
  webContents.on('did-create-window', (childWindow, details) => {
    if (isPolarUrl(details.url)) vigilarVentanaPago(childWindow, bus);
  });
}

function createWindow({ iconPath, onClose, bus }) {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    icon: iconPath,
    title: 'TikLiveTTS',
    show: false,
    ...TITLEBAR_WINDOW_OPTIONS,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      preload: path.join(__dirname, '..', 'preload.js'),
    },
  });

  // Solo desarrollo: TEMPORADA_FORZADA=winter (npm run electron:winter) muestra la temporada fuera de sus fechas y
  // EVENTO_FORZADO=navidad (npm run electron:navidad) reproduce ese evento al abrir.
  const forzados = app.isPackaged ? [] : [['temporada', process.env.TEMPORADA_FORZADA], ['temporadaModo', process.env.TEMPORADA_MODO], ['evento', process.env.EVENTO_FORZADO], ['carta', process.env.CARTA_FORZADA]];
  const consulta = new URLSearchParams(forzados.filter(([, valor]) => valor)).toString();
  win.loadURL(`http://127.0.0.1:${puertoActual()}${consulta ? `/?${consulta}` : ''}`);
  win.removeMenu();
  if (!app.isPackaged) watchFront(win);

  // URLs localhost (overlays) y el checkout de Polar abren en una ventana
  // Electron nueva; el resto de URLs externas van al navegador del sistema.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url) && new URL(url).pathname === '/temporada.html') {
      return { action: 'allow', overrideBrowserWindowOptions: opcionesVentanaTemporada(win, iconPath) };
    }
    if (isAppUrl(url)) {
      const esChat = new URL(url).pathname === '/chat-ventana.html';
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: esChat ? 420 : 1100,
          height: esChat ? 720 : 800,
          minWidth: esChat ? 280 : 800,
          minHeight: esChat ? 320 : 600,
          title: esChat ? 'TikLiveTTS · Chat' : undefined,
          icon: iconPath,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            preload: path.join(__dirname, '..', 'preload.js'),
          },
        },
      };
    }
    if (isPolarUrl(url)) return opcionesVentanaPago(iconPath);
    openExternalSafe(url);
    return { action: 'deny' };
  });

  // Ventana de pago de Polar abierta desde la principal, o ventana de una temporada (que abre las suyas: ver abajo).
  win.webContents.on('did-create-window', (childWindow, details) => {
    if (isPolarUrl(details.url)) return vigilarVentanaPago(childWindow, bus);
    if (isAppUrl(details.url) && new URL(details.url).pathname === '/temporada.html') manejarVentanasDePago(childWindow.webContents, { iconPath, bus });
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });

  win.once('ready-to-show', () => win.show());

  // Close (X) -> onClose decide: apagar todo o esconder en la bandeja (closeToTray).
  win.on('close', (event) => onClose(event));

  return win;
}

function showMainWindow(win) {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
  }
}

module.exports = { createWindow, showMainWindow, waitForServer, isAppUrl, puertoActual };
