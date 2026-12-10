'use strict';

// Traduce el codigo de error de @tiklivetts/tiktok-live-client a un mensaje
// de usuario + errorKey (ver CLAUDE.md#i18n). Reemplaza el string-matching
// fragil que tenia routes/connect.js (`err.message.includes('LIVE')`, que
// nunca matcheaba de verdad — el mensaje real es "isn't online").
//
// NOT_LIVE = offline confirmado (aunque `err.confirmed` puede ser `false`,
// ver live-window.js — se sigue mostrando como offline por ahora, es el
// comportamiento historico). El supervisor (connect-tiktok-channel.js) ya
// programo el proximo intento en segundo plano — este mensaje es solo la
// respuesta HTTP del clic de "Conectar", nunca implica que se dio de baja la
// intencion del usuario. LIVE_STATUS_UNKNOWN (y cualquier otro codigo) = la
// comprobacion fallo, no sabemos si esta en vivo — nunca se afirma que el
// directo termino ni que hubo un error de la aplicacion. AUTH_REQUIRED =
// TikTok pide iniciar sesion: `authRequired` le dice al cliente que ofrezca
// el boton de login (el ERR_ABORTED crudo queda solo en los logs).
// room/enter responde 30003 cuando el canal no esta transmitiendo (visto en
// rachas de horas hasta que arranca el directo, GlitchTip #160). No esta
// documentado por TikTok: solo cambia el mensaje y el reporte, no los reintentos.
const TIKTOK_STATUS_SIN_DIRECTO = 30003;

function isCanalSinDirecto({ code, tiktokStatusCode }) {
  return code === 'NOT_LIVE' || tiktokStatusCode === TIKTOK_STATUS_SIN_DIRECTO;
}

function tiktokConnectErrorMessage(err) {
  if (err.code === 'AUTH_REQUIRED') {
    return { error: 'TikTok pide iniciar sesión para ver este live.', errorKey: 'errors.tiktokAuthRequired', authRequired: true };
  }
  if (err.code === 'INVALID_USERNAME') {
    return { error: 'Ese no es tu @usuario de TikTok. Escribí tu handle (sin espacios), no tu nombre para mostrar.', errorKey: 'errors.tiktokUsernameInvalido' };
  }
  if (isCanalSinDirecto(err)) {
    return { error: 'Este canal no está en vivo. Esperaremos su próximo live.', errorKey: 'errors.tiktokEsperandoProximoLive' };
  }
  return { error: 'No pudimos comprobar si el usuario está en vivo. Intentá nuevamente', errorKey: 'errors.tiktokEstadoDesconocido' };
}

module.exports = { tiktokConnectErrorMessage, isCanalSinDirecto };
