'use strict';

// electron-shell: actualizacion obligatoria al abrir la app (usuarios estables), con sus salvaguardas.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { decidirActualizacion, reconciliarEstado, PAUSA_MS } = require('../electron-shell/decidir-actualizacion');
const { actualizarAlArrancar } = require('../electron-shell/actualizar-al-arrancar');
const { descargarInstalador } = require('../electron-shell/instalar-version');
const { idiomaDe } = require('../electron-shell/textos-actualizando');

const estable = (version) => ({ version, tag: null, asset: { name: `Setup-${version}.exe`, size: 4, browser_download_url: 'x' } });
const limpio = { fallos: 0, ultimoFallo: 0, intentando: null };

test('decidir: solo usuarios normales, solo estables mas nuevas, y pausa de 24 h tras 2 fallos', () => {
  const base = { rol: 'user', release: estable('1.1.0'), versionActual: '1.0.0', estado: limpio, ahora: 1e12 };
  assert.equal(decidirActualizacion(base).instalar, true);
  assert.equal(decidirActualizacion({ ...base, rol: 'beta' }).motivo, 'rol');
  assert.equal(decidirActualizacion({ ...base, release: { ...estable('1.1.0'), tag: 'beta' } }).motivo, 'sin_estable');
  assert.equal(decidirActualizacion({ ...base, versionActual: '1.1.0' }).motivo, 'al_dia');
  const fallado = { fallos: 2, ultimoFallo: base.ahora - 1000, intentando: null };
  assert.equal(decidirActualizacion({ ...base, estado: fallado }).motivo, 'pausa');
  assert.equal(decidirActualizacion({ ...base, estado: fallado, ahora: base.ahora + PAUSA_MS }).instalar, true);
});

test('reconciliar: instalada = se limpia; sigue en la vieja = cuenta un fallo', () => {
  const intento = { ...limpio, fallos: 1, intentando: '1.1.0' };
  assert.deepEqual(reconciliarEstado(intento, '1.1.0', 5), limpio);
  assert.deepEqual(reconciliarEstado(intento, '1.0.0', 5), { fallos: 2, ultimoFallo: 5, intentando: null });
  assert.equal(reconciliarEstado(limpio, '1.0.0', 5), limpio);
});

function entorno({ releases, descarga, rol = 'user' }) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
  const llamadas = { instalador: [], salir: 0, ventana: [] };
  const app = { isPackaged: true, getVersion: () => '1.0.0', getPath: () => carpeta, getLocale: () => 'es-419' };
  const bus = { emit: (ev, cb) => { if (ev === 'auth:get') cb({ user: { rolCanal: rol } }); } };
  const logger = { log() {} };
  const deps = {
    listarReleases: async () => releases,
    descargarInstalador: descarga || (async () => 'tmp/Setup.exe'),
    ejecutarInstalador: (destino, opciones) => llamadas.instalador.push({ destino, opciones }),
    esperarInstalador: async () => {}, salir: () => { llamadas.salir += 1; }, ahora: () => 1e12,
    abrirVentana: () => ({ pintar: (d) => llamadas.ventana.push(d), cerrar() {} }),
  };
  return { carpeta, llamadas, correr: () => actualizarAlArrancar({ app, bus, logger, iconPath: 'i.png', deps }) };
}
const estadoEn = (carpeta) => JSON.parse(fs.readFileSync(path.join(carpeta, 'update-state.json'), 'utf8'));

test('arranque: version estable nueva -> instalador sin /S, se cierra la app y queda anotado el intento', async () => {
  const e = entorno({ releases: [estable('1.1.0')] });
  assert.equal(await e.correr(), 'instalando');
  assert.deepEqual(e.llamadas.instalador, [{ destino: 'tmp/Setup.exe', opciones: { silencioso: false } }]);
  assert.equal(e.llamadas.salir, 1);
  assert.equal(estadoEn(e.carpeta).intentando, '1.1.0');
});

test('arranque: sin nada nuevo, o rol beta, abre la app normal sin tocar nada', async () => {
  assert.equal(await entorno({ releases: [estable('1.0.0')] }).correr(), 'continuar');
  const beta = entorno({ releases: [estable('1.1.0')], rol: 'beta' });
  assert.equal(await beta.correr(), 'continuar');
  assert.deepEqual(beta.llamadas.instalador, []);
});

test('arranque: si la descarga falla abre la app normal, cuenta el fallo y no instala', async () => {
  const e = entorno({ releases: [estable('1.1.0')], descarga: async () => { throw new Error('red caida'); } });
  assert.equal(await e.correr(), 'continuar');
  assert.deepEqual(e.llamadas.instalador, []);
  assert.equal(e.llamadas.salir, 0);
  assert.equal(estadoEn(e.carpeta).fallos, 1);
});

test('arranque: sin internet (la consulta falla) abre la app normal', async () => {
  const e = entorno({ releases: null });
  e.correr = () => actualizarAlArrancar({ app: { isPackaged: true, getVersion: () => '1.0.0', getPath: () => e.carpeta, getLocale: () => 'es' }, bus: { emit() {} }, logger: { log() {} }, iconPath: 'i', deps: { listarReleases: async () => { throw new Error('offline'); } } });
  assert.equal(await e.correr(), 'continuar');
});

test('idioma: sale del idioma del sistema, con ingles de respaldo', () => {
  assert.equal(idiomaDe('es-419'), 'es');
  assert.equal(idiomaDe('zh-CN'), 'zh');
  assert.equal(idiomaDe('nl'), 'en');
});

test('descarga: reanuda el .part con Range y rechaza un tamaño que no coincide', async () => {
  const cuerpo = Buffer.from('0123456789');
  const servidor = http.createServer((req, res) => {
    const m = /bytes=(\d+)-/.exec(req.headers.range || '');
    if (m) { res.writeHead(206); res.end(cuerpo.subarray(Number(m[1]))); } else { res.writeHead(200); res.end(cuerpo); }
  });
  await new Promise((r) => servidor.listen(0, r));
  const url = `http://127.0.0.1:${servidor.address().port}/x`;
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
  const app = { getPath: () => carpeta };
  try {
    fs.writeFileSync(path.join(carpeta, 'a.exe.part'), cuerpo.subarray(0, 4)); // descarga cortada a la mitad
    const destino = await descargarInstalador(app, { name: 'a.exe', size: 10, browser_download_url: url });
    assert.equal(fs.readFileSync(destino).toString(), '0123456789');
    await assert.rejects(descargarInstalador(app, { name: 'b.exe', size: 99, browser_download_url: url }), /incompleto/);
    assert.equal(fs.existsSync(path.join(carpeta, 'b.exe.part')), false);
  } finally { servidor.close(); }
});
