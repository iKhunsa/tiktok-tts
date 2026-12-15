'use strict';

const YOUTUBE_CHANNEL_ID = /^UC[\w-]{22}$/;
const YOUTUBE_VIDEO_ID = /^[\w-]{11}$/;

function youtubeUrl(clave) {
  if (clave.startsWith('@')) return `https://www.youtube.com/${clave}`;
  if (YOUTUBE_CHANNEL_ID.test(clave)) return `https://www.youtube.com/channel/${clave}`;
  if (YOUTUBE_VIDEO_ID.test(clave)) return `https://www.youtube.com/watch?v=${clave}`;
  return `https://www.youtube.com/@${clave}`;
}

const PLATAFORMAS = [
  { clave: 'tiktok', nombre: 'TikTok', url: (c) => `https://www.tiktok.com/@${c}` },
  { clave: 'twitch', nombre: 'Twitch', url: (c) => `https://www.twitch.tv/${c}` },
  { clave: 'youtube', nombre: 'YouTube', url: youtubeUrl },
  { clave: 'kick', nombre: 'Kick', url: (c) => `https://kick.com/${c}` },
];

/** { tiktok: ['a'], twitch: [...] } -> [{ plataforma, canal, url }] con el enlace directo al canal. */
function enlacesCanales(lista) {
  return PLATAFORMAS.flatMap(({ clave, nombre, url }) =>
    (lista?.[clave] || []).map((canal) => ({ plataforma: nombre, canal, url: url(canal) })));
}

/** Pregunta al dominio canales (por el bus) que canales tiene vinculados el usuario ahora. */
function canalesVinculados(bus) {
  let lista = null;
  try { bus.emit('canales:lista', (v) => { lista = v; }); } catch (_) { /* sin bus: sin canales */ }
  return enlacesCanales(lista);
}

/** Texto para el embed de Discord: una linea por canal con enlace markdown. */
function canalesParaDiscord(enlaces) {
  if (!enlaces.length) return 'Sin canales conectados';
  return enlaces.map((e) => `**${e.plataforma}** [${e.canal}](${e.url})`).join('\n').slice(0, 1000);
}

/** Texto plano para el correo. */
function canalesParaCorreo(enlaces) {
  return enlaces.map((e) => `${e.plataforma}: ${e.url}`).join('\n');
}

module.exports = { enlacesCanales, canalesVinculados, canalesParaDiscord, canalesParaCorreo };
