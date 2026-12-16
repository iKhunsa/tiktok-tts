'use strict';

const { parseAmount } = require('./parse-amount');

const USD_POR_BIT = 0.01;
const USD_POR_KICK = 0.01;

/**
 * Valor en USD estimado de una donacion, comun a las 4 plataformas.
 * `usdValue` ya viene calculado para TikTok (monedas x 0.0103); el resto se convierte aqui.
 * ponytail: el Super Chat cuenta su cifra tal cual, sin convertir la moneda; sumar tasas de cambio si hace falta.
 * Las suscripciones de Twitch no traen monto: no suman.
 */
function donationUsd({ platform, kind, amount, usdValue }) {
  if (platform === 'tiktok') return Number(usdValue) || 0;
  if (kind === 'cheer') return (Number(amount) || 0) * USD_POR_BIT;
  if (kind === 'kicksgift') return (Number(amount) || 0) * USD_POR_KICK;
  if (kind === 'superchat') return parseAmount(amount);
  return 0;
}

module.exports = { donationUsd };
