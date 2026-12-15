import { reproducirSonidoUi } from '../sonido-ui.js';

const CLIC = { src: 'audio/ui/ruleta-clic.mp3', volumen: 0.3 };
// A toda velocidad pasan decenas de casillas por segundo: sin tope se apilan los audios y suena a ruido, no a clics.
const ENTRE_CLICS_MS = 40;

let ultimoClic = 0;

/** El clic de la ruleta al pasar de una casilla a otra; lo comparten la ruleta y la marca de la Mystery Ball. */
export function sonarClic() {
  const ahora = window.performance.now();
  if (ahora - ultimoClic < ENTRE_CLICS_MS) return;
  ultimoClic = ahora;
  reproducirSonidoUi(CLIC);
}
