import { skinDeEpik } from '../../../../compartido/epik/skin-epik.js';
import { aplicarTraducciones } from '../../../nucleo/i18n/i18n.js';
import { overlayComprado } from '../../../nucleo/estado/compras-overlays.js';
import { ponerFondo } from '../poner-fondo.js';
import { leerTienda } from '../api-cuenta.js';
import { EPIK_DE_PRODUCTO } from '../equivalencias.js';
import { entregarOverlay } from '../entregar-overlay.js';
import { verOverlay } from '../ver-overlay.js';
import { nuevoPanel } from './nuevo-panel.js';

// Coleccion de la temporada: archivos .epik que viajan con la app (epik/tienda-*.epik, ver features/epik/store.js).
// `overlay` es donde se ve la muestra en vivo y `arte` la miniatura que trae el propio paquete.
const producto = (id, overlay, clave, arte) => ({
  skin: skinDeEpik(id),
  productId: Object.keys(EPIK_DE_PRODUCTO).find((servidor) => EPIK_DE_PRODUCTO[servidor] === id),
  overlay,
  claveNombre: `temporada.tienda.jengibre.${clave}`,
  seccion: 'temporada.tienda.jengibre.titulo',
  arte: `<img src="/epik/${id}/${arte}" alt="">`,
});
const PRODUCTOS = [
  producto('tiklivetts-jengibre-alerta', 'alertas', 'globo', 'assets/globo.webp'),
  producto('tiklivetts-arbol-ranking', 'likes', 'arbol', 'preview.webp'),
  producto('tiklivetts-jengibre-chat', 'chat', 'chat', 'preview.webp'),
  producto('tiklivetts-jengibre-musica', 'musica', 'casete', 'preview.webp'),
];

// Precio de cada overlay, tal como lo da el servidor (`precios`); hasta que llegue se muestra solo el nombre.
const htmlEstado = (skin, precio) => {
  if (overlayComprado(skin)) return '<span class="temporada-carta-estado is-comprado" data-i18n="temporada.tienda.adquirido"></span>';
  return precio ? `<span class="temporada-carta-estado"><span class="temporada-moneda" aria-hidden="true"></span>${precio}</span>` : '';
};

const htmlCarta = (precios) => ({ skin, productId, claveNombre, arte }, indice) => `<button type="button" class="temporada-carta" style="--i:${indice}" data-skin-carta="${skin}">
  <span class="temporada-carta-arte" aria-hidden="true">${arte}</span>
  <strong data-i18n="${claveNombre}"></strong>${htmlEstado(skin, precios[productId])}</button>`;

/** Shop: la coleccion de la temporada; tocar un overlay abre su muestra en vivo para comprarlo con monedas. */
export function crearPanelTienda() {
  const panel = nuevoPanel('temporada-tienda');
  panel.innerHTML = `
    <h2 class="temporada-categoria" data-i18n="temporada.tienda.jengibre.titulo"></h2>
    <div class="temporada-cartas"></div>`;
  ponerFondo(panel, 'img/eventos/winter/shop.webp');
  const cartas = panel.querySelector('.temporada-cartas');
  const precios = {};

  function pintar() {
    cartas.innerHTML = PRODUCTOS.map(htmlCarta(precios)).join('');
    aplicarTraducciones(panel);
  }

  // Precios y lo que ya es suyo vienen de la cuenta. Un overlay que ya posee y aun no esta instalado aqui (lo gano en una
  // Mystery Ball, o es otra instalacion) se instala ahora.
  async function cargarTienda() {
    try {
      const { productos } = await leerTienda();
      for (const { id, precio_coins: precio, poseido } of productos) {
        precios[id] = precio;
        if (poseido) await entregarOverlay(EPIK_DE_PRODUCTO[id]);
      }
      pintar();
    } catch { /* sin sesion o sin servicio: se ve la coleccion sin precios y cada compra explica su fallo */ }
  }

  panel.addEventListener('click', (evento) => {
    const carta = evento.target.closest('[data-skin-carta]');
    if (!carta) return;
    const producto = PRODUCTOS.find(({ skin }) => skin === carta.dataset.skinCarta);
    verOverlay({ ...producto, precio: precios[producto.productId] }, pintar);
  });
  pintar();
  cargarTienda();
  return panel;
}
