import '../../estilos/temporada-musica.css';
import { t } from '../../nucleo/i18n/i18n.js';

function crearBoton(alternar) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'temporada-musica';
  boton.innerHTML = '<img class="icon-inline" src="icons/volume_up.svg" alt="">';
  boton.addEventListener('click', alternar);
  return boton;
}

function pintar(boton, silenciada) {
  const etiqueta = t(silenciada ? 'temporada.activarMusica' : 'temporada.silenciarMusica');
  boton.setAttribute('aria-label', etiqueta);
  boton.title = etiqueta;
  boton.setAttribute('aria-pressed', String(silenciada));
  boton.querySelector('img').src = `icons/${silenciada ? 'volume_off' : 'volume_up'}.svg`;
}

/**
 * Boton discreto en una esquina para silenciar la musica de la temporada; existe solo mientras suena.
 * `fuente` = { sonando, silenciada, alternar, alCambiar }: la musica de la ventana principal o su espejo en la de la temporada.
 */
export function vincularBotonMusica(fuente) {
  let boton = null;
  const actualizar = () => {
    if (!fuente.sonando()) { boton?.remove(); boton = null; return; }
    if (!boton) { boton = crearBoton(fuente.alternar); document.body.append(boton); }
    pintar(boton, fuente.silenciada());
  };
  fuente.alCambiar(actualizar);
  actualizar();
}
