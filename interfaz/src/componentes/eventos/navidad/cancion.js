// Sorpresa al hacer clic en Santa. Dura lo mismo que el Santa indio en pantalla; entra y se apaga con un fundido.
import { fundir } from '../fundir.js';

const VOLUMEN = 0.6;
const ENTRADA_MS = 900;
const SALIDA_MS = 1500;

let cancion = null;
let temporizador = null;
let fundido = null;

export function tocarCancion(duracionMs) {
  cancion ??= new Audio('img/eventos/navidad/cancion.mp3');
  pararCancion();
  cancion.volume = 0;
  cancion.play().catch(() => {}); // decorativa: sin audio la sorpresa sigue
  fundido = fundir(cancion, VOLUMEN, ENTRADA_MS);
  temporizador = setTimeout(() => {
    clearInterval(fundido);
    fundido = fundir(cancion, 0, SALIDA_MS, pararCancion);
  }, Math.max(ENTRADA_MS, duracionMs - SALIDA_MS));
}

export function pararCancion() {
  clearTimeout(temporizador);
  clearInterval(fundido);
  if (!cancion) return;
  cancion.pause();
  cancion.currentTime = 0;
}
