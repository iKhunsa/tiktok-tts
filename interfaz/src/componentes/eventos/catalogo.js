/**
 * Catalogo de eventos. Agregar un evento = carpeta nueva + una linea aqui.
 * Contrato: { id, ventana: {desde:'MM-DD', hasta:'MM-DD'}, recursos: [urls],
 *             sonidos: [{src, volumen 0-1}] (opcional), duracionMs, montar(capa, anclas, controles) -> (limpiar?),
 *             apagar() (opcional: corta lo que sobreviva a la escena al desactivar los efectos),
 *             apagado (opcional: true lo saca de la fecha, solo se ve forzado) }  // anclas: ver anclas.js
 */
import { halloween } from './halloween/index.js';
import { navidad } from './navidad/index.js';

export const EVENTOS = [halloween, navidad];

const aMesDia = (fecha) => `${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

function enVentana({ desde, hasta }, fecha) {
  const hoy = aMesDia(fecha);
  // Ventana que cruza fin de ano (ej. 12-20 -> 01-06).
  return desde <= hasta ? hoy >= desde && hoy <= hasta : hoy >= desde || hoy <= hasta;
}

/** Evento forzado por id (pruebas) o el primero cuya ventana contiene `fecha`. */
export function elegirEvento(eventos, fecha, forzadoId) {
  if (forzadoId) return eventos.find((e) => e.id === forzadoId) || null;
  return eventos.find((e) => !e.apagado && enVentana(e.ventana, fecha)) || null;
}
