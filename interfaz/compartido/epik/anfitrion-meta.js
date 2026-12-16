import { iniciarFuenteMeta } from '../fuente-meta.js';
import { progresoMeta } from '../calcular-meta.js';
import { avatarGenerado } from '../avatar-generado.js';
import { reproducirSonidoAlerta } from '../sonido-alerta.js';
import { prepararEpik } from './anfitrion.js';

const ultimoPublico = (donante, monto) => donante && {
  usuario: donante.user,
  avatar: donante.avatar || null,
  avatarRespaldo: avatarGenerado(donante.user),
  plataforma: donante.platform,
  monto,
};

/**
 * .epik de la familia `meta` (Meta de donaciones). Contrato publico, documentado en la ficha del kit:
 * evento `meta` = { recaudado, meta, fraccion, porcentaje, restante, cumplida, suma, donaciones, ultimo }.
 * `suma` > 0 cuando acaba de entrar una donacion; 0 si la cifra cambio entera (carga, ajuste, reinicio).
 */
export async function iniciar(nativo) {
  const epik = await prepararEpik({
    familia: 'meta',
    overlay: 'meta-donaciones',
    textos: (t) => ({
      titulo: t('overlayCat.ov.meta-donaciones.titulo'),
      faltan: t('overlayStr.meta.faltan'),
      faltanCorto: t('overlayStr.meta.faltanCorto'),
      cumplida: t('overlayStr.meta.cumplida'),
      deMeta: t('overlayStr.meta.deMeta'),
    }),
    nativo,
  });
  if (!epik) return;
  iniciarFuenteMeta({
    vistaPrevia: epik.vistaPrevia,
    metaDemo: epik.cfg.meta,
    alCambio: ({ raised, count, lastDonor, justAdded = 0, test }) => {
      // El sonido de la donacion lo pone la app (el .epik no tiene audio): en la vista previa solo con "Probar".
      if (justAdded > 0 && (!epik.vistaPrevia || test)) reproducirSonidoAlerta(epik.cfg);
      epik.enviar('meta', {
        recaudado: raised,
        meta: epik.cfg.meta,
        ...progresoMeta(raised, epik.cfg.meta),
        suma: justAdded,
        donaciones: count || 0,
        ultimo: ultimoPublico(lastDonor, lastDonor?.usd ?? justAdded),
      });
    },
    alConfig: epik.alConfig,
  });
}
