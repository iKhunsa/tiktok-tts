import { $, estado, estaBloqueada } from './editor-estado.js';
import { cerrarMenu } from './editor-menu.js';
import { quitar, reapilar } from './editor-capas.js';
import { esFlecha, moverConFlechas, ponerMano } from './editor-lienzo.js';
import { refrescarDesdeAjustes } from './editor-escenas.js';
import { deshacer, rehacer } from './editor-historial.js';

/** Teclado del editor (y el clic fuera que cierra el menu). `alCerrar`: Esc sin menu abierto. */
export function iniciarAtajos(editorRaiz, alCerrar) {
  // Cualquier clic fuera del menu, o Esc, lo cierra; con el menu cerrado Esc sale del editor.
  document.addEventListener('pointerdown', (evento) => { if (!evento.target.closest('#ovlEditorMenu')) cerrarMenu(); });
  document.addEventListener('keydown', (evento) => {
    if (editorRaiz.hidden || editorRaiz.dataset.seccion !== 'editor' || document.querySelector('.modal-overlay.show')) return;
    const escribiendo = evento.target.closest('input, textarea, select, [contenteditable]');
    if (evento.code === 'Space' && !escribiendo) {
      evento.preventDefault(); // sin esto Espacio pulsaria el boton enfocado
      ponerMano(true);
      return;
    }
    if (!escribiendo && (evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'z') {
      evento.preventDefault();
      cerrarMenu();
      (evento.shiftKey ? rehacer : deshacer)(refrescarDesdeAjustes);
      return;
    }
    if (!escribiendo && (evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'y') {
      evento.preventDefault();
      rehacer(refrescarDesdeAjustes);
      return;
    }
    if ((evento.key === 'Delete' || evento.key === 'Backspace') && estado.seleccionado && !escribiendo) {
      if (estaBloqueada(estado.seleccionado)) return;
      evento.preventDefault();
      cerrarMenu();
      quitar(estado.seleccionado);
    } else if (estado.seleccionado && !escribiendo && evento.ctrlKey && (evento.key === 'ArrowUp' || evento.key === 'ArrowDown')) {
      // Ctrl+flecha sube o baja un nivel; con Mayus va al frente o al fondo.
      evento.preventDefault();
      const sube = evento.key === 'ArrowUp';
      reapilar(estado.seleccionado, evento.shiftKey ? (sube ? 'frente' : 'fondo') : (sube ? 'arriba' : 'abajo'));
    } else if (estado.seleccionado && !escribiendo && esFlecha(evento.key) && !evento.ctrlKey && !evento.metaKey && !evento.altKey) {
      if (moverConFlechas(evento)) evento.preventDefault(); // sin esto el lienzo ampliado se desplazaria
    } else if (evento.key === 'Escape' && !document.fullscreenElement) {
      if ($('ovlEditorMenu').hidden) alCerrar();
      else cerrarMenu();
    }
  });
}
