import { elegirEvento } from '../eventos/catalogo.js';

/** Carta de agradecimiento de Navidad: del 24 de diciembre al 15 de enero, ambos incluidos. */
export const CARTA = { id: 'navidad', ventana: { desde: '12-24', hasta: '01-15' } };

export const cartaVigente = (fecha = new Date(), forzada = false) => forzada || Boolean(elegirEvento([CARTA], fecha));
