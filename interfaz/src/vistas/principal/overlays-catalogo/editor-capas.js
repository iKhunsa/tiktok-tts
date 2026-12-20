import { appSettings, saveSettings } from '../../../nucleo/estado/ajustes-app.js';
import { t } from '../../../nucleo/i18n/i18n.js';
import { showToast } from '../../../componentes/toast.js';
import { ESQUEMAS, DEFAULTS_OVERLAYS } from '../../../../compartido/estilo/esquemas.js';
import { DEFAULTS_GIF, esCapaGif } from '../../../../compartido/estilo/campos-gif.js';
import { escalaParaCubrir } from '../../../../compartido/estilo/escala-para-cubrir.js';
import { crearArrastre } from '../lienzo-overlay.js';
import { updateOverlayUrl } from '../configurador-overlays.js';
import { sincronizarCamposOverlay } from '../campos-overlay/sincronizar.js';
import { montarSeccionEpik } from '../epik/seccion.js';
import { $, capas, estado, editor, escena, estaBloqueada, orden, tarjetaDe, urlVistaPrevia, sinZ } from './editor-estado.js';
import { moverZ, zDe } from './editor-profundidad.js';
import { ajustar, resaltar } from './editor-lienzo.js';
import { ajustesOverlay, fijarValorOverlay, valorOverlay } from './posicion-escena.js';
import { idCapaGif, prepararCapaGif } from './gif-capas.js';

// Las capas del lienzo: ponerlas, quitarlas, apilarlas y las acciones de cada una.

// Un cambio que solo toca los ajustes propios de un .epik (`x.*`) se aplica en la pagina ya cargada: recargar el
// iframe lo deja en blanco un instante en cada clic. true = aplicado; false = hay que recargar.
const sinAjustesEpik = (url) => [...new URL(url).searchParams].filter(([clave]) => !clave.startsWith('x.')).join('&');
function aplicarAjustesEpikEnVivo(iframe, anterior, nueva) {
  if (sinAjustesEpik(anterior) !== sinAjustesEpik(nueva) || new URL(anterior).pathname !== new URL(nueva).pathname) return false;
  try {
    return iframe.contentWindow.__epikActualizar?.(new URL(nueva).search) === true;
  } catch {
    return false;
  }
}

export function agregar(id) {
  if (capas.has(id)) return;
  const esNueva = !escena().ids.includes(id); // false: se esta cargando una escena guardada, su orden no se toca
  // Recien se agrega a ESTA escena (todavia no estaba en su lista de capas) y nadie la pre-sembro a mano
  // (duplicarCapaGif lo hace antes de llamar aca): arranca de fabrica, nunca hereda el ajuste global ni el
  // de otra escena. Si ya estaba en la lista (se esta cargando una escena guardada) no se toca nada.
  if (esNueva && !escena().ajustes?.[id]) {
    escena().ajustes = { ...escena().ajustes, [id]: JSON.parse(JSON.stringify(esCapaGif(id) ? { ...DEFAULTS_GIF, ...appSettings.capasGif[id] } : DEFAULTS_OVERLAYS[id])) };
  }
  // Los ajustes de esta capa pueden diferir entre escenas (o venir de la tarjeta suelta, fuera de cualquier
  // escena): sin esto, la URL cacheada en el DOM es la del ultimo contexto que la toco, no la de ESTA escena.
  updateOverlayUrl(id);
  montarSeccionEpik(id);
  sincronizarCamposOverlay(id);
  const capa = document.createElement('div');
  capa.className = 'edi-capa';
  const iframe = document.createElement('iframe');
  iframe.className = 'edi-iframe';
  iframe.tabIndex = -1;
  iframe.setAttribute('aria-hidden', 'true');
  iframe.src = urlVistaPrevia(id);
  capa.append(iframe);
  const arrastrable = ESQUEMAS[id].some(({ clave }) => clave === 'desplazaX');
  iframe.addEventListener('load', () => { capas.get(id).cargando = false; resaltar(); });
  $('ovlEditorMarco').insertBefore(capa, $('ovlEditorSeleccion'));
  let espera;
  const observador = new MutationObserver(() => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const entrada = capas.get(id);
      const nueva = sinZ(urlVistaPrevia(id));
      if (nueva !== entrada.url && !aplicarAjustesEpikEnVivo(iframe, entrada.url, nueva)) { entrada.cargando = true; iframe.src = urlVistaPrevia(id); }
      entrada.url = nueva;
      editor.pintarCapas();
      aplicarOrden();
    }, 300);
  });
  observador.observe(tarjetaDe(id).querySelector('[data-preview]'), { attributes: true, attributeFilter: ['data-url'] });
  capas.set(id, { capa, iframe, observador, cargando: true, url: sinZ(urlVistaPrevia(id)), arrastre: arrastrable ? crearArrastre($('ovlEditorMarco'), iframe, id) : null });
  if (esNueva) {
    escena().ids.push(id); // la escena guardada manda: una capa que no carga sigue ahi hasta que se quite a mano
    moverZ([...capas.keys()], id, 'frente'); // el recien llegado queda encima de todo
  }
  aplicarOrden();
  ajustar();
}

export function soltar(id) {
  const { capa, observador } = capas.get(id);
  observador.disconnect();
  capa.remove(); // quitar el iframe cierra su WebSocket
  capas.delete(id);
}

export function quitar(id) {
  if (estaBloqueada(id)) return;
  soltar(id);
  escena().ids = escena().ids.filter((otra) => otra !== id);
  if (estado.seleccionado === id) editor.seleccionar(orden().pop() ?? null);
  else editor.pintar();
}

export function alternarVisibilidad(id) {
  const entrada = capas.get(id);
  entrada.oculta = !entrada.oculta;
  entrada.capa.hidden = entrada.oculta;
  editor.pintar();
}

export function alternarBloqueo(id) {
  const actual = escena().bloqueadas ?? [];
  escena().bloqueadas = estaBloqueada(id) ? actual.filter((otra) => otra !== id) : [...actual, id];
  saveSettings();
  editor.pintar();
}

// El apilado real de los iframes sigue a la profundidad guardada.
export function aplicarOrden() {
  orden().forEach((id, nivel) => { capas.get(id).capa.style.zIndex = nivel; });
}

export function reapilar(id, accion) {
  moverZ([...capas.keys()], id, accion);
  aplicarOrden();
  editor.pintar();
}

// Se comparten los campos de igual clave y tipo (tipografia, tamano, colores...), salvo posicion/profundidad y skin.
let propiedadesCopiadas = null; // { de, valores }: ajustes copiados con el menu
const NO_COPIABLES = ['alineacion', 'skin'];
const copiable = (campo) => !NO_COPIABLES.includes(campo.grupo) && campo.tipo !== 'plataformas';

export function copiarPropiedades(id) {
  propiedadesCopiadas = { de: id, valores: Object.fromEntries(ESQUEMAS[id].filter(copiable).map(({ clave }) => [clave, window.structuredClone(valorOverlay(id, clave))])) };
}

export function camposPegables(id) {
  if (!propiedadesCopiadas) return [];
  const origen = ESQUEMAS[propiedadesCopiadas.de];
  return ESQUEMAS[id].filter((campo) => {
    const fuente = origen.find(({ clave }) => clave === campo.clave);
    const valor = propiedadesCopiadas.valores[campo.clave];
    return copiable(campo) && fuente?.tipo === campo.tipo && valor !== undefined && (campo.tipo !== 'opcion' || campo.opciones.includes(valor));
  });
}

export function pegarPropiedades(id) {
  for (const { clave } of camposPegables(id)) fijarValorOverlay(id, clave, window.structuredClone(propiedadesCopiadas.valores[clave]));
  saveSettings();
  updateOverlayUrl(id);
  montarSeccionEpik(id);
  sincronizarCamposOverlay(id);
}

// Una capa GIF tiene ajustes propios, asi que se puede clonar; los demas overlays son uno solo por tipo.
export function duplicarCapaGif(id) {
  const nueva = idCapaGif(window.crypto.randomUUID().slice(0, 8));
  // Se clona como se ve AHORA en esta escena (ajustesOverlay), no el ajuste global crudo: si la original tiene
  // un override propio de posicion/tamano en esta escena, la copia tiene que salir de ahi.
  const copia = window.structuredClone(ajustesOverlay(id));
  // Un poco desplazada, para que no quede tapando a la original.
  Object.assign(copia, { desplazaX: Math.min(1, (copia.desplazaX ?? 0) + 0.03), desplazaY: Math.min(1, (copia.desplazaY ?? 0) + 0.03) });
  appSettings.capasGif[nueva] = window.structuredClone(copia); // baseline global de la capa nueva (unica, nunca compartida)
  // Pre-sembrada a mano: agregar() no debe pisarla con los valores de fabrica (ids.includes(nueva) es falso recien agregada).
  escena().ajustes = { ...escena().ajustes, [nueva]: copia };
  prepararCapaGif(nueva);
  if (escena().nombres[id]) escena().nombres[nueva] = escena().nombres[id];
  saveSettings();
  agregar(nueva);
  editor.seleccionar(nueva);
}

// Restablecer dentro de una escena no debe tocar el ajuste global (lo usan la tarjeta individual y otras escenas):
// se escriben los valores de fabrica directo como override de ESTA escena. Las capas GIF conservan su imagen
// (DEFAULTS_GIF no trae `src`; perderlo dejaria la capa sin fuente).
export function restablecerEnEscena(id) {
  // Restablecer no reordena: la profundidad se conserva.
  const defaults = { ...(esCapaGif(id) ? { ...DEFAULTS_GIF, src: valorOverlay(id, 'src') } : DEFAULTS_OVERLAYS[id]), capaZ: zDe(id) };
  escena().ajustes = { ...escena().ajustes, [id]: JSON.parse(JSON.stringify(defaults)) };
  saveSettings();
  montarSeccionEpik(id);
  sincronizarCamposOverlay(id);
  updateOverlayUrl(id);
  document.dispatchEvent(new window.CustomEvent('overlay:restablecido', { detail: { type: id } }));
  showToast(t('toast.overlayReset'));
}

export function cubrirLienzo(id) {
  const marco = capas.get(id)?.iframe;
  const medio = marco?.contentDocument?.querySelector('.medio');
  const ancho = medio?.naturalWidth || medio?.videoWidth;
  const alto = medio?.naturalHeight || medio?.videoHeight;
  if (!ancho || !alto) return;
  const escala = escalaParaCubrir(ancho, alto, marco.contentWindow.innerWidth, marco.contentWindow.innerHeight);
  fijarValorOverlay(id, 'escala', escala);
  fijarValorOverlay(id, 'desplazaX', 0);
  fijarValorOverlay(id, 'desplazaY', 0);
  saveSettings();
  updateOverlayUrl(id);
  sincronizarCamposOverlay(id);
}

export const propiedadesDe = () => propiedadesCopiadas?.de;
