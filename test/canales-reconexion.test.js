'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setImmediate: flush } = require('node:timers/promises');
const { scheduleBackoffReconnect } = require('../features/canales/schedule-reconnect');

test('una caida larga sigue reintentando y es error una sola vez', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entries = [];
  const deps = { bus: { emit() {} }, logger: { log: (level, _domain, _origin, event) => entries.push({ level, event }) } };
  const connect = () => Promise.reject(new Error('sin red'));

  scheduleBackoffReconnect(deps, { platform: 'youtube', channel: 'c', attempt: 0, wanted: new Set(['c']), timers: new Map(), connect });
  for (let i = 0; i < 8; i++) {
    t.mock.timers.tick(30000);
    await flush();
  }

  const failures = entries.filter((e) => e.event !== 'canales.youtube.reconectando');
  assert.equal(failures.length, 8);
  assert.deepEqual(failures.filter((e) => e.level === 'error').map((e) => e.event), ['canales.youtube.reconexion_fallida']);
});
