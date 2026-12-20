import { calcularAlineacion } from './editor-guias.js';

// Mover la capa seleccionada en el editor: arrastre imantado y flechas del teclado, ambos sobre crearArrastre().
// `entorno`: { lienzo, escala, cajas, guias } (ver entornoDe en editor-lienzo.js), medido una vez al empezar el gesto.

const IMAN_PX = 6; // en pantalla, igual con cualquier zoom
const AVISO_MS = 800;
let temporizador = 0;

function pintarGuias({ guias, escala }, x = [], y = []) {
  clearTimeout(temporizador);
  const linea = (eje, lado) => (valor) => {
    const guia = document.createElement('div');
    guia.className = `edi-guia ${eje}`;
    guia.style[lado] = `${valor * escala}px`;
    return guia;
  };
  guias.replaceChildren(...x.map(linea('x', 'left')), ...y.map(linea('y', 'top')));
}

/** Envuelve el arrastre: el puntero se corrige para encajar en las guias. Con Ctrl se mueve libre, como en OBS. */
export function gestoImantado(arrastre, inicio, caja, entorno) {
  const { lienzo, escala, cajas } = entorno;
  arrastre.iniciar(inicio);
  return {
    mover(evento) {
      if (!caja || evento.ctrlKey || evento.metaKey) {
        pintarGuias(entorno);
        return arrastre.mover(evento);
      }
      const dx = (evento.clientX - inicio.clientX) / escala;
      const dy = (evento.clientY - inicio.clientY) / escala;
      const movida = { izquierda: caja.izquierda + dx, derecha: caja.derecha + dx, arriba: caja.arriba + dy, abajo: caja.abajo + dy };
      const { x, y } = calcularAlineacion(movida, lienzo, cajas, IMAN_PX / escala);
      pintarGuias(entorno, x.lineas, y.lineas);
      return arrastre.mover({ clientX: evento.clientX + x.correccion * escala, clientY: evento.clientY + y.correccion * escala });
    },
    soltar() {
      pintarGuias(entorno);
      return arrastre.soltar();
    },
  };
}

/** Mueve (x, y) pixeles del lienzo y guarda. */
export function empujar(arrastre, x, y, escala) {
  arrastre.iniciar({ clientX: 0, clientY: 0 });
  arrastre.mover({ clientX: x * escala, clientY: y * escala });
  return arrastre.soltar();
}

/** Ensena un momento con que quedo alineada la caja, sin moverla (para las flechas). */
export function mostrarGuias(caja, entorno) {
  if (!caja) return;
  const { x, y } = calcularAlineacion(caja, entorno.lienzo, entorno.cajas, 0.5);
  pintarGuias(entorno, x.lineas, y.lineas);
  temporizador = setTimeout(() => pintarGuias(entorno), AVISO_MS);
}
