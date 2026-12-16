'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const cargarModulo = (archivo) => import(pathToFileURL(path.join(__dirname, '..', 'interfaz', 'src', 'componentes', 'carta', archivo)).href);
const cargar = () => cargarModulo('vigencia.js');
const dia = (mes, diaDelMes) => new Date(2026, mes - 1, diaDelMes, 12);

test('la carta se ve del 24 de diciembre al 15 de enero', async () => {
  const { cartaVigente } = await cargar();
  assert.deepEqual(
    [dia(12, 23), dia(12, 24), dia(12, 31), dia(1, 15), dia(1, 16)].map((fecha) => cartaVigente(fecha)),
    [false, true, true, true, false],
  );
});

test('los textos del sobre estan en todos los idiomas (la carta en si es una imagen)', () => {
  const carpeta = path.join(__dirname, '..', 'interfaz', 'publico', 'locales');
  const claves = ['abrir', 'tocar', 'titulo', 'cerrar'];
  for (const archivo of fs.readdirSync(carpeta).filter((nombre) => nombre.endsWith('.json'))) {
    const { carta } = JSON.parse(fs.readFileSync(path.join(carpeta, archivo), 'utf8'));
    for (const clave of claves) assert.ok(carta?.[clave], `${archivo}: falta carta.${clave}`);
  }
});

test('la hoja sale entera del sobre sin rozarlo y vuelve a quedar dentro', async () => {
  const { calcularGeometria } = await cargarModulo('geometria.js');
  const sobre = { ancho: 420, alto: 300, cx: 640, cy: 420 };
  const g = calcularGeometria({ sobre, carta: { ancho: 900 }, boton: null });
  const hojaAlto = (420 * 0.9) / 1.5;
  assert.ok(g.yFuera + hojaAlto / 2 < -sobre.alto / 2, 'la hoja "fuera" queda por encima del borde superior del sobre');
  assert.ok(g.yDentro - hojaAlto / 2 >= -sobre.alto / 2 && g.yDentro + hojaAlto / 2 <= sobre.alto / 2, 'la hoja "dentro" cabe en el sobre');
  assert.equal(g.escalaHoja, (420 * 0.9) / 900);
  assert.equal(g.vuelo, null);
});

test('el sobre vuela al boton de la barra y encoge hasta su tamano', async () => {
  const { calcularGeometria } = await cargarModulo('geometria.js');
  const sobre = { ancho: 420, alto: 300, cx: 640, cy: 420 };
  const { vuelo } = calcularGeometria({ sobre, carta: { ancho: 900 }, boton: { ancho: 28, cx: 1200, cy: 20 } });
  assert.deepEqual(vuelo, { x: 560, y: -400, escala: 28 / 420 });
});
