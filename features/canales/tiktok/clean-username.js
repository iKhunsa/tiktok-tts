'use strict';

// TikTok solo permite letras, numeros, "_" y "." en el @usuario. Si queda
// algo fuera de eso (tipicamente un espacio) es casi siempre el nombre para
// mostrar, no el handle -- TikTokLiveClient intenta armar la URL del live con
// eso y nunca logra firmar la peticion (SIGNING_FAILED en bucle, sin fin,
// reintentado para siempre por el supervisor). connectTiktokChannel usa esta
// regex para cortarlo antes de intentar la conexion.
const USERNAME_VALIDO = /^[a-zA-Z0-9_.]+$/;

function cleanTiktokUsername(value = '') {
  return String(value).replace('@', '').trim();
}

module.exports = { cleanTiktokUsername, USERNAME_VALIDO };
