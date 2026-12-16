import { t } from '../../nucleo/i18n/i18n.js';

const IMAGEN = 'img/eventos/navidad/carta.webp'; // la carta ya viene escrita en la imagen

/**
 * El DOM de la carta: la capa oscura y, dentro de `.carta-escena` (= el sobre), sus piezas.
 * La hoja es la imagen a tamano completo; la linea de tiempo la encoge para que quepa en el sobre.
 */
export function crearEscena() {
  const capa = document.createElement('div');
  capa.className = 'modal-overlay show carta';
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-modal', 'true');
  capa.setAttribute('aria-label', t('carta.titulo'));
  capa.innerHTML = `
    <div class="carta-escena">
      <span class="carta-fondo"></span>
      <img class="carta-hoja" src="${IMAGEN}" width="1536" height="1024" decoding="async" alt="${t('carta.titulo')}">
      <span class="carta-bolsillo"></span>
      <span class="carta-solapa"></span>
      <span class="carta-sello"><img src="icons/favorite.svg" alt=""></span>
      <button type="button" class="carta-abrir" disabled data-i18n-aria-label="carta.tocar"></button>
      <button type="button" class="carta-cerrar" disabled data-i18n="carta.cerrar"></button>
    </div>
    <p class="carta-pista" data-i18n="carta.tocar"></p>`;
  const pieza = (nombre) => capa.querySelector(`.carta-${nombre}`);
  return {
    capa,
    escena: pieza('escena'),
    fondo: pieza('fondo'),
    hoja: pieza('hoja'),
    bolsillo: pieza('bolsillo'),
    solapa: pieza('solapa'),
    sello: pieza('sello'),
    abrir: pieza('abrir'),
    cerrar: pieza('cerrar'),
    pista: pieza('pista'),
  };
}

/** Lee del DOM las medidas que necesita `calcularGeometria`. Usa tamanos de layout: no cambian mientras algo se anima. */
export function medirEscena({ capa, escena, hoja }) {
  const marco = capa.getBoundingClientRect();
  const boton = document.getElementById('titlebarLetter');
  const caja = boton && !boton.hidden ? boton.getBoundingClientRect() : null;
  return {
    sobre: {
      ancho: escena.offsetWidth,
      alto: escena.offsetHeight,
      cx: marco.left + escena.offsetLeft + escena.offsetWidth / 2,
      cy: marco.top + escena.offsetTop + escena.offsetHeight / 2,
    },
    carta: { ancho: hoja.offsetWidth },
    boton: caja && { ancho: caja.width, cx: caja.left + caja.width / 2, cy: caja.top + caja.height / 2 },
  };
}
