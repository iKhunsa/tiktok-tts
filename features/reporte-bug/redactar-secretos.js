'use strict';

const CLAVE_SECRETA = /((?:token|authorization|bearer|api[_-]?key|apikey|password|passwd|secret|cookie|session[_-]?id)["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi;

/** Tapa valores de claves sensibles (token=..., "password":"...") antes de que el log salga del equipo. */
function redactarSecretos(texto) {
  return texto.replace(CLAVE_SECRETA, '$1[REDACTADO]');
}

module.exports = { redactarSecretos };
