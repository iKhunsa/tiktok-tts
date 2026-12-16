/**
 * Progreso de una meta. `fraccion` va de 0 a 1 (alimenta la barra); `porcentaje` es el entero que se
 * lee (nunca marca 100 hasta cumplirla de verdad: 99,6 % se muestra como 99). Una meta invalida (<= 0) cuenta como vacia.
 */
export function progresoMeta(recaudado, meta) {
  const objetivo = Number.isFinite(meta) && meta > 0 ? meta : 0;
  const actual = Math.max(0, Number(recaudado) || 0);
  const fraccion = objetivo ? Math.min(1, actual / objetivo) : 0;
  const cumplida = objetivo > 0 && actual >= objetivo;
  return {
    fraccion,
    porcentaje: cumplida ? 100 : Math.floor(fraccion * 100),
    restante: Math.max(0, objetivo - actual),
    cumplida,
  };
}
