'use strict';

// Embudo de las primeras 24 h de una instalacion NUEVA (POST /api/first-session). Traduce eventos del bus a los
// pasos que espera la pantalla "Nuevos" del panel. Solo codigos: nada de mensajes, nombres de canal ni cuenta.
// Si la instalacion ya existia, registrarPrimeraSesion es inerte y esto no hace nada.
const PLATFORMS = new Set(['tiktok', 'twitch', 'youtube', 'kick']);
const VISTA_RE = /^[a-z0-9_-]{1,24}$/i;

// motivos de fallo de TTS (codigos fijos) por evento de log del dominio sonido
const TTS_FALLOS = {
  'sonido.tts.respuesta_pequena': 'empty_response',
  'sonido.tts.rate_limitado': 'rate_limited',
  'sonido.tts.backoff_activo': 'backoff',
};

function attach(bus, track, { registrarPrimeraSesion }) {
  let pantalla = null; // ultima vista abierta (nombre de lista cerrada de la propia app)
  const registrar = (nombre, props = {}) => registrarPrimeraSesion(nombre, pantalla ? { ...props, screen: pantalla } : props);
  const plataforma = (p) => (p && PLATFORMS.has(p.platform) ? { platform: p.platform } : null);

  bus.on('ui:view-opened', (vista) => { if (typeof vista === 'string' && VISTA_RE.test(vista)) pantalla = vista; });
  bus.on('ui:onboarding-shown', () => registrar('onboarding.shown'));
  bus.on('auth:actualizado', (p) => { if (p && p.signedIn === true) registrar('account.completed'); }); // sin plan
  bus.on('canal:enviado', (p) => { const datos = plataforma(p); if (datos) registrar('channel.submitted', datos); });

  bus.on('canal:estado', (p) => {
    const datos = plataforma(p);
    if (!datos) return;
    if (p.state === 'conectando') registrar('connect.attempt', datos);
    else if (p.state === 'conectado') registrar('connect.success', datos);
    else if (p.state === 'auth-requerida') registrar('connect.failed', { ...datos, reason: 'auth' });
    else if (p.state === 'reconectando') registrar('connect.failed', { ...datos, reason: 'reconnecting' });
  });

  bus.on('chat:mensaje-recibido', () => registrar('chat.first_message')); // el contenido nunca se lee
  bus.on('log:entry', (entrada) => {
    if (!entrada) return;
    if (entrada.event === 'sonido.tts.hablado') registrar('tts.first_spoken');
    else if (TTS_FALLOS[entrada.event]) registrar('tts.failed', { reason: TTS_FALLOS[entrada.event] });
  });
  bus.on('telemetry:heartbeat', () => registrar('session.heartbeat'));
}

module.exports = { name: 'primera-sesion', attach };
