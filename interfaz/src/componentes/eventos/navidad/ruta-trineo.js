/**
 * Recorrido del trineo al azar (datos puros, sin DOM): cruza hacia la derecha o la izquierda, entrando a una altura y
 * saliendo a otra (recto o en diagonal, nunca en vertical), siempre entrando y saliendo por completo de la ventana.
 * El dibujo mira a la derecha: `orientacion` lo voltea e inclina para que avance de frente. `mece` es el vaiven,
 * perpendicular a la marcha. `azar` es inyectable.
 */
export const SENTIDOS = ['derecha', 'izquierda'];
const ALTURA = { min: 0.05, max: 0.72 }; // de la salida y de la llegada, en fraccion del alto
const MECE_PX = 4;

const entre = (azar, min, max) => min + azar() * (max - min);

export function generarRuta(vista, trineo, azar = Math.random) {
  const sentido = SENTIDOS[Math.floor(azar() * SENTIDOS.length)];
  const y0 = entre(azar, ALTURA.min, ALTURA.max) * vista.height;
  const y1 = entre(azar, ALTURA.min, ALTURA.max) * vista.height;
  const fuera = [-trineo.ancho, vista.width];
  const [x0, x1] = sentido === 'derecha' ? fuera : [...fuera].reverse();
  const inclinacion = (Math.atan2(y1 - y0, vista.width + trineo.ancho) * 180) / Math.PI;
  const espejo = sentido === 'derecha' ? '' : 'scaleX(-1) ';
  return {
    sentido,
    desde: { x: x0, y: y0 },
    hasta: { x: x1, y: y1 },
    orientacion: `${espejo}rotate(${inclinacion.toFixed(1)}deg)`,
    mece: { x: 0, y: MECE_PX },
  };
}
