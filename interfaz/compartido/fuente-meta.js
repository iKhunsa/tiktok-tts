import { conectarWSOverlay } from './ws-cliente.js';

const PAUSA_DEMO_MS = 2600;
const DEMO_INICIAL = 0.42; // en la vista previa la meta arranca a mitad de camino para ver la barra
const DONANTES_DEMO = [
  { user: 'luna_vibes', platform: 'tiktok' },
  { user: 'KickFan', platform: 'kick' },
  { user: 'nova.tv', platform: 'twitch' },
  { user: 'Sofi_Live', platform: 'youtube' },
];

async function pedirMeta() {
  try {
    return (await (await fetch('/api/overlay-stats')).json()).goal || {};
  } catch {
    return {};
  }
}

/**
 * Datos de la meta de donaciones: el servidor es la fuente de verdad (snapshot en /api/overlay-stats y
 * WS `type:'goal'`); aqui solo se entregan al overlay.
 * alCambio({ raised, count, lastDonor, justAdded?, test? }): `justAdded` solo viene cuando acaba de entrar
 * una donacion (sin el, la cifra cambio entera: carga, ajuste manual o reinicio).
 * En la vista previa, sin recaudado real, simula donaciones de una meta de `metaDemo` para ver las animaciones.
 */
export async function iniciarFuenteMeta({ vistaPrevia, metaDemo, alCambio, alConfig }) {
  const goal = await pedirMeta();
  let raised = Number(goal.raised) || 0;
  let count = Number(goal.count) || 0;
  const demo = vistaPrevia && raised === 0;
  if (demo) raised = metaDemo * DEMO_INICIAL;
  alCambio({ raised, count, lastDonor: goal.lastDonor || null });

  if (demo) {
    let turno = 0;
    setInterval(() => {
      if (raised >= metaDemo) { // cumplida un turno y vuelve a empezar, sin "+N"
        raised = metaDemo * DEMO_INICIAL;
        alCambio({ raised, count });
        return;
      }
      const justAdded = Math.max(1, Math.round(metaDemo * (0.06 + Math.random() * 0.1)));
      raised += justAdded;
      count += 1;
      const donante = DONANTES_DEMO[turno++ % DONANTES_DEMO.length];
      alCambio({ raised, count, lastDonor: { ...donante, avatar: null, usd: justAdded }, justAdded });
    }, PAUSA_DEMO_MS);
  }

  conectarWSOverlay((mensaje) => {
    if (mensaje.type === 'goal') alCambio(mensaje);
    if (mensaje.type === 'config-updated') alConfig(mensaje.config || {});
  });
}

async function pedirSeguidores() {
  try {
    const stats = await (await fetch('/api/overlay-stats')).json();
    return (Number(stats.baseFollowerCount) || 0) + (Number(stats.followCount) || 0);
  } catch {
    return 0;
  }
}

/**
 * Mismos datos para la meta de seguidores: `raised` es el total de seguidores del canal de TikTok conectado (la base
 * de la sala mas los follows en vivo, como el contador de seguidores). Twitch y Kick no informan su total.
 */
export async function iniciarFuenteSeguidores({ vistaPrevia, metaDemo, alCambio, alConfig }) {
  let raised = await pedirSeguidores();
  const demo = vistaPrevia && raised === 0;
  if (demo) raised = Math.round(metaDemo * DEMO_INICIAL);
  alCambio({ raised });

  const sumar = ({ user, avatar, platform, test }) => {
    raised += 1;
    alCambio({ raised, lastDonor: { user, avatar, platform }, justAdded: 1, test });
  };
  if (demo) {
    let turno = 0;
    setInterval(() => sumar(DONANTES_DEMO[turno++ % DONANTES_DEMO.length]), PAUSA_DEMO_MS);
  }

  conectarWSOverlay(async (mensaje) => {
    if (mensaje.type === 'follow' && mensaje.platform === 'tiktok') sumar(mensaje);
    if (mensaje.type === 'follower-base') { raised = await pedirSeguidores(); alCambio({ raised }); }
    if (mensaje.type === 'config-updated') alConfig(mensaje.config || {});
  });
}
