'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

function cargarConShell(openExternal) {
  const electron = require.resolve('electron');
  require.cache[electron] = { id: electron, filename: electron, loaded: true, exports: { shell: { openExternal } } };
  delete require.cache[require.resolve('../electron-shell/open-external')];
  delete require.cache[require.resolve('../electron-shell/oauth-loopback')];
  return require('../electron-shell/oauth-loopback').autenticarConLoopback;
}

const construirAuthUrl = (redirectUri) => `https://auth.example/?r=${redirectUri}`;

test('sin navegador predeterminado, el login se abre en Edge y termina bien', async () => {
  const abiertas = [];
  const autenticar = cargarConShell(async (url) => {
    abiertas.push(url);
    if (!url.startsWith('microsoft-edge:')) throw new Error('0x483');
    const redirect = new URL(url.replace('microsoft-edge:', '')).searchParams.get('r');
    fetch(`${redirect}/?code=abc`);
  });
  const { code } = await autenticar({ construirAuthUrl });
  assert.equal(code, 'abc');
  assert.equal(abiertas.length, 2);
});

test('si tampoco abre Edge, el login rechaza con SIN_NAVEGADOR', async () => {
  const autenticar = cargarConShell(async () => { throw new Error('0x483'); });
  await assert.rejects(autenticar({ construirAuthUrl }), /^Error: SIN_NAVEGADOR/);
});
