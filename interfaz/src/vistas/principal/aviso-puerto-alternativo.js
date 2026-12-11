/**
 * Aviso de que el puerto 3000 estaba ocupado y el servidor local subio en otro:
 * las URLs de overlays/alertas pegadas en OBS con :3000 ya no responden y hay que
 * copiarlas de nuevo desde la app (las nuevas salen de location.origin).
 */
import { t } from '../../nucleo/i18n/i18n.js';
import { showToast } from '../../componentes/toast.js';

const DURACION_MS = 15000; // hay que leerlo y actuar en OBS: mas que un toast normal

export async function avisarPuertoAlternativo() {
  const estado = await fetch('/api/status').then((r) => r.json()).catch(() => null);
  if (!estado?.puertoAlternativo) return;
  await window.__langReady;
  showToast(t('puertoAlternativo.aviso', { puerto: location.port }), 'error', DURACION_MS);
}
