'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const cargar = (...ruta) => import(pathToFileURL(path.join(__dirname, '..', 'interfaz', 'src', ...ruta)).href);

test('anguloFinal: la casilla ganadora queda centrada bajo el indicador tras girar hacia delante', async () => {
  const { anguloFinal } = await cargar('componentes', 'ruleta', 'geometria.js');
  for (const total of [4, 7, 14]) {
    for (let indice = 0; indice < total; indice++) {
      const destino = anguloFinal(123.4, indice, total, 6);
      const desvio = (destino + indice * (360 / total)) % 360;
      assert.ok(Math.min(desvio, 360 - desvio) < 1e-6, `casilla ${indice}/${total}`);
      assert.ok(destino >= 123.4 + 6 * 360);
    }
  }
});

test('casillaBajoIndicador: coincide con la casilla elegida al terminar el giro', async () => {
  const { anguloFinal, casillaBajoIndicador } = await cargar('componentes', 'ruleta', 'geometria.js');
  for (let indice = 0; indice < 14; indice++) {
    assert.equal(casillaBajoIndicador(anguloFinal(-31, indice, 14, 6), 14), indice);
  }
});

test('repartirCasillas: todos los premios aparecen y el destacado una sola vez', async () => {
  const { repartirCasillas } = await cargar('componentes', 'ruleta', 'geometria.js');
  const { PREMIOS } = await cargar('vistas', 'temporada', 'premios.js');
  const ids = repartirCasillas(PREMIOS, 14).map((premio) => premio.id);

  assert.equal(ids.length, 14);
  assert.equal(new Set(ids).size, PREMIOS.length);
  assert.equal(ids.filter((id) => id === 'ultimatePro').length, 1);
  assert.throws(() => repartirCasillas(PREMIOS, 3), RangeError);
});

test('Mystery Ball: las probabilidades suman 100 y cada premio tiene textos', async () => {
  const { PREMIOS_MISTERIOSOS } = await cargar('vistas', 'temporada', 'premios-misteriosos.js');
  const textos = require('../interfaz/publico/locales/es.json').temporada.mysteryBall;

  assert.equal(PREMIOS_MISTERIOSOS.reduce((suma, premio) => suma + premio.peso, 0), 100);
  for (const { id, rareza } of PREMIOS_MISTERIOSOS) assert.ok(textos[id]?.nombre && textos.rareza[rareza], id);
});

test('Equivalencias: cada premio del servidor tiene su casilla y el peso de la UI iguala al del servidor', async () => {
  const { ID_PREMIO } = await cargar('vistas', 'temporada', 'equivalencias.js');
  const { PREMIOS } = await cargar('vistas', 'temporada', 'premios.js');
  const textos = require('../interfaz/publico/locales/es.json').temporada.luckyDrop;
  const pesosServidor = { coin_drop: 1931, coin_boost: 1545, coin_jackpot: 773, mystery_ball: 5500, pro_monthly: 250, pro_yearly: 1 };

  for (const [servidor, ui] of Object.entries(ID_PREMIO)) {
    const premio = PREMIOS.find(({ id }) => id === ui);
    assert.ok(premio, `sin casilla para ${servidor}`);
    assert.equal(premio.peso, pesosServidor[servidor], servidor);
    assert.ok(textos[ui]?.nombre && textos[ui]?.descripcion, `sin textos: ${ui}`);
  }
  assert.equal(PREMIOS.length, Object.keys(ID_PREMIO).length);
});

test('armarGanador: wallpaper y meme traen su archivo; un repetido trae sus monedas', async () => {
  const { armarGanador } = await cargar('vistas', 'temporada', 'equivalencias.js');

  const wallpaper = armarGanador({ categoria: 'wallpaper', itemId: 'wallpaper_4', duplicado: false, compensacion: 0 });
  assert.equal(wallpaper.archivo, 'winter-4.jpg');
  assert.equal(wallpaper.repetido, 0);
  assert.equal(armarGanador({ categoria: 'wallpaper', itemId: 'wallpaper_2', duplicado: true, compensacion: 50 }).repetido, 50);
  assert.equal(armarGanador({ categoria: 'meme', itemId: 'meme_03' }).media, 'img/eventos/winter/memes/meme_03.mp4');
  assert.equal(armarGanador({ categoria: 'no_ads', duplicado: true, compensacion: 200 }).id, 'sinAds');
});

test('armarGanador: un overlay trae cual es y su paquete; la tienda y la bola salen de la misma tabla', async () => {
  const { armarGanador, OVERLAYS_TEMPORADA } = await cargar('vistas', 'temporada', 'equivalencias.js');
  const textos = require('../interfaz/publico/locales/es.json').temporada.tienda.jengibre;

  const ganado = armarGanador({ categoria: 'overlay', itemId: 'winter_chat', duplicado: false, compensacion: 0 });
  assert.equal(ganado.overlay.epik, 'tiklivetts-jengibre-chat');
  assert.equal(armarGanador({ categoria: 'overlay', itemId: 'winter_goals', duplicado: true, compensacion: 200 }).repetido, 200);
  for (const [id, { clave }] of Object.entries(OVERLAYS_TEMPORADA)) assert.ok(textos[clave], `sin nombre: ${id}`);
});
