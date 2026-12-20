import { aplicarTraducciones } from '../../../nucleo/i18n/i18n.js';
import { $, crearBoton } from './editor-estado.js';

// Menu contextual y renombrado en la propia fila: lo usan las listas de capas y de escenas.

export function cerrarMenu() {
  $('ovlEditorMenu').hidden = true;
}

export function abrirMenu(evento, opciones) {
  evento.preventDefault();
  const menu = $('ovlEditorMenu');
  menu.replaceChildren(...opciones.map(({ clave, icono: nombre, desactivada, peligro, accion }) => {
    const boton = crearBoton(`edi-menu-opcion${peligro ? ' peligro' : ''}`, `<img src="icons/${nombre}.svg" alt=""><span data-i18n="overlayCat.editor.${clave}"></span>`, () => { cerrarMenu(); accion(); });
    boton.disabled = !!desactivada;
    return boton;
  }));
  aplicarTraducciones(menu);
  menu.hidden = false;
  // Se pega al puntero sin salirse de la ventana.
  menu.style.left = `${Math.max(0, Math.min(evento.clientX, window.innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.top = `${Math.max(0, Math.min(evento.clientY, window.innerHeight - menu.offsetHeight - 8))}px`;
}

/** Clic en el nombre de una fila ya seleccionada: lo cambia por un campo de texto. Enter guarda, Esc cancela, vacio vuelve al nombre por defecto. */
export function renombrar(boton, actual, guardar, repintar) {
  const campo = document.createElement('input');
  campo.className = 'edi-renombrar';
  campo.maxLength = 40;
  campo.value = actual;
  let listo = false;
  const terminar = (aplicar) => {
    if (listo) return;
    listo = true;
    if (aplicar) guardar(campo.value.trim());
    repintar();
  };
  campo.addEventListener('keydown', (evento) => {
    evento.stopPropagation(); // Supr/Retroceso/Esc no deben quitar la capa ni cerrar el editor
    if (evento.key === 'Enter') terminar(true);
    else if (evento.key === 'Escape') terminar(false);
  });
  campo.addEventListener('blur', () => terminar(true));
  boton.replaceWith(campo);
  campo.focus();
  campo.select();
}
