'use strict';

// El editor de canvas unificado es publico (ya no requiere Pro). editor-canvas.js arrastra modulos que solo
// existen en el navegador (GIFs, sonidos, iframes), asi que no se puede importar en Node: este test fija por
// codigo lo que NO debe volver a aparecer (la guardia de acceso Pro).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const raiz = resolve(__dirname, '..');
const fuente = readFileSync(resolve(raiz, 'interfaz/src/vistas/principal/overlays-catalogo/editor-canvas.js'), 'utf8');
const cuerpo = (nombre) => {
  const inicio = fuente.indexOf(nombre);
  assert.ok(inicio >= 0, `no existe ${nombre}`);
  return fuente.slice(inicio, inicio + 1000);
};

test('abrirEditorCanvas ya no tiene guardia de acceso Pro', () => {
  assert.doesNotMatch(fuente, /tieneAccesoPro/, 'el editor de canvas debe ser publico, sin chequeo de plan');
  assert.doesNotMatch(fuente, /abrirPopupPro/, 'no debe quedar referencia al popup de Pro');
  const abrir = cuerpo('export function abrirEditorCanvas');
  assert.match(abrir, /usarFormatoPropio\(/, 'el editor entra directo, sin guardia previa');
});

test('todos los botones de entrada pasan por abrirEditorCanvas (y la restauracion tras recargar tambien)', () => {
  assert.match(fuente, /querySelectorAll\('\.ovl-banner-cta, #ovlEditorUnificado'\)/);
  assert.match(fuente, /botonesEntrada\.forEach\(\(boton\) => boton\.addEventListener\('click', abrirEditorCanvas\)\)/);
  const barra = readFileSync(resolve(raiz, 'interfaz/src/vistas/principal/barra-titulo/index.js'), 'utf8');
  assert.match(barra, /getElementById\('ovlEditorUnificado'\)\?\.click\(\)/, 'la restauracion entra por el mismo boton');
});
