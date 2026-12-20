/**
 * Orquestador de la app principal (index.html). Reemplaza el <script>
 * inline gigante (~4400 lineas) de la migracion vieja. Dos trabajos:
 *
 * 1. Correr la secuencia de arranque, en el MISMO ORDEN que el INIT
 *    original (loadSettings -> applySettings -> loadRuntimeConfig -> ...).
 * 2. Exponer a `window` las funciones que el markup todavia invoca por
 *    atributos inline (onclick/onchange/oninput — 119 nombres distintos,
 *    ver documentacion/plan-fases o el commit que introdujo este archivo).
 *    Es el puente documentado en el plan de modularizacion: sin el, cada
 *    boton del HTML tiraria "X is not defined" al hacer click, porque los
 *    modulos ES no agregan sus funciones a window automaticamente.
 *
 * Ningun otro modulo deberia asignar cosas a window — todo pasa por aca.
 */
import { paintRangeFill, iniciarPintadoDeRangos } from '../../componentes/campos-formulario.js';
import { showToast } from '../../componentes/toast.js';
import { iniciarCerrarConEscape } from '../../componentes/cerrar-con-escape.js';
import { iniciarCapturaErroresCliente, logStorage } from '../../nucleo/log-storage.js';
import { loadSettings, applySettings, appSettings } from '../../nucleo/estado/ajustes-app.js';
import { loadRuntimeConfig } from '../../nucleo/estado/config-runtime.js';
import { connectWS } from '../../nucleo/ws/cliente-ws.js';
import {
  updateQueueBadge, skipCurrentTTS, togglePauseTts, toggleGlobalTTS,
  enableEmergencyTTSMode, updateRate, updateVol, toggleVolBoost, updateAnnounceVol, updatePitch,
} from '../../nucleo/tts/cola-tts.js';

import { t, tErr } from '../../nucleo/i18n/i18n.js';
import { iniciarI18nApp, pickLanguage, setLanguage } from './i18n-app.js';
import { switchView } from './vistas-router.js';
import { iniciarBarraTitulo } from './barra-titulo/index.js';
import { iniciarTemporada, entradaTemporadaCerrada } from '../../componentes/temporada/index.js';
import { abrirCuentaDesdeSidebar, cargarSesion, almacenSesion, appBloqueada } from '../../nucleo/estado/sesion.js';
import { aplicarBloqueoVista } from '../../nucleo/estado/vista-bloqueada.js';
import { iniciarCuenta } from './cuenta/index.js';
import { initModeracionContenido } from './moderacion-contenido/index.js';
import { initGiftGate } from './gift-gate/index.js';
import { initModerationPopup } from './moderacion-popup/index.js';
import { reproducirEventoActivo } from '../../componentes/eventos/index.js';
import { iniciarBotonEfectosEvento } from './efectos-evento.js';
import { iniciarAvisoConexionFallida } from './aviso-conexion-fallida.js';
import { avisarPuertoAlternativo } from './aviso-puerto-alternativo.js';
import { iniciarAvisoCodigoDescuento } from './aviso-codigo-descuento.js';
import { iniciarBannerPro } from './banner-pro.js';
import { iniciarRotacionAnuncio, ponerBannersDeTemporada } from './anuncio-rotativo.js';
import { iniciarBannerLateral } from './banner-lateral.js';
import { copyToClipboard } from './utils-app.js';
import {
  buildOverlayUrl, updateOverlayUrl, onCfgChange, copyCfgUrl,
  updateFollowerDisplay, testGiftAlert, testSocialAlert,
  testTopLikers, testTopDonors, testViewers,
} from './configurador-overlays.js';
import { iniciarCamposOverlay } from './campos-overlay/index.js';
import { iniciarCarta } from '../../componentes/carta/index.js';
import { iniciarComprasTemporada } from './aplicar-compras-temporada.js';
import { initTecladoBindings } from './teclado-keys-ui.js';
import { iniciarEpik } from './epik/seccion.js';
import { iniciarSelectorColor } from '../../componentes/selector-color/index.js';
import { iniciarTarjetasOverlays } from './overlays-tarjetas.js';
import { iniciarCatalogoOverlays } from './overlays-catalogo/index.js';
import {
  toggleChatToggles, toggleOption, setSoloChatMode,
  iniciarObservadorTogglesChat,
} from './toggles-chat.js';
import {
  startCapturingShortcut, clearTtsShortcut, renderShortcutDisplay, registerTtsShortcut,
  applyTtsShortcutPreset, iniciarAtajosTeclado, TTS_SHORTCUT_ACTIONS_KEYS,
} from './atajos-teclado.js';
import { iniciarTabsAtajos } from './tabs-atajos.js';
import { iniciarTabsAjustes } from './tabs-ajustes.js';
import { iniciarFiltrosIdioma, openDictLangModal } from './filtros-idioma-ui.js';
import {
  toggleVoiceDropdown, patchConfigSetting, syncTtsVoiceLang, toggleLangFilter,
  toggleDictFilter, toggleSayUsernameConnector, updateConnectorChipState, selectVoice,
  loadVoices, testVoice, iniciarCierreDropdownVoces,
} from './voces.js';
import { escapeHtml, initChatScrollFollow, initSpeakingGoto, clearChatAndQueue } from './chat-ui.js';
import { iniciarVistaChat } from './chat-vista.js';
import {
  openDonationsModal, closeDonationsModal, openDiscordModal, closeDiscordModal,
  openBugReportModal, closeBugReportModal, submitBugReport,
  closeOnboardingWelcome, closeOnboardingComplete, startOnboardingTour,
  iniciarModalesYAvisos, arrancarAvisosOnboarding,
} from './modales-avisos.js';
import { closeIdeaModal, openIdeaModal, quitarImagenOverlay, submitIdea, submitOverlayIdea } from './ideas/modal.js';
import { loadMobileURL, copyMobileURL, refreshMobileQR, showMobileQRPlaceholder } from './mobile-remote.js';
import {
  markClip, clearAllClips, startStreamManual, stopStream, connectOBSFromUI,
  disconnectOBSFromUI,
} from './clips.js';
import {
  spPlaySoundWithAnim, spCardMenu, spPlayTestSound, spUploadTrigger, spHandleUpload,
  spCloseSettings, spSetSaveName, spSetSaveColor, spSettingsCapture, spSettingsClearShortcut,
  spSettingsDelete, spFilterIcons, spChooseIcon, spLoad, spRestoreShortcuts,
} from './soundpad.js';
import {
  toggleConnectAllChat, renderSettingsChannels, iniciarHoverConnectAllChat, abrirVincularCuentas,
  iniciarSyncCanalesOAuth,
} from './plataformas.js';
import { iniciarChatEspera } from './chat-espera.js';
import { renderTiktokSession } from './tiktok-sesion.js';
import {
  doInstallUpdate, doCheckForUpdates, openRollbackModal, closeRollbackModal, rollbackToVersion, iniciarEventosElectron,
  openUpdateFlowModal, closeUpdateFlowModal,
} from './eventos-electron.js';
import {
  musicRemoveFromQueue, musicSkip, musicTogglePause, musicSetEnabled, musicSetVolume,
  musicSaveCooldown, musicSaveMaxQueue, musicClearQueue, musicBanUser, musicUnbanUser,
  playlistSave, playlistSetEnabled, playlistSetShuffle, playlistPlay, musicInit,
  updatePlaylistInfo, aplicarPlanMusica,
} from './bot-musica.js';
import {
  modPage, modSetTab, modOnSearch, modWipe, checkModWipeConfirmInput, closeModWipeConfirm,
  confirmModWipe, openBlockWordModal, closeBlockWordModal, submitBlockWord, openChatGuardWords, openChatGuard,
  iniciarMenusModeracion, modReload,
} from './moderacion.js';
import { iniciarFiltrosConIconoMod } from './filtros-con-icono-mod.js';
import {
  startModerationTour, startSoundpadTour, startBotTour, startPluginStoreTour,
  startChatActionsTour, startClipsTour, startOverlaysTour, startVoiceTour,
  startShortcutsTour,
} from './tours/index.js';
import { iniciarPortalView, togglePortalView } from './portal-view/index.js';

// ─── Puente onclick/onchange/oninput: el markup los invoca como globales ──
Object.assign(window, {
  // i18n — t/tErr los necesitan ademas los scripts clasicos de
  // plugin-store/*.js (no son modulos ES; antes t() vivia en scope global
  // porque el script viejo tampoco lo era)
  pickLanguage, setLanguage, t, tErr,
  // vistas
  switchView, abrirCuentaDesdeSidebar,
  // utils
  copyToClipboard,
  // configurador de overlays
  onCfgChange, copyCfgUrl, testGiftAlert, testSocialAlert,
  testTopLikers, testTopDonors, testViewers,
  // toggles de chat
  toggleChatToggles, toggleOption, setSoloChatMode,
  // atajos de teclado
  startCapturingShortcut, clearTtsShortcut, applyTtsShortcutPreset,
  // voces
  toggleVoiceDropdown, toggleLangFilter, toggleDictFilter, toggleSayUsernameConnector,
  selectVoice, testVoice,
  // chat / tts
  clearChatAndQueue, skipCurrentTTS, togglePauseTts, toggleGlobalTTS,
  enableEmergencyTTSMode, updateRate, updateVol, toggleVolBoost, updateAnnounceVol, updatePitch,
  // modales y avisos
  openDonationsModal, closeDonationsModal, openDiscordModal, closeDiscordModal,
  openBugReportModal, closeBugReportModal, submitBugReport, openDictLangModal,
  openIdeaModal, closeIdeaModal, submitIdea, submitOverlayIdea, quitarImagenOverlay,
  closeOnboardingWelcome, closeOnboardingComplete, startOnboardingTour,
  // movil remoto
  copyMobileURL, refreshMobileQR, showMobileQRPlaceholder,
  // clips / obs
  markClip, clearAllClips, startStreamManual, stopStream, connectOBSFromUI, disconnectOBSFromUI,
  // soundpad
  spPlaySoundWithAnim, spCardMenu, spPlayTestSound, spUploadTrigger, spHandleUpload,
  spCloseSettings, spSetSaveName, spSetSaveColor, spSettingsCapture, spSettingsClearShortcut,
  spSettingsDelete, spFilterIcons, spChooseIcon,
  // plataformas
  toggleConnectAllChat, abrirVincularCuentas,
  // auto-update
  doInstallUpdate, doCheckForUpdates, openRollbackModal, closeRollbackModal, rollbackToVersion,
  openUpdateFlowModal, closeUpdateFlowModal,
  // musica
  musicRemoveFromQueue, musicSkip, musicTogglePause, musicSetEnabled, musicSetVolume,
  musicSaveCooldown, musicSaveMaxQueue, musicClearQueue, musicBanUser, musicUnbanUser,
  playlistSave, playlistSetEnabled, playlistSetShuffle, playlistPlay, updatePlaylistInfo,
  // moderacion / bloqueo de palabras
  modPage, modSetTab, modOnSearch, modWipe, checkModWipeConfirmInput, closeModWipeConfirm,
  confirmModWipe, openBlockWordModal, closeBlockWordModal, submitBlockWord, openChatGuardWords, openChatGuard, modReload,
  // tours
  startModerationTour, startSoundpadTour, startBotTour, startPluginStoreTour,
  startChatActionsTour, startClipsTour, startOverlaysTour, startVoiceTour,
  startShortcutsTour,
  // usadas por markup construido en JS (template strings con onclick="...")
  escapeHtml,
  // portal view (navegador embebido)
  togglePortalView,
});

// App bloqueada = sistema de cuentas activo y sin sesión. Marca el body (CSS
// apaga la navegación) y fuerza la vista "cuenta". Al iniciar sesión, si
// seguías en "cuenta", te lleva al chat.
let _estabaBloqueada = false;
function aplicarBloqueoApp() {
  const bloq = appBloqueada();
  document.body.classList.toggle('app-bloqueada', bloq);
  const enCuenta = document.getElementById('view-cuenta')?.classList.contains('active');
  if (bloq && !enCuenta) switchView('cuenta');
  else if (!bloq && _estabaBloqueada && enCuenta) switchView('chat');
  // Recien desbloqueada: los loaders de arranque (voces, soundpad, config de
  // plataformas, OAuth, musica) corrieron en paralelo al login y volvieron
  // 401 contra el muro — nadie mas los vuelve a pedir, hay que re-hidratarlos.
  if (!bloq && _estabaBloqueada) {
    loadVoices();
    spLoad().then(() => spRestoreShortcuts()).catch((err) => logStorage.addLog('warn', 'client', `spLoad/spRestoreShortcuts fallo: ${err.message}`));
    musicInit();
  }
  _estabaBloqueada = bloq;
  // Evento de temporada (Halloween...): una vez por carga, ya desbloqueada la app.
  if (!bloq) entradaTemporadaCerrada.then(reproducirEventoActivo); // no detras del video ni de la bienvenida
  // Vistas Pro enteras (Sonidos/Bot/MCP/Panel movil/Clips): re-evaluar el aviso
  // visual cada vez que cambia la sesion (login, pago, degradado) sin
  // re-fetchear su estado.
  aplicarBloqueoVista('view-soundpad', 'soundpad');
  aplicarPlanMusica();
  aplicarBloqueoVista('mcpPanel', 'mcp-agente');
  aplicarBloqueoVista('view-mobile', 'panel-movil');
  aplicarBloqueoVista('view-clips', 'clips');
  // plugin-store (script clasico) pinta la barra lateral antes de que existan
  // la sesion y window.__datosPorCuenta: re-pintar con las prefs de la cuenta.
  window.renderSidebar?.();
}

function mostrarVersionApp() {
  const version = document.getElementById('sidebarAppVersion');
  if (!version || !window.electronAPI?.getAppVersion) return;
  window.electronAPI.getAppVersion().then((value) => { version.textContent = `v${value}`; }).catch(() => {});
}

function iniciarArranque() {
  ponerBannersDeTemporada('chatAdSlot');
  iniciarRotacionAnuncio('chatAdSlot', 20000);
  iniciarBannerLateral();
  iniciarCerrarConEscape();
  iniciarBannerPro();
  iniciarCapturaErroresCliente();
  iniciarI18nApp();
  iniciarModalesYAvisos();
  iniciarMenusModeracion();
  iniciarFiltrosConIconoMod();
  iniciarObservadorTogglesChat();
  iniciarAtajosTeclado();
  iniciarTabsAtajos();
  iniciarTabsAjustes();
  iniciarFiltrosIdioma();
  iniciarCierreDropdownVoces();
  iniciarPintadoDeRangos();
  iniciarCamposOverlay();
  initTecladoBindings();
  iniciarEpik();
  iniciarSelectorColor();
  iniciarCatalogoOverlays();
  iniciarTarjetasOverlays();
  iniciarHoverConnectAllChat();

  document.addEventListener('DOMContentLoaded', () => {
    initChatScrollFollow();
    initSpeakingGoto();
    iniciarVistaChat();
    document.querySelectorAll('.cfg-field input[type="range"], #rateRange, #volRange, #volBoostRange, #announceVolRange, #pitchRange').forEach(paintRangeFill);
  });

  // ─── INIT (mismo orden que el original) ──────────────────────
  loadSettings();
  applySettings();
  loadRuntimeConfig();
  mostrarVersionApp();
  iniciarCuenta();
  initModeracionContenido();
  initGiftGate();
  initModerationPopup();
  iniciarBotonEfectosEvento();
  iniciarAvisoConexionFallida();
  avisarPuertoAlternativo();
  iniciarAvisoCodigoDescuento();
  // Puente para interfaz/publico/plugin-store/ (scripts clasicos, sin import
  // ES) -- mismo patron que window.refreshPluginStoreTexts/__langReady.
  window.__sesionActual = () => almacenSesion.getState();
  almacenSesion.subscribe(() => window.renderPluginStore?.());
  almacenSesion.subscribe(aplicarBloqueoApp);
  // Con la sesion ya leida: la cuenta decide si ya vio el anuncio de temporada, y el onboarding arranca solo si la
  // app esta desbloqueada (tras login/registro la app se recarga y pasa por aqui con la sesion iniciada).
  cargarSesion().then(() => { iniciarTemporada(); iniciarComprasTemporada(); iniciarCarta(entradaTemporadaCerrada); entradaTemporadaCerrada.then(arrancarAvisosOnboarding); });
  renderShortcutDisplay();
  if (window.electronAPI?.registerTtsShortcut) {
    for (const action of TTS_SHORTCUT_ACTIONS_KEYS) {
      const settingKey = { pause: 'pauseShortcut', skip: 'skipShortcut', clear: 'clearShortcut', musicPause: 'musicPauseShortcut', musicSkip: 'musicSkipShortcut' }[action];
      if (appSettings[settingKey]) registerTtsShortcut(action, appSettings[settingKey], { silent: true });
    }
  }
  loadVoices();
  connectWS();
  updateQueueBadge();
  renderSettingsChannels();
  iniciarSyncCanalesOAuth();
  iniciarChatEspera();
  renderTiktokSession();
  loadMobileURL();
  spLoad().then(() => spRestoreShortcuts()).catch((err) => logStorage.addLog('warn', 'client', `spLoad/spRestoreShortcuts fallo: ${err.message}`));

  fetch('/api/overlay-stats')
    .then((r) => r.json())
    .then((d) => { if (d.baseFollowerCount) updateFollowerDisplay(d.baseFollowerCount); })
    .catch(() => {});

  iniciarBarraTitulo();
  iniciarEventosElectron();
  musicInit();
  iniciarPortalView();
}

iniciarArranque();
