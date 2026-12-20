// Alineacion al estilo Figma/Canva/OBS: los bordes y el centro de la caja que se mueve se imantan a los bordes y
// centros del lienzo y de las demas capas. Sin DOM: se puede probar en Node.

const puntos = (inicio, fin) => [inicio, (inicio + fin) / 2, fin];

// En un eje: la correccion mas corta dentro del umbral y las lineas que quedan alineadas con ella.
function ajustarEje(propios, objetivos, umbral) {
  const distancias = propios.flatMap((propio) => objetivos.map((objetivo) => objetivo - propio));
  const correccion = distancias.filter((d) => Math.abs(d) <= umbral).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  if (correccion === undefined) return { correccion: 0, lineas: [] };
  const lineas = objetivos.filter((objetivo) => propios.some((propio) => Math.abs(propio + correccion - objetivo) < 0.5));
  return { correccion, lineas: [...new Set(lineas)] };
}

/**
 * caja: { izquierda, arriba, derecha, abajo } · lienzo: { ancho, alto } · otras: cajas de las demas capas.
 * Devuelve { x, y }, cada uno { correccion, lineas }, en pixeles del lienzo.
 */
export function calcularAlineacion(caja, lienzo, otras, umbral) {
  const enX = [...puntos(0, lienzo.ancho), ...otras.flatMap((o) => puntos(o.izquierda, o.derecha))];
  const enY = [...puntos(0, lienzo.alto), ...otras.flatMap((o) => puntos(o.arriba, o.abajo))];
  return {
    x: ajustarEje(puntos(caja.izquierda, caja.derecha), enX, umbral),
    y: ajustarEje(puntos(caja.arriba, caja.abajo), enY, umbral),
  };
}
