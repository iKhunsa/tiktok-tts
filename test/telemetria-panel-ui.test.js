'use strict';

// Panel "Telemetria" de Ajustes (advanced.html). Los modulos de la UI necesitan el
// navegador, asi que la logica pura se importa tal cual y el cableado se fija por
// codigo; la prueba visual con la app abierta es manual.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const raiz = resolve(__dirname, '..');
const leer = (ruta) => readFileSync(resolve(raiz, ruta), 'utf8');
const modulo = 'interfaz/src/vistas/avanzada/telemetria.js';
const puro = () => import(pathToFileURL(resolve(raiz, 'interfaz/src/vistas/avanzada/telemetria-estado.js')));
const es = JSON.parse(leer('interfaz/publico/locales/es.json'));
const tr = (clave) => clave.split('.').reduce((nodo, parte) => (nodo ? nodo[parte] : undefined), es);

test('el codigo se normaliza (espacios, guiones, mayusculas) y solo vale con 32 hex', async () => {
  const { normalizarCodigo, codigoValido } = await puro();
  const codigo = '0123456789abcdef0123456789abcdef';
  assert.equal(normalizarCodigo(' 0123-4567 89AB CDEF\n0123456789abcdef '), codigo);
  assert.equal(codigoValido('0123 4567 89AB CDEF 0123 4567 89AB CDEF'), true);
  for (const malo of ['', null, undefined, 'abc', 'g'.repeat(32), `${codigo}0`, codigo.slice(1)]) {
    assert.equal(codigoValido(malo), false, String(malo));
  }
});

test('cada estado de conexion, credencial y resultado que emite el backend tiene texto y tono', async () => {
  const { conexionDe, credencialDe, resultadoDe } = await puro();
  const { Transport } = require('../features/telemetria/transport');
  const transport = new Transport({ url: 'u', token: 't', buffer: {}, identity: {}, logger: { log() {} } });
  const conexiones = new Set(['idle']);
  conexiones.add((transport.lastSuccessAt = 1, transport.connectionState()));
  for (const kind of ['auth', 'retry', 'network']) { transport.lastFailure = { kind, at: 5 }; conexiones.add(transport.connectionState()); }
  assert.deepEqual([...conexiones].sort(), ['idle', 'offline', 'ok', 'retrying', 'unauthorized']);
  for (const estado of conexiones) assert.ok(tr(conexionDe(estado).clave), `conexion ${estado}`);

  for (const estado of ['checking', 'verified', 'mismatch', 'unverified', 'error', 'rejected', 'no_local_secret']) {
    assert.ok(tr(credencialDe(estado).clave), `credencial ${estado}`);
  }
  const resultados = ['recovered', 'invalid_format', 'invalid_code', 'unauthorized', 'rate_limited', 'network_error', 'no_persist', 'busy', 'disabled', 'error', 'raro'];
  for (const resultado of resultados) assert.ok(tr(resultadoDe(resultado).clave), `resultado ${resultado}`);
  assert.equal(resultadoDe('recovered').tono, 'ok');
  assert.equal(resultadoDe('invalid_code').tono, 'error');
  assert.equal(credencialDe('mismatch').tono, 'bad', 'la desincronizacion se ve como problema');
  assert.equal(credencialDe('verified').tono, 'ok');
});

test('el estado nunca depende solo del color: cada tono lleva texto distinto', async () => {
  const { conexionDe, credencialDe } = await puro();
  assert.notEqual(tr(credencialDe('verified').clave), tr(credencialDe('mismatch').clave));
  assert.notEqual(tr(conexionDe('ok').clave), tr(conexionDe('unauthorized').clave));
});

test('idCorto abrevia el ID largo y deja intacto el corto', async () => {
  const { idCorto } = await puro();
  assert.equal(idCorto('a'.repeat(64)), `${'a'.repeat(8)}…${'a'.repeat(6)}`);
  assert.equal(idCorto('usr_1234'), 'usr_1234');
  assert.equal(idCorto(null), '');
});

test('todo id que usa el modulo existe en advanced.html', () => {
  const html = leer('interfaz/advanced.html');
  const ids = new Set([...leer(modulo).matchAll(/\$\('([A-Za-z]+)'\)/g)].map((m) => m[1]));
  assert.ok(ids.size >= 12, `${ids.size} ids`);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `falta #${id}`);
});

test('toda clave de traduccion del panel y del modulo existe en es.json', () => {
  const html = leer('interfaz/advanced.html');
  const panel = html.slice(html.indexOf('id="telemetryPanel"'), html.indexOf('PANEL 1: RATE LIMITING'));
  const claves = new Set([
    ...panel.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g),
    ...leer('interfaz/src/vistas/avanzada/telemetria-estado.js').matchAll(/'(adv\.telemetry[A-Za-z]+)'/g),
    ...leer(modulo).matchAll(/'(adv\.telemetry[A-Za-z]+)'/g),
  ].map((m) => m[1]));
  assert.ok(claves.size >= 35, `${claves.size} claves`);
  for (const clave of claves) assert.ok(tr(clave), `falta ${clave}`);
});

test('el panel habla con las rutas locales que monta el dominio y no registra ni guarda el codigo', () => {
  const codigo = leer(modulo);
  assert.match(codigo, /fetch\('\/api\/telemetria\/estado'\)/);
  assert.match(codigo, /fetch\('\/api\/telemetria\/recuperar', \{\s*method: 'POST'/);
  const dominio = leer('features/telemetria/index.js');
  assert.match(dominio, /app\.get\('\/api\/telemetria\/estado'/);
  assert.match(dominio, /app\.post\('\/api\/telemetria\/recuperar'/);
  assert.ok(!/console\./.test(codigo), 'sin console.*');
  assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(codigo), 'el codigo no se guarda');
  assert.match(codigo, /campo\.value = ''/, 'el campo se vacia al cerrar');
});

test('el panel es accesible: etiqueta, region viva, estado expandido, Escape y foco', () => {
  const html = leer('interfaz/advanced.html');
  assert.match(html, /<label class="tele-label" for="telemetryCode"/);
  assert.match(html, /id="telemetryResult"[^>]*aria-live="polite"/);
  assert.match(html, /id="telemetryRecoverBtn"[^>]*aria-expanded="false"[^>]*aria-controls="telemetryForm"/);
  assert.match(html, /autocomplete="off"[^>]*spellcheck="false"|spellcheck="false"/);
  const codigo = leer(modulo);
  assert.match(codigo, /e\.key === 'Escape'/);
  assert.match(codigo, /\$\('telemetryCode'\)\.focus\(\)/);
  assert.match(codigo, /setAttribute\('aria-invalid', 'true'\)/);
});

test('no aparece en el arranque ni como ventana: vive solo en advanced.html, tras iniciar el idioma', () => {
  const index = leer('interfaz/src/vistas/avanzada/index.js');
  assert.match(index, /iniciarI18n\(\)\.then\(iniciarTelemetria\)/);
  for (const otra of ['interfaz/index.html', 'interfaz/mobile.html']) assert.ok(!leer(otra).includes('telemetryPanel'), otra);
  assert.ok(!leer('main.js').includes('telemetria/recuperar'), 'el proceso principal no abre nada solo');
});

test('respeta movimiento reducido y el foco visible', () => {
  const css = leer('interfaz/src/estilos/advanced-legacy.css');
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.tele-btn/);
  assert.match(css, /\.tele-btn:focus-visible/);
  assert.match(css, /\.tele-btn:active \{ transform: scale\(0\.97\)/);
});
