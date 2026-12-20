import { $, capas, estado, editor, estaBloqueada, orden, sinZ, urlVistaPrevia } from './editor-estado.js';
import { formatoActual } from '../lienzo-overlay.js';
import { ESQUEMAS } from '../../../../compartido/estilo/esquemas.js';
import { cajaContenido, contenidoBajo, esFondo } from './editor-deteccion.js';
import { empujar, gestoImantado, mostrarGuias } from './editor-mover.js';
import { iniciarTiradores } from './editor-redimensionar.js';
import { abrirMenuCapa } from './editor-lista-capas.js';

// El escenario: medidas y zoom, que capa hay bajo el puntero, el marco de seleccion y como se mueve con raton o flechas.
const FLECHAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const ZOOM_MAX = 8;
let zoom = 1; // 1 = el canvas cabe entero en el escenario; Ctrl + rueda lo acerca
let arrastreActivo = null;
let mano = false; // Espacio pulsado: arrastrar desplaza el lienzo (tras hacer zoom)
let panorama = null; // { x, y, izquierda, arriba } mientras se arrastra con la mano

export const esFlecha = (tecla) => !!FLECHAS[tecla];
export const reiniciarZoom = () => { zoom = 1; };
export const ponerMano = (activa) => { mano = activa; $('ovlEditorEscenario').classList.toggle('edi-mano', activa); };

// Los iframes se dibujan a resolucion real (como en OBS) y se reducen al espacio libre.
export function ajustar() {
  const { ancho, alto } = formatoActual();
  const escenario = $('ovlEditorEscenario');
  const escala = Math.min(escenario.clientWidth / ancho, escenario.clientHeight / alto) * zoom;
  if (!(escala > 0)) return;
  const marco = $('ovlEditorMarco');
  marco.style.width = `${ancho * escala}px`;
  marco.style.height = `${alto * escala}px`;
  for (const { iframe } of capas.values()) {
    iframe.style.width = `${ancho}px`;
    iframe.style.height = `${alto}px`;
    iframe.style.transform = `scale(${escala})`;
  }
}

/** La capa que recibe el clic: entre las que tienen contenido bajo el puntero, las que no son un fondo van primero; dentro del grupo gana la seleccionada (asi se arrastra aunque otra la tape) y si no, la mas alta. */
function capaBajo(evento) {
  const marco = $('ovlEditorMarco').getBoundingClientRect();
  const { ancho } = formatoActual();
  const escala = marco.width / ancho;
  const x = (evento.clientX - marco.left) / escala;
  const y = (evento.clientY - marco.top) / escala;
  const tocadas = orden().reverse().flatMap((id) => {
    const { iframe, oculta } = capas.get(id);
    const elemento = oculta || estaBloqueada(id) ? null : contenidoBajo(iframe, x, y); // ocultas y bloqueadas no cuentan
    return elemento ? [{ id, fondo: esFondo(elemento) }] : [];
  });
  const grupo = tocadas.some(({ fondo }) => !fondo) ? tocadas.filter(({ fondo }) => !fondo) : tocadas;
  return (grupo.find(({ id }) => id === estado.seleccionado) ?? grupo[0])?.id ?? null;
}

// Marco alrededor del contenido visible del overlay estado.seleccionado (la capa ocupa todo el lienzo, el overlay no).
export function resaltar() {
  const resalte = $('ovlEditorResalte');
  const entrada = capas.get(estado.seleccionado);
  resalte.hidden = !entrada || entrada.oculta;
  if (resalte.hidden) return;
  resalte.classList.toggle('con-tiradores', !estaBloqueada(estado.seleccionado) && ESQUEMAS[estado.seleccionado].some(({ clave }) => clave === 'escala'));
  const caja = cajaContenido(entrada.iframe);
  resalte.hidden = !caja;
  if (!caja) return;
  const escala = escalaLienzo();
  Object.assign(resalte.style, {
    left: `${caja.izquierda * escala}px`,
    top: `${caja.arriba * escala}px`,
    width: `${(caja.derecha - caja.izquierda) * escala}px`,
    height: `${(caja.abajo - caja.arriba) * escala}px`,
  });
}

// Pixeles en pantalla por cada pixel del lienzo (1920 x 1080 o 1080 x 1920).
const escalaLienzo = () => $('ovlEditorMarco').clientWidth / formatoActual().ancho;

// Lo que rodea a la capa que se mueve: el lienzo y las demas capas visibles, para alinear con ellas.
const entornoDe = (id) => ({
  lienzo: formatoActual(),
  escala: escalaLienzo(),
  cajas: orden().filter((otra) => otra !== id && !capas.get(otra).oculta).map((otra) => cajaContenido(capas.get(otra).iframe)).filter(Boolean),
  guias: $('ovlEditorGuias'),
});

// Tras un gesto en vivo el overlay ya se ve como dice la URL nueva: se recuerda para no recargarlo.
// Si la capa se quito a mitad del gesto no hay nada que anotar; si estaba recargando no vio el cambio y hay que recargarla.
export const darPorAplicada = (id) => {
  const entrada = capas.get(id);
  if (entrada && !entrada.cargando) entrada.url = sinZ(urlVistaPrevia(id));
};

// Flechas: 1 pixel del lienzo, 10 con Mayus (como OBS). Devuelve false si la capa no se puede mover.
export function moverConFlechas(evento) {
  const entrada = capas.get(estado.seleccionado);
  if (!entrada?.arrastre || entrada.oculta || estaBloqueada(estado.seleccionado)) return false;
  const paso = evento.shiftKey ? 10 : 1;
  const [x, y] = FLECHAS[evento.key];
  if (empujar(entrada.arrastre, x * paso, y * paso, escalaLienzo())) darPorAplicada(estado.seleccionado);
  resaltar();
  mostrarGuias(cajaContenido(entrada.iframe), entornoDe(estado.seleccionado));
  return true;
}

// Mientras se arrastra, resaltar() mide todos los elementos del iframe y fuerza un layout por cada pointermove: se hace una vez por fotograma.
let resaltePendiente = false;
function resaltarEnFotograma() {
  if (resaltePendiente) return;
  resaltePendiente = true;
  window.requestAnimationFrame(() => { resaltePendiente = false; resaltar(); });
}

/** Conecta raton, rueda, tiradores y pantalla completa del escenario. */
export function iniciarLienzo() {
  iniciarTiradores($('ovlEditorResalte'), {
    idSeleccionado: () => estado.seleccionado,
    iframeDe: (id) => capas.get(id).iframe,
    alMover: resaltar,
    alConfirmar: darPorAplicada,
  });
  const superficie = $('ovlEditorSeleccion');
  superficie.addEventListener('pointerdown', (evento) => {
    // Mano (Espacio) o boton central: se arrastra el lienzo en vez de seleccionar o mover una capa.
    if (mano || evento.button === 1) {
      evento.preventDefault();
      const escenario = $('ovlEditorEscenario');
      panorama = { x: evento.clientX, y: evento.clientY, izquierda: escenario.scrollLeft, arriba: escenario.scrollTop };
      superficie.setPointerCapture(evento.pointerId);
      escenario.classList.add('edi-mano-arrastrando');
      return;
    }
    if (evento.button !== 0) return;
    const id = capaBajo(evento);
    if (id !== estado.seleccionado) editor.seleccionar(id);
    const entrada = id && capas.get(id);
    if (!entrada?.arrastre) return;
    superficie.setPointerCapture(evento.pointerId);
    arrastreActivo = { id, gesto: gestoImantado(entrada.arrastre, evento, cajaContenido(entrada.iframe), entornoDe(id)) };
  });
  superficie.addEventListener('pointermove', (evento) => {
    if (panorama) {
      $('ovlEditorEscenario').scrollLeft = panorama.izquierda - (evento.clientX - panorama.x);
      $('ovlEditorEscenario').scrollTop = panorama.arriba - (evento.clientY - panorama.y);
      return;
    }
    if (!arrastreActivo) return;
    arrastreActivo.gesto.mover(evento);
    resaltarEnFotograma();
  });
  superficie.addEventListener('contextmenu', (evento) => {
    const id = capaBajo(evento);
    if (id) abrirMenuCapa(evento, id);
    else evento.preventDefault();
  });
  const terminar = () => {
    if (panorama) {
      panorama = null;
      $('ovlEditorEscenario').classList.remove('edi-mano-arrastrando');
      resaltar();
      return;
    }
    if (arrastreActivo?.gesto.soltar()) darPorAplicada(arrastreActivo.id);
    arrastreActivo = null;
    setTimeout(resaltar, 500);
  };
  superficie.addEventListener('pointerup', terminar);
  superficie.addEventListener('pointercancel', terminar);
  new window.ResizeObserver(ajustar).observe($('ovlEditorEscenario'));
  // Ctrl + rueda: zoom hacia el puntero (el marco crece de verdad, asi seleccion y tiradores siguen midiendo bien). Sin Ctrl, la rueda desplaza.
  $('ovlEditorEscenario').addEventListener('wheel', (evento) => {
    if (!evento.ctrlKey) return;
    evento.preventDefault();
    const marco = $('ovlEditorMarco');
    const antes = marco.getBoundingClientRect();
    const fx = (evento.clientX - antes.left) / antes.width;
    const fy = (evento.clientY - antes.top) / antes.height;
    zoom = Math.min(ZOOM_MAX, Math.max(1, zoom * Math.exp(-evento.deltaY * 0.002)));
    ajustar();
    const despues = marco.getBoundingClientRect();
    $('ovlEditorEscenario').scrollLeft += despues.left + fx * despues.width - evento.clientX;
    $('ovlEditorEscenario').scrollTop += despues.top + fy * despues.height - evento.clientY;
    resaltar();
  }, { passive: false });
  // Pantalla completa: solo el escenario (el ResizeObserver de arriba reescala el lienzo); Esc la cierra.
  const pantallaCompleta = $('ovlEditorPantallaCompleta');
  pantallaCompleta.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else $('ovlEditorEscenario').requestFullscreen().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    pantallaCompleta.querySelector('img').src = `icons/${document.fullscreenElement ? 'fullscreen_exit' : 'fullscreen'}.svg`;
  });
  document.addEventListener('keyup', (evento) => { if (evento.code === 'Space') ponerMano(false); });
  window.addEventListener('blur', () => ponerMano(false));
}
