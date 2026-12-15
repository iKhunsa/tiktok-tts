import { PREMIOS_MISTERIOSOS } from './premios-misteriosos.js';

// Lo que el servidor llama a cada cosa y como lo llama la interfaz.
export const ID_PREMIO = {
  coin_drop: 'coinDrop', coin_boost: 'coinBoost', coin_jackpot: 'coinJackpot',
  mystery_ball: 'mysteryBall', pro_monthly: 'proUnlock', pro_yearly: 'ultimatePro',
};
const ID_MISTERIOSO = { meme: 'meme', wallpaper: 'wallpaper', no_ads: 'sinAds', overlay: 'overlay' };
// Overlays del Shop: id del servidor -> paquete .epik que viaja con la app.
export const EPIK_DE_PRODUCTO = {
  winter_chat: 'tiklivetts-jengibre-chat',
  winter_music: 'tiklivetts-jengibre-musica',
  winter_goals: 'tiklivetts-arbol-ranking',
  winter_alerts: 'tiklivetts-jengibre-alerta',
};

/**
 * Convierte el resultado de abrir una Mystery Ball en lo que dibuja la apertura: el premio base mas su archivo (wallpaper,
 * meme) y, si ya lo tenia, las monedas que recibe en su lugar (`repetido`).
 */
export function armarGanador({ categoria, itemId, duplicado, compensacion }) {
  const base = PREMIOS_MISTERIOSOS.find(({ id }) => id === ID_MISTERIOSO[categoria]);
  const repetido = duplicado ? compensacion : 0;
  if (categoria === 'wallpaper') {
    const archivo = `winter-${itemId.split('_')[1]}.jpg`;
    return { ...base, archivo, media: `img/eventos/winter/wallpapers/${archivo}`, repetido };
  }
  if (categoria === 'meme') return { ...base, media: `img/eventos/winter/memes/${itemId}.mp4` };
  return { ...base, repetido };
}
