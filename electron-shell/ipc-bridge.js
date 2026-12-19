'use strict';

const { ipcMain } = require('electron');
const { registerUiohookShortcut, unregisterUiohookShortcut, isUiohookActive } = require('./uiohook');
const { TITLEBAR_OVERLAY, TITLEBAR_OVERLAY_DIMMED, TITLEBAR_OVERLAY_ESCENA } = require('./titlebar');
const { autenticarConGoogle } = require('./google-auth');
const { autenticarConTwitch } = require('./twitch-auth');
const { autenticarConKick } = require('./kick-auth');
const { conLogOAuth } = require('./log-oauth');
const { verificarFollowTiktok } = require('./verificar-follow-tiktok');
const { guardarWallpaper } = require('./guardar-wallpaper');

const FORBIDDEN_SHORTCUTS = new Set(['Alt+F4', 'Ctrl+C', 'Cmd+C', 'Ctrl+V', 'Cmd+V', 'Ctrl+Alt+Del', 'Ctrl+Shift+Esc', 'Cmd+Shift+Esc']);
const SPECIAL_PAUSE_SHORTCUTS = new Set(['MediaPlayPause', 'F8', 'F9', 'F10', 'F11', 'F12']);
const TTS_SHORTCUT_ACTIONS = new Set(['pause', 'skip', 'clear', 'musicPause', 'musicSkip']);
// Lista blanca por seguridad: el renderer no puede mandar cualquier nombre
// de evento al bus.
// Payload del renderer: un valor corto de lista cerrada (origen, vista...), que
// electron-shell/aptabase.js valida; el tope corta cualquier texto libre.
const MAX_PAYLOAD_RENDERER = 24;
const RENDERER_TELEMETRY_EVENTS = new Set([
  'tts:skipped', 'tts:queue-overflow', 'ui:language-set', 'ui:discord-opened', 'ui:discord-joined',
  'ui:view-opened', 'ui:overlay-copied', 'ui:promo-code-opened', 'ui:promo-code-copied', 'ui:promo-plans-clicked',
  'ui:tiktok-banner-clicked', 'ui:plans-opened', 'ui:news-opened', 'ui:donations-opened', 'ui:portalview-opened',
  'ui:tour-started', 'ui:event-fx-toggled', 'ui:soundpad-played', 'ui:onboarding-shown',
]);

function normalizeShortcut(shortcut) {
  if (!shortcut || typeof shortcut !== 'string') return '';
  return shortcut
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === 'control' || lower === 'ctrl') return 'Ctrl';
      if (lower === 'shift') return 'Shift';
      if (lower === 'cmdorctrl' || lower === 'commandorcontrol') return 'CommandOrControl';
      if (lower === 'cmd' || lower === 'command') return 'Cmd';
      if (lower === 'option' || lower === 'alt') return 'Alt';
      if (lower === 'arrowup') return 'Up';
      if (lower === 'arrowdown') return 'Down';
      if (lower === 'arrowleft') return 'Left';
      if (lower === 'arrowright') return 'Right';
      if (lower === 'mediaplaypause') return 'MediaPlayPause';
      if (/^f\d{1,2}$/i.test(part)) return part.toUpperCase();
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join('+');
}

function isValidShortcut(shortcut) {
  const normalized = normalizeShortcut(shortcut);
  if (!normalized || normalized.length > 50) return false;
  if (FORBIDDEN_SHORTCUTS.has(normalized)) return false;
  if (SPECIAL_PAUSE_SHORTCUTS.has(normalized)) return true;
  // Uno o mas modificadores (Ctrl+Shift+F5 incluido) y una sola tecla al final.
  return /^((Ctrl|CommandOrControl|Cmd|Alt|Shift|Super)\+)+([A-Z0-9]|F\d{1,2})$/i.test(normalized);
}

/**
 * Conecta de punta a punta los contratos de IPC dejados pendientes en las
 * Fases 9 (soundpad) y 11 (clips), mas los atajos de TTS y el puente de
 * telemetria del renderer.
 */
function attachIpcBridge({ app, bus, logger, getMainWindow, globalShortcut }) {
  ipcMain.handle('get-app-version', () => app.getVersion());

  // Pantallas de Cuenta (login/registro/vincular/borrar) y vincular
  // Twitch/Kick: abren el navegador externo + server loopback y devuelven
  // {code, codeVerifier?, redirectUri} para que el renderer lo mande al
  // endpoint que corresponda.
  ipcMain.handle('auth:google', () => conLogOAuth(logger, 'google', autenticarConGoogle));
  ipcMain.handle('auth:twitch', () => conLogOAuth(logger, 'twitch', autenticarConTwitch));
  ipcMain.handle('auth:kick', () => conLogOAuth(logger, 'kick', autenticarConKick));

  ipcMain.handle('temporada:follow-tiktok', () => verificarFollowTiktok(logger));
  ipcMain.handle('temporada:guardar-wallpaper', (_event, nombre) => guardarWallpaper(nombre, logger));

  ipcMain.on('titlebar:dim', (_event, modo) => {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    try { win.setTitleBarOverlay({ true: TITLEBAR_OVERLAY_DIMMED, escena: TITLEBAR_OVERLAY_ESCENA }[modo] || TITLEBAR_OVERLAY); } catch (_) { /* plataforma sin overlay: sin efecto */ }
  });

  // Arranque con Windows. Empaquetado: mismo nombre de valor (Run del registro)
  // que escribe la casilla del instalador (build/installer.nsh). En dev hay que
  // pasar la carpeta del proyecto como argumento (si no, arranca electron.exe
  // vacio) y otro nombre, para no pisar la entrada de la app instalada.
  const loginItem = () => (app.isPackaged
    ? { name: 'TikLiveTTS' }
    : { name: 'TikLiveTTS-dev', path: process.execPath, args: [app.getAppPath()] });
  ipcMain.handle('login-item:get', () => {
    const { path, args } = loginItem();
    return { available: true, enabled: app.getLoginItemSettings({ path, args }).executableWillLaunchAtLogin };
  });
  ipcMain.handle('login-item:set', (_event, enabled) => {
    app.setLoginItemSettings({ openAtLogin: enabled === true, ...loginItem() });
    return { ok: true };
  });

  ipcMain.on('install-update', () => {
    require('./updater').installUpdate();
  });

  ipcMain.on('check-for-updates', (event) => {
    require('./updater').checkForUpdates(event.sender);
  });

  ipcMain.on('confirm-update-download', () => {
    require('./updater').confirmarDescarga();
  });

  ipcMain.on('cancel-update-download', () => {
    require('./updater').cancelarDescarga();
  });

  ipcMain.handle('rollback:list-versions', () => require('./rollback').listarVersionesAnteriores(app));

  ipcMain.handle('rollback:to-version', (_event, version) => {
    const win = getMainWindow();
    const onProgress = (p) => {
      if (win && !win.isDestroyed()) win.webContents.send('update-event', { type: 'rollback-downloading', version, ...p });
    };
    return require('./rollback').rollbackAVersion(app, version, onProgress, bus)
      .then(() => ({ ok: true }))
      .catch((err) => {
        if (win && !win.isDestroyed()) win.webContents.send('update-event', { type: 'rollback-error', message: err.message });
        return { ok: false, error: err.message };
      });
  });

  ipcMain.on('telemetry:track', (_event, name, payload) => {
    if (!RENDERER_TELEMETRY_EVENTS.has(name)) return;
    bus.emit(name, typeof payload === 'string' ? payload.slice(0, MAX_PAYLOAD_RENDERER) : undefined);
  });

  // ── TTS shortcuts (pause / skip / clear) ────────────────────────────────
  const ttsShortcuts = new Map(); // action -> normalizedShortcut

  function unregisterTtsShortcut(action) {
    const prev = ttsShortcuts.get(action);
    if (!prev) return;
    if (isUiohookActive()) unregisterUiohookShortcut(`tts:${action}`);
    else { try { globalShortcut.unregister(prev); } catch (_) { /* best-effort */ } }
    ttsShortcuts.delete(action);
  }

  ipcMain.handle('register-tts-shortcut', (_event, { action, shortcut }) => {
    if (!TTS_SHORTCUT_ACTIONS.has(action)) return { ok: false, error: 'Accion desconocida' };
    if (!shortcut) {
      unregisterTtsShortcut(action);
      return { ok: true, shortcut: null };
    }
    const normalized = normalizeShortcut(shortcut);
    if (!isValidShortcut(normalized)) {
      logger.log(
        'warn', 'electron-shell', 'electron-shell/ipc-bridge.js#attachIpcBridge', 'electron_shell.shortcut.invalido',
        `Atajo TTS invalido o reservado rechazado: ${normalized}`, { action, shortcut: normalized }
      );
      return { ok: false, shortcut: normalized, error: 'Atajo invalido o reservado por el sistema' };
    }
    for (const [otherAction, otherShortcut] of ttsShortcuts) {
      if (otherAction !== action && otherShortcut === normalized) {
        return { ok: false, shortcut: normalized, error: 'conflict' };
      }
    }
    for (const sc of soundpadShortcuts.values()) {
      if (sc === normalized) return { ok: false, shortcut: normalized, error: 'conflict' };
    }
    if (normalizeShortcut('CommandOrControl+Shift+M') === normalized) return { ok: false, shortcut: normalized, error: 'conflict' };
    unregisterTtsShortcut(action);

    const callback = () => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) win.webContents.send('tts-shortcut', action);
    };

    // MediaPlayPause pasa por la API multimedia de Windows — funciona en
    // fullscreen sin uiohook. Se usa globalShortcut para esa tecla; uiohook
    // para el resto.
    const isMediaKey = normalized === 'MediaPlayPause';

    if (isUiohookActive() && !isMediaKey) {
      const ok = registerUiohookShortcut(`tts:${action}`, normalized, callback);
      if (!ok) return { ok: false, shortcut: normalized, error: 'Atajo no soportado. Prueba F8, Ctrl+F8 o MediaPlayPause.' };
      ttsShortcuts.set(action, normalized);
      return { ok: true, shortcut: normalized };
    }

    try {
      const registered = globalShortcut.register(normalized, callback);
      if (!registered || !globalShortcut.isRegistered(normalized)) {
        return { ok: false, shortcut: normalized, error: 'Windows no permitio registrar este atajo. Prueba F8 o MediaPlayPause.' };
      }
      ttsShortcuts.set(action, normalized);
      return { ok: true, shortcut: normalized };
    } catch (error) {
      logger.log(
        'warn', 'electron-shell', 'electron-shell/ipc-bridge.js#attachIpcBridge', 'electron_shell.shortcut.registro_fallido',
        `Fallo registrando atajo TTS (${action}): ${error.message}`, { action, error: error.message }
      );
      return { ok: false, shortcut: normalized, error: error.message };
    }
  });

  // ── Soundpad shortcuts — contrato de bus definido en sonido/soundpad/shortcuts.js (Fase 9) ──
  const soundpadShortcuts = new Map(); // soundId -> normalizedShortcut

  ipcMain.handle('register-soundpad-shortcut', (_event, { soundId, shortcut }) => {
    if (!soundId) return { ok: false, error: 'soundId requerido' };

    const prev = soundpadShortcuts.get(soundId);
    if (prev) {
      if (isUiohookActive()) unregisterUiohookShortcut(`soundpad:${soundId}`);
      else { try { globalShortcut.unregister(prev); } catch (_) { /* best-effort */ } }
      soundpadShortcuts.delete(soundId);
    }

    if (!shortcut) return { ok: true, shortcut: null };

    const normalized = normalizeShortcut(shortcut);
    if (!isValidShortcut(normalized)) return { ok: false, error: 'Atajo inválido o reservado por el sistema' };

    // Conflictos: contra otros sonidos, contra los atajos de TTS y contra el
    // atajo global de clip (Ctrl+Shift+M).
    for (const [otherId, sc] of soundpadShortcuts) {
      if (otherId !== soundId && sc === normalized) return { ok: false, error: 'conflict' };
    }
    for (const sc of ttsShortcuts.values()) {
      if (sc === normalized) return { ok: false, error: 'conflict' };
    }
    if (normalizeShortcut('CommandOrControl+Shift+M') === normalized) return { ok: false, error: 'conflict' };

    const playCallback = () => bus.emit('sonido:soundpad-reproducir', { soundId });

    if (isUiohookActive()) {
      const ok = registerUiohookShortcut(`soundpad:${soundId}`, normalized, playCallback);
      if (!ok) return { ok: false, error: 'Atajo no soportado por uiohook' };
    } else {
      try {
        const registered = globalShortcut.register(normalized, playCallback);
        if (!registered) return { ok: false, error: 'Windows no permitió registrar este atajo' };
      } catch (error) {
        return { ok: false, error: error.message };
      }
    }

    soundpadShortcuts.set(soundId, normalized);
    return { ok: true, shortcut: normalized };
  });

  ipcMain.handle('unregister-soundpad-shortcut', (_event, soundId) => {
    const prev = soundpadShortcuts.get(soundId);
    if (prev) {
      if (isUiohookActive()) unregisterUiohookShortcut(`soundpad:${soundId}`);
      else { try { globalShortcut.unregister(prev); } catch (_) { /* best-effort */ } }
      soundpadShortcuts.delete(soundId);
    }
    return { ok: true };
  });

  // ── Atajos por escena — cambian la "escena activa" para la URL dinámica de OBS ──
  const sceneShortcuts = new Map(); // escenaId -> normalizedShortcut

  const quitarAtajoDeEscena = (escenaId, atajo) => {
    if (isUiohookActive()) unregisterUiohookShortcut(`escena:${escenaId}`);
    else { try { globalShortcut.unregister(atajo); } catch (_) { /* best-effort */ } }
    sceneShortcuts.delete(escenaId);
  };

  // Registra `atajo` para la escena; devuelve null si quedo registrado o el motivo si no.
  const ponerAtajoDeEscena = (escenaId, atajo) => {
    const alActivar = () => {
      const win = getMainWindow();
      const entregado = !!win && !win.isDestroyed();
      if (entregado) win.webContents.send('scene-shortcut', escenaId);
      logger?.log(entregado ? 'info' : 'warn', 'electron-shell', 'electron-shell/ipc-bridge.js#scene-shortcut', 'electron_shell.atajo_escena.activado', entregado ? 'Atajo de escena activado' : 'Atajo de escena activado sin ventana principal', { escenaId, shortcut: atajo, entregado });
    };
    if (isUiohookActive()) return registerUiohookShortcut(`escena:${escenaId}`, atajo, alActivar) ? null : 'Atajo no soportado por uiohook';
    try { return globalShortcut.register(atajo, alActivar) ? null : 'Windows no permitió registrar este atajo'; } catch (error) { return error.message; }
  };

  ipcMain.handle('register-scene-shortcut', (_event, { escenaId, shortcut }) => {
    if (!escenaId) return { ok: false, error: 'escenaId requerido' };
    const fallo = (error) => {
      logger?.log('warn', 'electron-shell', 'electron-shell/ipc-bridge.js#register-scene-shortcut', 'electron_shell.atajo_escena.no_registrado', `Atajo de escena no registrado: ${error}`, { escenaId, shortcut, error });
      return { ok: false, error };
    };

    const anterior = sceneShortcuts.get(escenaId);
    if (!shortcut) {
      if (anterior) quitarAtajoDeEscena(escenaId, anterior);
      return { ok: true, shortcut: null };
    }

    // Todo lo que puede fallar se comprueba ANTES de tocar el atajo anterior: un cambio rechazado lo deja funcionando.
    const normalized = normalizeShortcut(shortcut);
    if (!isValidShortcut(normalized)) return fallo('Atajo inválido o reservado por el sistema');

    // Conflictos: contra otras escenas, sonidos, atajos de TTS y el atajo global de clip.
    for (const [otherId, sc] of sceneShortcuts) {
      if (otherId !== escenaId && sc === normalized) return fallo('conflict');
    }
    for (const sc of soundpadShortcuts.values()) {
      if (sc === normalized) return fallo('conflict');
    }
    for (const sc of ttsShortcuts.values()) {
      if (sc === normalized) return fallo('conflict');
    }
    if (normalizeShortcut('CommandOrControl+Shift+M') === normalized) return fallo('conflict');

    // El nuevo se registra primero; con uiohook reemplaza al anterior (mismo id), con globalShortcut el anterior se suelta despues.
    if (anterior !== normalized || isUiohookActive()) {
      const error = ponerAtajoDeEscena(escenaId, normalized);
      if (error) return fallo(error);
      if (anterior && anterior !== normalized && !isUiohookActive()) {
        try { globalShortcut.unregister(anterior); } catch (_) { /* best-effort */ }
      }
    }

    sceneShortcuts.set(escenaId, normalized);
    logger?.log('info', 'electron-shell', 'electron-shell/ipc-bridge.js#register-scene-shortcut', 'electron_shell.atajo_escena.registrado', 'Atajo de escena registrado', { escenaId, shortcut: normalized, uiohook: isUiohookActive() });
    return { ok: true, shortcut: normalized };
  });

  ipcMain.handle('unregister-scene-shortcut', (_event, escenaId) => {
    const prev = sceneShortcuts.get(escenaId);
    if (prev) {
      if (isUiohookActive()) unregisterUiohookShortcut(`escena:${escenaId}`);
      else { try { globalShortcut.unregister(prev); } catch (_) { /* best-effort */ } }
      sceneShortcuts.delete(escenaId);
    }
    return { ok: true };
  });

  return {
    unregisterAllTtsShortcuts: () => { for (const action of ttsShortcuts.keys()) unregisterTtsShortcut(action); },
    clearSoundpadShortcuts: () => {
      for (const [soundId, sc] of soundpadShortcuts) {
        if (isUiohookActive()) unregisterUiohookShortcut(`soundpad:${soundId}`);
        else { try { globalShortcut.unregister(sc); } catch (_) { /* best-effort */ } }
      }
      soundpadShortcuts.clear();
    },
    clearSceneShortcuts: () => {
      for (const [escenaId, sc] of sceneShortcuts) {
        if (isUiohookActive()) unregisterUiohookShortcut(`escena:${escenaId}`);
        else { try { globalShortcut.unregister(sc); } catch (_) { /* best-effort */ } }
      }
      sceneShortcuts.clear();
    },
  };
}

module.exports = { attachIpcBridge, normalizeShortcut, isValidShortcut };
