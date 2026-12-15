import { t } from '../../nucleo/i18n/i18n.js';
import { anotarCompra, overlayComprado } from '../../nucleo/estado/compras-overlays.js';
import { abrirVistaPrevia } from '../../componentes/vista-previa-producto.js';
import { avisarSinMonedas } from './avisar-sin-monedas.js';
import { avisarErrorCuenta } from './avisar-error-cuenta.js';
import { mostrarAviso } from './mostrar-aviso.js';
import { cobrarEnPantalla, fijarSaldo, leerSaldo } from './saldo.js';
import { comprarProducto, sinSaldo } from './api-cuenta.js';
import { instalarOverlay } from './entregar-overlay.js';

const avisarCompra = ({ seccion, claveNombre }) => mostrarAviso({
  titulo: 'temporada.tienda.compradoTitulo',
  texto: 'temporada.tienda.compradoTexto',
  vars: { skin: t(claveNombre), categoria: t(seccion) },
  acciones: [{ clave: 'temporada.tienda.listo' }],
});

/** Cobra en la cuenta (el servidor pone el precio). Resuelve true si el overlay ya es del usuario; si no, lo explica. */
async function cobrar({ productId, precio }) {
  try {
    const { balance, duplicado } = await comprarProducto(productId);
    if (!duplicado) cobrarEnPantalla(precio);
    fijarSaldo(balance);
    return true;
  } catch (error) {
    if (error.errorKey === 'errors.alreadyOwned') return true; // ya era suyo: solo falta anotarlo en este equipo
    if (sinSaldo(error)) avisarSinMonedas(precio, 'temporada.aviso.sinMonedasOverlay'); else avisarErrorCuenta(error);
    return false;
  }
}

/** Instala el overlay, lo cobra, lo anota y lo confirma. Se instala antes de cobrar: un fallo no cuesta monedas. */
async function comprar(producto, alComprar) {
  const { skin } = producto;
  if (!producto.precio) return avisarErrorCuenta(); // los precios no llegaron: sin sesion o sin servicio
  if (leerSaldo() < producto.precio) return avisarSinMonedas(producto.precio, 'temporada.aviso.sinMonedasOverlay');
  if (!(await instalarOverlay(skin))) {
    return mostrarAviso({ titulo: 'temporada.tienda.errorTitulo', texto: 'temporada.tienda.errorTexto', acciones: [{ clave: 'temporada.tienda.listo' }] });
  }
  if (overlayComprado(skin) || !(await cobrar(producto))) return; // pudo comprarse de nuevo mientras se instalaba: no se cobra dos veces
  anotarCompra(skin);
  alComprar();
  avisarCompra(producto);
}

/**
 * Popup de un overlay: su muestra en vivo (la misma de la tienda de la app) y la compra con monedas.
 * @param {{ skin: string, productId: string, precio?: number, overlay: string, seccion: string, claveNombre: string, arte: string }} producto
 * @param {() => void} alComprar repinta las cartas
 */
export function verOverlay(producto, alComprar) {
  const comprado = overlayComprado(producto.skin);
  const estado = comprado ? 'temporada.tienda.adquirido' : 'temporada.tienda.comprar';
  const dialogo = abrirVistaPrevia(producto, { claveAccion: estado, clavePrecio: 'temporada.tienda.adquirido', alAccionar: () => comprar(producto, alComprar) });
  dialogo.querySelector('.ovl-vista-accion').disabled = comprado;
  if (comprado) dialogo.querySelector('.ovl-vista-cerrar').focus(); // el foco no se queda en un boton apagado
  const precio = dialogo.querySelector('.ovl-vista-precio');
  if (!comprado && producto.precio) {
    precio.removeAttribute('data-i18n');
    precio.innerHTML = `<span class="temporada-moneda" aria-hidden="true"></span>${producto.precio}`;
  }
}
