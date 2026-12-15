'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { esFollowExitoso, loSigue } = require('../features/temporada/follow-tiktok');

const llamada = (consulta, extra = {}) => ({ url: `https://www.tiktok.com/api/commit/follow/user/?aid=1&${consulta}`, method: 'POST', statusCode: 200, ...extra });

test('seguir (type=1) al perfil correcto cuenta como follow', () => {
  assert.equal(esFollowExitoso(llamada('type=1&user_id=42'), 42), true);
});

test('dejar de seguir, otro perfil o una respuesta fallida no cuentan', () => {
  assert.equal(esFollowExitoso(llamada('type=0&user_id=42'), 42), false);
  assert.equal(esFollowExitoso(llamada('type=1&user_id=99'), 42), false);
  assert.equal(esFollowExitoso(llamada('type=1&user_id=42', { statusCode: 403 }), 42), false);
});

test('sin id de perfil conocido basta type=1', () => {
  assert.equal(esFollowExitoso(llamada('type=1&user_id=7'), null), true);
});

test('solo relation 1 o 3 en el perfil del canal significa que lo sigue', () => {
  const lectura = (relacion, ruta = '/@tiklivetts') => ({ ruta, relacion });
  assert.equal(loSigue(lectura(1)), true);
  assert.equal(loSigue(lectura(3)), true);
  assert.equal(loSigue(lectura(0)), false);
  assert.equal(loSigue(lectura(2)), false);
  assert.equal(loSigue(lectura(null)), false);
  assert.equal(loSigue(lectura(1, '/@otro')), false);
});
