'use strict';

// Foto de la configuracion al arrancar. Solo booleanos y enumerados: nunca
// playlists, usuarios baneados ni nada que contenga texto del usuario.
// Pide el snapshot via el contrato config:get cuando la telemetria ya esta
// inicializada ('telemetry:ready'): al engancharse el conector (register) el
// runtime aun no existe y track() descarta el evento.
function attach(bus, track) {
  let sent = false; // una vez por arranque

  bus.on('telemetry:ready', () => {
    if (sent) return;
    sent = true;
    let config = null;
    bus.emit('config:get', (c) => { config = c; });
    if (!config) return;

    track('settings', 'snapshot', {
      tts_lang: config.ttsVoiceLang || null,
      tts_slow: !!config.ttsSlowSpeech,
      music_enabled: !!config.musicEnabled,
      playlist_enabled: !!config.playlistEnabled,
      rate_limit_enabled: !!config.rateLimitEnabled,
      lang_filter: !!config.langFilterEnabled,
      dict_filter: !!config.dictFilterEnabled,
      a11y_reduce_motion: !!config.a11yReduceMotion,
      a11y_high_contrast: !!config.a11yHighContrast,
      a11y_font_scale: Number(config.a11yUiFontScale) || 1,
      max_queue: Number(config.MAX_QUEUE_MSG) || null,
    });
  }, 'telemetria');
}

module.exports = { name: 'settings', attach };
