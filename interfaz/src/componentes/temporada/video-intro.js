import { aplicarTraducciones } from '../../nucleo/i18n/i18n.js';

const SALIDA_MS = 700;
const ESPERA_ARRANQUE_MS = 4000; // si en este tiempo no empezo a reproducirse, se sigue sin video

/**
 * Video de entrada de una temporada sobre el gris de la app, sin ninguna interfaz salvo "Saltar".
 * `alTerminar` se llama al empezar la salida, para que la bienvenida quede montada debajo del fundido.
 * Un video que no carga o no arranca cuenta como terminado: nunca deja la app tapada.
 * `alEmpezar` se llama cuando el video ya suena; `alSaltar`, si lo cierran antes de tiempo (boton o Esc).
 */
export function reproducirIntro(src, alTerminar, { alEmpezar, alSaltar } = {}) {
  const capa = document.createElement('div');
  capa.className = 'temporada-intro';
  capa.innerHTML = `
    <video src="${src}" playsinline preload="auto"></video>
    <button type="button" class="temporada-intro-saltar" data-i18n="temporada.saltar"></button>`;
  document.body.append(capa);
  aplicarTraducciones(capa);
  const video = capa.querySelector('video');

  let terminado = false;
  const terminar = () => {
    if (terminado) return;
    terminado = true;
    clearTimeout(esperaArranque);
    document.removeEventListener('keydown', alTeclear, true);
    video.pause();
    alTerminar();
    capa.classList.add('is-saliendo');
    setTimeout(() => capa.remove(), SALIDA_MS);
  };
  const saltar = () => { alSaltar?.(); terminar(); };
  function alTeclear(evento) {
    if (evento.key !== 'Escape') return;
    evento.preventDefault();
    evento.stopPropagation();
    saltar();
  }
  const esperaArranque = setTimeout(terminar, ESPERA_ARRANQUE_MS);

  document.addEventListener('keydown', alTeclear, true);
  capa.querySelector('button').addEventListener('click', saltar);
  video.addEventListener('playing', () => { clearTimeout(esperaArranque); alEmpezar?.(); }, { once: true });
  video.addEventListener('ended', terminar);
  video.addEventListener('error', terminar);
  video.play().catch(terminar);
}
