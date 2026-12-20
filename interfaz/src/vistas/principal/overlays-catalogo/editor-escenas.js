import { appSettings, saveSettings } from '../../../nucleo/estado/ajustes-app.js';
import { guardarEstadoUi } from '../../../nucleo/estado/estado-ui.js';
import { t } from '../../../nucleo/i18n/i18n.js';
import { showToast } from '../../../componentes/toast.js';
import { ESQUEMAS } from '../../../../compartido/estilo/esquemas.js';
import { updateOverlayUrl, urlsDeEscena } from '../configurador-overlays.js';
import { renderizarTodosLosCamposOverlay } from '../campos-overlay/index.js';
import { pintarLienzos } from '../lienzo-overlay.js';
import { $, capas, estado, editor, escena, tarjetaDe, crearBoton } from './editor-estado.js';
import { hacerReordenable } from './reordenar-lista.js';
import { abrirMenu, cerrarMenu, renombrar } from './editor-menu.js';
import { agregar, soltar } from './editor-capas.js';
import { ajustar } from './editor-lienzo.js';
import { prepararCapaGif } from './gif-capas.js';
import { ajustesOverlay } from './posicion-escena.js';
import { exportarEscenas } from './exportar-importar.js';
import { abrirModalCopiarUrl } from './copiar-url-modal.js';
import { iniciarTourAtajoEscena } from './copiar-url-tour.js';
import { abrirModalAtajoEscena } from './escena-atajo-modal.js';
import { restaurarAtajosEscenas } from './restaurar-atajos-escenas.js';

// Las escenas: el acordeon, cargar una en el lienzo y su enlace para OBS. `ids` (guardado) es la lista de capas.

// Cada escena conserva sus capas y sus ajustes completos, independientes del catalogo.
export function pintarEscenas() {
  const { escenas } = appSettings;
  saveSettings();
  const filas = escenas.map((__, i) => {
    const fila = document.createElement('div');
    fila.className = `edi-capa-fila${i === estado.escenaActiva ? ' sel' : ''}`;
    const defecto = t('overlayCat.editor.escena', { n: i + 1 });
    // Clic en la escena ya activa: edita su nombre en la misma fila.
    const nombre = crearBoton('edi-capa-nombre', '', () => (i !== estado.escenaActiva
      ? cambiarEscena(i)
      : renombrar(nombre, escenas[i].nombre || defecto, (nuevo) => { escenas[i].nombre = nuevo; saveSettings(); }, editor.pintar)));
    nombre.textContent = escenas[i].nombre || defecto;
    fila.append(nombre);
    fila.addEventListener('contextmenu', (evento) => abrirMenu(evento, opcionesEscena(i)));
    if (escenas.length > 1) {
      const borrar = crearBoton('edi-icono-boton', '<img src="icons/delete.svg" alt="">', () => eliminarEscena(i));
      borrar.setAttribute('aria-label', t('overlayCat.editor.escenaEliminar'));
      fila.append(borrar);
    }
    return fila;
  });
  $('ovlEditorEscenas').replaceChildren(...filas);
  hacerReordenable(filas, (desde, hasta) => {
    const activa = escenas[estado.escenaActiva];
    escenas.splice(hasta, 0, escenas.splice(desde, 1)[0]);
    estado.escenaActiva = escenas.indexOf(activa); // la escena abierta sigue siendo la misma
    guardarEstadoUi({ escena: estado.escenaActiva });
    editor.pintar();
  });
}

function duplicarEscena(i) {
  const { nombre, ids, nombres, bloqueadas = [], formato, ajustes = {} } = appSettings.escenas[i];
  const ajustesCopiados = Object.fromEntries(Object.entries(ajustes).map(([id, valores]) => [id, { ...valores }]));
  appSettings.escenas.splice(i + 1, 0, { id: window.crypto.randomUUID().slice(0, 8), nombre: nombre ? `${nombre} (2)` : '', ids: [...ids], nombres: { ...nombres }, bloqueadas: [...bloqueadas], formato, ajustes: ajustesCopiados });
  cargarEscena(i + 1);
}

const opcionesEscena = (i) => [
  { clave: 'duplicar', icono: 'content_copy', accion: () => duplicarEscena(i) },
  { clave: 'asignarAtajo', icono: 'keyboard', accion: () => abrirModalAtajoEscena(appSettings.escenas[i], saveSettings) },
  { clave: 'exportarEscena', icono: 'download', accion: () => exportarEscenas([i]) },
  { clave: 'escenaEliminar', icono: 'delete', peligro: true, desactivada: appSettings.escenas.length < 2, accion: () => eliminarEscena(i) },
];

export const nuevaEscena = (ids = []) => ({ id: window.crypto.randomUUID().slice(0, 8), nombre: '', ids, nombres: {}, bloqueadas: [], ajustes: {}, shortcut: null });

export function cargarEscena(i) {
  for (const id of [...capas.keys()]) soltar(id);
  estado.escenaActiva = i;
  guardarEstadoUi({ escena: i });
  // Una capa GIF guardada se rehace desde sus ajustes; si su GIF ya no existe sigue mostrandose roto, como un enlace caducado.
  pintarLienzos();
  appSettings.escenas[i].ids.forEach((id) => { if (prepararCapaGif(id) || (ESQUEMAS[id] && tarjetaDe(id))) agregar(id); });
  editor.seleccionar(null);
  ajustar(); // cada escena puede tener otro formato
}

// Tras deshacer/rehacer: los ajustes ya estan puestos; se repinta el formulario, las URLs y las capas de la escena.
export function refrescarDesdeAjustes() {
  const elegido = estado.seleccionado;
  renderizarTodosLosCamposOverlay();
  Object.keys(ESQUEMAS).forEach((id) => { if (tarjetaDe(id)) updateOverlayUrl(id); });
  cargarEscena(Math.min(estado.escenaActiva, appSettings.escenas.length - 1));
  if (elegido && capas.has(elegido)) editor.seleccionar(elegido);
  restaurarAtajosEscenas(); // una escena recuperada recupera su atajo
}

function cambiarEscena(i) {
  if (i !== estado.escenaActiva) cargarEscena(i);
}

function eliminarEscena(i) {
  const [eliminada] = appSettings.escenas.splice(i, 1);
  if (eliminada.shortcut) window.electronAPI?.unregisterSceneShortcut?.(eliminada.id);
  cargarEscena(Math.min(estado.escenaActiva > i ? estado.escenaActiva - 1 : estado.escenaActiva, appSettings.escenas.length - 1));
}

// Enlace estatico por escena (overlay-escena.html?e=<id>): las URLs de las capas visibles, de abajo hacia arriba,
// se guardan en la escena y la pagina las lee de /api/ajustes-ui, asi el enlace no cambia cuando cambia el contenido.
export function publicarUrlsEscena() {
  const e = escena();
  if (e) e.urls = urlsDeEscena([...capas.keys()].filter((id) => !capas.get(id).oculta), ajustesOverlay);
}

// Tutorial del atajo: el menu de la escena activa se abre solo, pegado a su fila, para senalar "Asignar atajo".
function iniciarTourAtajo() {
  iniciarTourAtajoEscena({
    abrirMenuEscena: () => {
      const { left, bottom } = $('ovlEditorEscenas').querySelector('.sel').getBoundingClientRect();
      abrirMenu({ preventDefault() {}, clientX: left + 24, clientY: bottom - 8 }, opcionesEscena(estado.escenaActiva));
    },
    cerrarMenu,
  });
}

export function copiarEnlaceObs() {
  publicarUrlsEscena();
  if (!escena().urls.length) { showToast(t('overlayCat.editor.copiarObsVacio'), 'error'); return; }
  saveSettings();
  abrirModalCopiarUrl(escena().id, iniciarTourAtajo);
}
