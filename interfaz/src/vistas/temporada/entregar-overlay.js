import { idDeSkin, skinDeEpik } from '../../../compartido/epik/skin-epik.js';
import { anotarCompra, overlayComprado } from '../../nucleo/estado/compras-overlays.js';

/** Instala en la cuenta el .epik que viaja con la app; false si no se pudo. */
export const instalarOverlay = (skin) => fetch(`/api/epik/tienda/${idDeSkin(skin)}`, { method: 'POST' }).then((r) => r.ok, () => false);

/** El overlay ya es del usuario (lo gano o lo compro): se instala y se anota para sumarlo a sus favoritas. */
export async function entregarOverlay(epikId) {
  const skin = skinDeEpik(epikId);
  if (overlayComprado(skin)) return true;
  const instalado = await instalarOverlay(skin);
  if (instalado) anotarCompra(skin);
  return instalado;
}
