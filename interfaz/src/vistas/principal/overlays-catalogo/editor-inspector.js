import { guardarEstadoUi } from '../../../nucleo/estado/estado-ui.js';
import { ESQUEMAS } from '../../../../compartido/estilo/esquemas.js';
import { fijarDisposicion } from '../campos-overlay/disposicion.js';
import { crearSelectorSkin } from '../selector-skin.js';
import { $, estado, editor, tarjetaDe } from './editor-estado.js';
import { crearSeccionGifAlerta } from './gif-alerta-panel.js';
import { crearSeccionSonidoAlerta } from './sonido-alerta-panel.js';

// El panel derecho: que capa esta seleccionada y su inspector.

// El inspector es el panel real del overlay (ajustes, skins, formato): se presta al editor y se devuelve a su tarjeta.
export function devolverInspector() {
  const panel = $('ovlEditorPanelCuerpo').querySelector('.ovl-inspector:not(.edi-gif-alerta)');
  panel?.querySelectorAll('.edi-gif-alerta').forEach((seccion) => seccion.remove()); // los acordeones de GIF y sonido son del editor, no de la tarjeta
  if (panel && estado.seleccionado) {
    fijarDisposicion(estado.seleccionado, 'tarjeta');
    tarjetaDe(estado.seleccionado).append(panel);
  }
}

// Boton "Cambiar skin" del overlay estado.seleccionado, flotando sobre el lienzo como en la vista de un solo overlay. Se crea
// una vez por overlay y se reutiliza (cada uno se suscribe a los .epik al crearse); solo lo tienen los que tienen skins.
const selectoresSkin = new Map();
function mostrarSelectorSkin(id) {
  const escenario = $('ovlEditorEscenario');
  escenario.querySelectorAll(':scope > .ovl-skin').forEach((selector) => selector.remove());
  if (!id || !ESQUEMAS[id]?.some(({ clave }) => clave === 'skin')) return;
  if (!selectoresSkin.has(id)) selectoresSkin.set(id, crearSelectorSkin(id));
  const selector = selectoresSkin.get(id);
  selector.querySelector('.ovl-skin-boton')?.setAttribute('aria-expanded', 'false');
  escenario.append(selector);
}

export function seleccionar(id) {
  devolverInspector();
  estado.seleccionado = id;
  if (id) fijarDisposicion(id, 'clasico'); // el inspector se ve en el editor como antes de los acordeones y el modo basico
  guardarEstadoUi({ capa: id });
  const inspector = id && tarjetaDe(id).querySelector('.ovl-inspector');
  // Las alertas llevan sus acordeones de GIF y de sonido (solo existen en este editor) justo despues de Formato y General.
  const gif = id && crearSeccionGifAlerta(id);
  const sonido = id && crearSeccionSonidoAlerta(id);
  if (gif) {
    const general = inspector.querySelector('[data-grupo="general"]');
    if (general) general.after(gif);
    else inspector.prepend(gif);
    gif.after(sonido);
  }
  $('ovlEditorPanelCuerpo').replaceChildren(...(inspector ? [inspector] : []));
  mostrarSelectorSkin(id);
  editor.pintar();
}
