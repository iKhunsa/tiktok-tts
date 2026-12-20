'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const raiz = resolve(__dirname, '..');
const carpeta = 'interfaz/src/vistas/principal/overlays-catalogo';
const importar = (ruta) => import(pathToFileURL(resolve(raiz, ruta)).href);
const LIENZO = { ancho: 1920, alto: 1080 };
const caja = (izquierda, arriba, ancho = 200, alto = 100) => ({ izquierda, arriba, derecha: izquierda + ancho, abajo: arriba + alto });

test('se imanta al borde de otra capa y al centro del lienzo', async () => {
  const { calcularAlineacion } = await importar(`${carpeta}/editor-guias.js`);
  const { x, y } = calcularAlineacion(caja(1503, 487), LIENZO, [caja(1500, 100)], 6);
  assert.deepEqual([x.correccion, x.lineas], [-3, [1500, 1600, 1700]], 'mismo ancho: alinean izquierda, centro y derecha');
  assert.deepEqual([y.correccion, y.lineas], [3, [540]]);
});

test('lejos de todo no corrige ni pinta guias', async () => {
  const { calcularAlineacion } = await importar(`${carpeta}/editor-guias.js`);
  const { x, y } = calcularAlineacion(caja(333, 217), LIENZO, [], 6);
  assert.deepEqual([x, y], [{ correccion: 0, lineas: [] }, { correccion: 0, lineas: [] }]);
});

// El editor no se puede importar en Node (DOM): se fija por codigo la regresion del orden de capas.
test('cargar una escena no manda cada capa al frente, y restablecer conserva la profundidad', () => {
  const editor = readFileSync(resolve(raiz, `${carpeta}/editor-capas.js`), 'utf8');
  assert.match(editor, /if \(esNueva\) \{[^}]*moverZ\(/);
  assert.match(editor, /capaZ: zDe\(id\)/);
});

test('una capa guardada que no carga no se borra de la escena: los ids no salen de lo que esta dibujado', () => {
  const escenas = readFileSync(resolve(raiz, `${carpeta}/editor-escenas.js`), 'utf8');
  assert.doesNotMatch(escenas, /\.ids = \[\.\.\.capas/);
});

test('la app anade a cada .epik el script que avisa donde dibuja', () => {
  const { conMedidor } = require('../features/epik/medidor');
  const pagina = conMedidor('<body></body>');
  assert.match(pagina, /epik-lienzo/);
  assert.doesNotThrow(() => new Function(pagina.split('<script>')[1].split('</script>')[0]), 'el script inyectado es valido');
});

test('el medidor solo trabaja en la vista previa: en OBS no revisa el diseno', () => {
  const { conMedidor } = require('../features/epik/medidor');
  const script = conMedidor('').split('<script>')[1].split('</script>')[0];
  const relojes = (search) => {
    let total = 0;
    new Function('window', 'setInterval', script)({ location: { search } }, () => { total += 1; });
    return total;
  };
  assert.equal(relojes(''), 0);
  assert.equal(relojes('?preview=1'), 1);
  const anfitrion = readFileSync(resolve(raiz, 'interfaz/compartido/epik/anfitrion.js'), 'utf8');
  assert.match(anfitrion, /esVistaPrevia\(params\) \? urlConVistaPrevia\(pagina\) : pagina/);
});
