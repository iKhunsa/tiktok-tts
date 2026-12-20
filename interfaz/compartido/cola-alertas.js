import { aplicarPosicionTexto } from './posicion-texto-alerta.js';
import { reproducirSonidoAlerta } from './sonido-alerta.js';

/**
 * Cola de alertas con auto-dismiss, compartida por overlay-alertas.html
 * (regalos/subs/cheers/raids) y overlay-alertas-social.html (follow/share).
 * Antes cada uno tenia su propia copia de enqueue/processQueue/dismiss.
 *
 * @param {(evento: any) => void} mostrar - crea y anima la tarjeta de un evento
 * @param {{maxPendientes?: number}} [opciones] - pasado el tope, los eventos nuevos se descartan
 */
export function crearColaAlertas(mostrar, { maxPendientes = Infinity } = {}) {
  const cola = [];
  let mostrando = false;

  function procesar() {
    if (!cola.length) { mostrando = false; return; }
    mostrando = true;
    mostrar(cola.shift(), procesar);
  }

  function encolar(evento) {
    if (cola.length >= maxPendientes) return;
    cola.push(evento);
    if (!mostrando) procesar();
  }

  return { encolar };
}

/**
 * Pone la tarjeta de una alerta en pantalla. En vivo suena y se retira sola; en la vista previa queda fija y la
 * siguiente (una prueba del editor) la reemplaza, asi que la cola no espera por ella.
 */
export function colocarAlerta(tarjeta, { cfg, vistaPrevia, duracion, alTerminar }) {
  aplicarPosicionTexto(tarjeta, cfg);
  if (vistaPrevia) {
    document.querySelector('.alert-card')?.remove();
    document.body.append(tarjeta);
    alTerminar();
    return;
  }
  document.body.append(tarjeta);
  reproducirSonidoAlerta(cfg);
  programarRetiro(tarjeta, duracion, alTerminar, cfg.animacionSalida);
}

/** Programa el retiro de una tarjeta tras `dur` ms, con red de seguridad
 * si animationend nunca dispara. `salida` es la clase de animaciones.css. */
export function programarRetiro(card, dur, alTerminar, salida = 'sale-fade') {
  setTimeout(() => {
    if (salida === 'ninguna') { card.remove(); alTerminar(); return; }
    card.classList.add('leaving', salida);
    card.addEventListener('animationend', () => { card.remove(); alTerminar(); }, { once: true });
  }, dur);
  setTimeout(() => { if (card.parentNode) { card.remove(); alTerminar(); } }, dur + 1500);
}

export const PLATFORM_META = {
  tiktok: { label: 'TIKTOK', color: '#ff0050' },
  twitch: { label: 'TWITCH', color: '#9146FF' },
  youtube: { label: 'YOUTUBE', color: '#FF0000' },
  kick: { label: 'KICK', color: '#53FC18' },
};
