'use strict';

/**
 * Contrato "reportarle progreso de una mision de temporada a servicio-cuentas"
 * (requiere sesion + token, que solo tiene /auth). /auth reemplaza
 * `reportarProgreso`/`reportarValorDistinto` cuando hay servicio configurado
 * y sesion firmada; /temporada (el domino que detecta los eventos de juego:
 * horas de stream, overlays usados, canciones por chat) los consume sin
 * importar nada de /auth. Mismo patron que live-check.js.
 *
 * Sin servicio/sesion: no-op silencioso -- el progreso de temporada nunca
 * puede tumbar ni frenar el stream en curso.
 */
module.exports = {
  reportarProgreso: async () => {},
  reportarValorDistinto: async () => {},
};
