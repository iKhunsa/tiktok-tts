// Sobre animado portado a DOM + CSS desde Ephemera "envelope" (MIT, (c) KerrShift):
// https://ephemera.kerrshift.com/components/envelope
import { aplicarTraducciones } from '../../nucleo/i18n/i18n.js';
import { crearNieve } from '../temporada/nieve.js';
import { prefiereMovimientoReducido } from '../eventos/movimiento-reducido.js';
import { sonarPapel } from './sonido-papel.js';
import { escribirAMano, puedeEscribirse } from './escribir-a-mano.js';

const ABRIR_SOBRE_MS = 1250; // solapa (550 ms) + hoja que asoma (450 ms de espera + 700 ms)
const SALIDA_MS = 220;
const PLEGAR_MS = 380;
const CERRAR_SOLAPA_MS = 800;
const VOLAR_MS = 420;
const CURVA = 'cubic-bezier(0.23, 1, 0.32, 1)';
const PARRAFOS = ['p1', 'p2', 'p3', 'p4', 'p5'];

const parrafo = (clave, clase, i) => `<p class="${clase}" style="--i:${i}" data-i18n="carta.${clave}"></p>`;

const html = () => `
  <button type="button" class="carta-sobre" data-i18n-aria-label="carta.tocar">
    <span class="sobre-fondo"></span>
    <span class="sobre-hoja"><span data-i18n="carta.titulo"></span></span>
    <span class="sobre-bolsillo"></span>
    <span class="sobre-solapa"></span>
    <span class="sobre-sello"><img src="icons/favorite.svg" alt=""></span>
  </button>
  <p class="carta-pista" data-i18n="carta.tocar"></p>
  <article class="carta-papel">
    <div class="carta-texto" tabindex="0">
      <h2 id="cartaTitulo" style="--i:0" data-i18n="carta.titulo"></h2>
      ${parrafo('saludo', 'carta-saludo', 1)}
      ${PARRAFOS.map((clave, n) => parrafo(clave, '', n + 2)).join('')}
      ${parrafo('feliz', 'carta-feliz', 7)}
      ${parrafo('despedida', 'carta-despedida', 8)}
      ${parrafo('firma', 'carta-firma', 9)}
    </div>
    <button type="button" class="carta-cerrar" data-i18n="carta.cerrar"></button>
  </article>`;

/** Transform que deja `elemento` justo encima de `destino`: la carta sale de la hoja (o vuelve a ella) como una pieza. */
function transformHacia(elemento, destino) {
  const de = elemento.getBoundingClientRect();
  const a = destino.getBoundingClientRect();
  const x = a.left + a.width / 2 - (de.left + de.width / 2);
  const y = a.top + a.height / 2 - (de.top + de.height / 2);
  return `translate(${x}px, ${y}px) scale(${a.width / de.width}, ${a.height / de.height})`;
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** La carta vuelve al sobre, el sobre se cierra y vuela a su boton de la barra: asi se sabe donde releerla. */
async function guardarEnSobre(capa) {
  const papel = capa.querySelector('.carta-papel');
  const sobre = capa.querySelector('.carta-sobre');
  const boton = document.getElementById('titlebarLetter');
  if (capa.classList.contains('is-leyendo')) {
    const plegada = transformHacia(papel, capa.querySelector('.sobre-hoja'));
    capa.classList.add('is-plegando');
    await papel.animate([{ transform: 'none' }, { transform: plegada, opacity: 0.4 }], { duration: PLEGAR_MS, easing: CURVA, fill: 'forwards' }).finished;
    capa.classList.remove('is-leyendo');
  }
  capa.classList.add('is-cerrando');
  capa.classList.remove('is-abriendo');
  sonarPapel(0.3);
  await esperar(CERRAR_SOLAPA_MS);
  if (!boton) return;
  const destino = transformHacia(sobre, boton);
  await sobre.animate([{ transform: 'none', opacity: 1 }, { transform: destino, opacity: 0.2 }], { duration: VOLAR_MS, easing: CURVA, fill: 'forwards' }).finished;
}

/** Sobre cerrado sobre la app oscurecida: al tocarlo se abre y de el sale la carta. */
export function mostrarCarta() {
  if (document.querySelector('.carta')) return;
  const focoPrevio = document.activeElement;
  const capa = document.createElement('div');
  capa.className = 'modal-overlay show carta';
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-modal', 'true');
  capa.setAttribute('aria-labelledby', 'cartaTitulo');
  capa.innerHTML = html();
  crearNieve(capa);
  document.body.append(capa);
  aplicarTraducciones(capa);

  const sobre = capa.querySelector('.carta-sobre');
  const papel = capa.querySelector('.carta-papel');
  const botonCerrar = capa.querySelector('.carta-cerrar');
  let espera;
  let escritura;
  const texto = capa.querySelector('.carta-texto');
  texto.addEventListener('click', () => escritura?.completar());

  const desplegar = () => {
    capa.classList.add('is-leyendo');
    if (!prefiereMovimientoReducido()) {
      if (puedeEscribirse()) escritura = escribirAMano(texto);
      papel.animate([{ transform: transformHacia(papel, capa.querySelector('.sobre-hoja')) }, { transform: 'none' }], { duration: 600, easing: CURVA });
    }
    botonCerrar.focus({ preventScroll: true });
  };
  sobre.addEventListener('click', () => {
    sobre.disabled = true;
    capa.classList.add('is-abriendo');
    sonarPapel();
    espera = setTimeout(desplegar, ABRIR_SOBRE_MS);
  });

  let cerrando = false;
  const retirar = () => {
    document.removeEventListener('keydown', alTeclear, true);
    capa.classList.add('is-saliendo');
    setTimeout(() => { escritura?.destruir(); capa.remove(); focoPrevio?.focus?.(); }, SALIDA_MS);
  };
  const cerrar = () => {
    if (cerrando) return retirar(); // segundo Esc: sin esperar la animacion
    cerrando = true;
    clearTimeout(espera);
    if (prefiereMovimientoReducido()) return retirar();
    guardarEnSobre(capa).catch(() => {}).then(retirar);
  };
  /** El Tab no se escapa a la app de detras: alterna entre los controles visibles de la carta. */
  const retenerFoco = (evento) => {
    evento.preventDefault();
    const controles = capa.classList.contains('is-leyendo') ? [botonCerrar, capa.querySelector('.carta-texto')] : [sobre];
    const siguiente = (controles.indexOf(document.activeElement) + 1) % controles.length;
    controles[siguiente].focus({ preventScroll: true });
  };
  function alTeclear(evento) {
    if (evento.key === 'Tab') return retenerFoco(evento);
    if (evento.key !== 'Escape') return;
    evento.preventDefault();
    evento.stopPropagation();
    cerrar();
  }
  document.addEventListener('keydown', alTeclear, true);
  botonCerrar.addEventListener('click', cerrar);
  sobre.focus({ preventScroll: true });
}
