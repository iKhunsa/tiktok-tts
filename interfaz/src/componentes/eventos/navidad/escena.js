import { crearNieve } from '../../temporada/nieve.js';
import { definirHoja, crearSprite } from '../hoja-sprite.js';
import { ESTILOS_NAVIDAD } from './estilos.js';
import { generarRuta } from './ruta-trineo.js';
import { tocarCancion } from './cancion.js';

export const DURACION_MS = 6000;
const RUTA = 'img/eventos/navidad';
const SPRITE_INDIO = `${RUTA}/trineo-indio.webp`; // mismas celdas que trineo.webp
const ID_ESTILO = 'evento-navidad-css';
const COPOS = 70; // mas densa que la de la ventana de temporada: aqui dura solo unos segundos
const CELDA = { ancho: 432, alto: 203 }; // celda de trineo.webp (4x2, 8 cuadros)
const ESCALA = 0.5; // respecto al tamano real del dibujo
const ANCHO_RELATIVO = 0.21; // del ancho de la ventana, como tope en ventanas estrechas
const VUELO = { retraso: 0.35, dur: 5.4 }; // s; termina antes de DURACION_MS

const hojaTrineo = definirHoja({
  nombre: 'nv-trineo-hoja', src: `${RUTA}/trineo.webp`, cols: 4, rows: 2, frames: 8, fps: 12, aspecto: CELDA.ancho / CELDA.alto,
});

function crearEstilo() {
  const estilo = document.createElement('style');
  estilo.id = ID_ESTILO;
  estilo.textContent = [hojaTrineo.css, ESTILOS_NAVIDAD].join('\n');
  return estilo;
}

/** Pasada la mitad del vuelo, al terminar entra otra vez (sin saltos) y la escena dura una vuelta mas. */
function repetirVueloSiVaTarde(trineo, controles) {
  const [vuelo] = trineo.getAnimations();
  if (!vuelo || vuelo.currentTime < (VUELO.retraso + VUELO.dur / 2) * 1000) return;
  vuelo.effect.updateTiming({ iterations: 2 });
  const vueltaMs = VUELO.dur * 1000;
  trineo.closest('.nv-escena').getAnimations()[0]?.effect.updateTiming({ duration: DURACION_MS + vueltaMs });
  controles.prolongar(vueltaMs);
}

/** Lo que le queda al trineo en pantalla, contando las pasadas pendientes. */
function msHastaSalir(trineo) {
  const [vuelo] = trineo.getAnimations();
  return vuelo ? vuelo.effect.getComputedTiming().endTime - vuelo.currentTime : 0;
}

/** Clic en Santa: callan las campanas, suena la cancion y aparece su version india. */
function sorpresa(trineo, sprite, controles) {
  controles.silenciar();
  sprite.style.backgroundImage = `url("${SPRITE_INDIO}")`;
  repetirVueloSiVaTarde(trineo, controles);
  tocarCancion(msHastaSalir(trineo)); // despues de decidir la repeticion: cuenta la segunda pasada
}

/** Santa en su trineo tirado por gatos: cruza la ventana con un recorrido distinto cada vez (ver ruta-trineo.js). */
function crearTrineo({ vista }, controles) {
  const ancho = Math.round(Math.min(CELDA.ancho * ESCALA, vista.width * ANCHO_RELATIVO));
  const { desde, hasta, orientacion, mece } = generarRuta(vista, { ancho, alto: (ancho * CELDA.alto) / CELDA.ancho });
  const trineo = document.createElement('div');
  trineo.className = 'nv-trineo';
  trineo.style.cssText = `--x0:${desde.x}px;--y0:${desde.y}px;--x1:${hasta.x}px;--y1:${hasta.y}px;`
    + `--mx:${mece.x}px;--my:${mece.y}px;--vuelo:${VUELO.dur}s;--retraso:${VUELO.retraso}s`;
  const vaiven = document.createElement('div');
  vaiven.className = 'nv-vaiven';
  const sprite = crearSprite(hojaTrineo, ancho);
  sprite.style.transform = orientacion;
  vaiven.append(sprite);
  trineo.append(vaiven);
  sprite.addEventListener('click', () => sorpresa(trineo, sprite, controles), { once: true });
  return trineo;
}

/** Monta la escena en `capa`; devuelve la funcion que retira los estilos inyectados. */
export function montarEscena(capa, anclas, controles) {
  const estilo = crearEstilo();
  document.head.appendChild(estilo);
  const escena = document.createElement('div');
  escena.className = 'nv-escena';
  escena.style.setProperty('--dur', `${DURACION_MS}ms`);
  crearNieve(escena, COPOS); // sus estilos vienen de temporada.css
  escena.append(crearTrineo(anclas, controles));
  capa.append(escena);
  return () => estilo.remove();
}

export const RECURSOS = [`${RUTA}/trineo.webp`, SPRITE_INDIO];
