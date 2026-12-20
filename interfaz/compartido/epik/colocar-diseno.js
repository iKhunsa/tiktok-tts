import { aplicarAlineacion } from '../estilo/aplicar-alineacion.js';

const MOVIDO = 'var(--dx, 0px) var(--dy, 0px)';

/**
 * El diseno .epik vive en un iframe aislado a pantalla completa. La app mueve el iframe entero (con las mismas
 * --dx/--dy que los demas overlays) y deja encima una caja invisible donde el diseno dice que esta dibujando
 * (mensaje `caja`, features/epik/medidor.js): es lo que el editor selecciona y mide.
 * `alEscalar(escala)`: el editor esta redimensionando en vivo (escribe --escala en la raiz).
 */
export function colocarDiseno(marco, cfg, alEscalar) {
  aplicarAlineacion(cfg);
  marco.style.translate = MOVIDO;
  const caja = document.createElement('div');
  caja.className = 'medio epik-caja'; // `.medio`: el editor la cuenta como contenido aunque sea casi todo el lienzo
  caja.style.cssText = `position:fixed;translate:${MOVIDO};`;
  marco.after(caja);

  window.addEventListener('message', ({ source, data }) => {
    if (source !== marco.contentWindow || data?.epik !== 1 || data.tipo !== 'caja') return;
    for (const lado of ['left', 'top', 'width', 'height']) caja.style[lado] = `${Number(data.datos[lado])}px`;
  });

  let escala = cfg.escala || 1;
  new window.MutationObserver(() => {
    const viva = Number(document.documentElement.style.getPropertyValue('--escala'));
    if (!viva || viva === escala) return;
    escala = viva;
    alEscalar(viva);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
}
