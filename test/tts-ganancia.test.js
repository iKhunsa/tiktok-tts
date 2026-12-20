const test = require('node:test');
const assert = require('node:assert/strict');
const modulo = import('../interfaz/src/nucleo/tts/ganancia.js');

function contextoFalso() {
  const creados = [];
  const nodo = (extra) => ({ connect: (destino) => destino, disconnect() { this.desconectado = true; }, ...extra });
  return {
    creados,
    destination: {},
    resume: () => Promise.resolve(),
    createMediaElementSource: () => { const n = nodo(); creados.push(n); return n; },
    createGain: () => { const n = nodo({ gain: { value: 1 } }); creados.push(n); return n; },
  };
}
const asentar = () => new Promise((r) => setTimeout(r, 0));

test('hasta 100 % no se usa Web Audio; por encima, ganancia real con tope 200 %', async () => {
  const { aplicarVolumen, liberarVolumen } = await modulo;
  const contexto = contextoFalso();
  const crear = () => contexto;
  const audio = { volume: 1 };

  aplicarVolumen(audio, 0.4, crear);
  await asentar();
  assert.equal(audio.volume, 0.4);
  assert.equal(contexto.creados.length, 0);

  aplicarVolumen(audio, 1.5, crear);
  await asentar();
  const [fuente, ganancia] = contexto.creados;
  assert.equal(audio.volume, 1);
  assert.equal(ganancia.gain.value, 1.5);

  aplicarVolumen(audio, 9, crear);
  assert.equal(ganancia.gain.value, 2);
  aplicarVolumen(audio, 0.5, crear);
  assert.equal(ganancia.gain.value, 0.5);
  assert.equal(contexto.creados.length, 2); // una sola fuente por <audio>

  liberarVolumen(audio);
  assert.ok(fuente.desconectado && ganancia.desconectado);
});

test('el guardado deja vol en 0-1 y reconstruye el nivel', async () => {
  const { separarVolumen, unirVolumen } = await modulo;
  assert.deepEqual(separarVolumen(1.6), { vol: 1, volBoost: 1.6 });
  assert.deepEqual(separarVolumen(0.3), { vol: 0.3, volBoost: 1 });
  assert.equal(unirVolumen({ vol: 1, volBoost: 1.6 }), 1.6);
  assert.equal(unirVolumen({ vol: 1 }), 1); // ajustes anteriores
  assert.equal(unirVolumen({ vol: 0.3, volBoost: 1.6 }), 0.3); // bajado desde una version anterior
  assert.equal(unirVolumen({ vol: 1, volBoost: 7 }), 2);
});
