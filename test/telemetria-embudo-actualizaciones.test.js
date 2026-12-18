'use strict';

// A-07: embudo de actualizaciones con attempt_id. Un intento es el recorrido de UNA version: su id
// sobrevive a reinicios, available sale una vez por intento, y el siguiente arranque decide si quedo
// instalada o si el instalador no actualizo.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { canalDeVersion } = require('../electron-shell/canal-de-version');
const { causaDeError } = require('../electron-shell/causa-de-error');
const { abrirIntento, marcarInstalando, cerrarIntento, reconciliarIntento } = require('../electron-shell/intento-actualizacion');
const { cerrarIntentoPrevio, PRIMER_USO_MS } = require('../electron-shell/cerrar-intento-previo');
const { actualizarAlArrancar } = require('../electron-shell/actualizar-al-arrancar');
const { leerEstado } = require('../electron-shell/estado-actualizacion');
const updates = require('../features/telemetria/connectors/updates');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const carpeta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'emb-'));
const release = (version) => ({ version, tag: null, asset: { name: `Setup-${version}.exe`, size: 4, browser_download_url: 'x' } });

test('el canal sale de la etiqueta de la version', () => {
  assert.equal(canalDeVersion('1.13.1-alpha.4'), 'alpha');
  assert.equal(canalDeVersion('1.13.1-beta.1'), 'beta');
  assert.equal(canalDeVersion('1.13.1'), 'stable');
  assert.equal(canalDeVersion(undefined), 'stable');
});

test('la causa de un fallo cae siempre en la lista cerrada y nunca lleva texto libre', () => {
  const cerrada = new Set(['network', 'timeout', 'http', 'size_mismatch', 'disk', 'installer_launch', 'installer_no_update', 'user_cancel', 'other']);
  const casos = [
    [new Error('descarga estancada'), 'timeout'], [new Error('GitHub no respondio a tiempo'), 'timeout'],
    [new Error('descarga del instalador 503'), 'http'], [new Error('instalador incompleto: el tamaño no coincide'), 'size_mismatch'],
    [Object.assign(new Error('x'), { code: 'ENOSPC' }), 'disk'], [Object.assign(new Error('x'), { code: 'EACCES' }), 'disk'],
    [Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }), 'network'], [new Error('fetch failed'), 'network'],
    [Object.assign(new Error('cancelado'), { name: 'AbortError' }), 'user_cancel'],
    [new Error('algo C:\\Users\\persona\\secreto'), 'other'], [null, 'other'],
  ];
  for (const [err, esperada] of casos) {
    const causa = causaDeError(err);
    assert.equal(causa, esperada, String(err && err.message));
    assert.ok(cerrada.has(causa));
  }
});

test('un intento conserva su id entre reinicios, se anuncia una vez y otra version abre otro', () => {
  const dir = carpeta();
  const a = abrirIntento(dir, { from: '1.0.0', to: '1.1.0', mode: 'manual_banner' });
  assert.equal(a.nuevo, true);
  assert.match(a.intento.id, UUID);
  assert.equal(a.intento.channel, 'stable');
  const otraVez = abrirIntento(dir, { from: '1.0.0', to: '1.1.0', mode: 'auto_launch' }); // "otro arranque"
  assert.equal(otraVez.nuevo, false);
  assert.equal(otraVez.intento.id, a.intento.id);
  assert.equal(leerEstado(dir).intento.id, a.intento.id, 'persistido');
  const nueva = abrirIntento(dir, { from: '1.0.0', to: '1.2.0-beta.1', mode: 'auto_launch' });
  assert.equal(nueva.nuevo, true);
  assert.notEqual(nueva.intento.id, a.intento.id);
  assert.equal(nueva.intento.channel, 'beta');
});

test('un intento sin terminar durante 30 dias se olvida', () => {
  const dir = carpeta();
  const t0 = 1e12;
  abrirIntento(dir, { from: '1.0.0', to: '1.1.0', ahora: t0 });
  assert.deepEqual(reconciliarIntento(dir, '1.0.0', t0 + 31 * 24 * 3600 * 1000), { eventos: [], primerArranque: null });
  assert.equal(leerEstado(dir).intento, null);
});

test('reconciliar: instalada -> pendientes + installed; sigue la vieja tras lanzar el instalador -> failed installer_no_update', () => {
  const dir = carpeta();
  const { intento } = abrirIntento(dir, { from: '1.0.0', to: '1.1.0', mode: 'auto_launch' });
  const pendiente = { nombre: 'install-started', payload: { attempt_id: intento.id, from: '1.0.0', to: '1.1.0', at: '2026-12-18T10:00:00.000Z' } };
  marcarInstalando(dir, [pendiente]);

  const ok = reconciliarIntento(dir, '1.1.0');
  assert.deepEqual(ok.eventos.map((e) => e.nombre), ['install-started', 'installed']);
  assert.equal(ok.eventos[0].payload.at, '2026-12-18T10:00:00.000Z', 'conserva la fecha original');
  assert.equal(ok.primerArranque.id, intento.id);
  assert.equal(leerEstado(dir).intento, null, 'el intento se cierra');

  const dir2 = carpeta();
  abrirIntento(dir2, { from: '1.0.0', to: '1.1.0', mode: 'auto_launch' });
  marcarInstalando(dir2, []);
  const fallo = reconciliarIntento(dir2, '1.0.0');
  assert.deepEqual(fallo.eventos.map((e) => [e.nombre, e.payload.cause]), [['failed', 'installer_no_update']]);
  assert.equal(fallo.primerArranque, null);
});

test('reconciliar: un intento que nadie llego a instalar sigue abierto', () => {
  const dir = carpeta();
  const { intento } = abrirIntento(dir, { from: '1.0.0', to: '1.1.0', mode: 'manual_banner' });
  assert.deepEqual(reconciliarIntento(dir, '1.0.0'), { eventos: [], primerArranque: null });
  assert.equal(leerEstado(dir).intento.id, intento.id);
});

test('cerrarIntentoPrevio emite installed y first_run_ok solo tras 60 s de uso', () => {
  const dir = carpeta();
  abrirIntento(dir, { from: '1.0.0', to: '1.1.0', mode: 'auto_launch' });
  marcarInstalando(dir, []);
  const bus = new EventEmitter();
  const vistos = [];
  for (const ev of ['update:installed', 'update:first-run-ok']) bus.on(ev, (p) => vistos.push([ev, p.attempt_id]));
  let programado;
  cerrarIntentoPrevio({ app: { getPath: () => dir, getVersion: () => '1.1.0' }, bus, esperar: (fn, ms) => { programado = { fn, ms }; return {}; } });
  assert.deepEqual(vistos.map((v) => v[0]), ['update:installed']);
  assert.equal(programado.ms, PRIMER_USO_MS);
  programado.fn();
  assert.deepEqual(vistos.map((v) => v[0]), ['update:installed', 'update:first-run-ok']);
  assert.equal(vistos[0][1], vistos[1][1], 'mismo attempt_id en todo el embudo');
});

// ---- flujo automatico del arranque, de punta a punta

function entorno({ descarga, ejecutar, version = '1.0.0' }) {
  const dir = carpeta();
  const emitidos = [];
  const bus = new EventEmitter();
  bus.on('auth:get', (cb) => cb({ user: { rolCanal: 'admin' } }));
  for (const ev of ['available', 'download-started', 'downloaded', 'install-started', 'failed']) bus.on(`update:${ev}`, (p) => emitidos.push([ev, p]));
  const app = { isPackaged: true, getVersion: () => version, getPath: () => dir, getLocale: () => 'es' };
  const deps = {
    listarReleases: async () => [release('1.1.0')],
    descargarInstalador: descarga || (async () => 'tmp/Setup.exe'),
    ejecutarInstalador: ejecutar || (() => {}),
    esperarInstalador: async () => {}, salir: () => {}, ahora: () => 1e12,
    abrirVentana: () => ({ pintar() {}, cerrar() {} }),
  };
  return { dir, emitidos, correr: () => actualizarAlArrancar({ app, bus: { emit: (e, a) => (e === 'auth:get' ? a({ user: { rolCanal: 'admin' } }) : bus.emit(e, a)) }, logger: { log() {} }, iconPath: 'i.png', alError() {}, deps }) };
}

test('arranque con exito: available -> download-started -> downloaded -> install-started, todos con el mismo attempt_id y guardados para el proximo arranque', async () => {
  const e = entorno({});
  assert.equal(await e.correr(), 'instalando');
  assert.deepEqual(e.emitidos.map(([n]) => n), ['available', 'download-started', 'downloaded', 'install-started']);
  const ids = new Set(e.emitidos.map(([, p]) => p.attempt_id));
  assert.equal(ids.size, 1);
  assert.match([...ids][0], UUID);
  assert.ok(e.emitidos.every(([, p]) => p.mode === 'auto_launch' && p.from === '1.0.0' && p.to === '1.1.0' && p.channel === 'stable'));
  const intento = leerEstado(e.dir).intento;
  assert.equal(intento.instalando, true);
  assert.deepEqual(intento.pendientes.map((x) => x.nombre), ['available', 'download-started', 'downloaded', 'install-started'], 'la app se cierra: los eventos viajan en el estado');
});

test('el instalador no actualiza: al siguiente arranque queda failed installer_no_update con los eventos del intento', async () => {
  const e = entorno({});
  await e.correr();
  const dir = e.dir;
  const bus = new EventEmitter();
  const vistos = [];
  for (const ev of ['available', 'download-started', 'downloaded', 'install-started', 'installed', 'failed']) bus.on(`update:${ev}`, (p) => vistos.push([ev, p.cause]));
  cerrarIntentoPrevio({ app: { getPath: () => dir, getVersion: () => '1.0.0' }, bus, ahora: () => 1e12 + 1000 });
  assert.deepEqual(vistos, [['available', undefined], ['download-started', undefined], ['downloaded', undefined], ['install-started', undefined], ['failed', 'installer_no_update']]);
});

test('falla la descarga: failed con su causa, el intento se cierra y el siguiente arranque abre uno nuevo', async () => {
  const e = entorno({ descarga: async () => { throw new Error('descarga estancada'); } });
  assert.equal(await e.correr(), 'continuar');
  assert.deepEqual(e.emitidos.map(([n]) => n), ['available', 'download-started', 'failed']);
  assert.equal(e.emitidos.at(-1)[1].cause, 'timeout');
  assert.equal(leerEstado(e.dir).intento, null);
  const primero = e.emitidos[0][1].attempt_id;
  await e.correr();
  assert.notEqual(e.emitidos.at(-1)[1].attempt_id, primero, 'otro intento');
});

test('falla el lanzamiento del instalador: causa installer_launch', async () => {
  const e = entorno({ ejecutar: () => { throw new Error('spawn EACCES'); } });
  assert.equal(await e.correr(), 'continuar');
  assert.equal(e.emitidos.at(-1)[0], 'failed');
  assert.equal(e.emitidos.at(-1)[1].cause, 'installer_launch');
  assert.equal(leerEstado(e.dir).intento, null);
});

test('un intento reutilizado (la app sigue sin actualizar) no repite available', async () => {
  const e = entorno({ ejecutar: () => { throw new Error('boom'); } });
  await e.correr();
  const dir = e.dir;
  // abrir de nuevo el mismo intento a mano (como haria el banner) no lo anuncia otra vez
  const a = abrirIntento(dir, { from: '1.0.0', to: '1.1.0' });
  const b = abrirIntento(dir, { from: '1.0.0', to: '1.1.0' });
  assert.equal(b.nuevo, false);
  assert.equal(a.intento.id, b.intento.id);
  cerrarIntento(dir);
});

// ---- conector

test('el conector traduce a updates.* con listas cerradas y conserva la fecha original', () => {
  const bus = new EventEmitter();
  const registrados = [];
  updates.attach(bus, (connector, name, props, opciones) => registrados.push({ connector, name, props, ts: opciones && opciones.ts }));
  const id = '0b6f1c1e-9a2d-4c3b-8d7e-000000000001';
  bus.emit('update:failed', { attempt_id: id, from: '1.0.0', to: '1.1.0-beta.2', channel: 'beta', mode: 'auto_launch', cause: 'timeout', at: '2026-12-18T10:00:00.000Z' });
  bus.emit('update:failed', { attempt_id: 'no-es-uuid', from: '1.0.0', to: '1.1.0', channel: 'otro', mode: 'inventado', cause: 'texto libre con C:\\ruta' });
  bus.emit('update:error', { attempt_id: id, message: 'fallo en C:\\Users\\persona\\x', cause: 'disk' });
  bus.emit('update:check');

  assert.deepEqual(registrados[0], {
    connector: 'updates', name: 'failed', ts: '2026-12-18T10:00:00.000Z',
    props: { from_version: '1.0.0', to_version: '1.1.0-beta.2', attempt_id: id, channel: 'beta', mode: 'auto_launch', cause: 'timeout' },
  });
  const raro = registrados[1].props;
  assert.equal(raro.attempt_id, undefined);
  assert.equal(raro.channel, undefined);
  assert.equal(raro.mode, undefined);
  assert.equal(raro.cause, 'other', 'una causa fuera de la lista pasa a other');
  assert.equal(registrados[2].name, 'error');
  assert.equal(registrados[2].props.cause, 'disk');
  assert.ok(!registrados[2].props.message.includes('persona'), 'el mensaje historico va saneado');
  assert.deepEqual(registrados[3], { connector: 'updates', name: 'check', props: {}, ts: undefined });
});

test('los nombres de siempre se conservan y los nuevos se suman', () => {
  const bus = new EventEmitter();
  const nombres = [];
  updates.attach(bus, (c, n) => nombres.push(n));
  for (const ev of ['check', 'available', 'download-started', 'downloaded', 'install-started', 'installed', 'first-run-ok', 'failed', 'cancelled', 'rolled-back', 'error']) bus.emit(`update:${ev}`, {});
  assert.deepEqual(nombres, ['check', 'available', 'download_started', 'downloaded', 'install_started', 'installed', 'first_run_ok', 'failed', 'cancelled', 'rolled_back', 'error']);
});
