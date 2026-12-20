import { appSettings } from '../../../nucleo/estado/ajustes-app.js';
import { leerEstadoUi } from '../../../nucleo/estado/estado-ui.js';
import { ordenZ } from './editor-profundidad.js';

// Lo que comparten los modulos del editor de canvas: las capas vivas, la escena abierta y la seleccion.
export const $ = (id) => document.getElementById(id);
export const capas = new Map(); // id de overlay -> { capa, iframe, observador, url, arrastre, oculta }
export const estado = {
  escenaActiva: leerEstadoUi().escena || 0, // indice en appSettings.escenas
  seleccionado: null,
};
// Lo registra editor-canvas.js al iniciar: asi los modulos piden repintar o seleccionar sin importarse entre si.
export const editor = { pintar: () => {}, seleccionar: () => {}, pintarCapas: () => {} };
export const escena = () => appSettings.escenas[estado.escenaActiva];

export const tarjetaDe = (id) => document.querySelector(`#ovlTarjetas [data-ovl-id="${id}"]`);
export const claveTitulo = (id) => tarjetaDe(id).querySelector('.cfg-title').dataset.i18n;
export const claveSubtitulo = (id) => tarjetaDe(id).querySelector('.cfg-subtitle').dataset.i18n;
export const icono = (id) => tarjetaDe(id).querySelector('.cfg-icon img').getAttribute('src');
// La URL ya incluye los ajustes: se vuelve a leer cuando el configurador la actualiza.
export const urlVistaPrevia = (id) => tarjetaDe(id).querySelector('[data-preview]').dataset.url;
// La profundidad viaja en la URL pero no cambia lo que dibuja el overlay: reordenar no debe recargarlo.
export const sinZ = (url) => { const direccion = new URL(url); direccion.searchParams.delete('z'); return direccion.href; };
export const orden = () => ordenZ([...capas.keys()]); // de abajo hacia arriba
export const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function crearBoton(clase, html, alClick) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = clase;
  boton.innerHTML = html;
  boton.addEventListener('click', alClick);
  return boton;
}
// Una capa bloqueada no se arrastra, redimensiona ni borra, y deja pasar los clics a las que tiene debajo: con muchas capas
// apiladas, bloquear las de delante permite alcanzar las de atras. Sigue pudiendose elegir desde la lista de Capas.
export const estaBloqueada = (id) => !!escena().bloqueadas?.includes(id);
