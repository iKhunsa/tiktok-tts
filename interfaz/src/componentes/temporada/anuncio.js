import { aplicarTraducciones } from '../../nucleo/i18n/i18n.js';
import { crearNieve } from './nieve.js';
import { abrirVentanaTemporada } from './abrir-ventana.js';
import { marcarTemporadaAnunciada } from './estado.js';
import { sugerirBotonTemporada } from './boton.js';
import { detenerMusica } from './musica.js';

const SALIDA_MS = 220;

/**
 * Pantalla de bienvenida de una temporada, a ventana completa y con un unico boton grande ("Descubre mas") y, debajo, un
 * "Ahora no" discreto. Se muestra una sola vez por cuenta: cualquiera de las dos salidas (o Esc) la marca como vista.
 * Entrar abre la ventana de la temporada (la musica sigue hasta que se cierre); "Ahora no" (o Esc) corta la musica y hace latir
 * el boton de la barra de titulo para que sepan donde esta.
 */
export function mostrarAnuncio(temporada, alCerrar) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay show temporada-anuncio';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'temporadaAnuncioTitulo');
  overlay.innerHTML = `
    <img class="temporada-escena" src="${temporada.invitacion || temporada.escena}" alt="">
    <div class="temporada-contenido"><h2 id="temporadaAnuncioTitulo" class="temporada-titulo"><span class="temporada-titulo-1" data-i18n="temporada.${temporada.id}.invitacion.titulo"></span></h2>
      <p class="temporada-texto" data-i18n="temporada.${temporada.id}.invitacion.descripcion"></p>
      <button type="button" class="temporada-cta" data-descubrir data-i18n="temporada.${temporada.id}.invitacion.cta"></button>
      <button type="button" class="temporada-ahora-no" data-ahora-no data-i18n="temporada.ahoraNo"></button>
    </div>`;
  crearNieve(overlay);
  document.body.append(overlay);
  aplicarTraducciones(overlay);

  const cerrar = (despues) => {
    marcarTemporadaAnunciada(temporada.id);
    document.removeEventListener('keydown', alTeclear, true);
    overlay.classList.add('is-saliendo');
    setTimeout(() => { overlay.remove(); despues?.(); alCerrar?.(); }, SALIDA_MS);
  };
  const rechazar = () => { detenerMusica(); cerrar(sugerirBotonTemporada); };
  function alTeclear(evento) {
    if (evento.key !== 'Escape') return;
    evento.preventDefault();
    evento.stopPropagation();
    rechazar();
  }
  document.addEventListener('keydown', alTeclear, true);
  overlay.querySelector('[data-descubrir]').addEventListener('click', () => cerrar(() => abrirVentanaTemporada(temporada)));
  overlay.querySelector('[data-ahora-no]').addEventListener('click', rechazar);
  overlay.tabIndex = -1; // el foco entra al dialogo sin marcar el boton: Tab llega primero a "Descubre mas"
  overlay.focus({ preventScroll: true });
}
