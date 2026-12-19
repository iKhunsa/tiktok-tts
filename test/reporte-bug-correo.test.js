'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { redactarSecretos } = require('../features/reporte-bug/redactar-secretos');
const { nuevoIdReporte, comprimirLog } = require('../features/reporte-bug/enviar-log-correo');

test('redactarSecretos tapa tokens y claves pero deja el resto', () => {
  const salida = redactarSecretos('ok token=abc123 y {"password":"hunter2"} Authorization: Bearer xyz');
  assert.ok(!/abc123|hunter2/.test(salida));
  assert.match(salida, /^ok token=\[REDACTADO\]/);
});

test('nuevoIdReporte cumple el formato que valida el servicio', () => {
  assert.match(nuevoIdReporte(), /^TLT-[A-Z0-9]{6}$/);
});

test('comprimirLog devuelve un gzip legible del log', async () => {
  const archivo = path.join(os.tmpdir(), `tlt-log-${Date.now()}.log`);
  fs.writeFileSync(archivo, 'linea 1\nlinea 2 token=secreto\n');
  const { gz, truncated } = await comprimirLog(archivo);
  fs.unlinkSync(archivo);
  const texto = zlib.gunzipSync(gz).toString();
  assert.strictEqual(truncated, false);
  assert.match(texto, /linea 2 token=\[REDACTADO\]/);
});

const { enlacesCanales, canalesVinculados, canalesParaDiscord } = require('../features/reporte-bug/canales-vinculados');

test('enlacesCanales arma el enlace directo de cada plataforma', () => {
  const enlaces = enlacesCanales({
    tiktok: ['fran'], twitch: ['fran_tv'], kick: ['fran'],
    youtube: ['@fran', 'UCabcdefghijklmnopqrstuv', 'dQw4w9WgXcQ'],
  });
  assert.deepStrictEqual(enlaces.map((e) => e.url), [
    'https://www.tiktok.com/@fran',
    'https://www.twitch.tv/fran_tv',
    'https://www.youtube.com/@fran',
    'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://kick.com/fran',
  ]);
});

test('canalesParaDiscord avisa cuando no hay canales y enlaza cuando si', () => {
  assert.strictEqual(canalesParaDiscord(enlacesCanales(null)), 'Sin canales vinculados');
  assert.match(canalesParaDiscord(enlacesCanales({ kick: ['fran'] })), /\*\*Kick\*\* \[fran\]\(https:\/\/kick\.com\/fran\)/);
});

test('canalesVinculados lleva los guardados sin stream y descarta los invalidos', () => {
  const bus = new (require('events'))();
  bus.on('canales:lista', (respond) => respond({ tiktok: ['fran'], kick: [] }));
  const enlaces = canalesVinculados(bus, { tiktok: ['fran'], twitch: ['fran_tv'], kick: ['a](http://mal'], youtube: 'no-es-lista' });
  assert.deepStrictEqual(enlaces.map((e) => e.url), ['https://www.tiktok.com/@fran', 'https://www.twitch.tv/fran_tv']);
});
