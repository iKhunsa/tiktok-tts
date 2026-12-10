'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const cargar = () => import(pathToFileURL(path.join(__dirname, '..', 'interfaz', 'src', 'componentes', 'carta', 'vigencia.js')).href);
const dia = (mes, diaDelMes) => new Date(2026, mes - 1, diaDelMes, 12);

test('la carta se ve del 24 de diciembre al 15 de enero', async () => {
  const { cartaVigente } = await cargar();
  assert.deepEqual(
    [dia(12, 23), dia(12, 24), dia(12, 31), dia(1, 15), dia(1, 16)].map((fecha) => cartaVigente(fecha)),
    [false, true, true, true, false],
  );
});

test('la carta esta completa en todos los idiomas', () => {
  const carpeta = path.join(__dirname, '..', 'interfaz', 'publico', 'locales');
  const claves = ['abrir', 'tocar', 'titulo', 'saludo', 'p1', 'p2', 'p3', 'p4', 'p5', 'feliz', 'despedida', 'firma', 'cerrar'];
  for (const archivo of fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.json'))) {
    const { carta } = JSON.parse(fs.readFileSync(path.join(carpeta, archivo), 'utf8'));
    for (const clave of claves) assert.ok(carta?.[clave], `${archivo}: falta carta.${clave}`);
  }
});

test('la letra a mano cubre todos los caracteres de la carta en los idiomas latinos', async () => {
  const base = path.join(__dirname, '..');
  const { completarGlifos } = await import(pathToFileURL(path.join(base, 'interfaz', 'src', 'componentes', 'carta', 'completar-glifos.js')).href);
  const glifos = JSON.parse(fs.readFileSync(path.join(base, 'node_modules', 'tegaki', 'fonts', 'caveat', 'glyphData.json'), 'utf8'));
  for (const idioma of ['es', 'en', 'it', 'pt', 'fr', 'de']) {
    const { carta } = JSON.parse(fs.readFileSync(path.join(base, 'interfaz', 'publico', 'locales', `${idioma}.json`), 'utf8'));
    const letras = Object.values(carta).join('').replace(/[\s\p{Extended_Pictographic}\u200d\ufe0f]/gu, '');
    const completos = completarGlifos(glifos, letras);
    const faltan = [...new Set(letras)].filter((letra) => !completos[letra]);
    assert.deepEqual(faltan.filter((letra) => !'ßœ—–…«»'.includes(letra)), [], `${idioma}: sin trazo`);
  }
});
