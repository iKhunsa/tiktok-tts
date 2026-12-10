'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crearSesionDeStream } = require('../features/temporada/stream-session');

test('sin plataformas activas: nunca tickea', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ticks = [];
  const sesion = crearSesionDeStream({ onTick: (s) => ticks.push(s), onMultistream: () => {}, tickMs: 1000, graceMs: 500 });
  sesion.actualizar([]);
  t.mock.timers.tick(5000);
  assert.deepEqual(ticks, []);
});

test('1 plataforma activa: tickea cada tickMs con los segundos correctos', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ticks = [];
  const sesion = crearSesionDeStream({ onTick: (s) => ticks.push(s), onMultistream: () => {}, tickMs: 1000, graceMs: 500 });
  sesion.actualizar(['tiktok']);
  t.mock.timers.tick(3000);
  assert.deepEqual(ticks, [1, 1, 1]);
});

test('multistream: se avisa una sola vez por sesion, no de nuevo con cada tick', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let avisos = 0;
  const sesion = crearSesionDeStream({ onTick: () => {}, onMultistream: () => { avisos++; }, tickMs: 1000, graceMs: 500 });
  sesion.actualizar(['tiktok', 'twitch']);
  sesion.actualizar(['tiktok', 'twitch']);
  t.mock.timers.tick(5000);
  sesion.actualizar(['tiktok', 'twitch']);
  assert.equal(avisos, 1);
});

test('bajar a 0 plataformas detiene los ticks tras la gracia, no antes', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ticks = [];
  // graceMs deliberadamente NO multiplo de tickMs: evita un empate exacto de
  // milisegundo entre ambos timers mockeados (en produccion, 60s/5min, un
  // empate asi es practicamente imposible contra el reloj real).
  const sesion = crearSesionDeStream({ onTick: (s) => ticks.push(s), onMultistream: () => {}, tickMs: 1000, graceMs: 2300 });
  sesion.actualizar(['tiktok']);
  t.mock.timers.tick(1000);
  sesion.actualizar([]); // cae a 0, arranca la gracia de 2300ms
  t.mock.timers.tick(2000); // todavia dentro de la gracia: el tick sigue corriendo
  const duranteLaGracia = ticks.length;
  assert.ok(duranteLaGracia >= 2); // siguio tickeando mientras la gracia no se cumplio
  t.mock.timers.tick(5000); // la gracia ya se cumplio hace rato
  assert.equal(ticks.length, duranteLaGracia); // no sumo ni uno mas
});

test('reconexion dentro de la gracia no corta la racha ni reactiva multistream', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let avisos = 0;
  const sesion = crearSesionDeStream({ onTick: () => {}, onMultistream: () => { avisos++; }, tickMs: 1000, graceMs: 2000 });
  sesion.actualizar(['tiktok', 'twitch']); // multistream, avisos=1
  sesion.actualizar([]); // cae, arranca gracia
  t.mock.timers.tick(500); // dentro de la gracia
  sesion.actualizar(['tiktok', 'twitch']); // vuelve: misma sesion, no deberia re-avisar
  assert.equal(avisos, 1);
});

test('reconexion DESPUES de la gracia es sesion nueva: multistream se puede volver a avisar', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let avisos = 0;
  const sesion = crearSesionDeStream({ onTick: () => {}, onMultistream: () => { avisos++; }, tickMs: 1000, graceMs: 2000 });
  sesion.actualizar(['tiktok', 'twitch']);
  sesion.actualizar([]);
  t.mock.timers.tick(2500); // pasa la gracia
  sesion.actualizar(['tiktok', 'twitch']); // sesion nueva
  assert.equal(avisos, 2);
});

test('detener() limpia todos los timers sin importar el estado', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const ticks = [];
  const sesion = crearSesionDeStream({ onTick: (s) => ticks.push(s), onMultistream: () => {}, tickMs: 1000, graceMs: 2000 });
  sesion.actualizar(['tiktok']);
  sesion.detener();
  t.mock.timers.tick(10000);
  assert.deepEqual(ticks, []);
});
