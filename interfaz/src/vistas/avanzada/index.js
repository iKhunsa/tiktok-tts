/**
 * Orquestador de advanced.html. Mismo rol que vistas/principal/index.js
 * pero para esta vista mucho mas chica (15 handlers onclick/onchange vs
 * 248 en index.html): arranque + puente window para el markup.
 */
import { iniciarCapturaErroresCliente } from '../../nucleo/log-storage.js';
import { cargarIdioma, idiomaGuardado, aplicarTraducciones, t, tErr } from '../../nucleo/i18n/i18n.js';

import { toggleRateLimit, saveRateLimit } from './rate-limit.js';
import { saveGeneral } from './config-general.js';
import { downloadAllLogs } from './logs.js';
import { refreshStatus, iniciarPollingEstado } from './estado-servidor.js';
import { iniciarCargaInicial } from './carga-inicial.js';
import { iniciarTelemetria } from './telemetria.js';

// ─── Puente onclick/onchange: el markup los invoca como globales ──────────
Object.assign(window, {
  t, tErr,
  toggleRateLimit, saveRateLimit,
  saveGeneral,
  downloadAllLogs,
  refreshStatus,
});

async function iniciarI18n() {
  const lang = idiomaGuardado() || 'es';
  await cargarIdioma(lang);
  aplicarTraducciones();
}

function iniciarArranque() {
  iniciarCapturaErroresCliente();
  iniciarI18n().then(iniciarTelemetria); // el panel pinta con t(): espera al idioma
  iniciarCargaInicial();
  refreshStatus();
  iniciarPollingEstado();
}

iniciarArranque();
