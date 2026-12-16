import { aplicarTraducciones } from '../../nucleo/i18n/i18n.js';
import { crearNieve } from '../temporada/nieve.js';
import { prefiereMovimientoReducido } from '../eventos/movimiento-reducido.js';
import { crearEscena } from './plantilla.js';
import { crearLineaDeTiempo, REPOSO } from './linea-de-tiempo.js';
import { sonarPapel } from './sonido-papel.js';

const SALIDA_MS = 220;

/**
 * El sobre sale del boton de la barra, se abre al tocarlo y deja leer la carta; al cerrar hace el camino inverso.
 * Todo el movimiento vive en una sola linea de tiempo: abrir/cerrar es solo elegir hacia donde se reproduce.
 */
export function mostrarCarta() {
  if (document.querySelector('.carta')) return;
  const focoPrevio = document.activeElement;
  const piezas = crearEscena();
  const { capa, abrir, cerrar } = piezas;
  document.body.append(capa);
  crearNieve(capa);
  aplicarTraducciones(capa);

  const conMovimiento = !prefiereMovimientoReducido();
  const linea = crearLineaDeTiempo(piezas);
  let estado = 'entrando'; // entrando -> reposo -> abriendo -> leyendo -> cerrando
  let viaje;
  let retirada = false;

  /** Lleva la linea de tiempo al instante `destino` a velocidad real, desde donde este (interrumpible). */
  const irA = (destino) => new Promise((terminado) => {
    viaje?.kill();
    viaje = linea.tweenTo(destino, { ease: 'none', onComplete: terminado });
  });

  const leer = () => {
    estado = 'leyendo';
    cerrar.disabled = false;
    cerrar.focus({ preventScroll: true });
  };

  async function entrar() {
    if (!conMovimiento) { linea.progress(0); return leer(); }
    linea.progress(1); // empieza guardada en el boton de la barra
    await irA(REPOSO);
    if (estado !== 'entrando') return;
    estado = 'reposo';
    abrir.disabled = false;
    abrir.focus({ preventScroll: true });
  }

  async function abrirSobre() {
    if (estado !== 'reposo') return;
    estado = 'abriendo';
    abrir.disabled = true;
    sonarPapel();
    await irA(0);
    if (estado === 'abriendo') leer();
  }

  function retirar() {
    if (retirada) return;
    retirada = true;
    document.removeEventListener('keydown', alTeclear, true);
    window.removeEventListener('resize', alRedimensionar);
    capa.classList.add('is-saliendo');
    setTimeout(() => {
      viaje?.kill();
      linea.kill();
      capa.remove();
      focoPrevio?.focus?.();
    }, SALIDA_MS);
  }

  async function guardar() {
    if (estado === 'cerrando') return retirar(); // segundo Esc: sin esperar la animacion
    estado = 'cerrando';
    abrir.disabled = true;
    cerrar.disabled = true;
    if (conMovimiento) {
      sonarPapel(0.3);
      await irA(linea.duration());
    }
    retirar();
  }

  /** Las posiciones dependen del tamano de la ventana: se recalculan sin mover la linea de tiempo de donde esta. */
  function alRedimensionar() {
    linea.invalidate().time(linea.time());
  }

  /** El Tab no se escapa a la app de detras: alterna entre los controles que hay a la vista. */
  function retenerFoco(evento) {
    evento.preventDefault();
    const controles = [abrir, cerrar].filter((control) => !control.disabled);
    if (!controles.length) return;
    controles[(controles.indexOf(document.activeElement) + 1) % controles.length].focus({ preventScroll: true });
  }
  function alTeclear(evento) {
    if (evento.key === 'Tab') return retenerFoco(evento);
    if (evento.key !== 'Escape') return;
    evento.preventDefault();
    evento.stopPropagation();
    guardar();
  }

  document.addEventListener('keydown', alTeclear, true);
  window.addEventListener('resize', alRedimensionar);
  abrir.addEventListener('click', abrirSobre);
  cerrar.addEventListener('click', guardar);
  entrar();
}
