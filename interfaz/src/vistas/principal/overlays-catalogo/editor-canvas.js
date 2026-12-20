import { leerEstadoUi, guardarEstadoUi } from '../../../nucleo/estado/estado-ui.js';
import { aplicarTraducciones, t } from '../../../nucleo/i18n/i18n.js';
import { appSettings, saveSettings, alGuardarAjustes } from '../../../nucleo/estado/ajustes-app.js';
import { crearBotonesLienzo, pintarLienzos, usarFormatoPropio } from '../lienzo-overlay.js';
import { fijarPruebaSinTts, probarOverlay, tieneTest } from '../configurador-overlays.js';
import { alAbrirEditorGif, alCerrarGif, alMostrarGif, alOcultarGif, iniciarGifBuscador } from '../gif-buscador/index.js';
import { alAbrirEditorSonidos, alCerrarSonidos, alMostrarSonidos, alOcultarSonidos, iniciarSonidosBuscador } from '../sonidos-buscador/index.js';
import { renderizarTodosLosCamposOverlay } from '../campos-overlay/index.js';
import { showToast } from '../../../componentes/toast.js';
import { $, capas, estado, editor, escena, estaBloqueada, orden, claveTitulo, crearBoton } from './editor-estado.js';
import { ajustar, resaltar, iniciarLienzo, reiniciarZoom } from './editor-lienzo.js';
import { agregar, soltar, quitar, aplicarOrden, restablecerEnEscena } from './editor-capas.js';
import { pintarCapas } from './editor-lista-capas.js';
import { cargarEscena, copiarEnlaceObs, nuevaEscena, pintarEscenas, publicarUrlsEscena } from './editor-escenas.js';
import { devolverInspector, seleccionar } from './editor-inspector.js';
import { buscarEnBiblioteca, crearCategorias, crearPestanas, media, pintarBiblioteca } from './editor-biblioteca.js';
import { cerrarMenu } from './editor-menu.js';
import { iniciarAtajos } from './editor-atajos.js';
import { iniciarEditorGifs } from './editor-gifs.js';
import { cerrarTarjeta as cerrarVistaTransicion, iniciarPanelTransiciones, refrescarPanelTransiciones } from './transiciones-panel.js';
import { registrarCambio, reiniciarHistorial } from './editor-historial.js';
import { usarAjustesPropios } from './posicion-escena.js';
import { importarArchivo } from './exportar-importar.js';
import { abrirModalExportar } from './exportar-modal.js';

// Editor de canvas unificado: abre, cierra y conecta los modulos editor-*.js.
const SECCIONES = ['editor', 'gif', 'sonido']; // la de GIF esta vacia por ahora
let temporizadorResalte = 0;

function pintar() {
  pintarEscenas();
  $('ovlEditorVacio').hidden = !!estado.seleccionado;
  $('ovlEditorQuitar').hidden = !estado.seleccionado;
  $('ovlEditorQuitar').disabled = !!estado.seleccionado && estaBloqueada(estado.seleccionado);
  $('ovlEditorRestablecer').hidden = !estado.seleccionado;
  $('ovlEditorPanelTitulo').dataset.i18n = estado.seleccionado ? claveTitulo(estado.seleccionado) : 'overlayCat.editor.sinSeleccion';
  aplicarTraducciones($('ovlEditorPanel'));
  resaltar();
  aplicarOrden();
  pintarCapas();
  pintarBiblioteca();
}

export function abrirEditorCanvas() {
  usarFormatoPropio({
    leer: () => appSettings.escenas?.[estado.escenaActiva]?.formato,
    guardar: (formato) => { escena().formato = formato; ajustar(); resaltar(); },
  });
  usarAjustesPropios({
    leer: (id) => escena()?.ajustes?.[id],
    guardar: (id, parcial) => { const e = escena(); e.ajustes ??= {}; e.ajustes[id] = { ...e.ajustes[id], ...parcial }; },
  });
  $('ovlEditor').hidden = false;
  refrescarPanelTransiciones();
  alAbrirEditorGif();
  alAbrirEditorSonidos();
  document.body.classList.add('edi-abierto');
  // Las escenas eran listas de ids: se pasan al formato { nombre, ids, nombres }.
  if (!Array.isArray(appSettings.escenas) || !appSettings.escenas.length) appSettings.escenas = [nuevaEscena()];
  appSettings.escenas = appSettings.escenas.map((e) => (Array.isArray(e) ? nuevaEscena(e) : { ...nuevaEscena(), ...e }));
  const previo = leerEstadoUi(); // cargarEscena deselecciona: lo que se guardó se lee antes
  guardarEstadoUi({ editor: true });
  alGuardarAjustes(() => { publicarUrlsEscena(); registrarCambio(); });
  saveSettings(); // persiste los ids de escena recien asignados
  cargarEscena(Math.min(estado.escenaActiva, appSettings.escenas.length - 1));
  reiniciarHistorial();
  // Tras una recarga se vuelve a la misma sección y capa.
  if (previo.capa && capas.has(previo.capa)) seleccionar(previo.capa);
  if (previo.seccion && previo.seccion !== SECCIONES[0]) document.querySelectorAll('.edi-seccion')[SECCIONES.indexOf(previo.seccion)]?.click();
  ajustar();
  // Los overlays se rellenan y se animan despues de cargar: el marco sigue su contenido.
  temporizadorResalte = setInterval(resaltar, 500);
}

function cerrar() {
  alGuardarAjustes(null);
  reiniciarZoom();
  usarFormatoPropio(null);
  usarAjustesPropios(null);
  pintarLienzos();
  renderizarTodosLosCamposOverlay();
  cerrarMenu();
  cerrarVistaTransicion();
  alCerrarGif();
  alCerrarSonidos();
  clearInterval(temporizadorResalte);
  devolverInspector();
  for (const id of [...capas.keys()]) soltar(id);
  estado.seleccionado = null;
  $('ovlEditor').hidden = true;
  $('ovlEditor').dataset.seccion = SECCIONES[0];
  guardarEstadoUi({ editor: false, capa: null, seccion: SECCIONES[0] });
  document.querySelectorAll('.edi-seccion').forEach((boton, i) => boton.classList.toggle('activa', i === 0));
  document.body.classList.remove('edi-abierto');
}

function crearSecciones() {
  $('ovlEditorSecciones').append(...SECCIONES.map((clave) => {
    const boton = crearBoton('edi-seccion', `<span data-i18n="overlayCat.editor.seccion.${clave}"></span>`, () => {
      cerrarMenu();
      $('ovlEditor').dataset.seccion = clave;
      guardarEstadoUi({ seccion: clave });
      // Cada seccion con navegador oculta el suyo al salir (la vista nativa es una sola) y lo reabre al volver.
      if (clave === 'gif') alMostrarGif(); else alOcultarGif();
      if (clave === 'sonido') alMostrarSonidos(); else alOcultarSonidos();
      document.querySelectorAll('.edi-seccion').forEach((otro) => otro.classList.toggle('activa', otro === boton));
    });
    boton.classList.toggle('activa', clave === SECCIONES[0]);
    return boton;
  }));
  aplicarTraducciones($('ovlEditorSecciones'));
}

export function iniciarEditorCanvas() {
  Object.assign(editor, { pintar, seleccionar, pintarCapas });
  crearCategorias();
  iniciarPanelTransiciones();
  crearSecciones();
  iniciarGifBuscador($('ovlEditorGif'));
  iniciarSonidosBuscador($('ovlEditorSonido'));
  crearPestanas();
  // Pestana GIF: cada GIF de "Mis GIFs" es una capa propia del canvas (clic o arrastrar).
  // La pestana Media usa el mismo mecanismo: cada imagen es una capa gif:m<id> (overlay-gif.html muestra cualquier imagen).
  media.conectar(iniciarEditorGifs({
    contenedor: $('ovlEditorGifs'),
    marco: $('ovlEditorMarco'),
    capaEnLienzo: (id) => capas.has(id),
    nombrarCapa: (id, nombre) => { escena().nombres[id] = nombre; saveSettings(); },
    agregarCapa: (id) => { agregar(id); seleccionar(id); },
  }));
  // Escenas y Capas se pliegan al pulsar su titulo (el CSS oculta la lista que sigue).
  document.querySelectorAll('.edi-acordeon').forEach((titulo) => titulo.addEventListener('click', (evento) => {
    if (evento.target.closest('button, input, .edi-escenas-acciones')) return;
    titulo.setAttribute('aria-expanded', String(titulo.getAttribute('aria-expanded') !== 'true'));
  }));
  $('ovlEditorEscenaNueva').addEventListener('click', () => { appSettings.escenas.push(nuevaEscena()); cargarEscena(appSettings.escenas.length - 1); });
  $('ovlEditorEscenaExportar').addEventListener('click', abrirModalExportar);
  $('ovlEditorEscenaImportarArchivo').addEventListener('change', async (evento) => {
    const [archivo] = evento.target.files;
    evento.target.value = '';
    if (!archivo) return;
    if (await importarArchivo(archivo)) pintarEscenas();
  });
  $('ovlEditorEscenaImportar').addEventListener('click', () => $('ovlEditorEscenaImportarArchivo').click());
  $('ovlEditorPlegar').addEventListener('click', () => {
    const plegada = $('ovlEditorBiblioteca').classList.toggle('plegada');
    $('ovlEditorPlegar').setAttribute('aria-expanded', String(!plegada));
    ajustar(); // el canvas gana (o devuelve) el alto de la biblioteca
  });
  $('ovlEditorCopiarObs').addEventListener('click', copiarEnlaceObs);
  // El formato de la escena se elige aqui mismo, con los mismos botones del panel derecho.
  document.querySelector('.edi-herramientas').prepend(crearBotonesLienzo());
  // Desde GIF/Sonidos la flecha vuelve primero al editor de canvas; ya en él, cierra.
  $('ovlEditorCerrar').addEventListener('click', () => {
    if ($('ovlEditor').dataset.seccion !== SECCIONES[0]) document.querySelector('.edi-seccion').click();
    else cerrar();
  });
  $('ovlEditorRestablecer').addEventListener('click', () => restablecerEnEscena(estado.seleccionado));
  $('ovlEditorQuitar').addEventListener('click', () => quitar(estado.seleccionado));
  $('ovlEditorSinTts').addEventListener('click', (evento) => {
    const boton = evento.currentTarget;
    const activo = boton.getAttribute('aria-pressed') !== 'true';
    boton.setAttribute('aria-pressed', String(activo));
    boton.querySelector('img').src = activo ? 'icons/volume_off.svg' : 'icons/volume_up.svg';
    fijarPruebaSinTts(activo);
  });
  // Prueba de toda la escena: el evento de ejemplo de cada capa visible que lo tenga (se ve en el canvas y en OBS).
  $('ovlEditorProbarEscena').addEventListener('click', () => {
    const probables = orden().filter((id) => !capas.get(id).oculta && tieneTest(id));
    if (!probables.length) showToast(t('overlayCat.editor.probarEscenaVacio'), 'error');
    probables.forEach((id) => probarOverlay(id));
  });
  $('ovlEditorBuscar').addEventListener('input', (evento) => { buscarEnBiblioteca(evento.target.value); });
  iniciarLienzo();
  // El formato 16:9 / 9:16 vive en el inspector: tras cambiarlo se reajusta el lienzo.
  $('ovlEditor').addEventListener('click', (evento) => { if (evento.target.closest('[data-lienzo]')) setTimeout(ajustar); });
  const botonesEntrada = document.querySelectorAll('.ovl-banner-cta, #ovlEditorUnificado');
  botonesEntrada.forEach((boton) => boton.addEventListener('click', abrirEditorCanvas));
  iniciarAtajos($('ovlEditor'), cerrar);
}
