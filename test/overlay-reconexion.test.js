const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const importar = (ruta) => import(pathToFileURL(path.join(__dirname, '..', ruta)).href);

test('con la app cerrada el overlay abierto en OBS no se vacia ni se recarga', async () => {
  const { iniciarReproduccionOverlay } = await importar('interfaz/compartido/acceso-reproduccion.js');
  const originales = { fetch: globalThis.fetch, setInterval: globalThis.setInterval };
  const recargas = [];
  let caida = false;
  let revisar;
  globalThis.fetch = async () => {
    if (caida) throw new Error('ECONNREFUSED');
    return { ok: true, json: async () => ({ pro: true, adquiridas: [], licencias: {}, cuenta: 'abc' }) };
  };
  globalThis.setInterval = (fn) => { revisar = fn; return 1; };
  globalThis.location = { href: 'http://localhost:3000/overlay-chat.html', replace: (url) => recargas.push(url) };
  globalThis.document = { body: { replaceChildren: () => recargas.push('vaciado') } };
  globalThis.window = { history: { replaceState() {} }, addEventListener() {} };
  try {
    await iniciarReproduccionOverlay(() => {});
    caida = true;
    await revisar();
    assert.deepEqual(recargas, []);
  } finally {
    Object.assign(globalThis, originales);
    delete globalThis.location;
    delete globalThis.document;
    delete globalThis.window;
  }
});

test('las capas de una escena conservan su identidad al reordenar o quitar otra', async () => {
  const { clavesDeCapas } = await importar('interfaz/compartido/claves-de-capas.js');
  const chat = '/overlay-chat.html?z=0';
  const gif = '/overlay-gif.html?src=a&z=1';
  const [claveChat, claveGif] = clavesDeCapas([chat, gif]);
  assert.deepEqual(clavesDeCapas(['/overlay-gif.html?src=a&z=0', '/overlay-chat.html?z=1']), [claveGif, claveChat]);
  assert.deepEqual(clavesDeCapas([gif]), [claveGif]);
  assert.equal(new Set(clavesDeCapas([gif, gif])).size, 2);
});
