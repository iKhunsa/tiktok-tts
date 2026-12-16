/** Proporcion de la imagen de la carta (1536 x 1024). */
export const RATIO_CARTA = 3 / 2;

const ANCHO_HOJA = 0.9; // la hoja ocupa el 90 % del ancho del sobre
const MARGEN_SUPERIOR = 0.04; // y queda a un 4 % del borde de arriba cuando esta dentro
const HOLGURA = 2; // px de aire entre la hoja "fuera" y el borde del sobre
const FRACCION_BAJADA = 0.35; // cuanto baja el sobre para dejarle sitio a la hoja que sale

/**
 * Las posiciones que recorre la animacion, en px y relativas al centro del sobre en reposo.
 * Funcion pura: recibe medidas (`sobre`, `carta`, `boton`) y no toca el DOM.
 *  - yDentro: la hoja guardada en el sobre.   - yFuera: la hoja justo encima del sobre, sin rozarlo.
 *  - escalaHoja: de la carta grande al tamano de la hoja.   - bajada: lo que baja el sobre mientras la hoja sale.
 *  - vuelo: de donde a donde viaja el sobre hacia (o desde) el boton de la barra; null si no hay boton visible.
 */
export function calcularGeometria({ sobre, carta, boton }) {
  const hojaAncho = sobre.ancho * ANCHO_HOJA;
  const hojaAlto = hojaAncho / RATIO_CARTA;
  return {
    escalaHoja: hojaAncho / carta.ancho,
    yDentro: sobre.alto * MARGEN_SUPERIOR + hojaAlto / 2 - sobre.alto / 2,
    yFuera: -(sobre.alto + hojaAlto) / 2 - HOLGURA,
    bajada: hojaAlto * FRACCION_BAJADA,
    vuelo: boton && { x: boton.cx - sobre.cx, y: boton.cy - sobre.cy, escala: boton.ancho / sobre.ancho },
  };
}
