import { aplicarTraducciones, t } from '../../../nucleo/i18n/i18n.js';
import { saveSettings } from '../../../nucleo/estado/ajustes-app.js';
import { esCapaGif } from '../../../../compartido/estilo/campos-gif.js';
import { $, capas, estado, editor, escena, estaBloqueada, orden, icono, claveTitulo, crearBoton } from './editor-estado.js';
import { ponerZ } from './editor-profundidad.js';
import { hacerReordenable } from './reordenar-lista.js';
import { abrirMenu, renombrar } from './editor-menu.js';
import { alternarBloqueo, alternarVisibilidad, aplicarOrden, camposPegables, copiarPropiedades, cubrirLienzo, duplicarCapaGif, pegarPropiedades, propiedadesDe, quitar, reapilar, restablecerEnEscena } from './editor-capas.js';

// El acordeon "Capas" y el menu de cada capa (tambien sale con clic derecho en el lienzo).

// Una capa guardada que no se pudo cargar (su GIF sin ajustes, un overlay que esta version no trae) se muestra: nunca
// se borra sola, solo cuando la quita el usuario.
function filaSinCargar(id) {
  const fila = document.createElement('div');
  fila.className = 'edi-capa-fila oculta';
  const nombre = document.createElement('span');
  nombre.className = 'edi-capa-nombre';
  const propio = escena().nombres[id];
  nombre.innerHTML = '<span></span>';
  nombre.firstChild.textContent = t('overlayCat.editor.capaNoCargada', { nombre: propio ?? id });
  const borrar = crearBoton('edi-icono-boton', '<img src="icons/delete.svg" alt="">', () => {
    escena().ids = escena().ids.filter((otra) => otra !== id);
    editor.pintar();
  });
  borrar.dataset.i18nAriaLabel = borrar.dataset.i18nTitle = 'overlayCat.editor.quitar';
  fila.append(nombre, borrar);
  return fila;
}

function nombreCapa(id) {
  const propio = escena().nombres[id];
  const boton = crearBoton('edi-capa-nombre', `<img src="${icono(id)}" alt=""><span ${propio ? '' : `data-i18n="${claveTitulo(id)}"`}></span>`, () => {
    // Clic en la capa ya seleccionada: edita su nombre en la misma fila.
    if (id !== estado.seleccionado) return editor.seleccionar(id);
    renombrar(boton, propio ?? t(claveTitulo(id)), (nombre) => {
      if (nombre) escena().nombres[id] = nombre;
      else delete escena().nombres[id];
      saveSettings();
    }, editor.pintar);
  });
  if (propio) boton.lastChild.textContent = propio;
  return boton;
}

function filaCapa(id) {
  const { oculta } = capas.get(id);
  const bloqueada = estaBloqueada(id);
  const fila = document.createElement('div');
  fila.className = 'edi-capa-fila';
  fila.classList.toggle('sel', id === estado.seleccionado);
  fila.classList.toggle('oculta', oculta);
  fila.classList.toggle('bloqueada', bloqueada);
  const candado = crearBoton(`edi-icono-boton edi-bloqueo${bloqueada ? ' activo' : ''}`, `<img src="icons/${bloqueada ? 'lock' : 'lock_open'}.svg" alt="">`, () => alternarBloqueo(id));
  candado.dataset.i18nAriaLabel = candado.dataset.i18nTitle = bloqueada ? 'overlayCat.editor.desbloquear' : 'overlayCat.editor.bloquear';
  candado.setAttribute('aria-pressed', String(bloqueada));
  fila.append(
    nombreCapa(id),
    candado,
    crearBoton('edi-icono-boton', `<img src="icons/${oculta ? 'visibility_off' : 'visibility'}.svg" alt="">`, () => alternarVisibilidad(id)),
  );
  fila.addEventListener('contextmenu', (evento) => abrirMenuCapa(evento, id));
  fila.lastChild.dataset.i18nAriaLabel = oculta ? 'overlayCat.editor.mostrar' : 'overlayCat.editor.ocultar';
  return fila;
}

function opcionesMenu(id) {
  const { oculta } = capas.get(id);
  const bloqueada = estaBloqueada(id);
  const apilado = orden();
  const arriba = apilado.at(-1) === id;
  const abajo = apilado[0] === id;
  return [
    { clave: 'frente', icono: 'flip_to_front', desactivada: arriba, accion: () => reapilar(id, 'frente') },
    { clave: 'subir', icono: 'arrow_upward', desactivada: arriba, accion: () => reapilar(id, 'arriba') },
    { clave: 'bajar', icono: 'arrow_downward', desactivada: abajo, accion: () => reapilar(id, 'abajo') },
    { clave: 'fondo', icono: 'flip_to_back', desactivada: abajo, accion: () => reapilar(id, 'fondo') },
    { clave: oculta ? 'mostrar' : 'ocultar', icono: oculta ? 'visibility' : 'visibility_off', accion: () => alternarVisibilidad(id) },
    { clave: bloqueada ? 'desbloquear' : 'bloquear', icono: bloqueada ? 'lock_open' : 'lock', accion: () => alternarBloqueo(id) },
    { clave: 'copiarProps', icono: 'content_copy', accion: () => copiarPropiedades(id) },
    { clave: 'pegarProps', icono: 'content_paste', desactivada: !camposPegables(id).length || propiedadesDe() === id, accion: () => pegarPropiedades(id) },
    ...(esCapaGif(id) ? [
      { clave: 'cubrirLienzo', icono: 'open_in_full', desactivada: bloqueada, accion: () => cubrirLienzo(id) },
      { clave: 'duplicar', icono: 'content_copy', accion: () => duplicarCapaGif(id) },
    ] : []),
    { clave: 'restablecer', icono: 'restore', accion: () => restablecerEnEscena(id) },
    { clave: 'quitar', icono: 'delete', peligro: true, desactivada: bloqueada, accion: () => quitar(id) },
  ];
}

/** Menu del boton derecho: selecciona la capa y ofrece sus acciones junto al puntero. */
export function abrirMenuCapa(evento, id) {
  evento.preventDefault();
  if (id !== estado.seleccionado) editor.seleccionar(id);
  abrirMenu(evento, opcionesMenu(id));
}

export function pintarCapas() {
  const ids = orden().reverse(); // la capa de arriba primero, como en el lienzo
  const vacio = document.createElement('p');
  vacio.className = 'edi-vacio';
  vacio.dataset.i18n = 'overlayCat.editor.capasVacio';
  const filas = ids.map(filaCapa);
  const sinCargar = escena().ids.filter((id) => !capas.has(id)).map(filaSinCargar);
  $('ovlEditorCapas').replaceChildren(...(filas.length || sinCargar.length ? [...filas, ...sinCargar] : [vacio]));
  // Arrastrar una fila cambia su profundidad: la lista va de arriba (frente) a abajo (fondo).
  hacerReordenable(filas, (desde, hasta) => { ponerZ([...capas.keys()], ids[desde], ids.length - 1 - hasta); aplicarOrden(); editor.pintar(); });
  aplicarTraducciones($('ovlEditorCapas'));
}
