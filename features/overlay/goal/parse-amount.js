'use strict';

/**
 * "$10.00", "MX$1,250.50", "€5,00", "¥500" -> numero. El ultimo separador es decimal solo si
 * le siguen 1 o 2 digitos ("5,00"); si no, es de miles ("1,250"). Sin cifra devuelve 0.
 */
function parseAmount(texto) {
  const limpio = String(texto == null ? '' : texto).replace(/[^\d.,]/g, '');
  const ultimo = Math.max(limpio.lastIndexOf('.'), limpio.lastIndexOf(','));
  if (ultimo === -1) return Number(limpio) || 0;
  const decimales = limpio.slice(ultimo + 1);
  const entero = limpio.slice(0, ultimo).replace(/[.,]/g, '');
  const valor = decimales.length <= 2 ? Number(`${entero}.${decimales}`) : Number(`${entero}${decimales}`);
  return Number.isFinite(valor) ? valor : 0;
}

module.exports = { parseAmount };
