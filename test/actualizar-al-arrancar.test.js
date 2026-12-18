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
const { idiomaDe, cargarTextos, rutaDeLocales } = require('../electron-shell/textos-actualizando');
const { limpiarInstaladores } = require('../electron-shell/limpiar-instaladores');

const release = (version, tag = null) => ({ version, tag, asset: { name: `Setup-${version}.exe`, size: 4, browser_download_url: 'x' } });
const estable = (version) => release(version);
const limpio = { fallos: 0, ultimoFallo: 0, intentando: null, omitirHasta: null };

test('decidir: solo versiones mas nuevas, pausa de 24 h tras 2 fallos y version fijada tras volver atras', () => {
  const base = { release: estable('1.1.0'), versionActual: '1.0.0', estado: limpio, ahora: 1e12 };
  assert.equal(decidirActualizacion(base).instalar, true);
  assert.equal(decidirActualizacion({ ...base, release: null }).motivo, 'sin_release');
  assert.equal(decidirActualizacion({ ...base, versionActual: '1.1.0' }).motivo, 'al_dia');
  const fallado = { ...limpio, fallos: 2, ultimoFallo: base.ahora - 1000 };
  assert.equal(decidirActualizacion({ ...base, estado: fallado }).motivo, 'pausa');
  assert.equal(decidirActualizacion({ ...base, estado: fallado, ahora: base.ahora + PAUSA_MS }).instalar, true);
  const fijada = { ...limpio, omitirHasta: '1.1.0' }; // volvio atras a proposito desde 1.1.0
  assert.equal(decidirActualizacion({ ...base, estado: fijada }).motivo, 'fijada');
  assert.equal(decidirActualizacion({ ...base, release: estable('1.2.0'), estado: fijada }).instalar, true);
});

test('reconciliar: instalada = se limpia; sigue en la vieja = cuenta un fallo; conserva la version fijada', () => {
  const intento = { ...limpio, fallos: 1, intentando: '1.1.0', omitirHasta: '1.0.5' };
  assert.deepEqual(reconciliarEstado(intento, '1.1.0', 5), { ...limpio, omitirHasta: '1.0.5' });
  assert.deepEqual(reconciliarEstado(intento, '1.0.0', 5), { fallos: 2, ultimoFallo: 5, intentando: null, omitirHasta: '1.0.5' });
  assert.equal(reconciliarEstado(limpio, '1.0.0', 5), limpio);
});

function entorno({ releases, descarga, rol = 'admin' }) {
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
  const errores = [];
  return { carpeta, llamadas, deps, errores, correr: () => actualizarAlArrancar({ app, bus, logger, iconPath: 'i.png', alError: (m) => errores.push(m), deps }) };
}
const estadoEn = (carpeta) => JSON.parse(fs.readFileSync(path.join(carpeta, 'update-state.json'), 'utf8'));

test('arranque (beta): version nueva -> instalador sin /S, se cierra la app y queda anotado el intento', async () => {
  const e = entorno({ releases: [estable('1.1.0')], rol: 'beta' });
  assert.equal(await e.correr(), 'instalando');
  assert.deepEqual(e.llamadas.instalador, [{ destino: 'tmp/Setup.exe', opciones: { silencioso: false } }]);
  assert.equal(e.llamadas.salir, 1);
  assert.equal(estadoEn(e.carpeta).intentando, '1.1.0');
});

test('arranque: el usuario normal no recibe nada (ni red, ni archivos, ni instalador)', async () => {
  let consultas = 0;
  const e = entorno({ releases: [estable('1.1.0')], rol: 'user' });
  e.deps.listarReleases = async () => { consultas += 1; return [estable('1.1.0')]; };
  assert.equal(await e.correr(), 'continuar');
  assert.equal(consultas, 0);
  assert.deepEqual(e.llamadas.instalador, []);
  assert.equal(fs.existsSync(path.join(e.carpeta, 'update-state.json')), false);
});

test('arranque: cada rol ve solo sus canales (beta: estable y beta; admin: tambien alpha)', async () => {
  const todas = [estable('1.1.0'), release('1.2.0-beta.1', 'beta'), release('1.3.0-alpha.1', 'alpha')];
  const versionInstalada = async (rol) => {
    let elegida = null;
    const e = entorno({ releases: todas, rol, descarga: async (_a, asset) => { elegida = asset.name; return 'tmp/x'; } });
    await e.correr();
    return elegida;
  };
  assert.equal(await versionInstalada('beta'), 'Setup-1.2.0-beta.1.exe');
  assert.equal(await versionInstalada('admin'), 'Setup-1.3.0-alpha.1.exe');
});

test('arranque: sin nada nuevo abre la app normal', async () => {
  assert.equal(await entorno({ releases: [estable('1.0.0')], rol: 'admin' }).correr(), 'continuar');
});

test('arranque: si la descarga falla abre la app normal, cuenta el fallo y no instala', async () => {
  const e = entorno({ releases: [estable('1.1.0')], descarga: async () => { throw new Error('red caida'); } });
  assert.equal(await e.correr(), 'continuar');
  assert.deepEqual(e.llamadas.instalador, []);
  assert.equal(e.llamadas.salir, 0);
  assert.equal(estadoEn(e.carpeta).fallos, 1);
  assert.match(e.errores[0], /fallo la descarga de v1\.1\.0: red caida/);
});

test('arranque: avisa si el instalador del arranque anterior no actualizo la app', async () => {
  const e = entorno({ releases: [estable('1.0.0')] }); // la app sigue en 1.0.0
  fs.writeFileSync(path.join(e.carpeta, 'update-state.json'), JSON.stringify({ fallos: 0, ultimoFallo: 0, intentando: '1.1.0', omitirHasta: null }));
  await e.correr();
  assert.match(e.errores[0], /instalador de v1\.1\.0 no actualizo/);
  assert.equal(estadoEn(e.carpeta).fallos, 1);
});

test('arranque: sin internet (la consulta falla) abre la app normal', async () => {
  const e = entorno({ releases: null });
  e.correr = () => actualizarAlArrancar({ app: { isPackaged: true, getVersion: () => '1.0.0', getPath: () => e.carpeta, getLocale: () => 'es' }, bus: { emit: (ev, cb) => { if (ev === 'auth:get') cb({ user: { rolCanal: 'admin' } }); } }, logger: { log() {} }, iconPath: 'i', deps: { listarReleases: async () => { throw new Error('offline'); } } });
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

test('limpieza: borra instaladores de versiones iguales o anteriores y conserva los de una mas nueva', () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'lim-'));
  const crear = (n) => fs.writeFileSync(path.join(carpeta, n), 'x');
  ['TikLiveTTS-Setup-1.0.0.exe', 'TikLiveTTS-Setup-0.9.0-beta.2.exe', 'TikLiveTTS-Setup-0.9.5.exe.part', 'TikLiveTTS-Setup-1.1.0.exe.part', 'otro.exe'].forEach(crear);
  const borrados = limpiarInstaladores({ getPath: () => carpeta, getVersion: () => '1.0.0' });
  assert.equal(borrados, 3);
  assert.deepEqual(fs.readdirSync(carpeta).sort(), ['TikLiveTTS-Setup-1.1.0.exe.part', 'otro.exe']);
});

test('textos: se cargan del idioma del sistema y la ruta funciona tanto en dev como empaquetado', () => {
  const crearLocales = (raiz) => {
    fs.mkdirSync(raiz, { recursive: true });
    fs.writeFileSync(path.join(raiz, 'es.json'), JSON.stringify({ update: { arranque: { titulo: 'Instalando v{version}', descargando: '{hecho} de {total}', preparando: 'Preparando' } } }));
  };
  const dev = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-'));
  crearLocales(path.join(dev, 'interfaz', 'dist', 'locales'));
  const empaquetado = fs.mkdtempSync(path.join(os.tmpdir(), 'pkg-'));
  crearLocales(path.join(empaquetado, 'public', 'locales'));
  for (const base of [dev, empaquetado]) {
    const t = cargarTextos({ getLocale: () => 'es-MX' }, rutaDeLocales(base));
    assert.equal(t.titulo('1.2.3'), 'Instalando v1.2.3');
    assert.equal(t.descargando(1048576, 2097152, 50), '1 MB de 2 MB · 50 %');
    assert.equal(t.preparando, 'Preparando');
  }
});
