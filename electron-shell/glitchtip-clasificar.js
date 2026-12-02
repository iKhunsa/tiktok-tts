'use strict';

// Convierte un log:entry en un issue legible: "Donde · Que se intentaba: que
// paso (codigo)". Una causa = un issue (ver fingerprint en glitchtip.js).
// Puro: sin Sentry ni Electron, se prueba con node.

const { sanear } = require('../core/sanear');

const PLATAFORMAS = { tiktok: 'TikTok', youtube: 'YouTube', kick: 'Kick', twitch: 'Twitch', obs: 'OBS' };

// [patron del evento, area, accion]. Gana la primera que coincide.
const SITIOS = [
  [/^canales\.(des)?conexion\./, null, 'Conectar'],
  [/^canales\.\w+\.(reconexion|sin_eventos|chat_estancado)/, null, 'Reconectar'],
  [/^canales\.\w+\.(timeout_conexion|conexion_fallida)/, null, 'Conectar'],
  [/^canales\./, null, 'Chat'],
  [/^sonido\.tts\./, 'Voz', 'Generar audio'],
  [/^sonido\.musica\./, 'Música', 'Reproducir'],
  [/^core\.boundary\./, 'App', 'Crash'],
  [/^core\.http\./, 'App', 'Arranque'],
  [/^core\./, 'App', 'Interno'],
  [/^electron_shell\.updater\./, 'Actualizador', 'Actualizar'],
  [/^(electron_shell\.oauth|auth)\./, 'Cuentas', 'Sesión'],
  [/^electron_shell\./, 'App', 'Escritorio'],
  [/^moderacion\./, 'Moderación', 'Filtrar'],
  [/^configuracion\./, 'Ajustes', 'Guardar o leer'],
  [/^mcp\./, 'MCP', 'Herramienta'],
];

// [patron del texto, codigo estable, explicacion, origen]. Origen: 'app',
// 'servicio externo' o 'red del usuario'.
const CAUSAS = [
  [/frame ws no decodificable/i, 'frame_ilegible', 'paquete ilegible', 'app'],
  [/ERR_ABORTED/, 'ERR_ABORTED', 'la página del live no cargó', 'servicio externo'],
  [/tiktok_status_code/, 'estado_desconocido', 'TikTok no dijo si está en vivo', 'servicio externo'],
  [/empty_body/, 'respuesta_vacia', 'respuesta vacía', 'servicio externo'],
  [/esperando la firma|timeout \(30/i, 'sin_respuesta_30s', 'no respondió en 30 s', 'servicio externo'],
  [/esperando confirmacion de suscripcion/i, 'sin_suscripcion', 'no confirmó la suscripción', 'servicio externo'],
  [/no se pudo comprobar si/i, 'estado_desconocido', 'TikTok no dijo si está en vivo', 'servicio externo'],
  [/sin mensajes de chat/i, 'chat_sin_mensajes', 'el chat dejó de llegar', 'servicio externo'],
  [/unable to connect/i, 'no_conecta', 'no se pudo conectar', 'servicio externo'],
  [/getInfo fallo/i, 'cancion_no_disponible', 'no se pudo leer la canción', 'servicio externo'],
  [/rust chat guard no disponible/i, 'guard_no_disponible', 'Chat Guard no disponible', 'app'],
  [/header overflow/i, 'cabeceras_grandes', 'cabeceras demasiado grandes', 'servicio externo'],
  [/liveChatContinuation|continuation was not found/i, 'sin_chat', 'la respuesta vino sin chat', 'servicio externo'],
  [/no se pudo iniciar el chat de youtube/i, 'chat_no_inicia', 'no se pudo iniciar el chat', 'servicio externo'],
  [/canal .* no existe/i, 'canal_inexistente', 'el canal no existe', 'red del usuario'],
  [/ingresa @handle/i, 'canal_mal_escrito', 'canal mal escrito', 'red del usuario'],
  [/ENOTFOUND|ERR_NAME_NOT_RESOLVED/, 'sin_dns', 'no se encontró el servidor (DNS)', 'red del usuario'],
  [/ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED/, 'sin_internet', 'sin internet', 'red del usuario'],
  [/EADDRINUSE|puerto \d+ ya esta en uso/i, 'puerto_en_uso', 'puerto en uso', 'red del usuario'],
  [/ECONNRESET|socket hang up|ERR_CONNECTION_(RESET|CLOSED)/i, 'conexion_cortada', 'la conexión se cortó', 'servicio externo'],
  [/websocket was closed before/i, 'ws_cerrado_antes', 'WebSocket cerrado antes de conectar', 'app'],
  [/failed to allocate memory/i, 'sin_memoria', 'sin memoria', 'app'],
  [/yt-dlp salio con codigo/i, 'ytdlp_fallo', 'yt-dlp falló', 'servicio externo'],
  [/\(TIMEOUT\)|ETIMEDOUT|timeout al contactar/i, 'timeout', 'tardó demasiado', 'servicio externo'],
  [/\(NET\)|fetch failed/i, 'sin_red', 'falló la red', 'red del usuario'],
];

// No son fallos de la app: quedan en Logs, sin issue. "No se pudo iniciar el
// chat" de YouTube siempre llega despues de su causa real (canales.youtube.error).
const CAUSAS_ESPERADAS = new Set(['canal_inexistente', 'canal_mal_escrito', 'chat_no_inicia']);
const CAUSAS_DE_RED_DEL_USUARIO = new Set(['sin_dns', 'sin_internet']);
// Solo contra servicios de terceros: un DNS caido de cuentas.tiklivetts.es es nuestro.
const DONDE_LA_RED_NO_ES_ISSUE = /^(canales|electron_shell\.updater)\./;

// El nombre del canal nunca entra en el titulo ni en la agrupacion.
function textoDe(e) {
  const { error, channel } = e.data || {};
  const texto = String((e.event.startsWith('canales.') && error) || [e.message, error].filter(Boolean).join(' — ') || e.event);
  return channel ? texto.split(String(channel)).join('X') : texto;
}

// Quita lo que cambia entre usuarios para que la misma falla caiga en el mismo issue.
function limpiar(texto) {
  return sanear(texto)
    .replace(/https?:\/\/[^\s'")]+/g, 'URL')
    .replace(/"[^"]*"|'[^']*'/g, 'X')
    .replace(/(?:[A-Za-z]:)?[\\/][^\s:]+[\\/][^\s:]+/g, 'RUTA')
    .replace(/\b(para|canal|de chat de) (?!la\b|el\b)\S+/gi, '$1 X')
    .replace(/\d{4,}/g, 'N')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function codigoNumerico(e, texto) {
  const estado = e.data && e.data.tiktokStatusCode;
  if (estado !== undefined) return String(estado);
  const http = texto.match(/status code (\d{3})|\b(?:HTTP|releases) (\d{3})\b/i);
  return http ? http[1] || http[2] : null;
}

function describirCausa(e) {
  const texto = textoDe(e);
  const conocida = CAUSAS.find(([patron]) => patron.test(texto));
  const numero = codigoNumerico(e, texto);
  if (conocida) {
    const [, codigo, explicacion, origen] = conocida;
    const sufijo = numero || (codigo === 'ERR_ABORTED' ? codigo : null);
    return { codigo, causa: numero ? `${codigo}_${numero}` : codigo, explicacion, sufijo, origen };
  }
  if (numero) {
    const codigo = `http_${numero}`;
    return { codigo, causa: codigo, explicacion: 'el servicio respondió con error', sufijo: numero, origen: 'servicio externo' };
  }
  const limpio = limpiar(texto);
  return { codigo: 'otra', causa: limpio, explicacion: limpio, sufijo: null, origen: 'app' };
}

function describirSitio(e) {
  const sitio = SITIOS.find(([patron]) => patron.test(e.event));
  if (e.event === 'configuracion.log_cliente.recibido' || e.domain === 'interfaz') {
    const esOverlay = String((e.data && e.data.source) || '').startsWith('overlay:');
    return { area: esOverlay ? 'Overlay' : 'Interfaz', accion: 'Pantalla' };
  }
  const plataforma = String((e.data && e.data.platform) || e.event.split('.')[1] || '').toLowerCase();
  const area = (sitio && sitio[1]) || PLATAFORMAS[plataforma] || (e.domain || 'App');
  return { area, accion: sitio ? sitio[2] : 'Interno' };
}

function gravedadDe(e) {
  if (e.level === 'fatal' || e.event.startsWith('core.boundary.')) return 'P1';
  return e.level === 'warn' ? 'P3' : 'P2';
}

function clasificar(e) {
  const { area, accion } = describirSitio(e);
  const { causa, explicacion, sufijo, origen } = describirCausa(e);
  return {
    area,
    causa,
    origen,
    gravedad: gravedadDe(e),
    nombre: `${area} · ${accion}`,
    mensaje: sufijo ? `${explicacion} (${sufijo})` : explicacion,
    fingerprint: [area, e.event, causa],
  };
}

function esRuido(e) {
  const { codigo } = describirCausa(e);
  if (CAUSAS_ESPERADAS.has(codigo)) return true;
  return CAUSAS_DE_RED_DEL_USUARIO.has(codigo) && DONDE_LA_RED_NO_ES_ISSUE.test(e.event);
}

module.exports = { clasificar, esRuido };
