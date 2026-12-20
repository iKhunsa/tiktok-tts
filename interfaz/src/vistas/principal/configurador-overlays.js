import { appSettings, saveSettings, applySettings } from '../../nucleo/estado/ajustes-app.js';
import { t } from '../../nucleo/i18n/i18n.js';
import { showToast } from '../../componentes/toast.js';
import { construirQuery } from '../../../compartido/estilo/query.js';
import { ajustesSegunPlan } from '../../../compartido/estilo/ajustes-segun-plan.js';
import { almacenSesion, tieneAccesoPro } from '../../nucleo/estado/sesion.js';
import { ESQUEMAS, DEFAULTS_OVERLAYS, CHATS_POR_PLATAFORMA } from '../../../compartido/estilo/esquemas.js';
import { trackUi } from '../../nucleo/telemetria-ui.js';
import { urlConVistaPrevia } from '../../../compartido/vista-previa.js';
import { EVENTOS_ALERTA } from '../../../compartido/eventos-alerta.js';
import { esCapaGif, urlCapaGif } from '../../../compartido/estilo/campos-gif.js';
import { queryEpik } from './epik/estado.js';
import { ordenarPorZ } from '../../../compartido/orden-z.js';
import { ajustesOverlay, editandoEscena } from './overlays-catalogo/posicion-escena.js';

// Varios overlays comparten pagina y se distinguen por un parametro fijo.
function paginaDe(type) {
  if (EVENTOS_ALERTA[type]) return `overlay-evento.html?evento=${type}`;
  if (CHATS_POR_PLATAFORMA[type]) return `overlay-chat.html?platforms=${CHATS_POR_PLATAFORMA[type]}`;
  if (type === 'meta-seguidores') return 'overlay-meta-donaciones.html?tipo=seguidores';
  return `overlay-${type}.html`;
}

export function buildOverlayUrl(type, ajustes = appSettings.overlays[type]) {
  if (esCapaGif(type)) return urlCapaGif(location.origin, ajustes);
  // Lo guardado puede traer una skin premium (editor de canvas, plan vencido...): sin Pro no sale hacia OBS ni la
  // vista previa. Un solo punto de salida para todo lo que se aplica; ver compartido/estilo/ajustes-segun-plan.js.
  // La configuracion es explicita: sin argumento usa solo el catalogo, nunca la escena abierta.
  const aplicados = ajustesSegunPlan(ESQUEMAS[type], ajustes, tieneAccesoPro(), almacenSesion.getState().entitlements, almacenSesion.getState().licenciasSkins);
  // Con una skin .epik se suman sus ajustes propios (x.<clave>).
  const query = [construirQuery(ESQUEMAS[type], aplicados), queryEpik(type, aplicados)].filter(Boolean).join('&');
  const pagina = paginaDe(type);
  return `${location.origin}/${pagina}${query ? `${pagina.includes('?') ? '&' : '?'}${query}` : ''}`;
}

/** Direcciones relativas de una escena, de abajo hacia arriba (a igual profundidad, por orden de llegada). */
export const urlsDeEscena = (ids, ajustesDe) => ordenarPorZ(ids, (id) => ajustesDe(id)?.capaZ ?? 0)
  .map((id) => { const { pathname, search } = new URL(buildOverlayUrl(id, ajustesDe(id))); return pathname + search; });

const RETARDO_VISTA_PREVIA_MS = 250;
const temporizadoresVistaPrevia = new Map();

// Recarga la vista previa con un pequeno retardo: arrastrar un slider dispara
// decenas de cambios y cada recarga abre el WebSocket del overlay de nuevo.
// Con la tarjeta plegada solo guarda la URL: 20 iframes abiertos serian 20 WebSockets.
function actualizarVistaPrevia(type, urlOverlay) {
  const marco = document.querySelector(`[data-preview="${type}"]`);
  if (!marco) return;
  const url = urlConVistaPrevia(urlOverlay); // solo el iframe lleva datos de ejemplo; la URL copiada no
  marco.dataset.url = url;
  clearTimeout(temporizadoresVistaPrevia.get(type));
  temporizadoresVistaPrevia.set(type, setTimeout(() => cargarVistaPrevia(marco), RETARDO_VISTA_PREVIA_MS));
}

function cargarVistaPrevia(marco) {
  const { url, muestra } = marco.dataset;
  const destino = muestra ? `${url}&muestra=${muestra}` : url;
  if (marco.closest('.cfg-card.abierta') && marco.src !== destino) marco.src = destino;
}

/** Cambia el dato de ejemplo de la vista previa; no toca los ajustes ni la URL de OBS. */
export function probarMuestra(marco, valor) {
  marco.dataset.muestra = valor;
  cargarVistaPrevia(marco);
}

/** Al abrir una tarjeta se carga su vista previa. */
export function alAbrirTarjetaOverlay(tarjeta) {
  const marco = tarjeta.querySelector('[data-preview]');
  if (marco) cargarVistaPrevia(marco);
}

/** Al salir de un overlay se descarga su iframe, que si no deja su WebSocket abierto. */
export function alCerrarTarjetaOverlay(tarjeta) {
  tarjeta.querySelector('[data-preview]')?.removeAttribute('src');
}

export function updateOverlayUrl(type) {
  const url = buildOverlayUrl(type, appSettings.overlays[type] || ajustesOverlay(type));
  const urlEl = document.getElementById('cfg-url-' + type);
  const openEl = document.getElementById('cfg-open-' + type);
  if (urlEl) urlEl.textContent = url;
  if (openEl) openEl.href = url;
  const vista = new URL(buildOverlayUrl(type, ajustesOverlay(type)));
  if (editandoEscena()) vista.searchParams.set('unificado', '1');
  actualizarVistaPrevia(type, vista.href);
}

export function onCfgChange(type, field, value) {
  appSettings.overlays[type][field] = value;
  updateOverlayUrl(type);
  saveSettings();
}

export function copyCfgUrl(type) {
  navigator.clipboard
    .writeText(buildOverlayUrl(type, appSettings.overlays[type] || ajustesOverlay(type)))
    .then(() => { trackUi('ui:overlay-copied', type); showToast(t('toast.urlCopied')); })
    .catch(() => showToast(t('toast.copyError')));
}

export function updateFollowerDisplay(count) {
  const el = document.getElementById('cfg-seg-auto');
  if (el) el.textContent = count ? Number(count).toLocaleString('es') : t('label.connectToGet');
}

export async function testGiftAlert() {
  try {
    const res = await fetch('/api/test/gift', { method: 'POST' });
    const data = await res.json();
    if (data.success) showToast(t('toast.testAlertSent').replace('{name}', data.giftName));
    else showToast(t('toast.testError'));
  } catch (e) {
    showToast(t('toast.testError'));
  }
}

export async function testSocialAlert(eventType, platform) {
  try {
    const endpoint = eventType === 'follow'
      ? '/api/test/follow' + (platform ? `?platform=${platform}` : '')
      : '/api/test/share';
    const res = await fetch(endpoint, { method: 'POST' });
    const data = await res.json();
    if (data.success) showToast(t('toast.testSocialSent').replace('{type}', eventType).replace('{user}', data.user));
    else showToast(t('toast.testError'));
  } catch (e) {
    showToast(t('toast.testError'));
  }
}

async function testRanking(endpoint, sentKey) {
  try {
    const res = await fetch(endpoint, { method: 'POST' });
    const data = await res.json();
    if (data.success) showToast(t(sentKey).replace('{count}', data.count));
    else showToast(t('toast.testError'));
  } catch {
    showToast(t('toast.testError'));
  }
}

export const testTopLikers = () => testRanking('/api/test/likes', 'toast.testLikesSent');
export const testTopDonors = () => testRanking('/api/test/donors', 'toast.testDonorsSent');
export const testMeta = () => testRanking('/api/test/goal', 'toast.testGoalSent');
export const testViewers = () => testRanking('/api/test/viewers', 'toast.testViewersSent');

async function enviarTest(endpoint, cuerpo, claveEnviado) {
  try {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const data = await res.json();
    showToast(t(data.success ? claveEnviado : 'toast.testError'));
  } catch {
    showToast(t('toast.testError'));
  }
}

// Las pruebas del editor pueden ir sin voz: solo importa lo visual.
let pruebaSinTts = false;
export const fijarPruebaSinTts = (valor) => { pruebaSinTts = valor; };

const testChat = (platform) => enviarTest('/api/test/chat', { platform, user: 'TestUser', comment: t('overlayCat.mensajePrueba'), sinModeracion: true, sinTts: pruebaSinTts }, 'toast.testChatSent');
const testEvento = (evento) => enviarTest('/api/test/evento', { evento }, 'toast.testOverlaySent');

// Test de los overlays que no traen boton propio en index.html.
const TESTS_OVERLAY = {
  chat: () => testChat('tiktok'),
  social: () => testSocialAlert('follow'),
  'nuevo-seguidor': () => testSocialAlert('follow'),
  compartido: () => testSocialAlert('share'),
  creditos: testGiftAlert,
  alertas: testGiftAlert,
  seguidores: () => testSocialAlert('follow'),
  'alertas-social': () => testSocialAlert('follow'),
  donadores: testTopDonors,
  likes: testTopLikers,
  viewers: testViewers,
  'contador-likes': testTopLikers,
  'meta-donaciones': testMeta,
  'meta-seguidores': () => testSocialAlert('follow'),
  musica: () => testEvento({ type: 'music-test' }),
};

/** Si el overlay tiene un evento de prueba que lanzar (las capas GIF e imagenes no). */
export const tieneTest = (type) => !!(TESTS_OVERLAY[type] || CHATS_POR_PLATAFORMA[type] || EVENTOS_ALERTA[type]);

/** Lanza un evento de prueba que ve el overlay (en OBS y en la vista previa). */
export function probarOverlay(type) {
  if (TESTS_OVERLAY[type]) return TESTS_OVERLAY[type]();
  if (CHATS_POR_PLATAFORMA[type]) return testChat(CHATS_POR_PLATAFORMA[type]);
  if (EVENTOS_ALERTA[type]) return testEvento(EVENTOS_ALERTA[type].muestra);
}

export function restablecerOverlayDeFabrica(type) {
  appSettings.overlays[type] = JSON.parse(JSON.stringify(DEFAULTS_OVERLAYS[type]));
  saveSettings();
  applySettings();
  // Las capas GIF no son de las 25 que applySettings repinta: quien las dibuja se entera por este aviso.
  document.dispatchEvent(new window.CustomEvent('overlay:restablecido', { detail: { type } }));
  showToast(t('toast.overlayReset'));
}
