import { montarEscena, RECURSOS, DURACION_MS } from './escena.js';
import { pararCancion } from './cancion.js';

const RECURSOS_RUTA = 'img/eventos/navidad';

export const navidad = {
  id: 'navidad',
  ventana: { desde: '12-01', hasta: '01-15' }, // MM-DD inclusive; cruza fin de ano, igual que la temporada y la carta (prueba fuera de fechas: ?evento=navidad)
  recursos: RECURSOS,
  sonidos: [{ src: `${RECURSOS_RUTA}/campanas.mp3`, volumen: 0.6 }], // dura lo que Santa esta en pantalla (ver VUELO)
  duracionMs: DURACION_MS,
  montar: montarEscena,
  apagar: pararCancion,
};
