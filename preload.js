'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Map();

function on(channel, cb) {
  const wrapped = (...args) => cb(...args);
  ipcRenderer.on(channel, wrapped);
  listeners.set(cb, { channel, wrapped });
  return () => off(channel, cb);
}

function off(channel, cb) {
  const stored = listeners.get(cb);
  if (stored) {
    ipcRenderer.removeListener(stored.channel, stored.wrapped);
    listeners.delete(cb);
  }
}

// Eventos de telemetria/analytics que nacen en el renderer. El resto vive en el
// proceso principal o en server.js y no necesita este canal.
//  - tts:skipped / tts:queue-overflow → cola TTS (sin payload).
//  - ui:language-set → cambio de idioma de UI (payload: código de idioma).
//  - ui:discord-* → entradas a Discord (payload: origen). ui:view-opened, ui:overlay-copied,
//    ui:promo-*, ui:plans-opened, ui:news-opened, etc. → uso de secciones (payload: valor de lista cerrada,
//    la valida electron-shell/aptabase.js).
const MAX_PAYLOAD = 24; // mismo tope que electron-shell/ipc-bridge.js
const TRACKABLE_EVENTS = new Set([
  'tts:skipped', 'tts:queue-overflow', 'ui:language-set', 'ui:discord-opened', 'ui:discord-joined',
  'ui:view-opened', 'ui:overlay-copied', 'ui:promo-code-opened', 'ui:promo-code-copied', 'ui:promo-plans-clicked',
  'ui:tiktok-banner-clicked', 'ui:plans-opened', 'ui:news-opened', 'ui:donations-opened', 'ui:portalview-opened',
  'ui:tour-started', 'ui:event-fx-toggled', 'ui:soundpad-played',
]);

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  dimTitleBar: (modo) => ipcRenderer.send('titlebar:dim', modo === 'escena' ? modo : modo === true),
  authGoogle: () => ipcRenderer.invoke('auth:google'),
  authTwitch: () => ipcRenderer.invoke('auth:twitch'),
  authKick: () => ipcRenderer.invoke('auth:kick'),
  verificarFollowTiktok: () => ipcRenderer.invoke('temporada:follow-tiktok'),
  guardarWallpaper: (nombre) => ipcRenderer.invoke('temporada:guardar-wallpaper', nombre),
  trackEvent: (name, payload) => {
    if (!TRACKABLE_EVENTS.has(name)) return;
    // Solo se reenvía payload cuando es un string corto (idioma, origen, vista...).
    if (typeof payload === 'string') ipcRenderer.send('telemetry:track', name, payload.slice(0, MAX_PAYLOAD));
    else ipcRenderer.send('telemetry:track', name);
  },
  onMarkClip: (cb) => on('mark-clip', () => cb()),
  offMarkClip: (cb) => off('mark-clip', cb),
  onUpdateEvent: (cb) => on('update-event', (_e, data) => cb(data)),
  offUpdateEvent: (cb) => off('update-event', cb),
  installUpdate: () => ipcRenderer.send('install-update'),
  checkForUpdates: () => ipcRenderer.send('check-for-updates'),
  confirmUpdateDownload: () => ipcRenderer.send('confirm-update-download'),
  cancelUpdateDownload: () => ipcRenderer.send('cancel-update-download'),
  listRollbackVersions: () => ipcRenderer.invoke('rollback:list-versions'),
  rollbackToVersion: (version) => ipcRenderer.invoke('rollback:to-version', version),
  getOpenAtLogin: () => ipcRenderer.invoke('login-item:get'),
  setOpenAtLogin: (enabled) => ipcRenderer.invoke('login-item:set', enabled === true),
  registerTtsShortcut: (action, shortcut) => ipcRenderer.invoke('register-tts-shortcut', { action, shortcut }),
  onTtsShortcut: (cb) => on('tts-shortcut', (_e, action) => cb(action)),
  offTtsShortcut: (cb) => off('tts-shortcut', cb),
  registerSoundpadShortcut: (soundId, shortcut) => ipcRenderer.invoke('register-soundpad-shortcut', { soundId, shortcut }),
  unregisterSoundpadShortcut: (soundId) => ipcRenderer.invoke('unregister-soundpad-shortcut', soundId),
  registerSceneShortcut: (escenaId, shortcut) => ipcRenderer.invoke('register-scene-shortcut', { escenaId, shortcut }),
  unregisterSceneShortcut: (escenaId) => ipcRenderer.invoke('unregister-scene-shortcut', escenaId),
  onSceneShortcut: (cb) => on('scene-shortcut', (_e, escenaId) => cb(escenaId)),
  offSceneShortcut: (cb) => off('scene-shortcut', cb),
  onPlaySoundpad: (cb) => on('play-soundpad', (_e, d) => cb(d)),
  // .epik abiertos con doble clic: primero lo que llego antes de que la UI escuchara, despues en vivo.
  onEpikAbierto: (cb) => {
    const quitar = on('epik-abierto', (_e, resultado) => cb(resultado));
    ipcRenderer.invoke('epik:pendientes').then((lista) => lista.forEach(cb)).catch(() => {});
    return quitar;
  },
  offPlaySoundpad: (cb) => off('play-soundpad', cb),
  // Buscador de GIFs del editor de canvas: navegador de Portal View colocado en el rectangulo que pide la UI.
  gifBrowser: {
    open: (bounds, url, textos, modo) => ipcRenderer.invoke('gifbrowser:open', { bounds, url, textos, modo }),
    setBounds: (bounds) => ipcRenderer.invoke('gifbrowser:bounds', { bounds }),
    hide: () => ipcRenderer.invoke('gifbrowser:hide'),
    close: () => ipcRenderer.invoke('gifbrowser:close'),
    navigate: (input) => ipcRenderer.invoke('gifbrowser:navigate', { input }),
    back: () => ipcRenderer.invoke('gifbrowser:back'),
    forward: () => ipcRenderer.invoke('gifbrowser:forward'),
    reload: () => ipcRenderer.invoke('gifbrowser:reload'),
    getState: () => ipcRenderer.invoke('gifbrowser:state'),
    onState: (cb) => on('gifbrowser:state', (_e, state) => cb(state)),
    onImportado: (cb) => on('gifbrowser:importado', (_e, datos) => cb(datos)),
    onVolumen: (cb) => on('gifbrowser:volumen', (_e, datos) => cb(datos)),
  },
  portalView: {
    show: () => ipcRenderer.invoke('portal:show'),
    hide: () => ipcRenderer.invoke('portal:hide'),
    navigate: (tabId, input) => ipcRenderer.invoke('portal:navigate', { tabId, input }),
    newTab: (url) => ipcRenderer.invoke('portal:new-tab', { url }),
    closeTab: (tabId) => ipcRenderer.invoke('portal:close-tab', { tabId }),
    switchTab: (tabId) => ipcRenderer.invoke('portal:switch-tab', { tabId }),
    resizePanel: (widthPx) => ipcRenderer.invoke('portal:panel-resize', { widthPx }),
    setPanelWidth: (widthPx) => ipcRenderer.invoke('portal:set-panel-width', { widthPx }),
    goBack: (tabId) => ipcRenderer.invoke('portal:go-back', { tabId }),
    goForward: (tabId) => ipcRenderer.invoke('portal:go-forward', { tabId }),
    reload: (tabId) => ipcRenderer.invoke('portal:reload', { tabId }),
    addFavorite: (label, url, icon) => ipcRenderer.invoke('portal:add-favorite', { label, url, icon }),
    removeFavorite: (id) => ipcRenderer.invoke('portal:remove-favorite', { id }),
    editFavorite: (id, { label, url, icon }) => ipcRenderer.invoke('portal:edit-favorite', { id, label, url, icon }),
    toggleFavorite: (tabId) => ipcRenderer.invoke('portal:toggle-favorite', { tabId }),
    closeSession: () => ipcRenderer.invoke('portal:close-session'),
    onStateChanged: (cb) => on('portal:state-changed', (_e, state) => cb(state)),
    offStateChanged: (cb) => off('portal:state-changed', cb),
    onDownloadEvent: (cb) => on('portal:download-event', (_e, data) => cb(data)),
    offDownloadEvent: (cb) => off('portal:download-event', cb),
  },
});
