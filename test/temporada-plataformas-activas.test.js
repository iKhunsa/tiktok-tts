'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plataformasActivas } = require('../features/temporada/plataformas-activas');

test('plataformasActivas: solo las que tienen al menos 1 canal', () => {
  const payload = { state: 'lista-canales', tiktok: ['c1'], twitch: [], youtube: ['c2', 'c3'], kick: [] };
  assert.deepEqual(plataformasActivas(payload), ['tiktok', 'youtube']);
});

test('plataformasActivas: todo vacio -> []', () => {
  assert.deepEqual(plataformasActivas({ tiktok: [], twitch: [], youtube: [], kick: [] }), []);
});

test('plataformasActivas: ignora claves que no son array', () => {
  assert.deepEqual(plataformasActivas({ tiktok: null, twitch: undefined }), []);
});
