'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { elegirPuerto } = require('../core/elegir-puerto');

function ocupar(host) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, host, () => resolve(s));
  });
}

test('elegirPuerto salta un puerto ocupado solo en loopback (caso Windows)', async () => {
  const ocupante = await ocupar('127.0.0.1');
  const libre = await ocupar('127.0.0.1');
  const puertoLibre = libre.address().port;
  await new Promise((r) => libre.close(r));
  try {
    assert.equal(await elegirPuerto([ocupante.address().port, puertoLibre]), puertoLibre);
  } finally {
    ocupante.close();
  }
});

test('elegirPuerto devuelve el preferido si esta libre', async () => {
  const s = await ocupar('127.0.0.1');
  const puerto = s.address().port;
  await new Promise((r) => s.close(r));
  assert.equal(await elegirPuerto([puerto, 1]), puerto);
});
