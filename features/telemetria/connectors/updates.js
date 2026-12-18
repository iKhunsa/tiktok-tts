'use strict';

const { sanear } = require('../../../core/sanear');

// Embudo de actualizaciones. electron-shell (updater.js, actualizar-al-arrancar.js, rollback.js y el
// arranque) emite eventos update:* en el bus con el payload de un "intento" (attempt_id, from, to,
// channel, mode, cause?, at?). Aqui se traducen a eventos updates.*; los nombres de siempre
// (check, available, downloaded, error) se conservan para que el historico siga siendo comparable.
//
// Listas cerradas acordadas con el servidor: cualquier otro valor se descarta o pasa a 'other'.
const MODES = new Set(['auto_launch', 'manual_banner', 'rollback']);
const CHANNELS = new Set(['stable', 'beta', 'alpha']);
const CAUSES = new Set(['network', 'timeout', 'http', 'size_mismatch', 'disk', 'installer_launch', 'installer_no_update', 'user_cancel', 'other']);

const EVENTS = [
  ['update:available', 'available'],
  ['update:download-started', 'download_started'],
  ['update:downloaded', 'downloaded'],
  ['update:install-started', 'install_started'],
  ['update:installed', 'installed'],
  ['update:first-run-ok', 'first_run_ok'],
  ['update:failed', 'failed'],
  ['update:cancelled', 'cancelled'],
  ['update:rolled-back', 'rolled_back'],
];

const uuid = (v) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
const version = (v) => (typeof v === 'string' && v ? v.slice(0, 32) : null);

// Solo codigos y versiones: nunca texto libre.
function propsDe(payload = {}) {
  const props = {
    from_version: version(payload.from),
    to_version: version(payload.to),
  };
  const attempt = uuid(payload.attempt_id);
  if (attempt) props.attempt_id = attempt;
  if (CHANNELS.has(payload.channel)) props.channel = payload.channel;
  if (MODES.has(payload.mode)) props.mode = payload.mode;
  if (payload.cause !== undefined) props.cause = CAUSES.has(payload.cause) ? payload.cause : 'other';
  return props;
}

function attach(bus, track) {
  bus.on('update:check', () => track('updates', 'check', {}));

  for (const [event, name] of EVENTS) {
    bus.on(event, (payload) => track('updates', name, propsDe(payload), { ts: payload && payload.at }));
  }

  // Evento historico: conserva el mensaje (saneado y corto) y, si lo hay, suma el intento y la causa.
  bus.on('update:error', (payload) => {
    const { message } = payload || {};
    track('updates', 'error', { ...propsDe(payload), message: sanear(String(message || '')).slice(0, 200) });
  });
}

module.exports = { name: 'updates', attach, propsDe };
