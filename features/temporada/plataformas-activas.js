'use strict';

const PLATAFORMAS = ['tiktok', 'twitch', 'youtube', 'kick'];

/** Lista de plataformas con al menos 1 canal conectado, a partir del payload de canal:estado#'lista-canales'. */
function plataformasActivas(payload) {
  return PLATAFORMAS.filter((p) => Array.isArray(payload[p]) && payload[p].length > 0);
}

module.exports = { plataformasActivas, PLATAFORMAS };
