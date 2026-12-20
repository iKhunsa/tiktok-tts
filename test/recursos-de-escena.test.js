const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const importar = (ruta) => import(pathToFileURL(path.join(__dirname, '..', ruta)).href);
const MODULO = 'interfaz/src/vistas/principal/overlays-catalogo/recursos-de-escena.js';
const ORIGEN = 'http://localhost:3000';

async function conServidor(responder, prueba) {
  const original = globalThis.fetch;
  const pedidas = [];
  globalThis.location = { origin: ORIGEN };
  globalThis.fetch = async (url, opciones) => { pedidas.push(String(url)); return responder(String(url), opciones); };
  try {
    await prueba(await importar(MODULO), pedidas);
  } finally {
    globalThis.fetch = original;
    delete globalThis.location;
  }
}

const json = (datos) => ({ ok: true, json: async () => datos, blob: async () => new Blob(['abc'], { type: 'audio/mpeg' }) });

test('el sonido y el GIF de una alerta viajan en el archivo y se suben a la biblioteca de quien importa', async () => {
  await conServidor((url) => json({ items: [{ src: url.startsWith('/api/sonidos') ? '/sonidos/nuevo.mp3' : '/gifs/nuevo.gif' }] }), async ({ adjuntosDeAlerta, traerRecursos }, pedidas) => {
    const ajustes = { sonidoAlerta: ORIGEN + '/sonidos/viejo.mp3', gifAlerta: 'https://media.example/x.gif' };
    const archivos = await adjuntosDeAlerta(ajustes);
    assert.equal(archivos.sonidoAlerta.datosBase64, 'YWJj');
    assert.deepEqual(archivos.gifAlerta, { tipo: 'enlace' });
    const traido = await traerRecursos(ajustes, archivos);
    assert.deepEqual(traido, { faltan: 0, ajustes: { sonidoAlerta: ORIGEN + '/sonidos/nuevo.mp3', gifAlerta: 'https://media.example/x.gif' } });
    assert.ok(pedidas.includes('/api/sonidos/subir'));
  });
});

test('lo que no se puede traer queda vacio y se cuenta, incluido el diseno .epik sin instalar', async () => {
  await conServidor(() => ({ ok: false, json: async () => ({}) }), async ({ traerRecursos }) => {
    const ajustes = { skin: 'epik:no-instalado', gifAlerta: ORIGEN + '/gifs/x.gif' };
    const traido = await traerRecursos(ajustes, { gifAlerta: { tipo: 'local', advertencia: 'archivo_no_encontrado' } });
    assert.equal(traido.faltan, 2);
    assert.equal(traido.ajustes.gifAlerta, '');
    assert.equal(ajustes.gifAlerta, ORIGEN + '/gifs/x.gif', 'no toca los ajustes de entrada');
  });
});

test('las escenas se ordenan por profundidad y, a igualdad, por llegada', async () => {
  const { ordenarPorZ } = await importar('interfaz/compartido/orden-z.js');
  const z = { a: 2, b: 0, c: 0 };
  assert.deepEqual(ordenarPorZ(['a', 'b', 'c'], (id) => z[id]), ['b', 'c', 'a']);
});
