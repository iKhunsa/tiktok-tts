// Donde dibuja cada capa. Un overlay es lo que se pinta sobre el fondo transparente de su iframe: se ignoran la raiz y
// los contenedores a pantalla completa. Las medidas salen en pixeles del lienzo (los del iframe).

function esContenido(elemento) {
  if (!elemento || elemento === elemento.ownerDocument.documentElement || elemento === elemento.ownerDocument.body) return false;
  if (elemento.matches('.medio')) return true;
  const { innerWidth, innerHeight } = elemento.ownerDocument.defaultView;
  const { width, height } = elemento.getBoundingClientRect();
  return width < innerWidth * 0.95 || height < innerHeight * 0.95;
}

/** El contenido bajo el punto (x, y) del lienzo, o null (un iframe aun sin cargar o roto tampoco tiene). */
export function contenidoBajo(iframe, x, y) {
  const elemento = iframe.contentDocument?.elementFromPoint(x, y);
  return esContenido(elemento) ? elemento : null;
}

/** Una foto o video grande (la mitad del lienzo o mas) es un fondo: no debe quedarse con los clics de lo que tiene encima. */
export function esFondo(elemento) {
  const { innerWidth, innerHeight } = elemento.ownerDocument.defaultView;
  const { width, height } = elemento.getBoundingClientRect();
  return width * height >= innerWidth * innerHeight * 0.5;
}

// La parte que se ve: lo que un contenedor recorta (una barra que se desliza, los creditos que pasan) no cuenta.
function cajaRecortada(elemento) {
  let { left, top, right, bottom } = elemento.getBoundingClientRect();
  const { body, defaultView } = elemento.ownerDocument;
  for (let padre = elemento.parentElement; padre && padre !== body; padre = padre.parentElement) {
    if (defaultView.getComputedStyle(padre).overflow === 'visible') continue;
    const marco = padre.getBoundingClientRect();
    [left, top, right, bottom] = [Math.max(left, marco.left), Math.max(top, marco.top), Math.min(right, marco.right), Math.min(bottom, marco.bottom)];
  }
  return { left, top, right, bottom };
}

/** Caja que envuelve todo el contenido visible del iframe, o null si no dibuja nada. */
export function cajaContenido(iframe) {
  const cajas = [...(iframe.contentDocument?.body?.querySelectorAll('*') ?? [])]
    .filter(esContenido).map(cajaRecortada)
    .filter(({ left, top, right, bottom }) => right > left && bottom > top);
  if (!cajas.length) return null;
  return {
    izquierda: Math.min(...cajas.map((caja) => caja.left)),
    arriba: Math.min(...cajas.map((caja) => caja.top)),
    derecha: Math.max(...cajas.map((caja) => caja.right)),
    abajo: Math.max(...cajas.map((caja) => caja.bottom)),
  };
}
