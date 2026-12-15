const SIN_EFECTO = 'cfg-sin-efecto';

// El campo de una clave es su entrada (`data-cfg-clave`) o, si son botones, los que la fijan (`data-cfg-fija`).
const controlesDe = (overlay, clave) => document.querySelectorAll(`[data-cfg-overlay="${overlay}"]:is([data-cfg-clave="${clave}"], [data-cfg-fija^='{"${clave}":'])`);

// Un encabezado se va con sus campos: si no queda ninguno visible hasta el siguiente, sobra.
function ocultarEncabezado(encabezado) {
  const campos = [];
  for (let nodo = encabezado.nextElementSibling; nodo && !nodo.matches('.cfg-subtitulo'); nodo = nodo.nextElementSibling) campos.push(nodo);
  encabezado.classList.toggle(SIN_EFECTO, campos.length > 0 && campos.every((campo) => campo.classList.contains(SIN_EFECTO)));
}

/** Oculta del panel los ajustes que el .epik en uso declara en `ocultar`; sin .epik vuelven todos. */
export function ocultarAjustes(overlay, claves = []) {
  const inspector = document.querySelector(`[data-campos-base="${overlay}"]`)?.closest('.ovl-inspector');
  const panel = document.querySelector(`[data-campos-panel="${overlay}"]`);
  const raiz = inspector || panel;
  if (!raiz) return;
  raiz.querySelectorAll(`.${SIN_EFECTO}`).forEach((nodo) => nodo.classList.remove(SIN_EFECTO));
  for (const clave of claves) controlesDe(overlay, clave).forEach((control) => control.closest('.cfg-field')?.classList.add(SIN_EFECTO));
  raiz.querySelectorAll('.cfg-subtitulo').forEach(ocultarEncabezado);
}
