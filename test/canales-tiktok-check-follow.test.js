'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

// check-follow.js hace `require('electron')` perezoso SOLO cuando no se le
// inyecta BrowserWindow/session (ver firma de checkFollowTikTok) -- por eso
// estos tests pasan sus propios fakes en vez de stubear require.cache,
// a diferencia de atajos-escena.test.js (que si necesita stubear electron
// porque uiohook.js lo requiere arriba del archivo, sin alternativa).

delete require.cache[require.resolve('../features/canales/tiktok/check-follow')];
const { checkFollowTikTok, CHANNEL_URL } = require('../features/canales/tiktok/check-follow');

function fakeElectron({ urlFinal = CHANNEL_URL, resultadoScript = true, dispararCierre = false } = {}) {
  const webContents = Object.assign(new EventEmitter(), {
    getURL: () => urlFinal,
    executeJavaScript: async () => resultadoScript,
  });
  let destruida = false;
  const win = Object.assign(new EventEmitter(), {
    webContents,
    isDestroyed: () => destruida,
    destroy() { destruida = true; },
    // checkFollowTikTok llama esto SINCRONICO al construir la ventana -- tiene
    // que estar definido desde el arranque, no agregado despues.
    loadURL: async () => {
      if (dispararCierre) { win.emit('closed'); return; }
      setTimeout(() => webContents.emit('did-finish-load'), 0);
    },
  });
  const BrowserWindow = function () { return win; };
  const session = { fromPartition: () => ({}) };
  return { BrowserWindow, session, win };
}

test('siguiendo=true: resuelve true y destruye la ventana', async () => {
  const { BrowserWindow, session, win } = fakeElectron({ resultadoScript: true });
  const promesa = checkFollowTikTok({ partition: 'x', BrowserWindow, session });
  assert.equal(await promesa, true);
  assert.ok(win.isDestroyed());
});

test('no sigue (boton dice "Seguir"): resuelve false', async () => {
  const { BrowserWindow, session } = fakeElectron({ resultadoScript: false });
  assert.equal(await checkFollowTikTok({ partition: 'x', BrowserWindow, session }), false);
});

test('selector no encontrado (script devuelve null): no decide, el cierre de la ventana resuelve false', async () => {
  const { BrowserWindow, session, win } = fakeElectron({ resultadoScript: null });
  const promesa = checkFollowTikTok({ partition: 'x', BrowserWindow, session });
  await new Promise((r) => setTimeout(r, 0)); // deja correr did-finish-load (null -> no resuelve)
  win.emit('closed');
  assert.equal(await promesa, false);
});

test('el usuario cierra la ventana sin confirmar nada: resuelve false (fail-closed)', async () => {
  const { BrowserWindow, session } = fakeElectron({ dispararCierre: true });
  assert.equal(await checkFollowTikTok({ partition: 'x', BrowserWindow, session }), false);
});

test('did-finish-load en una URL que no es el perfil (ej. /login) no dispara el chequeo', async () => {
  const { BrowserWindow, session, win } = fakeElectron({ urlFinal: 'https://www.tiktok.com/login', resultadoScript: true });
  const promesa = checkFollowTikTok({ partition: 'x', BrowserWindow, session });
  await new Promise((r) => setTimeout(r, 0));
  win.emit('closed'); // nunca volvio al perfil: se cierra sin confirmar
  assert.equal(await promesa, false);
});
