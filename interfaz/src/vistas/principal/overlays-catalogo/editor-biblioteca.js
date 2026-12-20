import { aplicarTraducciones } from '../../../nucleo/i18n/i18n.js';
import { CATEGORIAS, NOMBRES_PLATAFORMA, PLATAFORMAS_OVERLAY } from './catalogo.js';
import { $, capas, editor, crearBoton, icono, claveTitulo, claveSubtitulo, normalizar } from './editor-estado.js';
import { agregar } from './editor-capas.js';
import { crearMedia } from './media.js';

// La biblioteca de abajo: categorias, tarjetas de overlays y las pestanas Overlays / Media / GIF.
const TODAS = 'todas';
const PESTANAS = ['overlays', 'media', 'gif'];
let categoria = TODAS;
let busqueda = '';
export const buscarEnBiblioteca = (texto) => { busqueda = normalizar(texto.trim()); pintarBiblioteca(); };

// Logos de las redes donde aplica el overlay, para distinguir tarjetas parecidas.
const logosPlataforma = (id) => `<span class="ovl-plataformas">${(PLATAFORMAS_OVERLAY[id] || [])
  .map((p) => `<span class="ovl-plataforma"><img src="icons/${p}-logo.svg" alt="">${NOMBRES_PLATAFORMA[p]}</span>`).join('')}</span>`;

export function pintarBiblioteca() {
  document.querySelectorAll('.edi-categoria').forEach((boton) => boton.classList.toggle('activa', boton.dataset.cat === categoria));
  const ids = CATEGORIAS.filter(({ id }) => categoria === TODAS || id === categoria).flatMap(({ overlays }) => overlays);
  const tarjetas = ids.map((id) => crearBoton(
    `edi-tarjeta${capas.has(id) ? ' en-lienzo' : ''}`,
    `<span class="edi-tarjeta-icono"><img src="${icono(id)}" alt=""></span>
     <span class="edi-tarjeta-texto"><strong data-i18n="${claveTitulo(id)}"></strong><span data-i18n="${claveSubtitulo(id)}"></span>${logosPlataforma(id)}</span>`,
    () => { agregar(id); editor.seleccionar(id); },
  ));
  $('ovlEditorOverlays').replaceChildren(...tarjetas);
  aplicarTraducciones($('ovlEditorOverlays'));
  // El filtro mira el texto ya traducido, por eso va despues de aplicar i18n.
  tarjetas.forEach((tarjeta) => { tarjeta.hidden = !normalizar(tarjeta.textContent).includes(busqueda); });
}

export let media; // se crea en crearPestanas: crearMedia() toca el DOM y no debe ejecutarse al importar el modulo

export function crearPestanas() {
  media = crearMedia();
  document.querySelector('#ovlEditorBiblioteca .edi-biblioteca-cuerpo').append(media.raiz);
  $('ovlEditorPestanas').append(...PESTANAS.map((clave) => {
    const boton = crearBoton('edi-pestana', `<span data-i18n="overlayCat.editor.tab.${clave}"></span>`, () => {
      $('ovlEditorBiblioteca').dataset.pestana = clave;
      if (clave === 'media') media.abrir();
      document.querySelectorAll('.edi-pestana').forEach((otro) => otro.classList.toggle('activa', otro === boton));
    });
    boton.classList.toggle('activa', clave === PESTANAS[0]);
    return boton;
  }));
  aplicarTraducciones($('ovlEditorPestanas'));
}

// Entrada escalonada de las tarjetas (CSS: .edi-entra). Solo al cambiar de categoria: buscar o seleccionar reconstruyen la
// lista muy a menudo y animarlo cada vez cansaria. La clase se quita sola para que esas reconstrucciones no la repitan.
let temporizadorEntrada = 0;
function animarEntrada(contenedor) {
  clearTimeout(temporizadorEntrada);
  contenedor.classList.remove('edi-entra');
  void contenedor.offsetWidth; // reinicia la animacion si se cambia de categoria con otra a medias
  contenedor.classList.add('edi-entra');
  temporizadorEntrada = setTimeout(() => contenedor.classList.remove('edi-entra'), 450);
}

export function crearCategorias() {
  const todas = crearBoton('edi-categoria', '<span data-i18n="overlayCat.todas"></span>', () => { categoria = TODAS; pintarBiblioteca(); animarEntrada($('ovlEditorOverlays')); });
  todas.dataset.cat = TODAS;
  $('ovlEditorCategorias').append(todas, ...CATEGORIAS.map(({ id, icono: nombre, color }) => {
    const boton = crearBoton('edi-categoria',
      `<span class="edi-categoria-icono" style="background:${color}"><img src="icons/${nombre}.svg" alt=""></span><span data-i18n="overlayCat.cat.${id}.titulo"></span>`,
      () => { categoria = id; pintarBiblioteca(); animarEntrada($('ovlEditorOverlays')); });
    boton.dataset.cat = id;
    return boton;
  }));
  aplicarTraducciones($('ovlEditorCategorias'));
}
