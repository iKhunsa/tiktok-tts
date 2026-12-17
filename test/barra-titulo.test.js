'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

const front = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'interfaz', 'src', rel)).href);

test('historial: atrás/adelante y descarte del adelante al visitar algo nuevo', async () => {
  const { crearHistorialVistas } = await front('nucleo/estado/historial-vistas.js');
  const h = crearHistorialVistas();
  h.registrar('chat'); h.registrar('overlays'); h.registrar('clips');
  assert.equal(h.retroceder(), 'overlays');
  assert.equal(h.puedeAvanzar(), true);
  h.registrar('bot'); // descarta 'clips'
  assert.equal(h.puedeAvanzar(), false);
  assert.equal(h.retroceder(), 'overlays');
  assert.equal(h.retroceder(), 'chat');
  assert.equal(h.retroceder(), null);
  assert.equal(h.puedeRetroceder(), false);
});

test('novedades: expandido 4 días desde la primera vez que se ve la versión', async () => {
  const { novedadVigente } = await front('vistas/principal/novedades/vigencia.js');
  const valores = new Map();
  const storage = { getItem: (k) => valores.get(k) ?? null, setItem: (k, v) => valores.set(k, v) };
  const dia = 24 * 60 * 60 * 1000;
  assert.equal(novedadVigente('1.0.0', 0, storage), true);
  assert.equal(novedadVigente('1.0.0', 3 * dia, storage), true);
  assert.equal(novedadVigente('1.0.0', 4 * dia, storage), false);
  assert.equal(novedadVigente('1.1.0', 5 * dia, storage), true); // versión nueva reinicia el plazo
});

test('novedades: solo una version distinta de la guardada cuenta como "recien actualizada" (una instalacion nueva no)', async () => {
  const { novedadVigente, versionActualizada } = await front('vistas/principal/novedades/vigencia.js');
  const valores = new Map();
  const storage = { getItem: (k) => valores.get(k) ?? null, setItem: (k, v) => valores.set(k, v) };
  assert.equal(versionActualizada('1.0.0', storage), false); // instalacion nueva: nada guardado
  novedadVigente('1.0.0', 0, storage);
  assert.equal(versionActualizada('1.0.0', storage), false); // misma version
  assert.equal(versionActualizada('1.1.0', storage), true); // se actualizo
});

test('changelog: parsea versiones, secciones y viñetas multilínea del CHANGELOG real', async () => {
  const { parsearChangelog } = await front('vistas/principal/novedades/parse-changelog.js');
  const versiones = parsearChangelog(fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8'));
  assert.ok(versiones.length > 10);
  assert.ok(versiones.every((v) => v.version && v.secciones.every((s) => s.items.length > 0)));
  const experimento = versiones.find((v) => v.version === '1.9.3').secciones.flatMap((s) => s.items)[0];
  assert.match(experimento, /^\*\*Experimento.*sigue en observación\.$/); // une las líneas de continuación
});

test('changelog: cada traducción de changelog/ trae la última versión del CHANGELOG con sus mismas secciones', async () => {
  const { parsearChangelog } = await front('vistas/principal/novedades/parse-changelog.js');
  const [ultima] = parsearChangelog(fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8'));
  const dir = path.join(__dirname, '..', 'changelog');
  for (const archivo of fs.readdirSync(dir)) {
    const [version] = parsearChangelog(fs.readFileSync(path.join(dir, archivo), 'utf8'));
    assert.equal(version.version, ultima.version, archivo);
    assert.deepEqual(version.secciones.map((s) => s.items.length), ultima.secciones.map((s) => s.items.length), archivo);
    // "Videos de YouTube" es la unica seccion que queda sin traducir a
    // proposito (son links, no texto); si ESTA version la trae, tiene que
    // ser siempre la ultima y quedar identica en los 10 idiomas. Si esta
    // version no la trae (como 1.12.0), no hay nada que comparar aca.
    if (ultima.secciones.at(-1).titulo === 'Videos de YouTube') {
      assert.equal(version.secciones.at(-1).titulo, 'Videos de YouTube', archivo);
    }
  }
});
