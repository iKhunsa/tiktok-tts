'use strict';

/* global window, document, URLSearchParams */ // avisarCaja no corre en Node: se sirve como texto dentro de la pagina del .epik

// El diseno corre aislado (sandbox) y solo el sabe donde dibuja: este script, que la app anade a su pagina al
// servirla, avisa la caja de lo que se ve dentro de `.epik-lienzo` cada vez que cambia. Asi vale para cualquier
// .epik ya empaquetado. El lienzo suele ser mayor que el dibujo: solo se usa entero si no hay nada pintado.
function avisarCaja() {
  // Solo el editor selecciona y mide: en OBS la pagina llega sin `preview=1` y no se revisa nada.
  if (new URLSearchParams(window.location.search).get('preview') !== '1') return;

  const pinta = (elemento, estilo) => /^(img|video|canvas|svg)$/i.test(elemento.tagName)
    || [...elemento.childNodes].some((nodo) => nodo.nodeType === 3 && nodo.textContent.trim())
    || estilo.backgroundImage !== 'none' || estilo.backgroundColor !== 'rgba(0, 0, 0, 0)'
    || estilo.boxShadow !== 'none' || parseFloat(estilo.borderTopWidth) > 0;

  const recortada = (elemento, lienzo) => {
    let { left, top, right, bottom } = elemento.getBoundingClientRect();
    for (let padre = elemento.parentElement; padre && padre !== lienzo.parentElement; padre = padre.parentElement) {
      if (window.getComputedStyle(padre).overflow === 'visible') continue;
      const marco = padre.getBoundingClientRect();
      [left, top, right, bottom] = [Math.max(left, marco.left), Math.max(top, marco.top), Math.min(right, marco.right), Math.min(bottom, marco.bottom)];
    }
    return { left, top, right, bottom };
  };

  const medir = (lienzo) => {
    const cajas = [...lienzo.querySelectorAll('*')]
      .filter((elemento) => elemento.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false
        && pinta(elemento, window.getComputedStyle(elemento)))
      .map((elemento) => recortada(elemento, lienzo))
      .filter((caja) => caja.right > caja.left && caja.bottom > caja.top
        && Math.max(caja.right - caja.left, caja.bottom - caja.top) >= 12); // la nieve y las chispas no agrandan la caja
    if (!cajas.length) return lienzo.getBoundingClientRect();
    const left = Math.min(...cajas.map((caja) => caja.left));
    const top = Math.min(...cajas.map((caja) => caja.top));
    return { left, top, width: Math.max(...cajas.map((caja) => caja.right)) - left, height: Math.max(...cajas.map((caja) => caja.bottom)) - top };
  };

  let anterior = '';
  setInterval(() => {
    const lienzo = document.querySelector('.epik-lienzo') || document.body.firstElementChild;
    if (!lienzo) return;
    const { left, top, width, height } = medir(lienzo);
    const actual = [left, top, width, height].map(Math.round).join();
    if (actual === anterior) return;
    anterior = actual;
    window.parent.postMessage({ epik: 1, tipo: 'caja', datos: { left, top, width, height } }, '*');
  }, 500);
}

const conMedidor = (html) => `${html}\n<script>(${avisarCaja})();</script>\n`;

module.exports = { conMedidor };
