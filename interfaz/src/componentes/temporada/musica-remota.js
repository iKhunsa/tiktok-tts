/* global BroadcastChannel */
import { CANAL_MUSICA } from './musica-canal.js';

const canal = new BroadcastChannel(CANAL_MUSICA);
const oyentes = new Set();
let estado = { sonando: false, silenciada: false };

canal.onmessage = ({ data }) => {
  if (data.tipo !== 'estado') return;
  estado = data;
  oyentes.forEach((oyente) => oyente());
};
canal.postMessage({ tipo: 'consulta' });

/** Misma forma que la musica de la ventana principal: la ventana de la temporada solo la mira y la silencia. */
export const musicaRemota = {
  sonando: () => estado.sonando,
  silenciada: () => estado.silenciada,
  alternar: () => canal.postMessage({ tipo: 'alternar' }),
  alCambiar: (oyente) => oyentes.add(oyente),
};
