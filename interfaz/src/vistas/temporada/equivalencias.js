import { PREMIOS_MISTERIOSOS } from './premios-misteriosos.js';

// Lo que el servidor llama a cada cosa y como lo llama la interfaz.
export const ID_PREMIO = {
  coin_drop: 'coinDrop', coin_boost: 'coinBoost', coin_jackpot: 'coinJackpot',
  mystery_ball: 'mysteryBall', pro_monthly: 'proUnlock', pro_yearly: 'ultimatePro',
};
const ID_MISTERIOSO = { meme: 'meme', wallpaper: 'wallpaper', no_ads: 'sinAds', overlay: 'overlay' };
// Overlays de la temporada: id del servidor -> paquete .epik que viaja con la app, donde se ve su muestra en vivo
// (`overlay`), su texto (`temporada.tienda.jengibre.<clave>`) y la miniatura que trae el propio paquete (`arte`). `miniatura` es la
// carta del Shop: la misma imagen sin el fondo morado, para que se vea sobre el contenedor gris de la carta.
export const OVERLAYS_TEMPORADA = {
  winter_alerts: { epik: 'tiklivetts-jengibre-alerta', overlay: 'alertas', clave: 'globo', arte: 'assets/globo.webp', miniatura: null },
  winter_goals: { epik: 'tiklivetts-arbol-ranking', overlay: 'likes', clave: 'arbol', arte: 'preview.webp', miniatura: 'img/eventos/winter/tienda/arbol.webp' },
  winter_chat: { epik: 'tiklivetts-jengibre-chat', overlay: 'chat', clave: 'chat', arte: 'preview.webp', miniatura: 'img/eventos/winter/tienda/chat.webp' },
  winter_music: { epik: 'tiklivetts-jengibre-musica', overlay: 'musica', clave: 'casete', arte: 'preview.webp', miniatura: 'img/eventos/winter/tienda/casete.webp' },
};
export const EPIK_DE_PRODUCTO = Object.fromEntries(Object.entries(OVERLAYS_TEMPORADA).map(([id, { epik }]) => [id, epik]));

/**
 * Convierte el resultado de abrir una Mystery Ball en lo que dibuja la apertura: el premio base mas su archivo (wallpaper,
 * meme), el overlay concreto si lo es y, si ya lo tenia, las monedas que recibe en su lugar (`repetido`).
 */
export function armarGanador({ categoria, itemId, duplicado, compensacion }) {
  const base = PREMIOS_MISTERIOSOS.find(({ id }) => id === ID_MISTERIOSO[categoria]);
  const repetido = duplicado ? compensacion : 0;
  if (categoria === 'wallpaper') {
    const archivo = `winter-${itemId.split('_')[1]}.jpg`;
    return { ...base, archivo, media: `img/eventos/winter/wallpapers/${archivo}`, repetido };
  }
  if (categoria === 'meme') return { ...base, media: `img/eventos/winter/memes/${itemId}.mp4` };
  if (categoria === 'overlay') return { ...base, overlay: OVERLAYS_TEMPORADA[itemId], repetido };
  return { ...base, repetido };
}
